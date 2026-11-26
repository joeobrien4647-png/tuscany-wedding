// F4: the reply screens driven in Node with a small stand-in for the page. Invented names and tokens only.
// A failed read on the way to Change offers Back, and a send reads the household first so a partner's answer is never
// overwritten blind.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/first/core.js');
const { words } = require('../js/first/words.js');
const reply = require('../js/first/reply.js');

const NOV = Date.UTC(2026, 10, 26, 12);
const TOKEN = 'tReplyFresh00001';
const TWO = ['Kit', 'Sam'];
const settle = () => new Promise(r => setImmediate(r));

function fakeDom() {
  const doc = { activeElement: null };
  const make = tag => {
    const e = {
      tagName: String(tag).toUpperCase(), className: '', children: [], attrs: {}, parentNode: null, hidden: false, disabled: false,
      textContent: '', listeners: {},
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; },
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      click() { if (!this.disabled) (this.listeners.click || []).forEach(fn => fn({})); },
      focus() { doc.activeElement = this; }
    };
    e.classList = {
      list: () => e.className.split(' ').filter(Boolean),
      add(c) { if (!this.contains(c)) e.className = this.list().concat(c).join(' '); },
      remove(c) { e.className = this.list().filter(x => x !== c).join(' '); },
      contains(c) { return this.list().includes(c); }
    };
    return e;
  };
  doc.createElement = make;
  const walk = (e, out = []) => { out.push(e); e.children.forEach(x => walk(x, out)); return out; };
  return { doc, make, walk };
}

function setup(o) {
  const dom = fakeDom();
  const before = { document: globalThis.document, sjFirst: globalThis.sjFirst };
  globalThis.document = dom.doc;
  const log = { saves: [], loads: 0, homes: 0 };
  const loads = (o.loads || []).slice();
  const store = {
    load(token) { log.loads++; assert.equal(token, TOKEN); return Promise.resolve(loads.shift()); },
    saveReply(token, choice) { log.saves.push(choice); return Promise.resolve(true); },
    clearSongsIfAny() { return Promise.resolve(true); }
  };
  globalThis.sjFirst = Object.assign({}, core, reply, {
    words, store, home: { show() { log.homes++; } }
  });
  const host = dom.make('div');
  const ctx = { invite: { token: TOKEN, people: TWO }, household: o.household, now: () => NOV };
  const texts = () => dom.walk(host).filter(e => e.tagName === 'BUTTON' || /^H\d$/.test(e.tagName));
  const byText = text => texts().find(e => e.textContent === text && !e.hidden) || null;
  return {
    host, ctx, log,
    show: extra => reply.reply.show(Object.assign({ root: host, ctx }, extra)),
    byText,
    pressed: () => texts().filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.textContent),
    restore() {
      reply.reply.clear();
      if (before.document === undefined) delete globalThis.document; else globalThis.document = before.document;
      if (before.sjFirst === undefined) delete globalThis.sjFirst; else globalThis.sjFirst = before.sjFirst;
    }
  };
}

const said = (answer, coming, at) => ({ reply: { answer, coming, at: at || 1 } });

test('F4: the wait screen after a failed read on the way to Change offers Back to home', () => {
  const t = setup({ household: said('yes', [true, true]) });
  try {
    let retries = 0;
    t.show({ mode: 'wait', failed: true, backTo: 'home', onRetry: () => retries++ });
    assert.ok(t.byText(words.errors.retry), 'Try again is still offered');
    const back = t.byText(words.ask.back);
    assert.ok(back, 'a Back link on the failed wait screen');
    back.click();
    assert.equal(t.log.homes, 1, 'Back goes home');
    assert.equal(retries, 0);
    assert.equal(t.log.saves.length, 0);
  } finally { t.restore(); }
});

test('F4: Back from a failed wait returns to the screen whose change control was tapped', () => {
  const t = setup({ household: said('no', [false, false]) });
  try {
    t.show({ mode: 'wait', failed: true, backTo: 'cantcome', onRetry() {} });
    t.byText(words.ask.back).click();
    assert.ok(t.byText(words.no.title), 'the can\'t-come screen again');
    assert.equal(t.log.homes, 0);
  } finally { t.restore(); }
});

test('F4: a wait screen with no origin (the first load) still has no Back', () => {
  const t = setup({ household: undefined });
  try {
    t.show({ mode: 'wait', failed: true, onRetry() {} });
    assert.equal(t.byText(words.ask.back), null);
  } finally { t.restore(); }
});

test('F4: a reply a partner changed meanwhile is redrawn with their answer, and nothing is saved', async () => {
  const t = setup({ household: said('yes', [true, true]), loads: [said('no', [false, false], 9)] });
  try {
    t.show({ mode: 'ask', backTo: 'home' });
    assert.deepEqual(t.pressed(), [words.ask.yes]);
    t.byText(words.ask.onlyOne).click();
    t.byText('Kit').click();
    await settle();
    assert.equal(t.log.loads, 1, 'the household is read again before saving');
    assert.equal(t.log.saves.length, 0, 'the partner\'s answer is not overwritten');
    assert.ok(t.byText(words.ask.question), 'the question is shown again');
    assert.deepEqual(t.pressed(), [words.ask.no], 'with the partner\'s answer marked');
    assert.ok(t.byText(words.ask.back), 'Back to where they came from is kept');
    assert.deepEqual(t.ctx.household.reply.coming, [false, false]);
    assert.equal(t.byText(words.ask.yes).disabled, false);
  } finally { t.restore(); }
});

