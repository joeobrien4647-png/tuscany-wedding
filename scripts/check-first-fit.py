"""Phone-fit check for the guest invitation layer (index.html with ?first=1).

Serves this repository on a free local port, writes its own fixtures (invented names and invented tokens) under
.local-test/, and drives the real page in local-test mode on three phones: iPhone 13 (WebKit), Pixel 7 (Chromium)
and 375 x 600 (WebKit), plus 375 x 600 in Chromium. At every stop it waits for the screen to settle, then records
document overflow, the open card's overflow, text that is cut off or spills into a neighbour, buttons, links, images
and svg that stick out of the screen or their clipping box, required elements that are missing or still hidden,
and console errors. Exits 0 only when every stop is clean.

    PYTHONIOENCODING=utf-8 python scripts/check-first-fit.py [--shots DIR] [--device TEXT] [--flow TEXT]

The real database is never contacted: only local-test mode is used and any request to it fails the run.
A run restricted with --device, --flow, --inject-css or --block-fonts prints PARTIAL, not PASS, because it did not check everything.
Needs Python Playwright with Chromium and WebKit installed (imported only when a run starts).
Fixtures it creates are removed when it ends; their tokens carry a random run id so two runs never share them.
"""
import argparse, asyncio, atexit, base64, functools, http.server, json, os, re, secrets, socket, sys, threading, time, urllib.parse

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
FIXTURES = os.path.join(ROOT, '.local-test')
# Both address families of the real database, over http and over websockets.
REAL_DATABASE = re.compile(r'firebasedatabase\.app|firebaseio\.com', re.I)
FONT_HOSTS = re.compile(r'fonts\.(googleapis|gstatic)\.com')
# Apple's catalogue and its covers: answered from the invented catalogue below, so the check never depends on Apple.
APPLE = re.compile(r'itunes\.apple\.com')
ART = re.compile(r'mzstatic\.com')

# The clock is fixed so the check gives the same answer on any day (the page reads ?fnow= in local-test mode).
NOW = 1794744000000                 # Sun 15 Nov 2026, 12:00 UTC
REPLIES_CLOSE_MS = 1803859200000    # Mon 1 Mar 2027, 00:00 UTC (the end of Sun 28 Feb)
AFTER_CLOSE = REPLIES_CLOSE_MS + 86400000
ESTATE_DUE = 1801558800000          # Tue 2 Feb 2027, 09:00 UK, after the estate envelope's date
WEDDING_DAY = 1811545200000 + 3600000   # Sat 29 May 2027, 01:00 UK
DAY_AFTER = 1811545200000 + 2 * 86400000
SONGS_CLOSE_MS = 1810422000000      # Sun 16 May 2027, 00:00 UK: song requests closed (core.SONGS_CLOSE_MS)
ROOM_OPEN = 1806562800000 + 3600000 # Thu 1 Apr 2027, 09:00 UK: an hour after the room envelope opens (core.LOCKS)

# Words the checks look for (they live in js/first/words.js and are placeholders there).
TRY_AGAIN = 'Try again'
STEP = {'stay': 'Bag your bed', 'food': 'Any food needs?', 'songs': 'Name your dance floor song'}
STEP_JS = "() => { const s = document.querySelector('#first .fh-step'); return s && !s.hidden ? s.querySelector('.fh-step-t').textContent : null; }"
FOCUS_DOCK_JS = "() => Array.from(document.querySelectorAll('#first .fh-dk')).indexOf(document.activeElement)"

# Invented guests with obviously fake tokens; guests_for() adds a random run id and the device number.
INVITES = [
    {'key': 'Alex', 'token': 'fitcheck-alex-one-0001', 'display': 'Alex', 'lines': ['Alex'], 'people': ['Alex']},
    {'key': 'Alex & Sam', 'token': 'fitcheck-alex-sam-0002', 'display': 'Alex & Sam', 'lines': ['Alex & Sam'], 'people': ['Alex', 'Sam']},
    {'key': 'Alexandra-Marie & Christopher O\'Néill', 'token': 'fitcheck-long-pair-0003',
     'display': 'Alexandra-Marie & Christopher O\'Néill', 'lines': ['Alexandra-Marie & Christopher O\'Néill'],
     'people': ['Alexandra-Marie', 'Christopher O\'Néill']},
]
# A pair used only by the save-failure and busy-guard checks.
SPARE = {'key': 'Spare pair', 'token': 'fitcheck-spare-pair-0004', 'display': 'Jo & Kit', 'lines': ['Jo & Kit'], 'people': ['Jo', 'Kit']}
# A big household used only by the food step's eight-person checks.
EIGHT = {'key': 'The Big House', 'token': 'fitcheck-eight-house-0005', 'display': 'The Big House', 'lines': ['The Big House'],
         'people': ['Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal']}
# Three names in one column with the food line and its button: the tightest Reply card.
THREE = {'key': 'Three of us', 'token': 'fitcheck-three-house-0006', 'display': 'Mia, Noor & Theo', 'lines': ['Mia, Noor & Theo'],
         'people': ['Mia', 'Noor', 'Theo']}

DEVICES = [
    {'name': 'iPhone 13', 'engine': 'webkit', 'preset': 'iPhone 13'},
    # touch: Playwright can send this setup real finger events (Chromium only, through CDP).
    {'name': 'Pixel 7', 'engine': 'chromium', 'preset': 'Pixel 7', 'touch': True},
    {'name': '375x600 WebKit', 'engine': 'webkit', 'viewport': {'width': 375, 'height': 600}},
    {'name': '375x600 Chromium', 'engine': 'chromium', 'viewport': {'width': 375, 'height': 600}},
]

# ---------- what every stop must show (all matches of each selector must be visible and measured) ----------
COVER_NAMED = ['.fm-cover-kicker', '.fm-for', '.fm-name', '.fm-seal', '.fm-hint', '.fm-foot', '.fm-skip', '.fm-sound']
COVER_NONAME = [s for s in COVER_NAMED if s != '.fm-for']
MINUTE_TITLE = ['.fm-s1 .fm-kicker', '.fm-s1 .fm-big', '.fm-s1 .fm-sub', '.fm-skip']
MINUTE_ESTATE = ['.fm-s2 .fm-kicker', '.fm-s2 .fm-big', '.fm-skip']
MINUTE_WEEKEND = ['.fm-s3 .fm-kicker', '.fm-s3 li', '.fm-skip']
ASK = ['.fr-by', '.fr-q', '.fr-gold', '.fr-row .fr-ghost']
WHO = ['.fr-q', '.fr-person']
SAVING = ['.fr-q', '.fr-saving']   # the chosen answer is dimmed on purpose while it saves
SAVE_FAILED = ['.fr-q', '.fr-err', '.fr-gold']
YES = ['.fr-title', '.fr-line']
ANSWERED = ['.fr-title', '.fr-link']
CLOSED_SCREEN = ['.fr-title', '.fr-line']
NO_LINK = ['.fr-center .fm-kicker', '.fr-title']
HOME = ['.fh-name', '.fh-count-n', '.fh-count-l', '.fh-env', '.fh-env-i', '.fh-dk', '.fh-link']
HOME_AFTER_DAY = ['.fh-name', '.fh-env', '.fh-env-i', '.fh-dk', '.fh-link']
HOME_WEDDING = ['.fh-name', '.fh-today', '.fh-env', '.fh-env-i', '.fh-dk', '.fh-link']
CARD = ['.fc-t', '.fc-close']
CARD_REPLY = CARD + ['.fc-change', '.fc-notyou', '.fc-food', '.fc-food-go']
CARD_REPLY_CLOSED = CARD + ['.fc-notyou']
CARD_STAY = CARD + ['.fc-opt-head', '.fc-opt.fc-on .fc-opt-body', '.fc-go']
CARD_STAY_FIXED = CARD + ['.fc-opt-head']   # the confirm button is dimmed on purpose once the choice is fixed
# The rooms, laid over the Stay card: the list of apartments, then one apartment's plan.
ROOMS_LIST = ['.pl-k', '.pl-t', '.pl-x', '.pl-tab', '.pl-tile']
ROOMS_UNIT = ['.pl-back', '.pl-k', '.pl-t', '.pl-sub', '.pl-tab', '.pl-paper', '.pl-svg']
# The Getting there card: the ticket and its four boxes, the tray's heading, and the map once it has stopped moving.
CARD_TRAVEL = CARD + ['.tc-ticket', '.tc-f', '.tc-h', '.tm-svg.tm-still']
CARD_WEEKEND = CARD + ['.fc-day']
# An open day: the day in view, its marks, and whichever lines this day has (the other three days wait out of sight).
CARD_DAY = CARD + ['.wk-live .wk-date', '.wk-live .wk-name', '.wk-live .wk-part', '.wk-mark']
# A real day leaves room for the words on the see-the-picture control beside its icon.
CARD_DAY_SEE = CARD_DAY + ['.wk-see-t']
CARD_QUESTIONS = CARD + ['.fc-q-head']
CARD_SONGS = CARD + ['.sg-promise', '.sg-board', '.sg-badge']
# The food step: ten picks and the note on every screen; Next until the last screen, then Done. Read only has no note box.
FOOD = CARD + ['.ff-pick', '.ff-note', '.ff-done']
FOOD_NEXT = CARD + ['.ff-pick', '.ff-note', '.ff-next']
FOOD_SAVED = CARD + ['.ff-tick']   # a saved food step: the saved heading over the big tick, before the card closes by itself
FOOD_READ = CARD + ['.ff-pick.ff-on']   # the picks not given are dimmed on purpose (disabled); the pressed ones stay bright
CARD_ENVELOPE = CARD + ['.fe-seal', '.fe-when']
# An open envelope has no "i" on it, so the home screen is asked for everything else.
HOME_ROOM_OPEN = ['.fh-name', '.fh-count-n', '.fh-count-l', '.fh-env', '.fh-dk', '.fh-link']
CARD_MYROOM = CARD + ['.fc-mr-k', '.fc-mr-t', '.fc-mr-has', '.fc-mr-go']
MYROOM_PLAN = ['.pl-back', '.pl-k', '.pl-t', '.pl-sub', '.pl-paper', '.pl-svg', '.pl-step', '.pl-room-t', '.pl-has', '.pl-photo img', '.pl-credit']

# Deliberate exceptions, named so nothing is loosened globally. Each has its reason.
OVERLAY_TEXT_OK = [
    '.fh-toast',     # the "opens on ..." note floats over the home screen on purpose
]
DRIFT_OK = [
    '.fm-stage',     # the film and photo layers behind the minute drift for up to 8 s
    '.fc-bg',        # the picture behind an open card drifts for 6 s
    '.wk-pic',       # the Weekend day's picture drifts forever on purpose; it holds no text or controls
]
SCROLL_OK = [
    '.tc-opts',      # the Getting there tray's list scrolls inside itself (the approved design's one exception); never sideways
    '.sg-scroll',    # the Songs card's lists scroll inside it: a busy board is taller than any phone; never sideways
    '.pl-grid',      # the rooms' list of apartments scrolls inside itself: seven plans are taller than any phone; never sideways
]
DAY_CLIPS_OK = [
    '.wk-day',       # clips on purpose: its pictures are bigger than the screen and its four pages sit side by side; each page and picture is measured on its own
]
SR_ONLY_OK = [
    '.tc-sr',        # the tray's heading while the compare button takes its place: kept for screen readers, not shown
]
MAP_OK = [
    '.tm-svg',       # the map's own labels run past its edge when it zooms in; the svg clips them and is itself measured
]
BLEED_OK = [
    '.fm-stage',     # the full-bleed film and photo layers are scaled past the screen edges so they never show a gap
    '.wk-pic',       # the Weekend day's picture is wider and taller than the screen so its drift never shows a gap
    '.fm-defs',      # the 0 x 0 svg that only holds the seal's gradients and clip paths
]

