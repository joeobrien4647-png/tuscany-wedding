// F5: the home screen driven in Node with a small stand-in for the page and a fake clock. Invented tokens only.
// The envelope panel timer never replaces a card opened meanwhile, tiles follow the clock past an opening time, the
// small countdown counts UK calendar days, the count-up never shows a negative figure, and Remind me keeps its
// visible words as its accessible name.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/first/core.js');
const { words } = require('../js/first/words.js');
const home = require('../js/first/home.js');

const NOV = Date.UTC(2026, 10, 26, 12);
const DOCK_KEYS = ['reply', 'stay', 'travel', 'weekend', 'songs'];

function fakeDom() {
  const doc = { activeElement: null, visibilityState: 'visible', addEventListener() {} };
  const make = tag => {
    const e = {
      tagName: String(tag).toUpperCase(), className: '', children: [], attrs: {}, parentNode: null, hidden: false,
      textContent: '', listeners: {}, innerHTML: '', id: '',
      get lastChild() { return this.children[this.children.length - 1] || null; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      hasAttribute(k) { return k in this.attrs; }, removeAttribute(k) { delete this.attrs[k]; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; },
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      click() { (this.listeners.click || []).forEach(fn => fn({ target: this })); },
      focus() { doc.activeElement = this; }, querySelector() { return null; }
    };
    return e;
  };
  doc.createElement = make;
  const walk = (e, out = []) => { out.push(e); e.children.forEach(x => walk(x, out)); return out; };
  return { doc, make, walk };
}

// Timers and animation frames that run only when the test says so.
function fakeTimers() {
  let now = 0, seq = 0;
  const timers = [], frames = [];
  const api = {
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval(fn, ms) { const id = ++seq; timers.push({ id, at: now + ms, fn, every: ms }); return id; },
    clearInterval(id) { api.clearTimeout(id); },
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        now = t.at;
        if (t.every) t.at += t.every; else timers.shift();
        t.fn();
      }
      now = end;
    },
    frames
  };
  return api;
}