test('F4: a first reply finds a partner already replied: redrawn with that answer, nothing saved', async () => {
  const t = setup({ household: null, loads: [said('yes', [true, true], 5)] });
  try {
    t.show({ mode: 'ask' });
    assert.deepEqual(t.pressed(), []);
    t.byText(words.ask.no).click();
    await settle();
    assert.equal(t.log.saves.length, 0);
    assert.deepEqual(t.pressed(), [words.ask.yes]);
  } finally { t.restore(); }
});

test('F4: the same reply as drawn (a newer time only) saves as before', async () => {
  const t = setup({ household: said('yes', [true, true], 1), loads: [said('yes', [true, true], 7)] });
  try {
    t.show({ mode: 'ask', backTo: 'home' });
    t.byText(words.ask.no).click();
    await settle();
    assert.equal(t.log.loads, 1);
    assert.deepEqual(t.log.saves, [{ answer: 'no', coming: [false, false] }]);
    assert.ok(t.byText(words.no.title), 'the can\'t-come screen');
  } finally { t.restore(); }
});

test('F4: no reply drawn and none stored saves the first reply', async () => {
  const t = setup({ household: null, loads: [null] });
  try {
    t.show({ mode: 'ask' });
    t.byText(words.ask.yes).click();
    await settle();
    assert.deepEqual(t.log.saves, [{ answer: 'yes', coming: [true, true] }]);
  } finally { t.restore(); }
});

test('F4: a read with no clear answer carries on with the save', async () => {
  const t = setup({ household: said('yes', [true, true]), loads: [undefined] });
  try {
    t.show({ mode: 'ask', backTo: 'home' });
    t.byText(words.ask.no).click();
    await settle();
    assert.deepEqual(t.log.saves, [{ answer: 'no', coming: [false, false] }]);
  } finally { t.restore(); }
});

test('F4: while the household is read again the answers and Back hold still', async () => {
  const t = setup({ household: said('yes', [true, true]), loads: [] });
  try {
    let resolve;
    globalThis.sjFirst.store.load = () => { t.log.loads++; return new Promise(r => { resolve = r; }); };
    t.show({ mode: 'ask', backTo: 'home' });
    t.byText(words.ask.no).click();
    assert.equal(t.byText(words.ask.yes).disabled, true);
    t.byText(words.ask.back).click();
    assert.equal(t.log.homes, 0, 'Back waits for the read');
    resolve(said('yes', [true, true]));
    await settle();
    assert.equal(t.log.saves.length, 1);
  } finally { t.restore(); }
});

// Review findings: a stored answer equal to the one being sent is nothing to protect, and a slow read does not hold
// the save up for its full timeout.
test('F4 review: an answer already stored by a save whose reply was lost finishes, with the fireworks', async () => {
  const t = setup({ household: null, loads: [said('yes', [true, true], 8)] });
  try {
    let fireworks = 0;
    globalThis.sjFirst.fx = { show() { fireworks++; }, stop() {} };
    t.show({ mode: 'ask' });
    t.byText(words.ask.yes).click();
    await settle();
    assert.deepEqual(t.log.saves, [{ answer: 'yes', coming: [true, true] }], 'saved as before, not redrawn');
    assert.ok(t.byText(words.yes.title), 'the yes screen');
    assert.equal(fireworks, 1, 'still their first yes');
  } finally { t.restore(); }
});

test('F4 review: a partner who already gave exactly this answer does not stop the save', async () => {
  const t = setup({ household: said('yes', [true, true]), loads: [said('no', [false, false], 9)] });
  try {
    t.show({ mode: 'ask', backTo: 'home' });
    t.byText(words.ask.no).click();
    await settle();
    assert.deepEqual(t.log.saves, [{ answer: 'no', coming: [false, false] }]);
    assert.ok(t.byText(words.no.title), 'the can\'t-come screen');
  } finally { t.restore(); }
});

test('F4 review: a read that is slow to answer falls through to the save after a few seconds', async (c) => {
  const t = setup({ household: said('yes', [true, true]), loads: [] });
  try {
    c.mock.timers.enable({ apis: ['setTimeout'] });
    globalThis.sjFirst.store.load = () => { t.log.loads++; return new Promise(() => {}); };
    t.show({ mode: 'ask', backTo: 'home' });
    t.byText(words.ask.no).click();
    await settle();
    c.mock.timers.tick(3000);
    await settle();
    assert.equal(t.log.saves.length, 0, 'still reading');
    c.mock.timers.tick(2000);
    await settle();
    assert.deepEqual(t.log.saves, [{ answer: 'no', coming: [false, false] }], 'saved without waiting out the read');
  } finally { t.restore(); }
});