# One in-page function: wait for the required elements to be visible and still, then measure the screen.
MEASURE_JS = r"""async ({ required, strictVertical, overlayOk, bleedOk, driftOk, scrollOk, srOk, mapOk, dayOk }) => {
  const first = document.getElementById('first'), de = document.documentElement, vw = innerWidth, vh = innerHeight;
  const out = { missing: [], doc: 0, card: 0, cut: [] };
  const opacity = el => { let o = 1; for (let a = el; a && a !== de; a = a.parentElement) o *= parseFloat(getComputedStyle(a).opacity); return o; };
  const shown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const all = sel => (first ? Array.from(first.querySelectorAll(sel)) : []);
  const notReady = () => {
    const bad = [];
    for (const sel of required) {
      const els = all(sel);
      if (!els.length) bad.push(sel + ' not found');
      else if (els.some(e => !shown(e) || opacity(e) < 0.99)) bad.push(sel + ' still hidden');
    }
    return bad;
  };
  // Anything in the invitation still animating or transitioning (a card panel opening, a fade) must finish first.
  // Backdrops that drift for seconds on purpose (driftOk) hold no text or controls, so they are not waited for.
  const busy = () => document.getAnimations().filter(a => {
    const t = a.effect && a.effect.target;
    if (!t || !first.contains(t) || driftOk.some(s => t.closest(s))) return false;
    return (a.playState === 'running' || a.playState === 'pending') && a.effect.getComputedTiming().iterations !== Infinity;
  }).length;
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const snapshot = () => JSON.stringify(required.map(sel => all(sel).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10); })));
  const t0 = performance.now();
  let before = null, still = 0;
  while (performance.now() - t0 < 5000) {
    if (!notReady().length && !busy()) { const now = snapshot(); still = now === before ? still + 1 : 0; before = now; if (still >= 3) break; }
    else { before = null; still = 0; }
    await frame();
  }
  try { await document.fonts.ready; } catch (e) { /* no font loading api: the check below then fails */ }
  out.missing = notReady();
  if (!out.missing.length && still < 3) out.missing.push('screen never stopped moving (' + busy() + ' animations still running)');

  out.doc = Math.max(de.scrollWidth - vw, 0) + Math.max(de.scrollHeight - vh, 0);
  const card = first && first.querySelector('.fc-card');
  if (card) out.card = Math.max(card.scrollWidth - card.clientWidth - 1, 0) + Math.max(card.scrollHeight - card.clientHeight - 1, 0);
  if (!first) return out;
  // With a card open the home screen behind it is inert and covered, so only the card is measured; a Weekend day open
  // over its tiles covers them the same way, so only the day is.
  // The frame's close control sits outside .wk-day, so it is not measured on day stops; it is measured on the tiles and on every other card.
  const scope = first.querySelector('.wk-day:not([hidden])') || first.querySelector('.fc') || first;
  const seen = new Set(), say = (key, msg) => { if (!seen.has(key)) { seen.add(key); out.cut.push(msg); } };
  const clips = el => { const s = getComputedStyle(el); return s.overflowX !== 'visible' || s.overflowY !== 'visible'; };
  const label = el => el.tagName.toLowerCase() + '.' + String((el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || '').split(' ')[0];
  const gone = el => { for (let a = el; a && a !== de; a = a.parentElement) {
    const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') return true; } return opacity(el) < 0.01; };
  const clipBox = el => { for (let a = el.parentElement; a && a !== de; a = a.parentElement) if (clips(a)) return a; return null; };
  const near = (r, box, slack) => r.left >= box.left - slack && r.right <= box.right + slack && r.top >= box.top - slack && r.bottom <= box.bottom + slack;
  const sideways = el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
  // Inside a list that scrolls on purpose, only the part of a rectangle the list is showing counts (null: scrolled away).
  const scroller = el => { for (const s of scrollOk) { const a = el.closest(s); if (a) return a; } return null; };
  const showing = (r, el) => {
    const sc = scroller(el);
    if (!sc) return r;
    const b = sc.getBoundingClientRect(), top = Math.max(r.top, b.top), bottom = Math.min(r.bottom, b.bottom);
    return bottom - top < 1 ? null : { left: r.left, right: r.right, top, bottom, width: r.width, height: bottom - top };
  };
  const tallerThanBox = el => {
    const extra = el.scrollHeight - el.clientHeight;
    if (el.clientWidth <= 0 || extra <= 1) return false;
    // Chromium reports the font's own ascent and descent as overflow when the line box is tighter than the font
    // (big numerals, display headings). Only non-clipping boxes in Chromium get this slack, and only up to half the
    // font size: clipping boxes stay strict in both engines, WebKit is strict for open boxes too, and a whole extra
    // line of wrapped text is always taller than half the font size, so a real overflow is never hidden by it.
    return strictVertical || extra > 0.5 * parseFloat(getComputedStyle(el).fontSize);
  };

  const texts = new Map(), used = new Map();
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const text = n.textContent.trim(), el = n.parentElement;
    if (!text || !el || !el.getClientRects().length || gone(el) || srOk.some(s => el.closest(s))) continue;
    const short = '"' + text.slice(0, 32) + '"';
    { const cs = getComputedStyle(el); used.set(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim() + '|' + (cs.fontStyle === 'normal' ? 'normal' : 'italic'), 1); }
    // A label drawn inside the map is svg text: it has no box of its own to spill from.
    const inMap = mapOk.some(s => el.closest(s));
    if (inMap) { /* measured as part of the svg below */ }
    else if (sideways(el)) say(el, 'text spills sideways from ' + label(el) + ' ' + short);
    else if (!clips(el) && tallerThanBox(el)) say(el, 'text taller than its box ' + label(el) + ' ' + short);
    for (let a = el; a && a !== first.parentElement; a = a.parentElement)
      if (clips(a) && a.clientWidth > 0 && (!dayOk.some(s => a.matches(s)) && (a.scrollWidth > a.clientWidth + 1 || (!scrollOk.some(s => a.matches(s)) && a.scrollHeight > a.clientHeight + 1)))) say(a, 'clipping box overflows ' + label(a) + ' ' + short);
    const range = document.createRange(); range.selectNodeContents(n);
    const box = !el.closest('svg') && clipBox(el), bounds = box && box.getBoundingClientRect();
    for (const whole of range.getClientRects()) {
      const r = whole.width ? showing(whole, el) : null;
      if (!r) continue;
      if (!inMap && (r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5))
        say(short + 'out', 'outside the screen ' + short + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
      if (bounds && !near(r, bounds, 0.5)) say(short + 'box', 'cut by its box ' + label(box) + ' ' + short);
    }
    if (!el.closest('svg')) {
      // The line box (the element's own box) is what a neighbour must not enter; inline text uses its own rectangle.
      const b = showing(getComputedStyle(el).display === 'inline' ? range.getBoundingClientRect() : el.getBoundingClientRect(), el);
      if (b && b.width > 0 && b.height > 0 && !overlayOk.some(s => el.closest(s))) texts.set(el, { b, short });
    }
  }
  const list = Array.from(texts.entries());
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [a, x] = list[i], [c, y] = list[j];
    if (a.contains(c) || c.contains(a)) continue;
    const w = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left), h = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
    if (w > 1 && h > 1) say(a, 'texts overlap ' + x.short + ' and ' + y.short + ' by ' + Math.round(w) + 'x' + Math.round(h));
  }

  // The layer is designed in Bodoni Moda, Jost and Italianno: measuring fallback fonts proves nothing about what guests see.
  const loaded = Array.from(document.fonts || []).filter(f => f.status === 'loaded');
  const absent = [];
  for (const key of used.keys()) {
    const [family, style] = key.split('|');
    if (!['Bodoni Moda', 'Jost', 'Italianno'].includes(family)) continue;
    if (!loaded.some(f => f.family.replace(/["']/g, '') === family && (family !== 'Bodoni Moda' || f.style === style))) absent.push(family + (family === 'Bodoni Moda' ? ' ' + style : ''));
  }
  if (absent.length) out.missing.push('fonts not loaded: run with a network connection (' + absent.join(', ') + ')');

  // Buttons, links, pictures and svg: inside the screen and inside the box that clips them.
  for (const el of scope.querySelectorAll('button, a, img, video, svg')) {
    if (el.tagName.toLowerCase() === 'svg' && el.parentElement && el.parentElement.closest('svg')) continue;
    if (bleedOk.some(s => el.closest(s)) || gone(el)) continue;
    const r = showing(el.getBoundingClientRect(), el);
    if (!r || r.width < 1 || r.height < 1) continue;
    if (!near(r, { left: 0, top: 0, right: vw, bottom: vh }, 0.5)) say(el, 'outside the screen ' + label(el) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    const box = clipBox(el);
    if (box && !near(r, box.getBoundingClientRect(), 0.5)) say(el, 'sticks out of its box ' + label(el) + ' in ' + label(box));
  }
  return out;
}"""
INK_JS = r"""() => { const c = document.querySelector('#first .fm-fx'); if (!c || !c.width) return -1;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < d.length; i += 64) if (d[i] > 0) n++; return n; }"""
WEEKEND_WORDS_JS = r"""() => sjFirst.words.weekend.days.map(d => [d.date, d.name, d.intro].concat(
  (d.parts || []).reduce((all, p) => all.concat([p.when, p.what]), []), [d.wear], d.bring || [], [d.food, d.where]).filter(Boolean))"""
LIVE_DAY_JS = "() => { const p = document.querySelector('#first .wk-live'); return p ? p.textContent : ''; }"
DOCK_JS = "() => Array.from(document.querySelectorAll('#first .fh-dk')).map(b => [b.className.replace('fh-dk ', ''), b.textContent])"
OPT_JS = "() => Array.from(document.querySelectorAll('#first .fc-opt.fc-on .fc-opt-title')).map(e => e.textContent)"
# The dock's first button's left margin and its last button's right margin, inside the dock.
DOCK_EVEN_JS = r"""() => { const d = document.querySelector('#first .fh-dock').getBoundingClientRect();
  const b = Array.from(document.querySelectorAll('#first .fh-dk')).map(e => e.getBoundingClientRect());
  return [b[0].left - d.left, d.right - b[b.length - 1].right]; }"""


# ---------- the server and the fixtures ----------
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256   # four browsers load the page at once; the default backlog of 5 drops connections
    daemon_threads = True


class Quiet(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'   # keep-alive: with no-store every load refetches every file, and a new connection per file made the server drop one now and then

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def start_server():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    server = Server(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, port


class Fixtures:
    """Writes only files under its own tokens, and removes exactly those at the end."""

    def __init__(self):
        self.files, self.dirs = [], []
        atexit.register(self.remove)

    def _write(self, path, data):
        folder = os.path.dirname(path)
        missing = []
        while not os.path.isdir(folder):
            missing.append(folder)
            folder = os.path.dirname(folder)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        self.dirs += [d for d in reversed(missing) if d not in self.dirs]
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False)
        if path not in self.files:
            self.files.append(path)

    def invite(self, guest):
        for field in ('display', 'lines', 'people'):
            self._write(os.path.join(FIXTURES, 'welcome', guest['token'], field + '.json'), guest[field])
        self.household(guest['token'], None)
        self.board(guest['token'], {'picks': {}, 'hidden': {}})

    def household(self, token, record):
        self._write(os.path.join(FIXTURES, 'household', token + '.json'), record)

    def board(self, token, board):
        """The song board this invitation's page reads in local-test mode (one per invitation, never shared)."""
        self._write(os.path.join(FIXTURES, 'board', token + '.json'), board)

    def remove(self):
        for path in self.files:
            try:
                os.remove(path)
            except OSError:
                pass
        for folder in sorted(self.dirs, key=len, reverse=True):
            try:
                os.rmdir(folder)
            except OSError:
                pass
        self.files, self.dirs = [], []


def replied(guest, stay=None, food=None, songs=None, pub=None):
    record = {'reply': {'answer': 'yes', 'coming': [True] * len(guest['people']), 'at': 1790000000000}}
    if stay:
        record['stay'] = {'choice': stay, 'at': 1790000000001}
    if food:
        record['food'] = food
    if songs:
        record['songs'] = {'list': songs, 'at': 1790000000002}
    if pub:
        record['pub'] = pub
    return record

# ---------- the font host, asked once a run ----------
class Fonts:
    # A page is not loaded until its fonts have answered, and every flow starts with an empty cache: a run used to ask
    # the font host thousands of times, and one answer that never came stopped a page for 30 seconds and failed the run.
    # Each file is now fetched once (three tries, each with its own time limit) and answered from memory after that.
    # A stylesheet is handed over only once the font files it names are in memory too, so the host can slow the first
    # load of a run and nothing else: no later screen is ever measured while a font is still on its way.
    TRIES = 3
    FILES = re.compile(r'url\((https://fonts\.gstatic\.com/[^)\s]+)\)')

    def __init__(self, fetch, wait=8.0):
        self.fetch, self.wait, self.kept = fetch, wait, {}

    @staticmethod
    def key(url, agent):
        return (url, agent if 'fonts.googleapis.com' in url else '')   # the stylesheet differs by browser, a font file does not

    async def get(self, url, agent):
        "(status, headers, body), or None when the host gave no good answer; a failure is not kept, so the next page asks again."
        key = self.key(url, agent)
        if key not in self.kept:
            self.kept[key] = asyncio.ensure_future(self.ask(url, agent))
        asked = self.kept[key]
        answer = await asyncio.shield(asked)   # shielded: one page going away must not cancel the fetch the others wait for
        if answer is None and self.kept.get(key) is asked:
            del self.kept[key]
        return answer

    async def ask(self, url, agent):
        for _ in range(self.TRIES):
            try:
                answer = await asyncio.wait_for(self.fetch(url, agent, self.wait), self.wait + 1)
                if answer[0] == 200:
                    if self.key(url, agent)[1]:
                        await asyncio.gather(*[self.get(file, agent) for file in self.FILES.findall(answer[2].decode('utf-8', 'replace'))])
                    return answer
            except Exception:
                pass
        return None


def font_fetcher(api):
    "Fetches from the real font host, outside any page, so a page closing cannot interrupt it."
    async def fetch(url, agent, wait):
        answer = await api.get(url, headers={'user-agent': agent}, timeout=wait * 1000)
        headers = {k: v for k, v in answer.headers.items() if k.lower() not in ('content-encoding', 'content-length', 'transfer-encoding')}
        return answer.status, headers, await answer.body()
    return fetch


# ---------- the invented catalogue the Songs card sees (Apple itself is never contacted) ----------
# Ids from 9100000001. Song 3 has a title of about 120 characters, song 4 no preview and song 5 no artwork.
# A search for 'nothing' finds nothing; any other term finds songs 1 to 8.
LONG_TITLE = ('A Very Long Song Title That Keeps On Going Well Past The Point Where Anyone '
              'Would Stop Reading It, Recorded Live One Night')


def apple_song(n):
    sid = 9100000000 + n
    song = {'wrapperType': 'track', 'kind': 'song', 'trackId': sid, 'artistName': 'Test Band %d' % n,
            'trackName': LONG_TITLE if n == 3 else 'Test Song %d' % n, 'collectionName': 'Test Album', 'country': 'GBR',
            'trackViewUrl': 'https://music.apple.com/gb/album/test/%d?i=%d' % (sid, sid), 'trackExplicitness': 'notExplicit'}
    if n != 4:
        song['previewUrl'] = 'https://audio-ssl.itunes.apple.com/itunes-assets/test/%d.m4a' % sid
    if n != 5:
        song['artworkUrl100'] = 'https://is1-ssl.mzstatic.com/image/thumb/test/%d/100x100bb.jpg' % sid
    return song


CATALOGUE = {str(9100000000 + n): apple_song(n) for n in range(1, 61)}
SEARCH_FINDS = [CATALOGUE[str(9100000000 + n)] for n in range(1, 9)]
COVER_PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
OWN_CODE = 'fitcheck-mine-000001'   # a household's board code; others are fitcheck-board-NNNNN and fitcheck-other-NNNNN


def song_entry(n):
    """A song as a household's own list keeps it."""
    s = CATALOGUE[str(9100000000 + n)]
    return {'id': str(s['trackId']), 'title': s['trackName'], 'artist': s['artistName']}


def busy_board(own_code, own):
    """24 other households: the long title wanted by 12, three songs by 6 each (one of them taken down), five by 2 or 3,
    24 by one each; and this household's own entry. 35 songs show."""
    picks = {}
    for c in range(24):
        picks['fitcheck-board-%05d' % c] = [str(9100000000 + n) for n in (3 if c < 12 else 10 + c % 5, 6 + c % 4, 20 + c)]
    picks[own_code] = [s['id'] for s in own]
    return {'picks': picks, 'hidden': {'9100000007': True}}



# ---------- one flow in one fresh browser context ----------
class Flow:
    def __init__(self, browser, device, label, base, shots, results, css='', block_fonts=False):
        self.browser, self.device, self.label, self.base, self.shots, self.results, self.css = browser, device, label, base, shots, results, css
        self.block_fonts = block_fonts
        self.errors, self.seen_errors, self.fails, self.context = [], 0, [], None
        self.apple_down = False   # a flow that refuses Apple on purpose: the browser's own reports of it are expected
        self.fonts, self.waiting = None, {}   # waiting: every request still unanswered, and when it was sent

    async def open(self, options):
        self.context = await self.browser.new_context(**options)
        await self.context.route(REAL_DATABASE, self.refuse_database)
        if hasattr(self.context, 'route_web_socket'):
            await self.context.route_web_socket(REAL_DATABASE, self.refuse_socket)
        await self.context.route(APPLE, self.answer_apple)
        await self.context.route(ART, self.answer_art)
        if self.fonts:
            await self.context.route(FONT_HOSTS, self.answer_font)
        if self.block_fonts:   # added after the kept fonts' route, so it wins
            await self.context.route(FONT_HOSTS, lambda route: route.abort())
        self.page = await self.context.new_page()
        if self.css:
            await self.page.add_init_script("document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = %s; document.head.appendChild(s); });" % json.dumps(self.css))
        self.page.on('console', self.on_console)
        self.page.on('pageerror', lambda e: self.errors.append('pageerror: ' + str(e).splitlines()[0]))
        self.page.on('response', self.on_response)
        self.page.on('request', lambda r: self.waiting.__setitem__(r, time.time()))
        self.page.on('requestfinished', lambda r: self.waiting.pop(r, None))
        self.page.on('requestfailed', lambda r: self.waiting.pop(r, None))
        return self.page

    def still_waiting(self):
        "What a page that did not finish loading was still waiting for: the longest waits first."
        now = time.time()
        longest = sorted(self.waiting.items(), key=lambda item: item[1])[:4]
        return '; still waiting for ' + ', '.join('%s (%d s)' % (r.url, now - sent) for r, sent in longest) if longest else ''

    async def answer_font(self, route):
        request = route.request
        answer = await self.fonts.get(request.url, request.headers.get('user-agent', ''))
        try:
            if answer is None:
                self.fails.append('the font host gave no answer in %d tries: %s' % (Fonts.TRIES, request.url))
                await route.abort()
            else:
                await route.fulfill(status=answer[0], headers=answer[1], body=answer[2])
        except Exception:
            pass   # the page went away while its font was being fetched

    async def refuse_database(self, route):
        self.fails.append('asked the real database: ' + route.request.url)
        await route.abort()

    async def apple_privacy(self, request, what):
        headers = await request.all_headers()
        for name in ('referer', 'cookie'):
            if name in headers:
                self.fails.append('%s was sent a %s: %s' % (what, name, request.url))
        if 'fitcheck-' in request.url:
            self.fails.append('%s was sent the invitation token: %s' % (what, request.url))

    async def answer_apple(self, route):
        """Search and lookup from the invented catalogue; anything else from Apple (a preview) is refused."""
        await self.apple_privacy(route.request, 'Apple')
        parts = urllib.parse.urlsplit(route.request.url)
        query = urllib.parse.parse_qs(parts.query)
        if parts.hostname == 'itunes.apple.com' and parts.path == '/search':
            results = [] if query.get('term') == ['nothing'] else SEARCH_FINDS
        elif parts.hostname == 'itunes.apple.com' and parts.path == '/lookup':
            results = [CATALOGUE[i] for i in (query.get('id') or [''])[0].split(',') if i in CATALOGUE]
        else:
            await route.abort()
            return
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                            body=json.dumps({'resultCount': len(results), 'results': results}))

    async def answer_art(self, route):
        await self.apple_privacy(route.request, 'A cover')
        await route.fulfill(status=200, content_type='image/png', body=COVER_PNG)

    async def refuse_socket(self, socket_route):
        self.fails.append('opened a websocket to the real database: ' + socket_route.url)
        await socket_route.close()

    def on_console(self, message):
        if message.type != 'error':
            return
        where = (message.location or {}).get('url', '')
        if FONT_HOSTS.search(where) or FONT_HOSTS.search(message.text):
            return
        if 'Failed to load resource' in message.text and REAL_DATABASE.search(where):
            return
        if self.apple_down and (APPLE.search(where) or APPLE.search(message.text)):
            return
        self.errors.append('console: ' + message.text.splitlines()[0] + ' ' + where)

    def on_response(self, response):
        if response.status >= 400 and not FONT_HOSTS.search(response.url):
            self.errors.append('http %s %s' % (response.status, response.url))

    def url(self, token=None, now=NOW):
        return '%s?first=1&wtest=1%s&fnow=%d' % (self.base, '&w=' + token if token else '', now)

    def expect(self, condition, message):
        if not condition:
            self.fails.append(message)

    async def stop(self, name, required):
        """Wait until every required element is visible and still, then measure the whole screen."""
        found = await self.page.evaluate(MEASURE_JS, {'required': required, 'strictVertical': self.device['engine'] == 'webkit',
                                                       'overlayOk': OVERLAY_TEXT_OK, 'bleedOk': BLEED_OK, 'driftOk': DRIFT_OK,
                                                       'scrollOk': SCROLL_OK, 'srOk': SR_ONLY_OK, 'mapOk': MAP_OK, 'dayOk': DAY_CLIPS_OK})
        await self.record(name, found)

    async def verdict(self, name, problems):
        """A stop judged by the flow's own geometry checks (a screen that scrolls on purpose), not by the shared measure."""
        await self.record(name, {'doc': 0, 'card': 0, 'cut': problems, 'missing': []})

    async def record(self, name, found):
        new_errors = self.errors[self.seen_errors:]
        self.seen_errors = len(self.errors)
        if self.shots:
            file = re.sub(r'[^A-Za-z0-9]+', '-', '%s %s %s' % (self.device['name'], self.label, name)).strip('-') + '.png'
            await self.page.screenshot(path=os.path.join(self.shots, file))
        self.results.append({'device': self.device['name'], 'flow': self.label, 'stop': name, 'doc': found['doc'], 'card': found['card'],
                             'cut': found['cut'], 'missing': found['missing'], 'errors': new_errors})

    async def close(self):
        if self.context:
            await self.context.close()


