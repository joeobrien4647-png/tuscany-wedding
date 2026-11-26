// F2: a people list that did not arrive is an unclear lookup, never a household of one; and a phone that has seen
// the minute still keeps the invitation it opens. Invented names and tokens only.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/first/core.js');
const { words } = require('../js/first/words.js');
const { app } = require('../js/first/app.js');
const replyMod = require('../js/first/reply.js');

const TOKEN = 'tok_FAKEHOUSEHOLD02';
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

function link(invite, token) {
  const p = Promise.resolve(invite);
  p.token = token;
  p.remembered = 0;
  p.remember = () => { p.remembered++; };
  return p;
}

function boot({ seen, invite, token = invite ? invite.token : '', household = null }) {
  const calls = { shown: [], plays: [], marked: false, loads: 0, last: null, reloaded: false };
  let done = null;
  const first = Object.assign({}, core, {
    store: {
      seenMinute: () => seen,
      markSeen: () => { calls.marked = true; },
      load: () => { calls.loads++; return Promise.resolve(household); }
    },
    minute: { play: o => { calls.plays.push(o.quick ? 'quick' : 'full'); if (!o.quick) done = o.onDone; } },
    reply: { show: o => { calls.shown.push(o.mode); calls.last = o; }, clear() {} }
  });
  const l = link(invite, token);
  app.run({ first, host: { hidden: true }, link: l, location: { hostname: 'example.com', search: '' }, reload: () => { calls.reloaded = true; } });
  return { calls, link: l, finish: async () => { await settle(); if (done) { done(); await settle(); } } };
}
const last = calls => calls.shown[calls.shown.length - 1];

test('an invitation whose people did not arrive waits with a retry that loads the page again, and never asks', async () => {
  for (const people of [[], undefined, null, 'Alex']) {
    for (const seen of [true, false]) {
      const b = boot({ seen, invite: { token: TOKEN, display: 'Alex & Sam', lines: null, people } });
      await b.finish();
      assert.equal(last(b.calls), 'wait', JSON.stringify(people) + ' seen ' + seen);
      assert.equal(b.calls.last.failed, true);
      assert.ok(!b.calls.shown.includes('ask'), 'never the question');
      assert.ok(!b.calls.plays.includes('full'), 'no named minute without the people');
      assert.equal(b.calls.marked, false, 'not marked seen');
      assert.equal(b.link.remembered, 0, 'not remembered');
      b.calls.last.onRetry();
      assert.equal(b.calls.reloaded, true, 'retry asks invite.js for the people again');
    }
  }
});

test('a phone that has seen the minute keeps the invitation it opens', async () => {
  const b = boot({ seen: true, invite: { token: TOKEN, display: 'Alex & Sam', lines: null, people: ['Alex', 'Sam'] } });
  await settle();
  assert.equal(last(b.calls), 'ask');
  assert.equal(b.link.remembered, 1);
  const none = boot({ seen: true, invite: null, token: '' });
  await settle();
  assert.equal(none.link.remembered, 0, 'no invitation, nothing kept');
});

// A small stand-in for the page, enough for the question screen.
function fakeDom() {
  const make = tag => {
    const e = {
      tagName: String(tag).toUpperCase(), className: '', children: [], attrs: {}, parentNode: null, hidden: false, disabled: false,
      textContent: '', listeners: {},
      setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; },
      addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
      click() { if (!this.disabled) (this.listeners.click || []).forEach(fn => fn({})); },
      focus() {}
    };
    e.classList = {
      list: () => e.className.split(' ').filter(Boolean),
      add(c) { if (!this.contains(c)) e.className = this.list().concat(c).join(' '); },
      remove(c) { e.className = this.list().filter(x => x !== c).join(' '); },
      contains(c) { return this.list().includes(c); }
    };
    return e;
  };
  const all = (e, cls, out = []) => { if (e.classList.contains(cls)) out.push(e); e.children.forEach(x => all(x, cls, out)); return out; };
  return { doc: { createElement: make }, make, all };
}

test('the question saves nothing when the household has no people list', async () => {
  const dom = fakeDom(), before = globalThis.document, saves = [];
  globalThis.document = dom.doc;
  const prev = globalThis.sjFirst;
  globalThis.sjFirst = Object.assign({}, core, replyMod, {
    words,
    store: { load: () => Promise.resolve(null), saveReply: (t, c) => { saves.push(c); return Promise.resolve(true); } }
  });
  try {
    for (const people of [[], undefined, null]) {
      const host = dom.make('div');
      const ctx = { invite: { token: TOKEN, display: 'Alex & Sam', people }, household: null, now: () => Date.UTC(2026, 11, 20) };
      replyMod.reply.show({ root: host, ctx, mode: 'ask' });
      const gold = dom.all(host, 'fr-gold')[0];
      assert.ok(gold, 'the yes button is there');
      gold.click();
      dom.all(host, 'fr-ghost').forEach(b => b.click());
      await settle();
      replyMod.reply.clear();
    }
    assert.deepEqual(saves, [], 'no reply saved for a household with no people');
    const host = dom.make('div');
    replyMod.reply.show({ root: host, ctx: { invite: { token: TOKEN, people: ['Alex', 'Sam'] }, household: null, now: () => Date.UTC(2026, 11, 20) }, mode: 'ask' });
    dom.all(host, 'fr-gold')[0].click();
    await settle();
    assert.deepEqual(saves, [{ answer: 'yes', coming: [true, true] }], 'a real household still saves');
    replyMod.reply.clear();
  } finally {
    if (before === undefined) delete globalThis.document; else globalThis.document = before;
    globalThis.sjFirst = prev;
  }
});
