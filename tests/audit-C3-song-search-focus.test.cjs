// The song search shows it is working and drops a stale failure line; Add, Me too and Remove keep the guest's place
// and every action names its song. Drives the real Songs card on a small stand-in page.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const songsCard = require('../js/first/songs-card.js');
const { words } = require('../js/first/words.js');

// Invented household, code and songs only.
const TOKEN = 'tok_AUDITc3abcdefgh01';
const CODE = 'testcode00000000c301';
const A = { id: '9300000001', title: 'Alpha', artist: 'Band One' };
const B = { id: '9300000002', title: 'Bravo', artist: 'Band Two' };
const YES = { answer: 'yes', coming: [true], at: 1 };
const OPEN = Date.UTC(2026, 10, 10, 12);
const found = s => ({ ...s, link: 'https://music.example/' + s.id });
const W = words.songs;
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

// ---- a stand-in page: only what the card touches ----
const doc = { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} };
class Node {
  constructor(tag) {
    this.tag = tag; this.children = []; this.parent = null; this.className = ''; this.dataset = {}; this.attrs = {};
    this.listeners = {}; this.disabled = false; this.hidden = false; this.value = ''; this.id = ''; this._text = '';
    const self = this;
    this.classList = {
      list: () => self.className.split(' ').filter(Boolean),
      add(c) { if (!this.list().includes(c)) self.className = this.list().concat(c).join(' '); },
      remove(c) { self.className = this.list().filter(x => x !== c).join(' '); },
      toggle(c, on) { if (on) this.add(c); else this.remove(c); },
      contains(c) { return this.list().includes(c); }
    };
  }
  set textContent(v) { this.children.forEach(c => { c.parent = null; }); this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  get childNodes() { return this.children; }
  appendChild(c) { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] = this.listeners[k] || []).push(fn); }
  dispatch(k, e) { (this.listeners[k] || []).forEach(fn => fn(Object.assign({ target: this, preventDefault() {} }, e))); }
  click() { if (!this.disabled) this.dispatch('click'); }
  focus() { if (!this.disabled) doc.activeElement = this; }
  blur() { if (doc.activeElement === this) doc.activeElement = doc.body; }
  contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  all() { return this.children.reduce((out, c) => out.concat([c], c.all()), []); }
  querySelectorAll(sel) {
    const one = s => n => (s[0] === '.' ? n.classList.contains(s.slice(1)) : n.tag === s);
    const any = sel.split(',').map(s => one(s.trim()));
    return this.all().filter(n => any.some(f => f(n)));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
doc.createElement = tag => new Node(tag);
doc.createElementNS = (ns, tag) => new Node(tag);
doc.body = new Node('body');

// Opens the card for a household that said yes, holding `mine`, with `search` standing in for Apple's search.
// `others` maps another household's code to the ids it picked.
async function open(search, mine, others) {
  const saved = globalThis.document;
  globalThis.document = doc;
  doc.activeElement = doc.body;
  let household = { reply: YES, pub: CODE, songs: mine && mine.length ? { at: 1, list: mine.slice() } : undefined };
  const store = {
    load: () => Promise.resolve(JSON.parse(JSON.stringify(household))),
    loadBoard: () => Promise.resolve({ picks: { ...(others || {}), ...(household.songs ? { [CODE]: household.songs.list.map(s => s.id) } : {}) }, hidden: {} }),
    saveBoard: () => Promise.resolve(true),
    claimPub: () => Promise.resolve(CODE),
    saveSongs: (tok, list) => { household = { ...household, songs: list.length ? { at: 2, list } : undefined }; return Promise.resolve(true); }
  };
  const apple = { search, lookup: ids => Promise.resolve(Object.fromEntries(ids.map(id => [id, found([A, B].find(s => s.id === id))]))) };
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const host = el('div'), body = host.appendChild(el('div'));
  const ctx = { invite: { token: TOKEN }, household: JSON.parse(JSON.stringify(household)), now: () => OPEN };
  const first = { sound: null, store, apple, home: {} };
  songsCard.build({ ctx, w: words, first, el, button, body, host, heading() {}, rise: e => e, onClose() {}, live: () => true, close() {} });
  await settle();
  const page = {
    body,
    input: () => body.querySelector('.sg-search'),
    results: () => body.querySelector('.sg-results'),
    err: () => body.querySelector('.sg-err'),
    search(text) { const i = page.input(); i.value = text; i.dispatch('keydown', { key: 'Enter' }); },
    byId: id => host.all().find(n => n.id === id) || null,
    done() { globalThis.document = saved; }
  };
  return page;
}

test('while Apple is out the results show the wait line, and no old message stays', async () => {
  let release;
  const page = await open(() => new Promise(r => { release = r; }));
  try {
    page.search('abba');
    assert.match(page.results().textContent, new RegExp(words.wait.line), 'the guest sees the search is working');
    assert.equal(page.err().textContent, '');
    await settle();
    release([found(A)]);
    await settle();
    assert.doesNotMatch(page.results().textContent, new RegExp(words.wait.line));
    assert.match(page.results().textContent, /Alpha/);
  } finally { page.done(); }
});

test('a search that failed and then works on a retry of the same words drops the failure line', async () => {
  let n = 0;
  const page = await open(() => (++n === 1 ? Promise.reject(new Error('403')) : Promise.resolve([found(A)])));
  try {
    page.search('abba');
    await settle();
    assert.equal(page.err().textContent, W.searchFailed);
    page.search('abba');
    await settle();
    assert.equal(n, 2);
    assert.match(page.results().textContent, /Alpha/);
    assert.equal(page.err().textContent, '', 'no "could not search" over results that came back');
    assert.equal(page.err().hidden, true);
  } finally { page.done(); }
});

test('the results are a polite live region, so the wait line, Nothing found and new results are read', async () => {
  const page = await open(() => Promise.resolve([]));
  try {
    assert.equal(page.results().getAttribute('aria-live'), 'polite');
    page.search('zzzz');
    await settle();
    assert.equal(page.results().textContent, W.none);
    assert.equal(page.results().getAttribute('aria-live'), 'polite');
  } finally { page.done(); }
});

test('after Add, focus lands on a control for that song, and the result list is not read out again', async () => {
  const page = await open(() => Promise.resolve([found(A), found(B)]));
  try {
    page.search('band');
    await settle();
    const add = page.results().querySelectorAll('.sg-add').find(b => b.getAttribute('aria-describedby') && page.byId(b.getAttribute('aria-describedby')).textContent === 'Alpha');
    assert.ok(add, 'an Add for Alpha');
    add.focus();
    add.click();
    await settle();
    const now = doc.activeElement;
    assert.ok(now && now !== doc.body && page.body.contains(now), 'focus stays in the card');
    assert.equal(now.dataset.song, A.id, 'focus is on a control carrying Alpha\'s id');
    assert.equal(now.disabled, false);
    assert.equal(page.results().getAttribute('aria-live'), 'off', 'a repaint after a change is not a new search');
  } finally { page.done(); }
});

test('after Remove, focus lands on a control for that song or on the Your songs heading, never on the page', async () => {
  const page = await open(() => Promise.resolve([found(A)]), [A, B]);
  try {
    const remove = page.body.querySelectorAll('.sg-remove').find(b => b.dataset.song === B.id);
    assert.ok(remove);
    remove.focus();
    remove.click();
    await settle();
    const now = doc.activeElement;
    assert.ok(now && now !== doc.body && page.body.contains(now), 'focus stays in the card');
    assert.ok(now.dataset.song === B.id || now.textContent === W.yours, 'on Bravo or the Your songs heading');
    if (now.textContent === W.yours) assert.equal(now.tabIndex, -1);
  } finally { page.done(); }
});

test('every Add, Me too, Remove and Apple Music control is described by its song\'s title', async () => {
  const page = await open(() => Promise.resolve([found(A), found(B)]), [A]);
  try {
    page.search('band');
    await settle();
    const controls = page.body.querySelectorAll('button').filter(b => /sg-(add|metoo|remove)/.test(b.className))
      .concat(page.body.querySelectorAll('.sg-apple'));
    assert.ok(controls.length >= 5, String(controls.length));
    assert.ok(controls.some(b => b.classList.contains('sg-add')));
    const ids = new Set();
    for (const c of controls) {
      const id = c.getAttribute('aria-describedby');
      assert.ok(id, c.className + ' has no description');
      const t = page.byId(id);
      assert.ok(t && t.classList.contains('sg-title'), c.className + ' points at ' + id);
      assert.ok(['Alpha', 'Bravo'].includes(t.textContent));
      ids.add(id);
    }
    const titles = page.body.querySelectorAll('.sg-title').map(t => t.id);
    assert.equal(new Set(titles).size, titles.length, 'each title has its own id');
  } finally { page.done(); }
});

// ---- review findings ----
const wait = ms => new Promise(r => setTimeout(r, ms));
const OTHER = 'testcode00000000c302';

test('after removing the last song, focus lands on the first control on the board, which Tab moves on from', async () => {
  const page = await open(() => Promise.resolve([]), [A], { [OTHER]: [B.id] });
  try {
    const remove = page.body.querySelector('.sg-remove');
    assert.ok(remove);
    remove.focus();
    remove.click();
    await settle();
    assert.equal(page.body.querySelectorAll('.sg-remove').length, 0, 'no song left to remove');
    const now = doc.activeElement, board = page.body.querySelector('.sg-board');
    assert.ok(board.contains(now), 'focus is on the board itself, not its heading (tabindex -1, outside the card Tab trap)');
    const first = board.querySelectorAll('.sg-play, .sg-apple, .sg-btn').find(b => !b.disabled);
    assert.equal(now, first, 'the first control on the board, as Tab from the heading would reach');
  } finally { page.done(); }
});

test('after removing the last song with nothing on the board, focus falls back to the board heading', async () => {
  const page = await open(() => Promise.resolve([]), [A]);
  try {
    const remove = page.body.querySelector('.sg-remove');
    remove.focus();
    remove.click();
    await settle();
    assert.equal(doc.activeElement.textContent, W.board);
    assert.equal(doc.activeElement.tabIndex, -1);
  } finally { page.done(); }
});

test('the results are a live region again soon after a quiet repaint, before the next search', async () => {
  const page = await open(() => Promise.resolve([found(A), found(B)]));
  try {
    page.search('band');
    await settle();
    page.results().querySelectorAll('.sg-add')[0].click();
    await settle();
    assert.equal(page.results().getAttribute('aria-live'), 'off', 'the quiet rebuild is not read out');
    await wait(400);
    assert.equal(page.results().getAttribute('aria-live'), 'polite', 'live already when the next search changes it');
  } finally { page.done(); }
});

test('a change while a search is out leaves the wait line and the live region alone', async () => {
  let release;
  const page = await open(() => new Promise(r => { release = r; }), [A]);
  try {
    page.search('abba');
    const line = page.results().children[0];
    assert.match(line.textContent, new RegExp(words.wait.line));
    page.body.querySelector('.sg-remove').click();
    await settle();
    assert.equal(page.results().children[0], line, 'the same wait line, not rebuilt');
    assert.equal(page.results().getAttribute('aria-live'), 'polite');
    release([found(B)]);
    await settle();
    assert.match(page.results().textContent, /Bravo/);
    assert.equal(page.results().getAttribute('aria-live'), 'polite');
  } finally { page.done(); }
});