async def watch_minute(p):
    await p.wait_for_selector('#first .fm-seal', state='visible')
    await p.wait_for_timeout(2600)
    await p.click('#first .fm-seal')
    await p.wait_for_timeout(1400)
    await p.click('#first .fm-skip')


async def see_ask(p):
    await p.wait_for_selector('#first .fr-ask', state='visible')
    await p.wait_for_timeout(900)


async def see_home(p, wait=1600):
    await p.wait_for_selector('#first .fh-trip', state='visible', timeout=8000)
    await p.wait_for_timeout(wait)


async def open_dock(f, nth):
    p = f.page
    await p.click('#first .fh-dk >> nth=%d' % nth)
    await p.wait_for_selector('#first .fc-card', state='visible')
    await p.wait_for_timeout(300)
    f.expect(await p.locator('#first .fc').count() == 1, 'not exactly one card')


async def close_card(f):
    await f.page.keyboard.press('Escape')
    await f.page.wait_for_timeout(250)
    f.expect(await f.page.locator('#first .fc').count() == 0, 'Escape did not close the card')


async def pick_stay(f, nth):
    await f.page.click('#first .fc-opt-head >> nth=%d' % nth)
    await f.page.wait_for_timeout(300)


async def with_seen_home(f, guest, record, now=NOW):
    f.fixtures.household(guest['token'], record)
    await f.page.add_init_script("localStorage.setItem('sj-first-seen', '1')")
    await f.page.goto(f.url(guest['token'], now))
    await see_home(f.page)


def cover_required(guest):
    return COVER_NAMED if guest else COVER_NONAME


# ---------- the flows ----------
async def flow_first_visit(f, guest):
    """Cover, skip, ask, (who is coming), yes, home."""
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token']))
    await f.stop('cover', cover_required(guest))
    await watch_minute(p)
    await see_ask(p)
    await f.stop('ask', ASK)
    if len(guest['people']) > 1:
        await p.click('#first .fr-some')
        await p.wait_for_selector('#first .fr-person', state='visible')
        await f.stop('who-is-coming', WHO)
        await p.click('#first .fr-person >> nth=1')
    else:
        await p.click('#first .fr-gold')
    await p.wait_for_selector('#first .fr-yes', state='visible')
    await p.wait_for_timeout(900)
    f.expect(await p.evaluate(INK_JS) > 0, 'no fireworks after yes')
    await f.stop('yes', YES)
    await see_home(p)
    await p.wait_for_selector('#first .fc-card', state='visible')
    await f.stop('food-offer', CARD_REPLY)
    await close_card(f)
    await f.stop('home', HOME)


async def flow_full_minute(f, guest):
    """A full watch of the minute: every screen it plays, with Skip showing, then the ask."""
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token']))
    await p.wait_for_selector('#first .fm-seal', state='visible')
    await f.stop('cover-settled', COVER_NAMED)
    await p.click('#first .fm-seal')
    await f.stop('minute-title-and-dates', MINUTE_TITLE)
    await f.stop('minute-estate', MINUTE_ESTATE)
    await f.stop('minute-weekend', MINUTE_WEEKEND)
    await p.wait_for_selector('#first .fr-ask', state='visible', timeout=8000)
    await f.stop('ask-after-full-watch', ASK)


