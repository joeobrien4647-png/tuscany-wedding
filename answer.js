// The moment after a reply. The film ends at night asking "Coming to Tuscany?", and a first yes brings the day up over
// La Conca behind the names of everyone coming, while the next screen loads. The picture is the home page's own and it
// never leaves: a card can rise over its foot, and the weekend arrives around it. A no gets the evening view instead.
(root => {
  'use strict';
  const READ = 4400;      // the last words are in at 2.9 s; this leaves time to read them
  const LINGER = 700;     // and a little longer when they go, rather than stay above a card
  const DIM = 450;        // the form goes into the evening before it is taken away
  const SOON = 900;       // a tap moves on, but never the tap that sent the reply
  const SLOW = 7500;      // a guest still waiting is told what for
  const RISE = 1100, LOWER = 420, LEAVE = 1200;
  const EASE = 'cubic-bezier(.32,.08,.2,1)';

  // "Wren", "Wren & Robin", "Wren, Robin & Kit".
  function listed(names) {
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
  }
  // Everyone coming. When that is the whole household, the name written for them on the invitation is used, if there is one.
  function named({ people, display }, coming = people.map(() => true)) {
    const whole = coming.every(Boolean) && display && display !== people.join(' & ');
    return whole ? display : listed(people.filter((person, i) => coming[i]));
  }
  // Where an object-fit: cover picture is drawn inside its box: its left, its top and its scale.
  function drawn({ left, top, width, height, x, y }, wide, high) {
    const scale = Math.max(width / wide, height / high);
    return { left: left + (width - wide * scale) * x, top: top + (height - high * scale) * y, scale };
  }
  // The move that lays one drawing of a picture exactly over another, as a scale about the page's corner and then a shift.
  function over(from, to, wide, high) {
    const a = drawn(from, wide, high), b = drawn(to, wide, high), scale = b.scale / a.scale;
    return { scale, x: b.left - a.left * scale, y: b.top - a.top * scale };
  }
  const maths = { listed, named, drawn, over };
  if (typeof module === 'object' && module.exports) { module.exports = maths; return; }

  const page = document.documentElement;
  const host = () => document.getElementById('first');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const moved = ({ x, y, scale }) => 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  let me = null, warmed = null;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  // Their names in the film's lettering, each ampersand in gold and kept with the name after it.
  function lettered(tag, text) {
    const node = el(tag, 'sj-names');
    for (const part of text.replace(/& /g, '&\u00a0').split(/(&)/)) node.append(part === '&' ? el('span', '', '&') : part);
    return node;
  }
  function picture() {
    const image = el('img');
    image.alt = '';
    return root.sjFirst.postcard(image, 'hero-drone', '(min-width: 860px) max(100vw, 150vh), max(100vw, 135vh)');
  }
  // While a yes is being checked: the picture and the weekend itself, so neither is waited for afterwards.
  function warm() {
    if (warmed) return;
    warmed = picture();
    root.sjLoadGuide?.().catch(() => {});
  }

  function stop() {
    if (!me) return;
    const it = me;
    me = null;
    clearTimeout(it.slow);
    it.sizes?.disconnect();
    removeEventListener('resize', it.again);
    document.removeEventListener('keydown', it.key);
    page.classList.remove('sj-answered', 'sj-answer-card');
    it.layer.remove();
    host().inert = false;
    it.done();
  }

  function yes(names) {
    stop();
    const layer = el('div'), view = el('div', 'sj-answer-view'), words = el('div', 'sj-answer-words');
    const image = warmed && !warmed.hidden ? warmed : picture(), title = el('h1'), name = lettered('span', names), says = el('span', 'sj-answer-line', 'See you in Tuscany');
    const saved = el('p', 'sj-answer-saved', 'Your reply is saved'), when = el('p', 'sj-answer-when', '28–31 May 2027'), waiting = el('p', 'sj-answer-wait');
    warmed = null;
    layer.id = 'sj-answer';
    waiting.setAttribute('role', 'status');
    saved.id = 'sj-answer-saved';
    title.tabIndex = -1;
    title.setAttribute('aria-describedby', saved.id);
    title.append(name, ' ', says);
    view.append(image);
    words.append(saved, title, when, waiting);
    layer.append(view, el('i', 'sj-answer-night'), el('i', 'sj-answer-sun'), el('i', 'sj-answer-shade'), words);
    const it = { layer, view, words, name, waiting, card: null };
    const began = performance.now();
    it.read = new Promise(resolve => { it.done = resolve; });
    const skip = () => { if (performance.now() - began > SOON) { it.hurried = true; it.done(); } };
    it.key = event => { if (!it.card && ['Enter', ' ', 'Escape'].includes(event.key)) { event.preventDefault(); skip(); } };
    it.again = () => { fit(name, words); if (it.card) make(it); };
    it.slow = setTimeout(() => { waiting.textContent = 'Opening your weekend…'; }, SLOW);
    layer.addEventListener('click', skip);
    document.addEventListener('keydown', it.key);
    addEventListener('resize', it.again);
    me = it;
    host().inert = true;
    page.classList.add('sj-answered');
    document.body.append(layer);
    setTimeout(() => { if (it === me && !it.card) host().replaceChildren(); }, DIM);
    fit(name, words);
    title.focus({ preventScroll: true });
    // Their time starts now that they can be read: a slow phone needs a moment to fit eight names.
    setTimeout(it.done, READ);
    // A whole picture comes up with the light, never half a one. Without it the words stand on the evening blue.
    image.decode().catch(() => {}).then(() => { layer.dataset.day = ''; });
  }
  // As large as the names can be: on one line if that nearly fills the page, or else on three at most. No name is split.
  function fit(name, holder) {
    const most = Math.min(innerWidth * .172, innerHeight * .105, 112), look = getComputedStyle(name), text = document.createRange();
    text.selectNodeContents(name);
    // A card may have scaled the words down (make, below).
    const drawnAt = () => name.getBoundingClientRect().width / name.offsetWidth || 1;
    const wide = () => text.getBoundingClientRect().width / drawnAt() > name.clientWidth - 2 * parseFloat(look.paddingLeft) + .5;
    const tall = () => text.getBoundingClientRect().height / drawnAt() > Math.min(parseFloat(look.lineHeight) * 3.5, innerHeight * .2);
    const shrink = (least, tooBig) => {
      let size = most;
      for (;;) {
        holder.style.setProperty('--size', size + 'px');
        if (!tooBig()) return true;
        if ((size *= .97) < least) return false;
      }
    };
    name.style.whiteSpace = 'nowrap';
    if (shrink(most * .7, wide)) return;
    name.style.whiteSpace = '';
    shrink(22, () => wide() || tall());
  }

  // Resolves once the words have had their time. A card that is over them goes down first.
  async function clear({ leaving = false } = {}) {
    const it = me;
    if (!it) return;
    await it.read;
    if (it !== me) return;
    if (!it.card) {
      if (leaving && !it.hurried) await wait(LINGER);
      return;
    }
    const sheet = it.card.querySelector('.gp-panel');
    host().inert = true;
    if (!still() && sheet?.isConnected) {
      // The picture comes back down with it, or the foot of the page would be bare.
      it.layer.classList.add('is-lowering');
      it.view.style.transform = '';
      sheet.animate([{ transform: getComputedStyle(sheet).transform }, { transform: 'translateY(100%)' }], { duration: LOWER, easing: 'ease-in', fill: 'forwards' });
      await wait(LOWER);
      if (it !== me) return;
    }
    it.sizes?.disconnect();
    it.card = null;
  }

  // The card rises over the foot of the picture, which moves up with it so the villa stays in sight.
  function land(pane) {
    const it = me, sheet = pane.querySelector('.gp-panel');
    it.sizes?.disconnect();
    it.card = pane;
    it.sheet = sheet;
    clearTimeout(it.slow);
    it.waiting.textContent = '';
    it.layer.classList.remove('is-lowering');
    pane.classList.add('is-over-film');
    page.classList.add('sj-answer-card');
    host().inert = false;
    if (!still()) sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: RISE, easing: EASE, fill: 'backwards' });
    it.sizes = new ResizeObserver(() => { if (it === me && it.card) make(it); });
    it.sizes.observe(sheet);
  }
  // Make room for the card. Every measure here is of the layout, so a move still under way changes nothing.
  function make({ layer, view, words, sheet }) {
    const top = innerHeight - sheet.offsetHeight, title = words.querySelector('h1'), last = words.querySelector('.sj-answer-when');
    // The words keep to the space above the card. The small ones give way first.
    const tight = words.offsetTop + last.offsetTop + last.offsetHeight > top - 14;
    const from = words.offsetTop * .5, room = top - 12 - from, scale = Math.min(1, room / title.offsetHeight);
    const start = words.offsetTop + title.offsetTop, middle = start + title.offsetHeight / 2;
    layer.classList.toggle('is-tight', tight);
    layer.classList.toggle('is-covered', tight && scale < .55);
    words.style.transform = tight ? moved({ x: 0, y: from + room / 2 - middle, scale: 1 }) : '';
    title.style.transform = tight ? 'scale(' + scale + ')' : '';
    // On a phone the villa stands between half and two thirds of the way down. It rises to clear the card, but never
    // into the words. A card narrower than the page leaves the picture where it is.
    const said = tight ? from + room / 2 + title.offsetHeight * scale / 2 : words.offsetTop + last.offsetTop + last.offsetHeight;
    const lift = sheet.offsetWidth < innerWidth ? 0 : Math.max(0, Math.min(innerHeight * .64 - top, innerHeight * .2, innerHeight * .48 - said));
    view.style.transform = moved({ x: 0, y: -lift, scale: 1 });
  }

  // The weekend is in place behind the picture. Line the picture up with its own copy there, then let it go.
  async function home() {
    const it = me;
    if (!it) return;
    page.classList.remove('sj-answer-card');
    document.removeEventListener('keydown', it.key);
    const theirs = host().querySelector('.gp-panorama'), ours = it.view.firstChild;
    await Promise.race([theirs?.decode().catch(() => {}), wait(1500)]);
    if (it !== me) return;
    if (!still() && theirs?.dataset.place === 'estate' && ours.naturalWidth) {
      const px = n => n + 'px', stands = image => getComputedStyle(image).objectPosition.split(' ').map(n => parseFloat(n) / 100);
      const { left, top, right, bottom, width, height } = theirs.getBoundingClientRect(), [x, y] = stands(theirs), [ox, oy] = stands(ours);
      const { clientWidth: wide, clientHeight: high } = it.layer, { naturalWidth: w, naturalHeight: h } = ours;
      // A guest who taps on early leaves while the picture is still settling. Hold it where it is.
      const held = getComputedStyle(ours).transform, size = held === 'none' ? 1 : new DOMMatrixReadOnly(held).a;
      const from = { left: wide * (1 - size) / 2, top: high * (1 - size) / 2, width: wide * size, height: high * size, x: ox, y: oy }, at = drawn(from, w, h);
      // The whole photograph now, not only the part this page shows, or its edges would come into view as it moves.
      Object.assign(ours.style, { animation: 'none', position: 'absolute', objectFit: 'fill', left: px(at.left), top: px(at.top), width: px(w * at.scale), height: px(h * at.scale) });
      it.view.style.transform = moved(over(from, { left, top, width, height, x, y }, w, h));
      // On a wide screen the home page keeps it to one side, so it draws in to there.
      const sides = [top, wide - right, high - bottom, left].map(n => px(Math.max(0, Math.round(n))));
      if (sides.some(n => n !== '0px')) {
        it.layer.style.clipPath = 'inset(0px 0px 0px 0px)';
        it.layer.getBoundingClientRect();
        it.layer.classList.add('is-aside');
        it.layer.style.clipPath = 'inset(' + sides.join(' ') + ')';
      }
    }
    it.layer.classList.remove('is-lowering');
    it.layer.classList.add('is-leaving');
    host().inert = false;
    // The home screen offers its heading to the keyboard and the screen reader once, soon after it opens. If the picture
    // was slow the page was still locked then, so it is offered again.
    if (!host().contains(document.activeElement)) host().querySelector('.fh-name')?.focus({ preventScroll: true });
    setTimeout(() => { if (it === me) stop(); }, still() ? 260 : LEAVE);
  }

  // The page goes into the evening, for the next one to come up from.
  function dim() {
    stop();
    if (still()) return Promise.resolve();
    const layer = el('div', 'is-no');
    layer.id = 'sj-answer';
    layer.append(el('i', 'sj-answer-night'));
    me = { layer, done() {} };
    host().inert = true;
    document.body.append(layer);
    return wait(DIM);
  }
  // A no: the evening view fills the page, their names join the words and the ways on wait at the foot.
  function no(pane, names, fresh) {
    const image = el('img', 'gp-scene'), heading = pane.querySelector('h1');
    image.alt = '';
    image.onerror = () => { image.hidden = true; };
    image.src = '/images/trailer/dusk.webp';
    pane.querySelector('.gp-scene')?.replaceWith(image);
    const name = lettered('p', names);
    heading.before(name);
    pane.classList.add('gp-missed');
    const again = () => { if (pane.isConnected) fit(name, pane); else removeEventListener('resize', again); };
    again();
    addEventListener('resize', again);
    if (fresh) pane.classList.add('is-new');
    image.decode().catch(() => {}).then(() => { pane.dataset.day = ''; });
  }

  root.sjAnswer = { ...maths, warm, yes, dim, no, clear, land, home, stop, showing: () => !!me };
})(typeof window === 'object' ? window : globalThis);
