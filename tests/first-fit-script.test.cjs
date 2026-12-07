const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const file = path.join(__dirname, '..', 'scripts', 'check-first-fit.py');
const exists = () => fs.existsSync(file);
const source = () => fs.readFileSync(file, 'utf8');

test('the phone-fit script exists', () => {
  assert.ok(exists(), 'scripts/check-first-fit.py is missing');
});

test('the phone-fit script names the three phones and the three invitations', () => {
  const py = source();
  for (const phone of ['iPhone 13', 'Pixel 7', '375x600']) assert.ok(py.includes(phone), phone);
  assert.match(py, /'engine': 'webkit'/);
  assert.match(py, /'engine': 'chromium'/);
  assert.ok(py.includes("'display': 'Alex'"), 'Alex');
  assert.ok(py.includes("'display': 'Alex & Sam'"), 'Alex & Sam');
  assert.ok(py.includes("'display': 'Alexandra-Marie & Christopher O\\'Néill'"), 'the long pair');
});

test('the phone-fit script refuses the real database and stays in local-test mode', () => {
  const py = source();
  assert.match(py, /REAL_DATABASE\s*=\s*re\.compile\(r'firebasedatabase\\\.app\|firebaseio\\\.com'/);
  assert.match(py, /route_web_socket\(REAL_DATABASE/);
  assert.match(py, /context\.route\(REAL_DATABASE/);
  assert.match(py, /wtest=1/);
  assert.ok(!/https?:\/\/[^'"\s]*firebasedatabase/.test(py), 'a database address is written out');
});

test('the phone-fit script cleans up and only uses invented tokens', () => {
  const py = source();
  assert.match(py, /fixtures\.remove\(\)/);
  const quoted = py.match(/'[A-Za-z0-9_-]{16,64}'/g) || [];
  const tokens = quoted.map(q => q.slice(1, -1)).filter(s => /\d/.test(s));
  assert.ok(tokens.length >= 4, 'the invented tokens are there');
  for (const t of tokens) assert.match(t, /^fitcheck-/, t + ' does not look invented');
  assert.ok(!/guest-list|tasks\//.test(py), 'a private file is named');
});

// The tests below run the script's own judging code in Python. They need no browser and no Playwright.
const python = ['python', 'python3'].find(name => {
  const found = spawnSync(name, ['--version'], { encoding: 'utf8' });
  return !found.error && found.status === 0;
});
const skipReason = python ? false : 'python is not on PATH, so the exit-code tests cannot run here';

const judge = (results, failures = [], extra = '') => spawnSync(python, ['-B', '-I', '-c', [
  'import importlib.util, json, sys',
  'spec = importlib.util.spec_from_file_location("fit", sys.argv[1])',
  'fit = importlib.util.module_from_spec(spec); spec.loader.exec_module(fit)',
  'data = json.loads(sys.argv[2])',
  'sys.exit(fit.report(data["results"], data["failures"], ' + (extra || 'False') + '))'
].join('\n'), file, JSON.stringify({ results, failures })], { encoding: 'utf8', timeout: 30000 });

const clean = (patch = {}) => Object.assign({ device: 'iPhone 13', flow: 'Alex / cards', stop: 'home', doc: 0, card: 0, cut: [], missing: [], errors: [] }, patch);

test('a clean result exits 0 and says PASS', { skip: skipReason }, () => {
  const run = judge([clean(), clean({ stop: 'cover' })]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^PASS: 2 stops/m);
});

test('every kind of fault exits 1 and says FAIL', { skip: skipReason }, () => {
  const faults = {
    'document overflow': [clean({ doc: 12 })],
    'card overflow': [clean({ card: 4 })],
    'a cut-off text': [clean({ cut: ['cut by its box button.fh-env "The estate"'] })],
    'a console error': [clean({ errors: ['console: boom'] })],
    'a missing required element': [clean({ missing: ['.fm-hint still hidden'] })],
    'fonts not loaded': [clean({ missing: ['fonts not loaded: run with a network connection (Jost)'] })],
    'no results at all': []
  };
  for (const [name, results] of Object.entries(faults)) {
    const run = judge(results);
    assert.equal(run.status, 1, name + ': ' + run.stdout);
    assert.match(run.stdout, /^FAIL: /m, name);
  }
  const run = judge([clean()], ['iPhone 13 | Alex / cards | asked the real database: x']);
  assert.equal(run.status, 1, 'a failed check');
  assert.match(run.stdout, /CHECK FAILED/);
});

test('a restricted run says PARTIAL, never PASS', { skip: skipReason }, () => {
  const run = judge([clean()], [], 'True');
  assert.equal(run.status, 0);
  assert.match(run.stdout, /^PARTIAL: /m);
  assert.ok(!/^PASS:/m.test(run.stdout));
});

const listFixtures = () => {
  const dir = path.join(__dirname, '..', '.local-test', 'welcome');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => n.startsWith('fitcheck-')).sort() : [];
};

test('--device with no match exits 1 at once, without a browser or fixtures', { skip: skipReason }, () => {
  const before = listFixtures(), started = Date.now();
  const run = spawnSync(python, ['-B', '-I', file, '--device', 'nomatch'], { encoding: 'utf8', timeout: 20000 });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stdout, /^FAIL: no device matches/m);
  assert.ok(Date.now() - started < 10000, 'it should not launch anything');
  assert.deepEqual(listFixtures(), before, 'fixtures were written or removed');
});

test('the phone-fit script walks the Getting there card: every stop the plan names', () => {
  const py = source();
  for (const stop of ['travel-empty', 'travel-comparing', 'travel-routes', 'travel-last-stretch', 'travel-whole-trip', 'travel-days', 'travel-ready',
    'travel-stamped', 'travel-who', 'travel-two-tickets', 'travel-reopened', 'travel-abroad', 'travel-italy-not-flying', 'travel-road', 'travel-train',
    'travel-change', 'travel-somewhere-else', 'travel-longest-names', 'travel-data-refused', 'travel-stamp-refused', 'travel-stamp-retried'])
    assert.ok(py.includes("'" + stop + "'"), stop);
  assert.match(py, /\('travel', flow_travel\)/);
  assert.match(py, /flow_travel_ways/);
  assert.match(py, /flow_travel_failures/);
});
test('the phone-fit script walks the Songs card, with Apple answered from fixtures and never contacted', () => {
  const py = source();
  const registered = py.slice(py.indexOf('PER_INVITE = ['), py.indexOf('def plan('));
  for (const [name, fn] of [['songs-board', 'flow_songs_board'], ['songs-save', 'flow_songs_save'], ['songs-metoo', 'flow_songs_metoo'],
    ['songs-closed', 'flow_songs_closed'], ['songs-apple-down', 'flow_songs_apple_down']])
    assert.ok(registered.includes("('" + name + "', " + fn + ', '), name + ' is not registered');
  assert.ok(py.includes("APPLE = re.compile(r'itunes" + String.fromCharCode(92) + ".apple" + String.fromCharCode(92) + ".com')"), 'APPLE');
  assert.ok(py.includes("ART = re.compile(r'mzstatic" + String.fromCharCode(92) + ".com')"), 'ART');
  assert.ok(py.includes('await self.context.route(APPLE, self.answer_apple)'), 'Apple is answered for every page');
  assert.ok(py.includes('await self.context.route(ART, self.answer_art)'), 'covers are answered for every page');
  for (const stop of ['songs-busy', 'songs-busy-end', 'songs-search', 'songs-search-none', 'songs-empty', 'songs-added', 'songs-full',
    'songs-metoo', 'songs-closed', 'songs-apple-down', 'songs-search-down', 'songs-dock-done'])
    assert.ok(py.includes("'" + stop + "'"), stop);
  assert.ok(py.includes("(4, 'songs', CARD_SONGS"), 'the cards walk opens the fifth dock item, card-songs');
  assert.match(py, /SCROLL_OK = \[[^\]]*'\.sg-scroll',\s+#\s*\S/s, 'the Songs card scroller is named with its reason');
  assert.ok(py.includes("CARD_SONGS = CARD + ['.sg-promise', '.sg-board', '.sg-badge']"), 'CARD_SONGS: every Songs stop shows the Apple Music badge');
  const busy = py.slice(py.indexOf('async def flow_songs_board'), py.indexOf('async def flow_songs_board') + 6000);
  for (const say of ['the board does not end with one Apple Music badge', 'the Apple Music badge is not on screen at the end of the board',
    'px tall, under Apple', 'the Apple Music badge picture did not load', 'the badge does not open Apple Music in a new tab with no referrer'])
    assert.ok(busy.includes(say), 'flow_songs_board checks: ' + say);
});
test('the phone-fit script names its three new exceptions and why', () => {
  const py = source();
  assert.match(py, /SCROLL_OK = \[\s*'\.tc-opts',\s+#/);
  assert.match(py, /SR_ONLY_OK = \[\s*'\.tc-sr',\s+#/);
  assert.match(py, /MAP_OK = \[\s*'\.tm-svg',\s+#/);
  assert.match(py, /a\.scrollWidth > a\.clientWidth \+ 1/, 'a scrolling list is still checked sideways');
});

test('the phone-fit script covers a missing map script and going back from a change', () => {
  const py = source();
  for (const stop of ['travel-map-missing', 'travel-changing']) assert.ok(py.includes("'" + stop + "'"), stop);
  assert.match(py, /flow_travel_no_map/);
});

test('the phone-fit script walks the Weekend screen and the five-button home, and no longer the Wear card', () => {
  const py = source();
  for (const stop of ['weekend-tiles', 'weekend-fri', 'weekend-sat', 'weekend-sun', 'weekend-mon', 'weekend-after-swipe', 'weekend-back-to-tiles',
    'weekend-fullest-day', 'weekend-no-pictures', 'home-five-buttons'])
    assert.ok(py.includes("'" + stop + "'"), stop);
  assert.match(py, /\('weekend', flow_weekend\)/);
  assert.ok(!py.includes('card-wear'), 'the Wear card stop is still there');
  assert.ok(!py.includes('CARD_WEAR'), 'CARD_WEAR is still there');
  assert.match(py, /DRIFT_OK = \[[^\]]*'\.wk-pic',\s+#/s, 'the drifting picture layer is named with its reason');
});
test('the phone-fit script registers every Weekend flow it defines, and gives its two Weekend exceptions a reason', () => {
  const py = source();
  const defined = [...py.matchAll(/^async def (flow_weekend\w*)\(/gm)].map(m => m[1]).sort();
  assert.deepEqual(defined, ['flow_weekend', 'flow_weekend_fullest', 'flow_weekend_no_pictures', 'flow_weekend_overfull', 'flow_weekend_still']);
  const registered = py.slice(py.indexOf('PER_INVITE = ['), py.indexOf('def plan('));
  assert.ok(registered.includes('PER_DEVICE = ['), 'the two tables were not found');
  for (const name of defined) assert.match(registered, new RegExp(', ' + name + '[,)]'), name + ' is defined but not registered in PER_INVITE or PER_DEVICE');
  assert.match(py, /DAY_CLIPS_OK = \[\s*'\.wk-day',\s+#\s*\S/, '.wk-day is named without a reason');
  assert.match(py, /BLEED_OK = \[[^\]]*'\.wk-pic',\s+#\s*\S/s, '.wk-pic is named without a reason in BLEED_OK');
});

test('the phone-fit server keeps connections open, so four browsers reloading every file do not exhaust it', () => {
  const py = source();
  assert.match(py, /class Quiet\(http\.server\.SimpleHTTPRequestHandler\):\s+protocol_version = 'HTTP\/1\.1'\s+#\s*\S/, 'the handler does not ask for keep-alive, or gives no reason');
});

test('the phone-fit script checks the food step on every setup', () => {
  const py = source();
  for (const name of ['food-one', 'food-couple', 'food-fullest', 'food-eight', 'food-closed', 'food-save']) assert.ok(py.includes("'" + name + "'"), name);
  assert.ok(py.includes("'fitcheck-eight-house-0005'"));
  assert.equal((py.match(/'people': \[([^\]]*)\]/g) || []).some(p => p.split(',').length === 8), true, 'an eight-person household');
});

test('the phone-fit script checks a three-person household, both phones at once, leaving mid-step and the cut-off passing', () => {
  const py = source();
  for (const name of ['food-three', 'food-both-phones', 'food-leave', 'food-cutoff-open']) assert.ok(py.includes("'" + name + "'"), name);
  for (const stop of ['card-reply-three', 'card-reply-three-given', 'card-reply-three-closed', 'card-reply-three-closed-given', 'food-both-phones-saved', 'food-left', 'food-cutoff-passed'])
    assert.ok(py.includes("'" + stop + "'"), stop);
  assert.ok(py.includes("'fitcheck-three-house-0006'"));
  assert.equal((py.match(/'people': \[([^\]]*)\]/g) || []).some(p => p.split(',').length === 3), true, 'a three-person household');
  const registered = py.slice(py.indexOf('PER_INVITE = ['), py.indexOf('def plan('));
  for (const fn of ['flow_food_three', 'flow_food_both_phones', 'flow_food_leave', 'flow_food_cutoff_open']) assert.match(registered, new RegExp(', ' + fn + ', '), fn);
  assert.doesNotMatch(py, /PICK_AT = \{/, 'the picks are hard-coded instead of read from sjFirst.food.PICKS');
  assert.match(py, /sjFirst\.food\.PICKS/);
});

// The font host is asked once a run. These run the script's own Fonts class in Python with an invented host: no browser, no network.
const fontsRun = body => spawnSync(python, ['-B', '-I', '-c', [
  'import asyncio, importlib.util, json, sys, time',
  'spec = importlib.util.spec_from_file_location("fit", sys.argv[1])',
  'fit = importlib.util.module_from_spec(spec); spec.loader.exec_module(fit)',
  'CSS = "https://fonts.googleapis.com/css2?family=Lato"',
  'FILE = "https://fonts.gstatic.com/s/lato/v1/a.woff2"',
  'calls = []',
  'async def main():',
  ...body.map(line => '    ' + line),
  'asyncio.run(main())'
].join('\n'), file], { encoding: 'utf8', timeout: 30000 });
const fontsSaid = body => {
  const ran = fontsRun(body);
  assert.equal(ran.status, 0, ran.stderr);
  return JSON.parse(ran.stdout);
};

test('the font host is asked once for each file, however many pages want it', { skip: skipReason }, () => {
  const said = fontsSaid([
    'async def fetch(url, agent, wait):',
    '    calls.append([url, agent])',
    '    await asyncio.sleep(0.02)',
    '    return 200, {"content-type": "text/css"}, b"x"',
    'fonts = fit.Fonts(fetch)',
    'got = await asyncio.gather(*[fonts.get(CSS, "safari") for _ in range(10)])',
    'await fonts.get(CSS, "safari")',
    'await fonts.get(CSS, "chrome")',
    'await fonts.get(FILE, "safari")',
    'await fonts.get(FILE, "chrome")',
    'print(json.dumps({"calls": calls, "status": [g[0] for g in got]}))'
  ]);
  assert.deepEqual(said.status, Array(10).fill(200));
  assert.deepEqual(said.calls, [
    ['https://fonts.googleapis.com/css2?family=Lato', 'safari'],
    ['https://fonts.googleapis.com/css2?family=Lato', 'chrome'],
    ['https://fonts.gstatic.com/s/lato/v1/a.woff2', 'safari']
  ], 'the stylesheet once for each browser, the font file once for all');
});

test('a stylesheet is handed over with its font files already fetched', { skip: skipReason }, () => {
  const said = fontsSaid([
    'async def fetch(url, agent, wait):',
    '    calls.append(url)',
    '    await asyncio.sleep(0.02)',
    '    if url == CSS:',
    '        return 200, {}, b"@font-face { src: url(https://fonts.gstatic.com/s/lato/v1/a.woff2) format(\'woff2\'); } @font-face { src: url(https://fonts.gstatic.com/s/lato/v1/b.woff2) format(\'woff2\'); }"',
    '    return 200, {}, b"font"',
    'fonts = fit.Fonts(fetch)',
    'await fonts.get(CSS, "safari")',
    'with_sheet = sorted(calls)',
    'await fonts.get(FILE, "chrome")',
    'print(json.dumps({"with_sheet": with_sheet, "calls": len(calls)}))'
  ]);
  assert.deepEqual(said.with_sheet, ['https://fonts.googleapis.com/css2?family=Lato', 'https://fonts.gstatic.com/s/lato/v1/a.woff2', 'https://fonts.gstatic.com/s/lato/v1/b.woff2']);
  assert.equal(said.calls, 3, 'a page asking for the file later does not reach the host');
});

test('a font answer that never comes is asked for again, not waited on', { skip: skipReason }, () => {
  const said = fontsSaid([
    'async def fetch(url, agent, wait):',
    '    calls.append(url)',
    '    if len(calls) == 1:',
    '        await asyncio.sleep(3600)',
    '    return 200, {}, b"ok"',
    'began = time.time()',
    'answer = await fit.Fonts(fetch, wait=0.05).get(FILE, "safari")',
    'print(json.dumps({"tries": len(calls), "status": answer[0], "took": time.time() - began}))'
  ]);
  assert.equal(said.tries, 2);
  assert.equal(said.status, 200);
  assert.ok(said.took < 5, 'it waited ' + said.took + ' s');
});

test('a font host that is down gives no answer after three tries, and is asked again by the next page', { skip: skipReason }, () => {
  const said = fontsSaid([
    'state = {"up": False}',
    'async def fetch(url, agent, wait):',
    '    calls.append(url)',
    '    if not state["up"]:',
    '        if len(calls) % 2:',
    '            raise OSError("no route")',
    '        return 503, {}, b""',
    '    return 200, {}, b"ok"',
    'fonts = fit.Fonts(fetch, wait=0.05)',
    'first = await fonts.get(FILE, "safari")',
    'after_first = len(calls)',
    'state["up"] = True',
    'second = await fonts.get(FILE, "safari")',
    'third = await fonts.get(FILE, "safari")',
    'print(json.dumps({"first": first, "after_first": after_first, "second": second[0], "third": third[0], "calls": len(calls)}))'
  ]);
  assert.equal(said.first, null);
  assert.equal(said.after_first, 3);
  assert.equal(said.second, 200);
  assert.equal(said.third, 200);
  assert.equal(said.calls, 4, 'the good answer is kept');
});

test('a page that goes away does not cancel the font fetch the other pages are waiting for', { skip: skipReason }, () => {
  const said = fontsSaid([
    'async def fetch(url, agent, wait):',
    '    calls.append(url)',
    '    await asyncio.sleep(0.1)',
    '    return 200, {}, b"ok"',
    'fonts = fit.Fonts(fetch)',
    'leaving = asyncio.ensure_future(fonts.get(FILE, "safari"))',
    'staying = asyncio.ensure_future(fonts.get(FILE, "safari"))',
    'await asyncio.sleep(0.02)',
    'leaving.cancel()',
    'answer = await staying',
    'print(json.dumps({"status": answer[0], "calls": len(calls)}))'
  ]);
  assert.deepEqual(said, { status: 200, calls: 1 });
});

test('the phone-fit script answers every flow from the kept fonts, and says what a stuck load was waiting for', () => {
  const py = source();
  assert.match(py, /context\.route\(FONT_HOSTS, self\.answer_font\)\s+if self\.block_fonts:[^\n]*\n\s+await self\.context\.route\(FONT_HOSTS, lambda route: route\.abort\(\)\)/, 'the kept fonts are not wired in before the refusal that proves the font check');
  assert.match(py, /f\.fixtures, f\.fonts = fixtures, fonts/);
  assert.match(py, /Fonts\(font_fetcher\(await pw\.request\.new_context\(\)\)\)/, 'the fonts are not fetched outside the pages');
  assert.match(py, /'exception in %s: %s' % \([^\n]*\) \+ f\.still_waiting\(\)/);
  assert.match(py, /class Fonts:\s+#\s*\S/, 'the kept fonts give no reason');
});