async def flow_cards(f, guest):
    """Home, then each of the six cards, and each Stay option."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await f.stop('home-replied', HOME)
    await open_dock(f, 0)
    await f.stop('card-reply', CARD_REPLY)
    await close_card(f)
    await open_dock(f, 1)
    for nth, name in ((0, 'stay-villa'), (1, 'stay-own')):
        await pick_stay(f, nth)
        await f.stop('card-' + name, CARD_STAY)
    await pick_stay(f, 0)
    await p.click('#first .fc-go')
    await p.wait_for_selector('#first .fc', state='detached')
    await p.wait_for_timeout(500)
    await f.stop('home-after-stay', HOME)
    for nth, name, required in ((2, 'travel', CARD_TRAVEL + ['.tc-chip']), (3, 'weekend', CARD_WEEKEND), (4, 'songs', CARD_SONGS + ['.sg-search', '.sg-empty'])):
        await open_dock(f, nth)
        if nth == 2:
            await map_still(f.page)
        await f.stop('card-' + name, required)
        await close_card(f)
    await p.click('#first .fh-link >> text=Questions')
    await p.wait_for_selector('#first .fc-questions', state='visible')
    await p.wait_for_timeout(300)
    await f.stop('card-questions', CARD_QUESTIONS)
    for i in range(await p.locator('#first .fc-q-head').count()):
        await p.click('#first .fc-q-head >> nth=%d' % i)
        await p.wait_for_timeout(700)
        await f.stop('card-questions-%d' % (i + 1), CARD_QUESTIONS)
    await close_card(f)


async def flow_cant_come(f, guest):
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token']))
    await watch_minute(p)
    await see_ask(p)
    await p.click('#first .fr-row .fr-ghost >> nth=-1')
    await p.wait_for_selector('#first .fr-center', state='visible')
    f.expect(await p.evaluate(INK_JS) == 0, 'fireworks after a no')
    await f.stop('cant-come', ANSWERED)
    await p.click('#first .fr-center .fr-link')
    await see_ask(p)
    await f.stop('change-answer', ASK)


async def flow_closed(f, guest):
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token'], AFTER_CLOSE))
    await watch_minute(p)
    await p.wait_for_selector('#first .fr-center', state='visible')
    await f.stop('closed', CLOSED_SCREEN)
    await p.goto(f.url(None, AFTER_CLOSE))
    await p.wait_for_selector('#first .fr-center', state='visible')
    await f.stop('closed-return', CLOSED_SCREEN)


async def flow_closed_replied(f, guest):
    p = f.page
    f.fixtures.household(guest['token'], replied(guest, 'villa'))
    await p.goto(f.url(guest['token'], AFTER_CLOSE))
    await watch_minute(p)
    await p.wait_for_selector('#first .fr-center', state='visible')
    await f.stop('closed-already-replied', CLOSED_SCREEN)
    await see_home(p)
    await open_dock(f, 0)
    await f.stop('closed-card-reply', CARD_REPLY_CLOSED)
    await close_card(f)
    await open_dock(f, 1)
    await f.stop('closed-card-stay-fixed', CARD_STAY_FIXED)


async def flow_second_visit(f, guest):
    p = f.page
    f.fixtures.household(guest['token'], replied(guest))
    await p.goto(f.url(guest['token']))
    await watch_minute(p)
    await p.wait_for_selector('#first .fr-center', state='visible')
    await f.stop('already-replied', ANSWERED)
    await see_home(p)
    await p.goto(f.url(None))
    await see_home(p)
    f.expect(not await p.is_visible('#first .fm-cover'), 'the minute replayed on a second visit')
    await f.stop('second-visit-home', HOME)
    f.fixtures.household(guest['token'], None)
    await p.evaluate("() => { sessionStorage.clear(); localStorage.setItem('sj-invite-kept', %s); }" % json.dumps(guest['token']))
    await p.goto(f.url(None))
    await see_ask(p)
    f.expect(await p.is_visible('#first .fr-watch'), 'no watch-again link on a second visit')
    await f.stop('second-visit-ask', ASK + ['.fr-watch'])


async def flow_no_link(f, guest):
    p = f.page
    await p.goto(f.url(None))
    await f.stop('cover', COVER_NONAME)
    await watch_minute(p)
    await p.wait_for_selector('#first .fr-nolink', state='visible')
    await f.stop('no-link', NO_LINK)
    await p.goto(f.url(None))
    await p.wait_for_selector('#first .fr-nolink', state='visible')
    await f.stop('no-link-return', NO_LINK)


async def flow_wedding_day(f, guest):
    p = f.page
    await with_seen_home(f, guest, replied(guest, 'villa'), WEDDING_DAY)
    f.expect(await p.is_visible('#first .fh-today'), 'no "today" line on the wedding day')
    await f.stop('wedding-day', HOME_WEDDING)
    await p.goto(f.url(guest['token'], DAY_AFTER))
    await see_home(p)
    await f.stop('day-after', HOME_AFTER_DAY)


async def open_envelope(f, nth):
    p = f.page
    await p.click('#first .fh-env >> nth=%d' % nth)
    await p.wait_for_selector('#first .fc-envelope', state='visible')
    await p.wait_for_timeout(500)
    f.expect(await p.locator('#first .fc').count() == 1, 'not exactly one envelope panel')


async def envelope_closed(f, nth, how):
    p = f.page
    await p.wait_for_timeout(300)
    f.expect(await p.locator('#first .fc').count() == 0, how + ' did not close the envelope panel')
    back = "n => document.activeElement === document.querySelectorAll('#first .fh-env')[n]"
    f.expect(await p.evaluate(back, nth), 'focus did not go back to the envelope after ' + how)


async def flow_sealed_envelope(f, guest):
    """Each sealed envelope opens its info panel; Escape, a tap outside and the close control shut it, focus goes back."""
    p = f.page
    await with_seen_home(f, guest, replied(guest, 'villa'))
    await open_envelope(f, 0)
    await f.stop('envelope-estate', CARD_ENVELOPE + ['.fe-what', '.fe-remind'])
    await p.keyboard.press('Escape')
    await envelope_closed(f, 0, 'Escape')
    await open_envelope(f, 1)
    await f.stop('envelope-room', CARD_ENVELOPE + ['.fe-what', '.fe-remind'])
    await p.mouse.click(8, 8)
    await envelope_closed(f, 1, 'a tap outside')
    await open_envelope(f, 5)
    await f.stop('envelope-photos', CARD_ENVELOPE + ['.fe-what'])
    f.expect(await p.locator('#first .fe-remind').count() == 0, 'the photos panel offered Remind me with no date')
    await p.click('#first .fc-close')
    await envelope_closed(f, 5, 'the close control')
    await p.goto(f.url(guest['token'], ESTATE_DUE))
    await see_home(p)
    await open_envelope(f, 0)
    f.expect(await p.locator('#first .fe-remind').count() == 0, 'an envelope past its date offered Remind me')
    f.expect((await p.text_content('#first .fe-when')).strip() == 'Still in the post', 'an envelope past its date did not say Still in the post')
    f.expect(await p.locator('#first .fh').count() == 1, 'left home on a sealed tap')
    await f.stop('envelope-after-date', CARD_ENVELOPE)


async def flow_my_room(f, guest):
    """From its day a household with rooms finds the room envelope open: the card names each room, the plan opens at it."""
    p = f.page
    record = replied(guest, 'villa')
    record['rooms'] = {'list': [{'villa': 'santarsa', 'unit': '5', 'room': '5B'}, {'villa': 'vallorsaia', 'unit': '12', 'room': '12A'}],
                       'at': 1790000000003}
    await with_seen_home(f, guest, record, ROOM_OPEN)
    f.expect('fh-ready' in (await p.get_attribute('#first .fh-env >> nth=1', 'class')), 'the room envelope is not open on its day')
    f.expect(await p.locator('#first .fh-env.fh-ready').count() == 1, 'an envelope with nothing inside opened')
    f.expect((await p.text_content('#first .fh-env >> nth=1 >> .fh-env-d')).strip() == 'Open', 'the open envelope does not say Open')
    await f.stop('home-room-open', HOME_ROOM_OPEN)
    await p.click('#first .fh-env >> nth=1')
    await p.wait_for_selector('#first .fc-myroom .fc-mr-go', state='visible')
    await p.wait_for_timeout(900)
    f.expect(await p.locator('#first .fc').count() == 1, 'not exactly one card for the open envelope')
    f.expect(await p.locator('#first .fc-mr').count() == 2, 'the card does not show both rooms')
    await f.stop('card-my-room', CARD_MYROOM)
    await p.click('#first .fc-mr-go >> nth=0')
    await p.wait_for_selector('#first .fc-rooms .pl-paper', state='visible')
    await p.wait_for_function("() => { const i = document.querySelector('#first .pl-photo img'); return i && i.complete && i.naturalWidth > 0; }")
    await p.wait_for_timeout(800)
    f.expect(await p.locator('#first .pl-room.is-mine').count() == 1, 'the plan does not light exactly the one room in this apartment')
    f.expect(await p.locator('#first .pl-room.is-mine.is-picked').count() == 1, 'the plan did not open at the room')
    await f.stop('my-room-plan', MYROOM_PLAN)
    await p.click('#first .pl-back')
    await p.wait_for_timeout(400)
    f.expect(await p.locator('#first .fc-rooms').count() == 0, 'the back control did not leave the plan')
    f.expect(await p.locator('#first .fc').count() == 1, 'leaving the plan closed the card')
    back = "() => document.activeElement === document.querySelector('#first .fc-mr-go')"
    f.expect(await p.evaluate(back), 'focus did not return to the plan button')
    await p.click('#first .fc-mr-go >> nth=1')
    await p.wait_for_selector('#first .fc-rooms .pl-paper', state='visible')
    await p.wait_for_timeout(800)
    f.expect(await p.locator('#first .pl-room.is-mine.is-picked').count() == 1, 'the second room did not open at its own plan')
    await p.keyboard.press('Escape')
    await p.wait_for_timeout(400)
    f.expect(await p.locator('#first .fc-rooms').count() == 0, 'Escape did not step back from the plan')
    await f.stop('card-my-room-after-plan', CARD_MYROOM)
    await close_card(f)
    await envelope_closed(f, 1, 'Escape')
    # The day before, the same household's envelope is sealed and opens only its info panel.
    await p.goto(f.url(guest['token'], ROOM_OPEN - 86400000))
    await see_home(p)
    f.expect(await p.locator('#first .fh-env.fh-ready').count() == 0, 'a saved room showed before its day')
    await open_envelope(f, 1)
    await f.stop('envelope-room-day-before', CARD_ENVELOPE + ['.fe-what', '.fe-remind'])
    await close_card(f)


SLOW_FALSE = "() => { window.__writes = 0; sjFirst.store.%s = () => { window.__writes++; return new Promise(r => setTimeout(() => r(%s), 2500)); }; }"


async def flow_reply_save(f, guest):
    """A failed reply save tells the guest and keeps the choice; a double tap sends one write; retry works."""
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token']))
    await watch_minute(p)
    await see_ask(p)
    await p.evaluate("() => { window.__real = sjFirst.store.saveReply; }")
    await p.evaluate(SLOW_FALSE % ('saveReply', 'false'))
    await p.click('#first .fr-gold')
    await p.evaluate("() => { document.querySelector('#first .fr-gold').click(); document.querySelector('#first .fr-gold').click(); }")
    await p.wait_for_timeout(150)
    f.expect(await p.is_visible('#first .fr-saving'), 'no saving line while the reply saves')
    await f.stop('reply-saving', SAVING)
    await p.wait_for_selector('#first .fr-err', state='visible')
    await p.wait_for_timeout(700)
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap sent more than one reply write')
    f.expect(not await p.is_visible('#first .fr-yes'), 'moved on to yes after a failed save')
    f.expect(await p.evaluate(INK_JS) <= 0, 'fireworks after a failed save')
    f.expect(await p.evaluate("() => sjFirst.store.load(%s)" % json.dumps(guest['token'])) is None, 'a reply was recorded after a failed save')
    await f.stop('reply-save-failed', SAVE_FAILED)
    await p.evaluate("() => { sjFirst.store.saveReply = window.__real; }")
    await p.click('#first .fr-panel .fr-link >> text=' + TRY_AGAIN)
    await p.wait_for_selector('#first .fr-yes', state='visible')
    record = await p.evaluate("() => sjFirst.store.load(%s)" % json.dumps(guest['token']))
    f.expect(bool(record) and record['reply']['answer'] == 'yes', 'retry did not save the reply: %s' % record)
    await f.stop('reply-save-retried', YES)


async def flow_stay_rooms(f, guest):
    """The rooms open over the Stay card: both villas' lists, a two-floor apartment, a room on each floor, and back."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 1)
    await f.stop('card-stay-rooms-link', CARD_STAY + ['.fc-rooms-go'])
    await p.click('#first .fc-rooms-go')
    await p.wait_for_selector('#first .fc-rooms .pl-tile', state='visible')
    await p.wait_for_timeout(600)
    f.expect(await p.locator('#first .pl-tile').count() == 7, 'Villa Vallorsaia does not list seven plans')
    await f.stop('rooms-list', ROOMS_LIST)
    await p.click('#first .pl-tabs .pl-tab >> nth=1')
    await p.wait_for_timeout(300)
    f.expect(await p.locator('#first .pl-tile').count() == 7, 'Villa Santarsa does not list seven plans')
    await f.stop('rooms-list-second-villa', ROOMS_LIST)
    await p.click('#first .pl-tabs .pl-tab >> nth=0')
    await p.wait_for_timeout(200)
    await p.click('#first .pl-tile >> nth=3')
    await p.wait_for_selector('#first .pl-paper', state='visible')
    await p.wait_for_timeout(400)
    f.expect(await p.locator('#first .pl-floors .pl-tab').count() == 2, 'the fourth apartment does not have two floors')
    await f.stop('rooms-apartment', ROOMS_UNIT + ['.pl-hint'])
    await p.click('#first .pl-room >> nth=0')
    await p.wait_for_timeout(800)
    await f.stop('rooms-room', ROOMS_UNIT + ['.pl-step', '.pl-room-t', '.pl-has'])
    await p.click('#first .pl-prev')
    await p.wait_for_timeout(800)
    f.expect(await p.get_attribute('#first .pl-floors .pl-tab >> nth=1', 'aria-pressed') == 'true', 'stepping back from the first room did not reach the other floor')
    await p.wait_for_function("() => { const i = document.querySelector('#first .pl-photo img'); return i && i.complete && i.naturalWidth > 0; }")
    await f.stop('rooms-room-upstairs', ROOMS_UNIT + ['.pl-step', '.pl-room-t', '.pl-has', '.pl-photo img', '.pl-credit'])
    await p.keyboard.press('Escape')
    await p.wait_for_timeout(400)
    f.expect(await p.locator('#first .fc-rooms').count() == 0, 'Escape did not step back from the rooms')
    f.expect(await p.locator('#first .fc').count() == 1, 'Escape closed the Stay card with the rooms')
    f.expect(await p.evaluate("() => document.activeElement && document.activeElement.className") == 'fc-rooms-go', 'focus did not return to the rooms button')
    await f.stop('card-stay-after-rooms', CARD_STAY + ['.fc-rooms-go'])
    await close_card(f)


async def flow_stay_save(f, guest):
    """A failed stay save tells the guest and changes nothing; a double tap sends one write; retry works."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 1)
    await p.evaluate("() => { window.__real = sjFirst.store.saveStay; }")
    await p.evaluate(SLOW_FALSE % ('saveStay', 'false'))
    await p.click('#first .fc-go')
    await p.evaluate("() => { document.querySelector('#first .fc-go').click(); document.querySelector('#first .fc-go').click(); }")
    await p.wait_for_timeout(150)
    f.expect(await p.is_visible('#first .fc-saving'), 'no saving line while the stay saves')
    await f.stop('stay-saving', CARD + ['.fc-opt-head', '.fc-saving'])
    await p.wait_for_selector('#first .fc-note[role=alert]', state='visible')
    await p.wait_for_timeout(500)
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap sent more than one stay write')
    f.expect(await p.evaluate(OPT_JS) != [], 'the pick was lost after a failed save')
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[1][0] == 'fh-glow', 'the Stay dock item changed after a failed save: %s' % dock[1])
    await f.stop('stay-save-failed', CARD_STAY + ['.fc-note[role=alert]'])
    await p.evaluate("() => { sjFirst.store.saveStay = window.__real; }")
    await p.click('#first .fc-go')
    await p.wait_for_selector('#first .fc', state='detached')
    await p.wait_for_timeout(400)
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[1][0] == 'fh-done', 'retry did not mark Stay done: %s' % dock[1])
    await f.stop('stay-save-retried', HOME)


async def tap_step(f, shows):
    await f.page.click('#first .fh-step')
    await f.page.wait_for_selector('#first .fc-card', state='visible')
    await f.page.wait_for_selector('#first ' + shows, state='visible')
    await f.page.wait_for_timeout(300)
    f.expect(await f.page.locator('#first .fc').count() == 1, 'not exactly one card')


async def flow_next_step(f, guest):
    """The home screen's next step: where to stay, then food needs, then a song, then nothing. Each opens its card."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    f.expect(await p.evaluate(STEP_JS) == STEP['stay'], 'the step after a yes is not where to stay: %s' % await p.evaluate(STEP_JS))
    await f.stop('home-step-stay', HOME + ['.fh-step', '.fh-step-k', '.fh-step-t'])
    await tap_step(f, '.fc-opt-head')
    await pick_stay(f, 0)
    await p.click('#first .fc-go')
    await p.wait_for_selector('#first .fc', state='detached')
    await p.wait_for_timeout(500)
    f.expect(await p.evaluate(FOCUS_DOCK_JS) == 1, 'focus did not go back to the Stay dock button after the step\'s card closed')
    f.expect(await p.evaluate(STEP_JS) == STEP['food'], 'the step after choosing a stay is not food needs: %s' % await p.evaluate(STEP_JS))
    await f.stop('home-step-food', HOME + ['.fh-step', '.fh-step-k', '.fh-step-t'])
    await tap_step(f, '.fc-food-go')
    await close_card(f)
    f.expect(await p.evaluate(FOCUS_DOCK_JS) == 0, 'focus did not go back to the Reply dock button after the step\'s card closed')
    fed = food_given(guest, [(i, ['none'], None) for i in range(len(guest['people']))])
    await with_seen_home(f, guest, replied(guest, stay='villa', food=fed))
    f.expect(await p.evaluate(STEP_JS) == STEP['songs'], 'the step with food needs given is not a song: %s' % await p.evaluate(STEP_JS))
    await f.stop('home-step-songs', HOME + ['.fh-step', '.fh-step-k', '.fh-step-t'])
    await tap_step(f, '.sg-search')
    await close_card(f)
    await with_seen_home(f, guest, replied(guest, stay='villa', food=fed, songs=[song_entry(4)]))
    f.expect(await p.evaluate(STEP_JS) is None, 'a step still shows with nothing left to do: %s' % await p.evaluate(STEP_JS))
    await f.stop('home-step-none', HOME)


async def flow_busy_guard(f, guest):
    """On a save that works, a double tap still sends exactly one write (reply, then stay)."""
    p = f.page
    f.fixtures.household(guest['token'], None)
    await p.goto(f.url(guest['token']))
    await watch_minute(p)
    await see_ask(p)
    await p.evaluate(SLOW_FALSE % ('saveReply', 'true'))
    await p.evaluate("() => { const b = document.querySelector('#first .fr-gold'); b.click(); b.click(); }")
    await p.wait_for_selector('#first .fr-yes', state='visible')
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap on yes sent %s reply writes' % await p.evaluate('() => window.__writes'))
    await see_home(p)
    await p.wait_for_selector('#first .fc-card', state='visible')
    await close_card(f)
    await open_dock(f, 1)
    await p.evaluate(SLOW_FALSE % ('saveStay', 'true'))
    await p.evaluate("() => { const b = document.querySelector('#first .fc-go'); b.click(); b.click(); }")
    await p.wait_for_selector('#first .fc', state='detached')
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap on confirm sent %s stay writes' % await p.evaluate('() => window.__writes'))
    await f.stop('busy-guard-done', HOME)


# ---------- the Getting there card ----------
async def map_still(p, arrived=False):
    """Wait until the map has finished drawing; after a chosen route, also for the villa's two pulses."""
    await p.wait_for_selector('#first .tm-svg.tm-still', state='attached', timeout=12000)
    await p.wait_for_timeout(2700 if arrived else 300)


async def tk(f, key, wait=300):
    """Tap the tray control that carries this key (the list scrolls it into view first)."""
    await f.page.click('#first .tc-tray [data-k="%s"]' % key)
    await f.page.wait_for_timeout(wait)


async def box(f, nth):
    """Tap one of the ticket's four boxes: 0 From, 1 To, 2 Last stretch, 3 Days."""
    await f.page.click('#first .tc-f >> nth=%d' % nth)
    await f.page.wait_for_timeout(300)


async def open_travel(f, guest):
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 2)
    await map_still(f.page)


