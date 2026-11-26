// Separate Getting there tickets: nobody is on two tickets, ticket 0 always covers someone, and one ticket's
// somewhere-else airport never fills in the next ticket. Drives the real card on a small stand-in page.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const card = require('../js/first/travel-card.js');
const { words } = require('../js/first/words.js');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'));
const TOKEN = 'tok_AUDITc2abcdefgh01';
const FILES = { 'data/getting-there.json': read('data/getting-there.json'), 'data/getting-there-wide.json': read('data/getting-there-wide.json'), 'data/flight-prices.json': read('data/flight-prices.json') };

// ---- a stand-in page: only what the card touches ----
class Node {
  constructor(tag) {
    this.tag = tag; this.children = []; this.parent = null; this.className = ''; this.dataset = {}; this.attrs = {};
    this.listeners = {}; this.disabled = false; this.hidden = false; this.value = ''; this.scrollTop = 0; this._text = '';
  }
  set textContent(v) { this.children.forEach(c => { c.parent = null; }); this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(k, fn) { (this.listeners[k] = this.listeners[k] || []).push(fn); }
  dispatch(k, e) { (this.listeners[k] || []).forEach(fn => fn(Object.assign({ target: this, preventDefault() {} }, e))); }
  click() { if (!this.disabled) this.dispatch('click'); }
  focus() { doc.activeElement = this; }
  contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  all() { return this.children.reduce((out, c) => out.concat([c], c.all()), []); }
  querySelectorAll(sel) {
    const tests = sel.split(',').map(s => s.trim()).map(function (s) {
      const k = /^\[data-k="(.+)"\]$/.exec(s);
      if (k) return n => n.dataset.k === k[1];
      if (s[0] === '.') return n => n.className.split(' ').indexOf(s.slice(1)) >= 0;
      return n => n.tag === s;
    });
    return this.all().filter(n => tests.some(t => t(n)));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
const doc = { activeElement: null, createElement: tag => new Node(tag) };

function fakeStore(start) {
  let copy = JSON.parse(JSON.stringify(start || { draft: null, tickets: [] }));
  return {
    saveTicket: () => Promise.resolve(true),
    removeTicket: () => Promise.resolve(true),
    travelCopy: {
      read: () => JSON.parse(JSON.stringify(copy)),
      write(token, next) { copy = JSON.parse(JSON.stringify(next)); }
    }
  };
}
const settle = () => new Promise(r => setImmediate(r));

// Opens the card for a household of three who are all coming, with `start` as the phone's copy.
async function open(start) {
  const saved = { document: globalThis.document, fetch: globalThis.fetch };
  globalThis.document = doc;
  globalThis.fetch = url => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(FILES[url]))) });
  card.forgetData();
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const body = el('div');
  const ctx = { invite: { token: TOKEN, people: ['Ana', 'Ben', 'Cal'] }, household: { reply: { answer: 'yes', coming: [true, true, true], at: 1 } }, now: () => Date.UTC(2026, 11, 20) };
  const store = fakeStore(start);
  const first = { sound: null, store, home: {}, travelMap: { create: () => ({ onPick() {}, show() {}, destroy() {} }) } };
  card.build({ ctx, w: words, first, el, button, body, heading() {}, onClose() {}, host: el('div'), close() {} });
  await settle(); await settle();
  const tray = body.querySelector('.tc-tray');
  const page = {
    tray,
    find: k => tray.querySelector('[data-k="' + k + '"]'),
    keys: prefix => tray.all().map(n => n.dataset.k).filter(k => k && k.startsWith(prefix)),
    tap(k) { const b = page.find(k); assert.ok(b, 'no control ' + k + ' in ' + page.keys('')); b.click(); },
    title: () => tray.querySelector('h3').textContent,
    box: i => body.querySelectorAll('.tc-f')[i],
    done() { globalThis.document = saved.document; globalThis.fetch = saved.fetch; card.forgetData(); }
  };
  return page;
}

const base = { from: 'ROAD', last: 'own', arrive: 'fri', leave: 'mon' };
const T = words.travel;

test('with a separate ticket for Ben and Cal, no further separate ticket is offered', async () => {
  const page = await open({ draft: null, tickets: [base, { ...base, arrive: 'thu', who: [false, true, true] }] });
  try {
    assert.equal(page.title(), T.stamped.title);
    // Only Ana is left for ticket 0, so another separate ticket would leave ticket 0 covering nobody.
    assert.equal(page.find('another'), null, 'no "someone travelling separately" once one uncovered person remains');
  } finally { page.done(); }
});

test('with one separate ticket for Cal, the who tray offers Ana and Ben, and never both', async () => {
  const page = await open({ draft: null, tickets: [base, { ...base, arrive: 'thu', who: [false, false, true] }] });
  try {
    page.tap('another');
    assert.equal(page.title(), T.stamped.who);
    assert.deepEqual(page.keys('p-'), ['p-0', 'p-1']);
    page.tap('p-1');
    assert.equal(page.find('who-next').disabled, false);
    page.tap('p-0');
    assert.equal(page.find('who-next').disabled, true, 'picking everyone left would empty ticket 0');
  } finally { page.done(); }
});

test('canAddAnother counts people, not tickets', async () => {
  const page = await open({ draft: null, tickets: [base] });
  try {
    assert.ok(page.find('another'), 'three people on ticket 0: another is offered');
    page.tap('another');
    assert.deepEqual(page.keys('p-'), ['p-0', 'p-1', 'p-2']);
  } finally { page.done(); }
});

test('a separate ticket starts with an empty somewhere-else airport, not the last ticket\'s', async () => {
  const page = await open({ draft: null, tickets: [] });
  try {
    page.tap('k-ABROAD');
    page.tap('other');
    const input = page.find('other-text');
    input.value = 'Ancona';
    input.dispatch('input');
    page.tap('other-done');
    page.tap(page.keys('last-')[0]);
    page.tap('arr-fri');
    page.tap('lea-mon');
    page.tap('stamp');
    await settle(); await settle();
    assert.equal(page.title(), T.stamped.title);
    page.tap('another');
    page.tap('p-2');
    page.tap('who-next');
    page.tap('k-ABROAD');
    page.tap('other');
    assert.equal(page.find('other-text').value, '', 'Cal\'s ticket must not open with Ancona filled in');
    assert.equal(page.find('other-done').disabled, true);
  } finally { page.done(); }
});

test('viewing a ticket with its own somewhere-else airport shows that airport, not one typed for another ticket', async () => {
  const away = { from: 'ABROAD', to: 'OTHER', last: 'hire', arrive: 'fri', leave: 'mon' };
  const page = await open({ draft: null, tickets: [{ ...away, toText: 'Ancona' }, { ...away, toText: 'Rimini', who: [false, false, true] }] });
  try {
    page.tap('change');
    page.box(1).click();
    page.tap('other');
    assert.equal(page.find('other-text').value, 'Ancona');
    page.find('other-text').value = 'Ancona port';
    page.find('other-text').dispatch('input');
    page.tap('back');
    page.tap('back');
    page.tap('t-1');
    page.tap('change');
    page.box(1).click();
    page.tap('other');
    assert.equal(page.find('other-text').value, 'Rimini');
  } finally { page.done(); }
});