function setup(o) {
  const opts = o || {};
  const dom = fakeDom(), timers = fakeTimers();
  const names = ['document', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'];
  const before = {};
  names.forEach(n => { before[n] = Object.getOwnPropertyDescriptor(globalThis, n); });
  const put = (n, v) => Object.defineProperty(globalThis, n, { value: v, configurable: true, writable: true });
  put('document', dom.doc);
  ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'].forEach(n => put(n, timers[n]));
  const opened = [];
  let openKey = null;
  const cards = {
    open(key, ctx, o2) { opened.push({ key, data: o2 && o2.data }); openKey = key; return true; },
    close() { openKey = null; },
    openKey: () => openKey
  };
  const firstBefore = globalThis.sjFirst;
  globalThis.sjFirst = Object.assign({}, core, home, { words, cards });
  const host = dom.make('div');
  let clock = opts.now || NOV;
  const ctx = { invite: { token: 'tHomeF5Test0001' }, household: { reply: { answer: 'yes', coming: [true], at: 1 } }, now: () => clock };
  const all = () => dom.walk(host);
  return {
    host, ctx, timers, opened, cards, dom,
    setNow(ms) { clock = ms; },
    show(extra) { home.home.show(Object.assign({ root: host, ctx }, extra)); },
    tiles: () => all().filter(e => e.tagName === 'BUTTON' && /(^| )fh-env( |$)/.test(e.className)),
    dock: key => all().filter(e => e.tagName === 'BUTTON' && /(^| )fh-dk( |$)/.test(e.className))[DOCK_KEYS.indexOf(key)],
    find: cls => all().find(e => (' ' + e.className + ' ').includes(' ' + cls + ' ')),
    byId: id => all().find(e => e.id === id) || null,
    restore() {
      home.home.clear();
      names.forEach(n => { if (before[n]) Object.defineProperty(globalThis, n, before[n]); else delete globalThis[n]; });
      globalThis.sjFirst = firstBefore;
    }
  };
}

test('F5: a card opened within 220 ms of an envelope tap stays; the envelope panel never replaces it', () => {
  const t = setup();
  try {
    t.show();
    t.tiles()[0].click();
    t.timers.advance(100);
    t.dock('weekend').click();
    t.timers.advance(400);
    assert.deepEqual(t.opened.map(x => x.key), ['weekend']);
    assert.equal(t.cards.openKey(), 'weekend');
  } finally { t.restore(); }
});

test('F5: an envelope tap on its own still opens its panel after the shake, and never after home has gone', () => {
  const t = setup();
  try {
    t.show();
    t.tiles()[1].click();
    t.timers.advance(400);
    assert.deepEqual(t.opened, [{ key: 'envelope', data: 'room' }]);
    t.cards.close();
    t.tiles()[0].click();
    home.home.clear();
    t.timers.advance(400);
    assert.equal(t.opened.length, 1, 'no panel once home is cleared');
  } finally { t.restore(); }
});

test('F5: a tile leaves its sealed words once its opening time passes, without show() again', () => {
  const opens = core.LOCKS[0].opensMs;
  const t = setup({ now: opens - 1500 });
  try {
    t.show();
    const estate = t.tiles()[0];
    const sealed = core.fill(words.home.sealed, { date: core.ukDate(opens) });
    assert.ok(estate.getAttribute('aria-label').includes(sealed), estate.getAttribute('aria-label'));
    t.setNow(opens + 500);
    t.timers.advance(1000);
    const label = estate.getAttribute('aria-label');
    assert.ok(!label.includes(sealed), label);
    assert.ok(label.includes(words.home.soon), label);
    assert.equal(label, home.envelopes(opens + 500, words)[0].label);
    assert.equal(estate.className, 'fh-env fh-' + home.envelopes(opens + 500, words)[0].state);
    const room = t.tiles()[1];
    assert.ok(room.getAttribute('aria-label').includes(core.fill(words.home.sealed, { date: core.ukDate(core.LOCKS[1].opensMs) })), 'later envelopes stay sealed');
  } finally { t.restore(); }
});

test('F5: the small countdown counts UK calendar days to the opening day', () => {
  const estate = words.home.envelopes.estate.name;
  assert.equal(home.nextLine(Date.UTC(2027, 0, 30, 8, 30), words), estate + ' ' + core.fill(words.home.nextIn, { n: 2 }));
  assert.equal(home.nextLine(Date.UTC(2027, 0, 29, 8, 30), words), estate + ' ' + core.fill(words.home.nextIn, { n: 3 }));
  assert.equal(home.nextLine(Date.UTC(2027, 0, 31, 7), words), estate + ' ' + words.home.nextDay, 'the 25 h case');
  assert.equal(home.nextLine(Date.UTC(2027, 0, 31, 23, 30), words), estate + ' ' + words.home.nextDay, 'late the evening before');
  assert.equal(home.nextLine(Date.UTC(2027, 0, 20, 8), words), estate + ' ' + core.fill(words.home.nextIn, { n: 12 }));
  assert.equal(home.nextLine(Date.UTC(2027, 1, 1, 0, 30), words), estate + ' ' + core.fill(words.home.nextSoon, { n: '7 h 30 m 00 s' }), 'the clock on the opening day');
  // Your room opens 08:00 BST on Thu 1 Apr: 23:30 UTC on 31 Mar is already 1 Apr in the UK.
  const room = words.home.envelopes.room.name;
  assert.equal(home.nextLine(Date.UTC(2027, 2, 31, 23, 30), words), room + ' ' + core.fill(words.home.nextSoon, { n: '7 h 30 m 00 s' }));
  assert.equal(home.nextLine(Date.UTC(2027, 2, 30, 23, 30), words), room + ' ' + words.home.nextDay, '00:30 BST on 31 Mar');
  assert.equal(home.nextLine(Date.UTC(2027, 2, 30, 22, 30), words), room + ' ' + core.fill(words.home.nextIn, { n: 2 }), '23:30 BST on 30 Mar');
});

test('F5: the count-up never writes a negative figure, even with a frame stamped before it began', () => {
  const t = setup();
  try {
    t.show();
    const days = t.find('fh-count-n');
    assert.equal(days.textContent, '0');
    assert.ok(t.timers.frames.length >= 1, 'the count-up asked for a frame');
    t.timers.frames.shift()(0);
    assert.ok(Number(days.textContent) >= 0, 'figure ' + days.textContent);
  } finally { t.restore(); }
});

function accessibleName(e) {
  return e.getAttribute('aria-label') !== null ? e.getAttribute('aria-label') : e.textContent;
}

test('F5: the home Remind me keeps its visible words as its name, and the longer words describe it', () => {
  const t = setup();
  try {
    t.show();
    const a = t.find('fh-remind');
    assert.equal(a.tagName, 'A');
    assert.ok(accessibleName(a).includes(words.home.remind), accessibleName(a));
    const d = t.byId(a.getAttribute('aria-describedby'));
    assert.ok(d, 'aria-describedby points at an element on the screen');
    assert.equal(d.textContent, words.home.remindLabel);
  } finally { t.restore(); }
});

test('F5: the envelope panel Remind me keeps its visible words as its name, and the longer words describe it', () => {
  const node = (tag, cls, text) => ({ tag, cls: cls || '', className: cls || '', text, textContent: text, attrs: {}, children: [], innerHTML: '',
    appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } });
  const body = node('div', 'fc-body');
  body.closest = () => null;
  const card = { data: 'estate', body, ctx: { now: () => NOV }, w: words, first: {}, el: node, rise: e => e, heading() {}, close() {} };
  home.envelopeCard.build(card);
  const a = body.children.find(k => k.cls.includes('fe-remind'));
  assert.ok(a, 'Remind me is in the panel');
  assert.ok(accessibleName(a).includes(words.home.remind), accessibleName(a));
  const d = body.children.find(k => k.id && k.id === a.getAttribute('aria-describedby'));
  assert.ok(d, 'aria-describedby points at an element in the panel');
  assert.equal(d.textContent, words.home.remindLabel);
});