async def flow_travel(f, guest):
    """Empty, London plus Manchester compared, a chosen route, last stretch, days, stamp, a second ticket, reopen."""
    p = f.page
    await open_travel(f, guest)
    await f.stop('travel-empty', CARD_TRAVEL + ['.tc-chip'])
    reach = await p.evaluate("() => { const o = document.querySelector('#first .tc-opts'), k = o.querySelector('[data-k=\"k-TRAIN\"]'); return (k.getBoundingClientRect().bottom - o.getBoundingClientRect().top) / o.clientHeight; }")
    f.expect(reach <= 2.6, 'the other ways of setting off are %.1f tray-lists down' % reach)
    await tk(f, 'g-london')
    await tk(f, 'a-MAN')
    await map_still(p)
    f.expect(await p.inner_text('#first .tc-cta') == 'Compare 22 routes', 'London plus Manchester is not 22 routes: %s' % await p.inner_text('#first .tc-cta'))
    await f.stop('travel-comparing', CARD_TRAVEL[:-2] + ['.tm-svg.tm-still', '.tc-chip', '.tc-cta'])
    await tk(f, 'compare')
    f.expect(await p.locator('#first .tc-row').count() == 22, 'the route list does not have 22 rows')
    await f.stop('travel-routes', CARD_TRAVEL + ['.tc-row'])
    await tk(f, 's-airport')
    await f.stop('travel-routes-by-airport', CARD_TRAVEL + ['.tc-row'])
    await tk(f, 'r-MANPSA')
    await map_still(p, arrived=True)
    await f.stop('travel-last-stretch', CARD_TRAVEL + ['.tc-chip', '.tc-fact', '.tc-view'])
    await p.click('#first .tc-view')
    await map_still(p, arrived=True)
    await f.stop('travel-whole-trip', CARD_TRAVEL + ['.tc-chip', '.tc-view'])
    await tk(f, 'last-hire')
    await f.stop('travel-days', CARD_TRAVEL + ['.tc-chip'])
    await tk(f, 'arr-fri')
    await tk(f, 'lea-mon')
    await f.stop('travel-ready', CARD_TRAVEL + ['.tc-cta', '.tc-live'])
    await tk(f, 'stamp', 1200)
    f.expect(await p.is_visible('#first .tc-ticket.tc-stamped'), 'the ticket is not shown as stamped')
    await f.stop('travel-stamped', CARD_TRAVEL + ['.tc-ticket.tc-stamped', '.tc-ghost'])
    if len(guest['people']) > 1:
        await tk(f, 'another')
        await tk(f, 'p-1')
        await f.stop('travel-who', CARD_TRAVEL + ['.tc-chip', '.tc-cta', '.tc-back'])
        await tk(f, 'who-next')
        await tk(f, 'k-ROAD')
        await map_still(p, arrived=True)
        await tk(f, 'arr-thu')
        await tk(f, 'lea-sun')
        await f.stop('travel-second-ready', CARD_TRAVEL + ['.tc-cta', '.tc-back'])
        await tk(f, 'stamp', 1200)
        f.expect(await p.locator('#first .tc-tray [data-k^="t-"]').count() == 2, 'two tickets are not both offered')
        await f.stop('travel-two-tickets', CARD_TRAVEL + ['.tc-ticket.tc-stamped', '.tc-chip', '.tc-ghost'])
    # Starting a change takes the stamp off the ticket; Back must bring the stamped ticket straight back.
    await box(f, 2)
    f.expect(not await p.is_visible('#first .tc-ticket.tc-stamped'), 'the stamp stayed on while changing the ticket')
    await f.stop('travel-changing', CARD_TRAVEL + ['.tc-chip', '.tc-back'])
    await tk(f, 'back')
    f.expect(await p.is_visible('#first .tc-ticket.tc-stamped'), 'Back did not return to the stamped ticket')
    await close_card(f)
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[2][0] == 'fh-done', 'Travel is not ticked after a stamp: %s' % dock[2])
    await f.stop('home-after-travel', HOME)
    await open_dock(f, 2)
    await map_still(p, arrived=True)
    f.expect(await p.is_visible('#first .tc-ticket.tc-stamped'), 'the stamped ticket did not show again on this phone')
    await f.stop('travel-reopened', CARD_TRAVEL + ['.tc-ticket.tc-stamped', '.tc-ghost'])


async def flow_travel_ways(f, guest):
    """Every other way of setting off, a change, landing somewhere else, and the longest names the data holds."""
    p = f.page
    await open_travel(f, guest)
    await tk(f, 'k-ABROAD')
    await map_still(p)
    await f.stop('travel-abroad', CARD_TRAVEL + ['.tc-row'])
    await tk(f, 'l-FCO')
    await map_still(p, arrived=True)
    await f.stop('travel-abroad-landed', CARD_TRAVEL + ['.tc-chip', '.tc-fact'])
    await box(f, 0)
    await tk(f, 'k-ITALY')
    await map_still(p)
    await f.stop('travel-italy', CARD_TRAVEL + ['.tc-row'])
    await tk(f, 'none')
    await map_still(p)
    await f.stop('travel-italy-not-flying', CARD_TRAVEL + ['.tc-chip'])
    await box(f, 0)
    await tk(f, 'k-ROAD')
    await map_still(p, arrived=True)
    await f.stop('travel-road', CARD_TRAVEL + ['.tc-chip'])
    await box(f, 0)
    await tk(f, 'k-TRAIN')
    await map_still(p, arrived=True)
    await f.stop('travel-train', CARD_TRAVEL + ['.tc-chip'])
    await box(f, 0)
    await tk(f, 'a-EDI')
    await tk(f, 'a-GLA')
    await tk(f, 'compare')
    await tk(f, 'change')
    await map_still(p)
    await f.stop('travel-change', CARD_TRAVEL + ['.tc-row', '.tc-chip', '.tc-back'])
    await tk(f, 'lv-GLA')
    await tk(f, 'c-PEG')
    await map_still(p, arrived=True)
    await f.stop('travel-change-chosen', CARD_TRAVEL + ['.tc-chip', '.tc-fact'])
    await box(f, 1)
    await tk(f, 'other')
    await p.fill('#first .tc-input', 'Ancona')
    await p.wait_for_timeout(200)
    await f.stop('travel-somewhere-else', CARD_TRAVEL + ['.tc-input', '.tc-cta', '.tc-back'])
    await tk(f, 'other-done')
    await map_still(p)
    f.expect(await p.locator('#first .tc-live').count() == 0, 'a live-prices link was offered for an airport the card does not know')
    await f.stop('travel-somewhere-else-set', CARD_TRAVEL + ['.tc-chip'])
    await box(f, 0)
    await tk(f, 'a-BFS')
    await tk(f, 'compare')
    await tk(f, 'r-BFSFCO')
    await map_still(p, arrived=True)
    await tk(f, 'last-public')
    await tk(f, 'arr-early')
    await tk(f, 'lea-later')
    await f.stop('travel-longest-names', CARD_TRAVEL + ['.tc-cta', '.tc-live'])


async def flow_travel_no_map(f, guest):
    """The map's own script never arrived: the card says so and offers another try, and never sits on its wait line."""
    p = f.page
    await p.route('**/js/first/travel-map.js', lambda route: route.fulfill(status=200, content_type='text/javascript', body='/* not delivered */'))
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 2)
    await p.wait_for_selector('#first .tc-note[role=alert]', state='visible', timeout=6000)
    await p.wait_for_timeout(400)
    await f.stop('travel-map-missing', CARD + ['.tc-ticket', '.tc-f', '.tc-note[role=alert]', '.tc-cta'])
    await close_card(f)


# The data file answered with something that is not the data: the card must say so and offer another try.
NOT_THE_DATA = '{"airports": []}'


async def flow_travel_failures(f, guest):
    """The data refused, then a refused stamp: nothing is shown as stamped, the plan is kept, and a retry works."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await p.route('**/data/getting-there.json', lambda route: route.fulfill(status=200, content_type='application/json', body=NOT_THE_DATA))
    await open_dock(f, 2)
    await p.wait_for_selector('#first .tc-note[role=alert]', state='visible')
    await p.wait_for_timeout(400)
    await f.stop('travel-data-refused', CARD + ['.tc-ticket', '.tc-f', '.tc-note[role=alert]', '.tc-cta'])
    await p.unroute('**/data/getting-there.json')
    await p.click('#first .tc-cta >> text=' + TRY_AGAIN)
    await map_still(p)
    await f.stop('travel-data-retried', CARD_TRAVEL + ['.tc-chip'])
    await tk(f, 'k-ROAD')
    await map_still(p, arrived=True)
    await tk(f, 'arr-fri')
    await tk(f, 'lea-mon')
    await p.evaluate("() => { window.__real = sjFirst.store.saveTicket; }")
    await p.evaluate(SLOW_FALSE % ('saveTicket', 'false'))
    await tk(f, 'stamp', 0)
    await p.evaluate("() => { const b = document.querySelector('#first .tc-tray [data-k=\"stamp\"]'); b.click(); b.click(); }")
    await p.wait_for_timeout(150)
    f.expect(await p.is_visible('#first .tc-note[role=status]'), 'no stamping line while the ticket saves')
    await f.stop('travel-stamping', CARD + ['.tc-ticket', '.tc-f', '.tc-h', '.tc-note[role=status]'])
    await p.wait_for_selector('#first .tc-note[role=alert]', state='visible')
    await p.wait_for_timeout(500)
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap sent more than one ticket write')
    f.expect(not await p.is_visible('#first .tc-ticket.tc-stamped'), 'the ticket shows as stamped after a refused save')
    f.expect(await p.inner_text('#first .tc-f >> nth=3') != '', 'the plan was lost after a refused save')
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[2][0] != 'fh-done', 'Travel was ticked after a refused save: %s' % dock[2])
    await f.stop('travel-stamp-refused', CARD_TRAVEL + ['.tc-note[role=alert]', '.tc-cta'])
    await p.evaluate("() => { sjFirst.store.saveTicket = window.__real; }")
    await tk(f, 'stamp', 1200)
    f.expect(await p.is_visible('#first .tc-ticket.tc-stamped'), 'the retry did not stamp the ticket')
    await f.stop('travel-stamp-retried', CARD_TRAVEL + ['.tc-ticket.tc-stamped', '.tc-ghost'])


# ---------- the Weekend card ----------
FULLEST_DAY = r"""() => { const d = sjFirst.words.weekend.days[1], filler = (n, tail) => ('Sample words for the longest day of the weekend ' + tail).slice(0, n).trim();
  d.parts = [0, 1, 2].map(i => ({ when: filler(30, 'one'), what: filler(30, 'two') }));
  d.intro = filler(60, 'and a little more of it, so it wraps');
  d.wear = filler(80, 'and a little more of it, so that it wraps onto a second line');
  d.bring = [filler(30, 'one'), filler(30, 'two')];
  d.food = filler(60, 'and a little more of it, so it wraps');
  d.where = filler(40, 'and a little more of it'); }"""
# Longer than anything the words should hold: the day page must then scroll from its top, never cut its first lines off.
OVERFULL_DAY = r"""() => { const d = sjFirst.words.weekend.days[1], filler = n => ('Sample words for a day longer than any the card is meant to hold, ' +
  'so that it has to scroll inside itself and still show its first line and its last one ').repeat(3).slice(0, n).trim();
  d.parts = [0, 1, 2].map(() => ({ when: filler(60), what: filler(120) }));
  d.intro = filler(220); d.wear = filler(260); d.bring = [filler(60), filler(60)]; d.food = filler(220); d.where = filler(160); }"""
# The day in view: its first line's top against the page's top padding edge, and how far it can scroll.
TOP_SAFE_JS = r"""() => { const pg = document.querySelector('#first .wk-live'), top = pg.firstElementChild, end = pg.lastElementChild;
  const r = pg.getBoundingClientRect(), s = getComputedStyle(pg);
  return { first: top.getBoundingClientRect().top, edge: r.top + parseFloat(s.paddingTop), over: pg.scrollHeight - pg.clientHeight,
    last: end.getBoundingClientRect().bottom, bottom: r.bottom,
    marks: (document.querySelector('#first .wk-marks') || { getBoundingClientRect: () => ({ top: r.bottom }) }).getBoundingClientRect().top }; }"""
# Focus is still on the open day (its heading, a mark), never on <body> or on a page that went inert.
FOCUS_ON_DAY_JS = "() => { const a = document.activeElement, day = document.querySelector('#first .wk-day'); return !!(day && a && day.contains(a) && !a.closest('[inert]')); }"
CLOSE_LABEL_JS = "() => document.querySelector('#first .fc-close').getAttribute('aria-label')"
# Each element is painted, not just present: with every layer made hit-testable for a moment, the topmost thing at
# its centre is the element itself or inside it (a picture or gradient drawn over it would be hit instead).
PAINTED_JS = r"""(sels) => { const s = document.createElement('style'); s.textContent = '#first, #first * { pointer-events: auto !important; }';
  document.head.appendChild(s);
  try { return sels.map(sel => { const e = document.querySelector('#first ' + sel); if (!e) return sel + ' not found';
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && e.contains(hit) ? '' : sel + ' is not painted: ' + (hit ? hit.tagName.toLowerCase() + '.' + String(hit.className).split(' ')[0] : 'nothing') + ' is on top';
  }).filter(Boolean); } finally { s.remove(); } }"""
DAY_KEYS = ['fri', 'sat', 'sun', 'mon']
DAY_STOPS = ['weekend-fri', 'weekend-sat', 'weekend-sun', 'weekend-mon']
DAY_PICTURE_LOADED_JS = r"""async i => { const img = document.querySelectorAll('#first .wk-pic-img')[i]; if (!img) return false;
  for (let n = 0; n < 40 && !(img.complete && img.naturalWidth > 0); n++) await new Promise(r => setTimeout(r, 100));
  return img.complete && img.naturalWidth > 0; }"""


# Which file the browser chose for a day's picture, and how dense the screen is: dense screens get the large one.
DAY_PICTURE_SRC_JS = "i => [document.querySelectorAll('#first .wk-pic-img')[i].currentSrc, devicePixelRatio]"


async def open_weekend(f, guest):
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 3)
    await f.page.wait_for_selector('#first .fc-day', state='visible')


async def open_day(f, i):
    """Tap a tile and wait for its day to fill the card."""
    await f.page.click('#first .fc-day >> nth=%d' % i)
    await f.page.wait_for_selector('#first .wk-day:not([hidden]) .wk-live', state='attached')
    await f.page.wait_for_timeout(300)
    label, back = await f.page.evaluate(CLOSE_LABEL_JS), await f.page.evaluate('() => sjFirst.words.weekend.back')
    f.expect(label == back, 'with a day open the close control is named %r, not %r' % (label, back))


async def touch_swipe(f, x0, y0, x1, y1, steps=8):
    """A real finger through CDP touch events, so the browser's own touch-action and scrolling rules apply."""
    cdp = await f.context.new_cdp_session(f.page)
    try:
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0, 'id': 1}]})
        for i in range(1, steps + 1):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / steps, 'y': y0 + (y1 - y0) * i / steps, 'id': 1}]})
            await f.page.wait_for_timeout(16)
        await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    finally:
        await cdp.detach()


async def expect_words(f, i):
    """Every word the day has (from the words file) is on the day in view."""
    shown = await f.page.evaluate(LIVE_DAY_JS)
    wanted = (await f.page.evaluate(WEEKEND_WORDS_JS))[i]
    gone = [w for w in wanted if w not in shown]
    f.expect(not gone, 'day %s is missing words: %s' % (DAY_KEYS[i], gone))


async def back_to_tiles(f, how):
    """The close control or Escape from an open day goes back to the four tiles, not out of the card."""
    p = f.page
    if how == 'close':
        await p.click('#first .fc-close')
    else:
        await p.keyboard.press('Escape')
    await p.wait_for_selector('#first .wk-day', state='hidden')
    await p.wait_for_timeout(300)
    f.expect(await p.locator('#first .fc').count() == 1, 'closing a day also closed the card')
    f.expect(await p.is_visible('#first .fc-day >> nth=0'), 'the four tiles did not come back')
    label, close = await p.evaluate(CLOSE_LABEL_JS), await p.evaluate('() => sjFirst.words.home.close')
    f.expect(label == close, 'back at the tiles the close control is named %r, not %r' % (label, close))


async def flow_weekend(f, guest):
    """Tiles, each day from its tile, a swipe, a mark, the close control and Escape, then the four-button home."""
    p = f.page
    large = []
    p.on('request', lambda r: large.append(r.url) if '-lg.webp' in r.url else None)
    await open_weekend(f, guest)
    await f.stop('weekend-tiles', CARD_WEEKEND)
    f.expect(await p.locator('#first .fc-day').count() == 4, 'the Weekend card does not show four tiles')
    f.expect(not large, 'the card asked for the large day pictures before any day was opened: %s' % large)
    for i in range(len(DAY_STOPS)):
        await open_day(f, i)
        f.expect(await p.evaluate(DAY_PICTURE_LOADED_JS, i), 'the picture of day %s has not loaded' % DAY_KEYS[i])
        src, ratio = await p.evaluate(DAY_PICTURE_SRC_JS, i)
        want = '-lg.webp' if ratio >= 2 else '/%s.webp' % DAY_KEYS[i]
        f.expect(src.endswith(want), 'day %s picture is %s on a screen with %sx pixels; it should end %s' % (DAY_KEYS[i], src.rsplit('/', 1)[-1], ratio, want))
        await f.stop(DAY_STOPS[i], CARD_DAY_SEE)
        await expect_words(f, i)
        await back_to_tiles(f, 'close' if i % 2 else 'escape')
    await open_day(f, 0)
    # The see-the-picture control: a tap moves the words aside and the control names the way back; a second tap returns.
    see, unsee = await p.evaluate('() => [sjFirst.words.weekend.see, sjFirst.words.weekend.unsee]')
    f.expect(await p.text_content('#first .wk-see-t') == see, 'the see-the-picture control does not show its words')
    await p.click('#first .wk-see')
    await p.wait_for_timeout(900)
    f.expect(await p.get_attribute('#first .wk-see', 'aria-pressed') == 'true', 'a tap on the see-the-picture control did not clear the picture')
    f.expect(await p.text_content('#first .wk-see-t') == unsee, 'with the picture clear the control does not show the way back')
    await f.stop('weekend-picture-clear', CARD + ['.wk-see-t', '.wk-mark'])
    await p.click('#first .wk-see')
    await p.wait_for_timeout(900)
    f.expect(await p.get_attribute('#first .wk-see', 'aria-pressed') == 'false', 'a second tap did not bring the words back')
    await expect_words(f, 0)
    box = await p.locator('#first .wk-day').bounding_box()
    x, y = box['x'] + box['width'] * 0.85, box['y'] + box['height'] * 0.4
    left = x - box['width'] * 0.6
    if f.device.get('touch'):
        # A finger: left to Saturday, left again to Sunday, then right back to Saturday.
        for x0, x1, day in ((x, left, 1), (x, left, 2), (left, x, 1)):
            await touch_swipe(f, x0, y, x1, y + 4)
            await p.wait_for_timeout(1400)
            f.expect(await p.get_attribute('#first .wk-mark >> nth=%d' % day, 'aria-current') == 'true', 'a finger swipe did not move to %s' % DAY_KEYS[day])
    else:
        # Playwright cannot send touch events to WebKit, and the 375 x 600 Chromium setup has no touch screen: a mouse drag.
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(left, y + 4, steps=8)
        await p.mouse.up()
        await p.wait_for_timeout(1400)
    f.expect(await p.get_attribute('#first .wk-mark >> nth=1', 'aria-current') == 'true', 'a swipe left did not move to Saturday')
    f.expect(await p.evaluate(FOCUS_ON_DAY_JS), 'after a swipe, focus is not on the day in view')
    await f.stop('weekend-after-finger-swipe' if f.device.get('touch') else 'weekend-after-swipe', CARD_DAY)
    await expect_words(f, 1)
    await p.click('#first .wk-mark >> nth=3')
    await p.wait_for_timeout(1400)
    f.expect(await p.get_attribute('#first .wk-mark >> nth=3', 'aria-current') == 'true', 'a tap on the last mark did not move to Monday')
    await p.keyboard.press('ArrowLeft')
    await p.wait_for_timeout(1400)
    f.expect(await p.get_attribute('#first .wk-mark >> nth=2', 'aria-current') == 'true', 'the left arrow key did not move to Sunday')
    f.expect(await p.evaluate(FOCUS_ON_DAY_JS), 'after an arrow key, focus is not on the day in view')
    await p.keyboard.press('ArrowRight')
    await p.wait_for_timeout(1400)
    f.expect(await p.get_attribute('#first .wk-mark >> nth=3', 'aria-current') == 'true', 'the right arrow key did not move to Monday')
    await f.stop('weekend-after-mark', CARD_DAY)
    await expect_words(f, 3)
    await back_to_tiles(f, 'close')
    await f.stop('weekend-back-to-tiles', CARD_WEEKEND)
    await p.click('#first .fc-close')
    await p.wait_for_timeout(450)
    f.expect(await p.locator('#first .fc').count() == 0, 'the close control did not close the card from the tiles')
    f.expect(len(await p.evaluate(DOCK_JS)) == 5, 'the home screen does not have five buttons')
    await f.stop('home-five-buttons', HOME)
    left, right = await p.evaluate(DOCK_EVEN_JS)
    f.expect(abs(left - right) <= 2, 'the five buttons do not fill the dock evenly: %.0f px spare on the left, %.0f px on the right' % (left, right))


async def flow_weekend_fullest(f, guest):
    """Saturday with the most the card allows: three parts, a long intro, both tags, food and drink, and where."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await p.evaluate(FULLEST_DAY)
    await open_dock(f, 3)
    await open_day(f, 1)
    await expect_words(f, 1)
    await f.stop('weekend-fullest-day', CARD_DAY + ['.wk-live .wk-intro', '.wk-live .wk-row', '.wk-live .wk-tag'])
    f.expect(await p.evaluate("() => { const e = document.querySelector('#first .wk-live'); return e.scrollHeight <= e.clientHeight + 1; }"),
             'the fullest day needs its page to scroll')
    g = await p.evaluate(TOP_SAFE_JS)
    f.expect(g['first'] >= g['edge'] - 0.5, 'the fullest day starts above its top padding edge: %.1f < %.1f' % (g['first'], g['edge']))


async def flow_weekend_overfull(f, guest):
    """Saturday longer than the worst case: the page scrolls, starting at its top, and its last line can be reached."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await p.evaluate(OVERFULL_DAY)
    await open_dock(f, 3)
    await open_day(f, 1)
    await p.wait_for_timeout(1600)
    g, problems = await p.evaluate(TOP_SAFE_JS), []
    if g['over'] <= 1:
        problems.append('the over-full day does not scroll (it is %d px taller than its page)' % g['over'])
    if g['first'] < g['edge'] - 0.5 or g['first'] < 0:
        problems.append('the over-full day starts above its top padding edge: first line at %.1f, edge at %.1f' % (g['first'], g['edge']))
    await p.evaluate("() => { const e = document.querySelector('#first .wk-live'); e.scrollTop = e.scrollHeight; }")
    await p.wait_for_timeout(300)
    g = await p.evaluate(TOP_SAFE_JS)
    if g['last'] > g['marks'] + 0.5:
        problems.append('scrolled to the end, the over-full day ends under the marks: it ends at %.1f, the marks start at %.1f' % (g['last'], g['marks']))
    await f.verdict('weekend-overfull-day', problems)


async def flow_weekend_still(f, guest):
    """Reduce Motion on: the tiles' title, line and hint are painted, not just present, and a day still opens."""
    p = f.page
    await p.emulate_media(reduced_motion='reduce')
    await open_weekend(f, guest)
    await f.stop('weekend-still-tiles', CARD_WEEKEND + ['.wk-vibe', '.wk-hint'])
    for problem in await p.evaluate(PAINTED_JS, ['.fc-t', '.wk-vibe', '.wk-hint']):
        f.expect(False, 'with Reduce Motion on, ' + problem)
    await open_day(f, 0)
    await f.stop('weekend-still-day', CARD_DAY)
    await back_to_tiles(f, 'close')


async def flow_weekend_no_pictures(f, guest):
    """Every picture refused (an empty answer, so no console error): a day still shows all its words, readable.
    One of its lines has no part-of-day tag, which the words allow."""
    p = f.page
    await p.route('**/images/first/*.webp', lambda route: route.fulfill(status=200, content_type='image/webp', body=b''))
    await with_seen_home(f, guest, replied(guest))
    await p.evaluate("() => { const d = sjFirst.words.weekend.days[1]; d.parts = d.parts.map((x, i) => (i === d.parts.length - 1 ? { what: x.what } : x)); }")
    await open_dock(f, 3)
    await p.wait_for_selector('#first .fc-day', state='visible')
    await open_day(f, 1)
    await p.wait_for_timeout(600)
    await expect_words(f, 1)
    f.expect(await p.locator('#first .wk-live .wk-part').count() == await p.evaluate('() => sjFirst.words.weekend.days[1].parts.length'),
             'a line with no part-of-day tag was left out')
    await f.stop('weekend-no-pictures', CARD_DAY + ['.wk-live .wk-intro', '.wk-live .wk-row', '.wk-live .wk-tag'])
    f.expect(await p.evaluate("() => { const all = Array.from(document.querySelectorAll('#first .wk-pic-img')); return all.length === 4 && all.slice(0, 3).every(i => i.hidden) && !all[3].getAttribute('src'); }"),
             'the pictures did not fail: a day picture asked for (Saturday and its neighbours) is still shown, or Monday was asked for early')


# ---------- the food step in the Reply card ----------
# The picks are read from the page's own list (sjFirst.food.PICKS), in the order the screen shows them.
PICKS_JS = '() => sjFirst.food.PICKS'
PRESSED_JS = "() => Array.from(document.querySelectorAll('#first .ff-pick')).map((b, i) => (b.getAttribute('aria-pressed') === 'true' && b.classList.contains('ff-on') ? sjFirst.food.PICKS[i] : null)).filter(Boolean)"
# Counts the food writes from here on, still sending them.
COUNT_WRITES = "() => { window.__writes = 0; const real = sjFirst.store.saveFood; sjFirst.store.saveFood = (...a) => { window.__writes++; return real(...a); }; }"
# Ten picks and a note typed into the input: the same on every screen, so the fullest note is 80 characters.
LONG_NOTE = ('Allergic to sesame, pine nuts and celery, so please keep them well away from my plate. ' * 2)[:80]


def food_given(guest, entries):
    """What a household's food looks like in the database: entries are (place, [picks], note)."""
    people = {}
    for i, picks, note in entries:
        person = {'name': guest['people'][i]}
        if picks:
            person['picks'] = {k: True for k in picks}
        if note:
            person['note'] = note
        people[str(i)] = person
    return {'at': 1790000000002, 'people': people}


async def pick_at(f):
    return {k: i for i, k in enumerate(await f.page.evaluate(PICKS_JS))}


async def needs(f):
    """Every pick but Nothing for me, in the page's order."""
    return [k for k in await f.page.evaluate(PICKS_JS) if k != 'none']


async def tap_picks(f, *keys):
    at = await pick_at(f)
    for key in keys:
        await f.page.click('#first .ff-pick >> nth=%d' % at[key])
        await f.page.wait_for_timeout(120)


async def pressed_now(f):
    return await f.page.evaluate(PRESSED_JS)


async def open_food(f, guest, record, now=NOW):
    """Home, the Reply card, then the card's food button (add, change or see)."""
    await with_seen_home(f, guest, record, now)
    await open_dock(f, 0)
    await start_food(f)


async def start_food(f):
    await f.page.click('#first .fc-food-go')
    await f.page.wait_for_selector('#first .ff-pick', state='visible')
    await f.page.wait_for_timeout(300)


async def next_screen(f):
    await f.page.click('#first .ff-next')
    await f.page.wait_for_timeout(250)


async def see_heading(f, expected, step=None):
    p = f.page
    f.expect(await p.inner_text('#fc-h') == expected, 'the food screen heading is %r, not %r' % (await p.inner_text('#fc-h'), expected))
    if step is None:
        f.expect(await p.locator('#first .ff-step').count() == 0, 'a household of one shows a step line')
    else:
        f.expect(await p.locator('#first .ff-step').count() == 1 and await p.is_visible('#first .ff-step') and await p.inner_text('#first .ff-step') == step,
                 'the step line is not %r' % step)


async def load_food(f, guest):
    """The household's food as the phone reads it now, by place: {i: entry}."""
    record = await f.page.evaluate("t => sjFirst.store.load(t)", guest['token'])
    return {e['i']: e for e in (((record or {}).get('food') or {}).get('people') or [])}


async def food_line(f, expected):
    await f.page.wait_for_selector('#first .fc-food', state='visible')
    f.expect(await f.page.inner_text('#first .fc-food') == expected, 'the count line reads %r, not %r' % (await f.page.inner_text('#first .fc-food'), expected))


async def food_saved(f, name, line, stop=None, look=False):
    """After Done: the tick, then the card closes by itself to the home screen; the Reply card then carries the count line.
    look=True is for a tick the flow has told to stay (foodCard.savedMs): it is checked, then ended with the close control."""
    p = f.page
    await p.wait_for_selector('#first .ff-tick', state='visible')
    if look:
        await p.wait_for_timeout(900)
        f.expect(await p.inner_text('#first .fc-t') == await p.evaluate('() => sjFirst.words.food.saved'), 'the tick has the wrong heading')
        await f.stop(name + '-tick', FOOD_SAVED)
        await p.click('#first .fc-close')
    await p.wait_for_selector('#first .fc', state='detached', timeout=5000)
    await p.wait_for_timeout(300)
    f.expect(await p.locator('#first .fh-dk').count() > 0, 'no home screen after the food tick')
    await open_dock(f, 0)
    await food_line(f, line)
    await f.stop(name, stop or CARD_REPLY)


async def flow_food_one(f, guest):
    """A household of one: the heading is the food title, no step line; two picks and a note save; the count line follows."""
    p = f.page
    await open_food(f, guest, replied(guest))
    await see_heading(f, await p.evaluate('() => sjFirst.words.food.title'))
    await f.stop('food-one', FOOD)
    await tap_picks(f, 'vegan', 'nuts')
    f.expect(await pressed_now(f) == ['vegan', 'nuts'], 'Vegan and Nut allergy are not both pressed: %s' % await pressed_now(f))
    await p.fill('#first .ff-note input', 'No peanuts please')
    await p.evaluate('() => { sjFirst.foodCard.savedMs = 60000; }')   # this tick stays, to be looked at
    await p.click('#first .ff-done')
    await food_saved(f, 'food-one-saved', 'Food needs given for 1 of 1', look=True)
    record = await p.evaluate("() => sjFirst.store.load(%s)" % json.dumps(guest['token']))
    entry = (((record or {}).get('food') or {}).get('people') or [{}])[0]
    f.expect(entry.get('picks') == ['vegan', 'nuts'] and entry.get('note') == 'No peanuts please', 'the food was not kept: %s' % record)


async def flow_food_couple(f, guest):
    """Two people coming: screen 1 of 2 then 2 of 2; Nothing for me switches off a pick tapped first; then a partner's change shows."""
    p = f.page
    await open_food(f, guest, replied(guest))
    await see_heading(f, guest['people'][0], '1 of 2')
    await f.stop('food-couple-1', FOOD_NEXT)
    await tap_picks(f, 'nuts')
    await next_screen(f)
    await see_heading(f, guest['people'][1], '2 of 2')
    await f.stop('food-couple-2', FOOD)
    await tap_picks(f, 'vegan')
    await tap_picks(f, 'none')
    f.expect(await pressed_now(f) == ['none'], 'Nothing for me did not switch off the pick tapped first: %s' % await pressed_now(f))
    await p.click('#first .ff-done')
    await food_saved(f, 'food-couple-saved', 'Food needs given for 2 of 2')
    # The partner's phone: this page is loaded again with both entries, then Sam's entry is changed behind its back.
    f.fixtures.household(guest['token'], replied(guest, food=food_given(guest, [(0, ['nuts'], ''), (1, ['none'], '')])))
    await p.goto(f.url(guest['token']))
    await see_home(p)
    await open_dock(f, 0)
    f.fixtures.household(guest['token'], replied(guest, food=food_given(guest, [(0, ['nuts'], ''), (1, ['glutenfree'], '')])))
    await start_food(f)
    await next_screen(f)
    f.expect(await pressed_now(f) == ['glutenfree'], "Change did not show the partner's pick on screen 2: %s" % await pressed_now(f))
    await f.stop('food-couple-changed', FOOD)


async def flow_food_fullest(f, guest):
    """The long names, every pick but Nothing for me on, an 80 character note: neither the card nor the document scrolls."""
    p = f.page
    await open_food(f, guest, replied(guest))
    every = await needs(f)
    await tap_picks(f, *every)
    f.expect(await pressed_now(f) == every, 'not every pick but Nothing for me is pressed on screen 1: %s' % await pressed_now(f))
    await p.fill('#first .ff-note input', LONG_NOTE)
    f.expect(len(await p.input_value('#first .ff-note input')) == 80, 'the note is not 80 characters')
    await f.stop('food-fullest-1', FOOD_NEXT)
    await next_screen(f)
    await see_heading(f, guest['people'][1], '2 of 2')
    await tap_picks(f, *every)
    f.expect(await pressed_now(f) == every, 'not every pick but Nothing for me is pressed on screen 2: %s' % await pressed_now(f))
    await p.fill('#first .ff-note input', LONG_NOTE)
    await f.stop('food-fullest', FOOD)
    f.expect(await p.evaluate("() => { const c = document.querySelector('#first .fc-card'); return c.scrollHeight <= c.clientHeight + 1; }"),
             'the fullest food screen makes its card scroll')
    f.expect(await p.evaluate("() => document.documentElement.scrollHeight <= innerHeight + 1"), 'the fullest food screen makes the page scroll')


async def flow_food_eight(f, guest):
    """Eight people coming: the Reply card with eight names and the food line, then eight screens, each Nothing for me."""
    p = f.page
    await with_seen_home(f, guest, replied(guest))
    await open_dock(f, 0)
    f.expect(await p.locator('#first .fc-names.fc-many li').count() == 8, 'the Reply card does not list eight names in two columns')
    await f.stop('card-reply-eight', CARD_REPLY + ['.fc-names li'])
    await start_food(f)
    for n in range(1, 9):
        await see_heading(f, guest['people'][n - 1], '%d of 8' % n)
        await tap_picks(f, 'none')
        f.expect(await pressed_now(f) == ['none'], 'Nothing for me is not the only pick on screen %d' % n)
        if n == 1:
            await f.stop('food-eight-1', FOOD_NEXT)
        if n == 8:
            await f.stop('food-eight-8', FOOD)
        if n < 8:
            await next_screen(f)
    await p.click('#first .ff-done')
    await food_saved(f, 'card-reply-eight-saved', 'Food needs given for 8 of 8', CARD_REPLY + ['.fc-names li'])


async def read_only(f, n):
    """A read only food screen: every pick there and disabled but not faint, no Done and nowhere to type."""
    p = f.page
    f.expect(await p.locator('#first .ff-pick').count() == len(await f.page.evaluate(PICKS_JS)) and await p.locator('#first .ff-pick:not([disabled])').count() == 0,
             'a pick can still be pressed after the cut-off, or a pick is missing, on screen %d' % n)
    f.expect(await p.evaluate("() => Array.from(document.querySelectorAll('#first .ff-pick')).every(b => b.getClientRects().length > 0 && parseFloat(getComputedStyle(b).opacity) >= 0.7)"),
             'a read only pick is hidden or too faint on screen %d' % n)
    f.expect(await p.locator('#first .ff-done').count() == 0 and await p.locator('#first .ff input').count() == 0,
             'the read only screen %d has Done or a box to type in' % n)


async def flow_food_closed(f, guest):
    """After the cut-off: the count line, the closed line and See; the screens are read only."""
    p = f.page
    given = food_given(guest, [(0, ['vegan'], 'Oat milk in coffee'), (1, ['nuts', 'shellfish'], '')])
    await with_seen_home(f, guest, replied(guest, food=given), AFTER_CLOSE)
    await open_dock(f, 0)
    await food_line(f, 'Food needs given for 2 of 2')
    f.expect(await p.inner_text('#first .fc-food-go') == 'See food needs', 'the button is not See food needs')
    f.expect(await p.is_visible('#first .fc-food-closed'), 'no closed line after the cut-off')
    await f.stop('food-closed-card', CARD_REPLY_CLOSED + ['.fc-food', '.fc-food-go', '.fc-food-closed'])
    await start_food(f)
    await read_only(f, 1)
    await f.stop('food-closed-read', FOOD_READ + ['.ff-note-t'])
    await next_screen(f)
    await read_only(f, 2)
    f.expect(await pressed_now(f) == ['nuts', 'shellfish'], 'the read only screen 2 does not show what was given: %s' % await pressed_now(f))
    await f.stop('food-closed-read-last', FOOD_READ + ['.ff-closed', '.ff-leave'])


async def flow_food_save(f, guest):
    """A failed food save tells the guest and keeps the picks; a double tap sends one write; Try again works."""
    p = f.page
    await open_food(f, guest, replied(guest))
    await tap_picks(f, 'vegan')
    await next_screen(f)
    await tap_picks(f, 'nuts')
    await p.evaluate("() => { window.__real = sjFirst.store.saveFood; }")
    await p.evaluate(SLOW_FALSE % ('saveFood', 'false'))
    await p.click('#first .ff-done')
    await p.evaluate("() => { document.querySelector('#first .ff-done').click(); document.querySelector('#first .ff-done').click(); }")
    await p.wait_for_timeout(150)
    f.expect(await p.is_visible('#first .ff-saving'), 'no saving line while the food saves')
    await f.stop('food-saving', CARD + ['.ff-note', '.ff-saving'])
    await p.wait_for_selector('#first .ff-err', state='visible')
    await p.wait_for_timeout(700)
    f.expect(await p.evaluate('() => window.__writes') == 1, 'a double tap sent more than one food write')
    f.expect(await pressed_now(f) == ['nuts'], 'the pick was lost after a failed save: %s' % await pressed_now(f))
    f.expect(await p.inner_text('#first .ff-done') == TRY_AGAIN, 'Done did not turn into Try again')
    f.expect(await p.evaluate("() => document.activeElement === document.querySelector('#first .ff-done')"), 'focus is not back on Try again after the failed save')
    record = await p.evaluate("() => sjFirst.store.load(%s)" % json.dumps(guest['token']))
    f.expect('food' not in (record or {}), 'food was recorded after a failed save: %s' % record)
    await f.stop('food-save-failed', FOOD + ['.ff-err'])
    await p.evaluate("() => { sjFirst.store.saveFood = window.__real; }")
    await p.click('#first .ff-back')
    await p.wait_for_timeout(250)
    f.expect(await pressed_now(f) == ['vegan'], "screen 1's pick was lost after the failed save: %s" % await pressed_now(f))
    await next_screen(f)
    await p.click('#first .ff-done')
    await food_saved(f, 'food-save-retried', 'Food needs given for 2 of 2')
    kept = await load_food(f, guest)
    f.expect(sorted(kept) == [0, 1] and kept[0]['picks'] == ['vegan'] and kept[1]['picks'] == ['nuts'], 'the retry did not keep both entries: %s' % kept)


async def flow_food_three(f, guest):
    """Three names in one column, the food line and its button: before and after the cut-off, with and without food given."""
    p = f.page
    given = food_given(guest, [(0, ['vegan'], ''), (1, ['nuts', 'shellfish'], 'Severe, please check'), (2, ['none'], '')])
    for name, record, now in [('card-reply-three', replied(guest), NOW), ('card-reply-three-given', replied(guest, food=given), NOW),
                              ('card-reply-three-closed', replied(guest), AFTER_CLOSE), ('card-reply-three-closed-given', replied(guest, food=given), AFTER_CLOSE)]:
        await with_seen_home(f, guest, record, now)
        await open_dock(f, 0)
        f.expect(await p.locator('#first .fc-names li').count() == 3 and await p.locator('#first .fc-names.fc-many').count() == 0,
                 '%s: the Reply card does not list three names in one column' % name)
        words = await p.evaluate('() => sjFirst.words.food')
        await food_line(f, 'Food needs given for 3 of 3' if 'given' in name else words['lineNone'])
        if now == NOW:
            await f.stop(name, CARD_REPLY + ['.fc-names li'])
        elif 'given' in name:
            await f.stop(name, CARD_REPLY_CLOSED + ['.fc-names li', '.fc-food', '.fc-food-go', '.fc-food-closed'])
        else:
            f.expect(await p.locator('#first .fc-food-go').count() == 0, '%s: a food button with nothing to see after the cut-off' % name)
            await f.stop(name, CARD_REPLY_CLOSED + ['.fc-names li', '.fc-food', '.fc-food-closed'])


async def flow_food_both_phones(f, guest):
    """Both phones in the step at once: the partner saves while this phone is open; Done here keeps both entries."""
    p = f.page
    await open_food(f, guest, replied(guest))
    f.fixtures.household(guest['token'], replied(guest, food=food_given(guest, [(1, ['nuts'], 'From the other phone')])))
    await tap_picks(f, 'vegan')
    await next_screen(f)
    await f.stop('food-both-phones', FOOD)
    await p.click('#first .ff-done')
    await food_saved(f, 'food-both-phones-saved', 'Food needs given for 2 of 2')
    kept = await load_food(f, guest)
    f.expect(sorted(kept) == [0, 1] and kept[0]['picks'] == ['vegan'] and kept[1]['picks'] == ['nuts'] and kept[1]['note'] == 'From the other phone',
             "Done on this phone did not keep the partner's entry: %s" % kept)


async def flow_food_leave(f, guest):
    """Leaving mid-step saves nothing: picks tapped, the close control pressed, the old count, nothing written, the close label back."""
    p = f.page
    before = food_given(guest, [(0, ['vegan'], '')])
    await open_food(f, guest, replied(guest, food=before))
    await p.evaluate(COUNT_WRITES)
    await tap_picks(f, 'nuts')
    await next_screen(f)
    await tap_picks(f, 'none')
    leave, close = await p.evaluate('() => [sjFirst.words.food.leave, sjFirst.words.home.close]')
    f.expect(await p.evaluate(CLOSE_LABEL_JS) == leave, 'the close control is not named for stepping back while the step is open')
    await p.click('#first .fc-close')
    await p.wait_for_selector('#first .ff', state='detached')
    await p.wait_for_timeout(300)
    await food_line(f, 'Food needs given for 1 of 2')
    await f.stop('food-left', CARD_REPLY)
    f.expect(await p.evaluate('() => window.__writes') == 0, 'leaving the step sent a food write')
    kept = await load_food(f, guest)
    f.expect(sorted(kept) == [0] and kept[0]['picks'] == ['vegan'], 'leaving the step changed the food: %s' % kept)
    f.expect(await p.evaluate(CLOSE_LABEL_JS) == close, 'the close label is not back to normal after leaving the step')


# Moves the page's clock two days on from now (ctx.now reads Date.now).
CLOCK_ON = "() => { const real = Date.now.bind(Date); Date.now = () => real() + 2 * 86400000; }"


async def flow_food_cutoff_open(f, guest):
    """The cut-off passes while the step is open: Done sends nothing and the closed line shows."""
    p = f.page
    await open_food(f, guest, replied(guest), REPLIES_CLOSE_MS - 86400000)
    await p.evaluate(COUNT_WRITES)
    await tap_picks(f, 'vegan')
    await next_screen(f)
    await p.evaluate(CLOCK_ON)
    await p.click('#first .ff-done')
    await p.wait_for_timeout(600)
    f.expect(await p.is_visible('#first .ff-closed'), 'no closed line when Done is pressed after the cut-off')
    f.expect(await p.inner_text('#first .ff-closed') == await p.evaluate('() => sjFirst.words.food.closed'), 'the closed line has the wrong words')
    await f.stop('food-cutoff-passed', FOOD + ['.ff-closed'])
    f.expect(await p.evaluate('() => window.__writes') == 0, 'Done after the cut-off sent a food write')
    f.expect(await load_food(f, guest) == {}, 'food was recorded after the cut-off')


# ---------- the Songs card ----------
SONGS_WORDS_JS = '() => sjFirst.words.songs'


async def open_songs(f):
    await open_dock(f, 4)
    await f.page.wait_for_selector('#first .sg-board .sg-row, #first .sg-board .sg-empty, #first .sg-board .sg-failed', state='visible', timeout=8000)


async def search(f, term, shows):
    """Types a search and waits for what it should show (the debounce is 400 ms)."""
    await f.page.fill('#first .sg-search', term)
    await f.page.wait_for_selector('#first ' + shows, state='visible', timeout=8000)
    await f.page.wait_for_timeout(300)


async def flow_songs_board(f, guest):
    """A busy board: the long title most wanted, a song taken down, this household's two songs (one with no preview,
    one with no artwork). Then a search, and a search that finds nothing."""
    p = f.page
    own = [song_entry(4), song_entry(5)]
    f.fixtures.board(guest['token'], busy_board(OWN_CODE, own))
    await with_seen_home(f, guest, replied(guest, songs=own, pub=OWN_CODE))
    await open_songs(f)
    count = await p.locator('#first .sg-board .sg-row').count()
    f.expect(count == 35, 'the board shows %d songs, not 35' % count)
    f.expect(await p.inner_text('#first .sg-board .sg-row >> nth=0 >> .sg-title') == LONG_TITLE, 'the most wanted song is not first')
    f.expect(await p.inner_text('#first .sg-board .sg-row >> nth=0 >> .sg-n') == '12 requests', 'the most wanted song does not count 12')
    f.expect(await p.locator('#first .sg-board .sg-title', has_text='Test Song 7').count() == 0, 'a song taken down is on the board')
    f.expect(await p.locator('#first .sg-board .sg-yours').count() == 2, 'the household\'s two songs are not marked as theirs')
    await f.stop('songs-busy', CARD_SONGS + ['.sg-mine .sg-row', '.sg-board .sg-row', '.sg-search'])
    await p.evaluate("() => { const s = document.querySelector('#first .sg-scroll'); s.scrollTop = s.scrollHeight; }")
    await p.wait_for_timeout(400)
    await f.stop('songs-busy-end', CARD_SONGS + ['.sg-credit'])
    badge = await p.evaluate("""async () => {
      const all = document.querySelectorAll('#first .sg-badge'), a = all[0], i = a && a.querySelector('img'), s = document.querySelector('#first .sg-scroll');
      if (!a || !i || !s) return { n: all.length };
      if (!i.complete) await new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); setTimeout(r, 3000); });
      const r = i.getBoundingClientRect(), b = s.getBoundingClientRect();
      return { n: all.length, h: r.height, onScreen: r.top >= b.top && r.bottom <= b.bottom && r.bottom <= innerHeight,
               loaded: i.complete && i.naturalWidth === 1200 && i.naturalHeight === 463, href: a.href, target: a.target, rel: a.rel, alt: i.alt };
    }""")
    f.expect(badge['n'] == 1, 'the board does not end with one Apple Music badge')
    if badge['n'] == 1:
        f.expect(badge['onScreen'], 'the Apple Music badge is not on screen at the end of the board')
        f.expect(badge['h'] >= 30, "the Apple Music badge is %.1f px tall, under Apple's 30" % badge['h'])
        f.expect(badge['loaded'], 'the Apple Music badge picture did not load')
        f.expect(badge['href'] == 'https://music.apple.com/' and badge['target'] == '_blank' and badge['rel'] == 'noopener noreferrer'
                 and badge['alt'] == 'Listen on Apple Music', 'the badge does not open Apple Music in a new tab with no referrer, or its alt text is wrong')
    await p.evaluate("() => { document.querySelector('#first .sg-scroll').scrollTop = 0; }")
    await search(f, 'test', '.sg-results .sg-row')
    f.expect(await p.locator('#first .sg-results .sg-row').count() == 7, 'the search does not show its 7 songs (8 found, 1 taken down)')
    f.expect(await p.locator('#first .sg-results .sg-add[disabled]').count() == 2, 'the household\'s own songs can be added again')
    f.expect(await p.locator('#first .sg-results .sg-play').count() == 6, 'the play controls do not follow the previews')
    await f.stop('songs-search', CARD_SONGS + ['.sg-results .sg-row'])
    await search(f, 'nothing', '.sg-results .sg-none')
    await f.stop('songs-search-none', CARD_SONGS + ['.sg-none'])


async def flow_songs_save(f, guest):
    """No songs and an empty board: add one, then two more until full; remove one; close. The dock follows."""
    p = f.page
    f.fixtures.board(guest['token'], {'picks': {}, 'hidden': {}})
    await with_seen_home(f, guest, replied(guest))
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[4][0] == 'fh-glow', 'the Songs dock item does not glow with no songs: %s' % dock[4])
    await open_songs(f)
    await f.stop('songs-empty', CARD_SONGS + ['.sg-search', '.sg-empty'])
    await search(f, 'test', '.sg-results .sg-row')
    await p.click('#first .sg-results .sg-add >> nth=0')
    await p.wait_for_selector('#first .sg-mine .sg-row', state='visible')
    await p.wait_for_timeout(400)
    f.expect(await p.locator('#first .sg-board .sg-yours').count() == 1, 'the added song is not on the board as this household\'s')
    await f.stop('songs-added', CARD_SONGS + ['.sg-mine .sg-row', '.sg-yours'])
    for _ in range(2):
        await p.click('#first .sg-results .sg-add:not([disabled]) >> nth=0')
        await p.wait_for_timeout(600)
    f.expect(await p.locator('#first .sg-mine .sg-row').count() == 3, 'three songs were not added')
    f.expect(await p.locator('#first .sg-search').count() == 0, 'the search still shows with three songs')
    await f.stop('songs-full', CARD_SONGS + ['.sg-full', '.sg-mine .sg-row'])
    await p.click('#first .sg-remove >> nth=0')
    await p.wait_for_selector('#first .sg-search', state='visible')
    f.expect(await p.locator('#first .sg-mine .sg-row').count() == 2, 'Remove did not take the song off the list')
    await close_card(f)
    dock = await p.evaluate(DOCK_JS)
    f.expect(dock[4][0] == 'fh-done', 'the Songs dock item is not done with songs: %s' % dock[4])
    await f.stop('songs-dock-done', HOME)


async def flow_songs_metoo(f, guest):
    """Me too on another household's request adds it to this list: its count goes up by one and it is marked theirs."""
    p = f.page
    f.fixtures.board(guest['token'], {'picks': {'fitcheck-other-00001': ['9100000001', '9100000002'], 'fitcheck-other-00002': ['9100000001']}, 'hidden': {}})
    await with_seen_home(f, guest, replied(guest))
    await open_songs(f)
    top = '#first .sg-board .sg-row >> nth=0'
    f.expect(await p.inner_text(top + ' >> .sg-n') == '2 requests', 'the board does not count two households')
    await p.click(top + ' >> .sg-metoo')
    await p.wait_for_selector(top + ' >> .sg-yours', state='visible')
    f.expect(await p.inner_text(top + ' >> .sg-n') == '3 requests', 'Me too did not raise the count by one')
    f.expect(await p.locator('#first .sg-mine .sg-row').count() == 1, 'Me too did not add the song to the list')
    await f.stop('songs-metoo', CARD_SONGS + ['.sg-mine .sg-row', '.sg-yours'])


async def flow_songs_closed(f, guest):
    """After requests close: the board and this household's songs, read only."""
    p = f.page
    own = [song_entry(4), song_entry(1)]
    f.fixtures.board(guest['token'], {'picks': {OWN_CODE: ['9100000004', '9100000001'], 'fitcheck-other-00001': ['9100000002']}, 'hidden': {}})
    await with_seen_home(f, guest, replied(guest, songs=own, pub=OWN_CODE), SONGS_CLOSE_MS + 43200000)
    await open_songs(f)
    for sel in ('.sg-search', '.sg-remove', '.sg-metoo', '.sg-add'):
        f.expect(await p.locator('#first ' + sel).count() == 0, sel + ' shows after requests closed')
    await f.stop('songs-closed', CARD_SONGS + ['.sg-closed', '.sg-mine .sg-row', '.sg-board .sg-row'])


async def flow_songs_apple_down(f, guest):
    """Apple refuses everything: the household's songs still show, the board offers to try again, search says it could not."""
    p = f.page
    own = [song_entry(4)]
    f.fixtures.board(guest['token'], {'picks': {OWN_CODE: ['9100000004'], 'fitcheck-other-00001': ['9100000001']}, 'hidden': {}})
    f.apple_down = True
    await f.context.route(APPLE, lambda route: route.abort())   # added after the catalogue's route, so it wins
    await with_seen_home(f, guest, replied(guest, songs=own, pub=OWN_CODE))
    await open_songs(f)
    await f.stop('songs-apple-down', CARD_SONGS + ['.sg-mine .sg-row', '.sg-failed', '.sg-retry'])
    words = await p.evaluate(SONGS_WORDS_JS)
    await search(f, 'test', '.sg-err')
    f.expect(await p.inner_text('#first .sg-err') == words['searchFailed'], 'a search Apple refused does not say so')
    await f.stop('songs-search-down', CARD_SONGS + ['.sg-err', '.sg-mine .sg-row'])


PER_INVITE = [('first-visit', flow_first_visit), ('cards', flow_cards), ('travel', flow_travel), ('cant-come', flow_cant_come), ('closed', flow_closed),
              ('closed-replied', flow_closed_replied), ('second-visit', flow_second_visit),
              ('weekend', flow_weekend)]
# (name, flow, which guest): an index into INVITES, 'spare', 'eight', 'three', or None for the first invitation.
PER_DEVICE = [('no-link', flow_no_link, None), ('full-minute', flow_full_minute, 2), ('wedding-day', flow_wedding_day, 1),
              ('sealed-envelope', flow_sealed_envelope, 1), ('reply-save', flow_reply_save, 'spare'),
              ('stay-save', flow_stay_save, 'spare'), ('stay-rooms', flow_stay_rooms, 2), ('my-room', flow_my_room, 2), ('next-step', flow_next_step, 'spare'), ('busy-guard', flow_busy_guard, 'spare'),
              ('travel-ways', flow_travel_ways, 1), ('travel-failures', flow_travel_failures, 'spare'),
              ('travel-no-map', flow_travel_no_map, 'spare'),
              ('weekend-fullest', flow_weekend_fullest, 'spare'), ('weekend-no-pictures', flow_weekend_no_pictures, 'spare'),
              ('weekend-overfull', flow_weekend_overfull, 'spare'), ('weekend-still', flow_weekend_still, 1),
              ('food-one', flow_food_one, 0), ('food-couple', flow_food_couple, 1), ('food-fullest', flow_food_fullest, 2),
              ('food-eight', flow_food_eight, 'eight'), ('food-closed', flow_food_closed, 1), ('food-save', flow_food_save, 'spare'),
              ('food-three', flow_food_three, 'three'), ('food-both-phones', flow_food_both_phones, 1), ('food-leave', flow_food_leave, 1),
              ('food-cutoff-open', flow_food_cutoff_open, 1),
              ('songs-board', flow_songs_board, 1), ('songs-save', flow_songs_save, 'spare'), ('songs-metoo', flow_songs_metoo, 'spare'),
              ('songs-closed', flow_songs_closed, 1), ('songs-apple-down', flow_songs_apple_down, 'spare')]


def plan(invites, spare, eight, three, only=''):
    """The table of stops: every (flow, guest) pair a device runs, optionally only those whose label has `only`."""
    rows = [(guest['key'] + ' / ' + name, fn, guest) for guest in invites for name, fn in PER_INVITE]
    for name, fn, who in PER_DEVICE:
        guest = {'spare': spare, 'eight': eight, 'three': three}.get(who) if isinstance(who, str) else invites[who] if who is not None else invites[0]
        rows.append(('everyone / ' + name, fn, guest))
    return [row for row in rows if only.lower() in row[0].lower()]


def guests_for(index, run_id):
    """Each device and each run gets its own copy of every token, so nothing is ever shared or deleted by another run."""
    def own(guest):
        return dict(guest, token='%s-%s-d%d' % (guest['token'], run_id, index))
    return [own(g) for g in INVITES], own(SPARE), own(EIGHT), own(THREE)


async def run_device(pw, index, base, fixtures, fonts, args, run_id):
    device, results, failures = DEVICES[index], [], []
    invites, spare, eight, three = guests_for(index, run_id)
    for guest in invites + [spare, eight, three]:
        fixtures.invite(guest)
    browser = await getattr(pw, device['engine']).launch()
    try:
        options = dict(pw.devices[device['preset']]) if 'preset' in device else {'viewport': device['viewport']}
        options.pop('default_browser_type', None)
        for label, fn, guest in plan(invites, spare, eight, three, args.flow or ''):
            f = Flow(browser, device, label, base, args.shots, results, args.inject_css or '', args.block_fonts)
            f.fixtures, f.fonts = fixtures, fonts
            try:
                await f.open(options)
                await fn(f, guest)
            except Exception as e:
                f.fails.append('exception in %s: %s' % (fn.__name__, str(e).splitlines()[0] if str(e) else repr(e)) + f.still_waiting())
                try:
                    await f.stop('after-exception', [])
                except Exception:
                    pass
            finally:
                await f.close()
            for message in f.fails + f.errors[f.seen_errors:]:
                failures.append('%s | %s | %s' % (device['name'], label, message))
    finally:
        await browser.close()
    return results, failures


def report(results, failures, partial=False):
    """Print one line per stop and the summary; return the exit code (0 only when every stop is clean)."""
    bad = 0
    for r in results:
        problems = r['cut'] + r['errors'] + ['required: ' + m for m in r.get('missing', [])]
        ok = not r['doc'] and not r['card'] and not problems
        bad += 0 if ok else 1
        print('%s %-16s %-52s %-26s doc=%d card=%d cut=%d missing=%d errors=%d' % ('PASS' if ok else 'FAIL', r['device'], r['flow'], r['stop'],
              r['doc'], r['card'], len(r['cut']), len(r.get('missing', [])), len(r['errors'])))
        for p in problems:
            print('       ' + p)
    for message in failures:
        print('CHECK FAILED: ' + message)
    overflow = sum(1 for r in results if r['doc'] or r['card'])
    cut = sum(len(r['cut']) for r in results)
    missing = sum(len(r.get('missing', [])) for r in results)
    errors = sum(len(r['errors']) for r in results)
    clean = bool(results) and not bad and not failures
    word = 'FAIL' if not clean else 'PARTIAL' if partial else 'PASS'
    print('%s: %d stops on %d devices, %d with overflow, %d cut-off or overlapping, %d missing required, %d console errors, %d failed checks' % (
        word, len(results), len({r['device'] for r in results}), overflow, cut, missing, errors, len(failures)))
    return 0 if clean else 1


async def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--shots', help='save a screenshot of every stop into this folder (keep it out of git)')
    parser.add_argument('--device', help='run only the devices whose name contains this text (the run is then PARTIAL)')
    parser.add_argument('--flow', help='run only the flows whose label contains this text (the run is then PARTIAL)')
    parser.add_argument('--inject-css', help='add this stylesheet to every page, to prove a check catches a fault (the run is then PARTIAL)')
    parser.add_argument('--block-fonts', action='store_true', help='refuse the font host, to prove the font check fails (the run is then PARTIAL)')
    args = parser.parse_args()
    wanted = [i for i, d in enumerate(DEVICES) if not args.device or args.device.lower() in d['name'].lower()]
    if not wanted:
        print('FAIL: no device matches %r; the devices are: %s' % (args.device, ', '.join(d['name'] for d in DEVICES)))
        return 1
    if not plan(*guests_for(0, 'x'), args.flow or ''):
        print('FAIL: no flow matches %r' % args.flow)
        return 1
    from playwright.async_api import async_playwright
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)
    run_id = secrets.token_hex(3)
    server, port = start_server()
    fixtures = Fixtures()
    results, failures = [], []
    try:
        async with async_playwright() as pw:
            fonts = Fonts(font_fetcher(await pw.request.new_context()))
            runs = await asyncio.gather(*[run_device(pw, i, 'http://127.0.0.1:%d/' % port, fixtures, fonts, args, run_id) for i in wanted])
        for got, bad in runs:
            results += got
            failures += bad
    finally:
        server.shutdown()
        server.server_close()
        fixtures.remove()
    return report(results, failures, partial=bool(args.device or args.flow or args.inject_css or args.block_fonts))


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
