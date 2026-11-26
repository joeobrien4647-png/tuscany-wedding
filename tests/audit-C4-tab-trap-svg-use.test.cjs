// The card's Tab trap must only hold controls a guest can reach. The envelope seal art carries SVG <use href>,
// which a bare [href] selector matched: the trap cancelled Tab and tried to focus the <use>, so focus never moved.
// Drives the real frame on a small stand-in page with an invented envelope panel.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { words } = require('../js/first/words.js');
const c = require('../js/first/cards.js');

const ONE = { token: 'tCardsOne000004cc', display: 'Robin Ash', people: ['Robin Ash'] };
const NOV = Date.UTC(2026, 10, 10, 12);

// ---- a stand-in page: only what the frame touches, with a small CSS matcher for the trap's selector ----
function page() {
  const keys = [];
  const doc = { activeElement: null, addEventListener(k, fn) { if (k === 'keydown') keys.push(fn); }, getElementById() { return null; } };
  // What a browser lets focus() land on: links and areas with href, form controls, and anything with a tabindex.
  const canFocus = n => n.attrs.tabindex != null || ['button', 'input', 'select', 'textarea'].includes(n.tag) ||
    (['a', 'area'].includes(n.tag) && n.attrs.href != null);
  const attrOk = (n, a) => {
    const m = /^([\w-]+)(?:="([^"]*)")?$/.exec(a);
    const v = n.tag === 'button' && m[1] === 'disabled' ? (n.disabled ? '' : null) : n.attrs[m[1]];
    return v != null && (m[2] === undefined || v === m[2]);
  };
  const matchOne = (n, sel) => {
    if (sel.trim()[0] === '.') return String(n.className).split(' ').includes(sel.trim().slice(1));
    const m = /^([a-z]*)(.*)$/.exec(sel.trim());
    if (m[1] && m[1] !== n.tag) return false;
    const parts = m[2].match(/:not\(\[[^\]]+\]\)|\[[^\]]+\]/g) || [];
    if (parts.join('') !== m[2]) throw new Error('selector part not understood: ' + sel);
    return parts.every(p => (p.startsWith(':not(') ? !attrOk(n, p.slice(6, -2)) : attrOk(n, p.slice(1, -1))));
  };
  const make = tag => {
    const n = {
      tag: String(tag).toLowerCase(), className: '', children: [], attrs: {}, parentNode: null, hidden: false, disabled: false,
      isConnected: true, inert: false, focusTries: 0,
      style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
      set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html || ''; },
      set tabIndex(v) { this.attrs.tabindex = String(v); },
      set textContent(v) { this._text = String(v); }, get textContent() { return this._text || ''; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      removeAttribute(k) { delete this.attrs[k]; },
      appendChild(ch) { ch.parentNode = this; this.children.push(ch); return ch; },
      removeChild(ch) { this.children = this.children.filter(x => x !== ch); ch.parentNode = null; return ch; },
      addEventListener() {},
      getClientRects() { return this.hidden ? [] : [{}]; },
      focus() { this.focusTries++; if (canFocus(this)) doc.activeElement = this; },
      all() { return this.children.reduce((out, ch) => out.concat([ch], ch.all()), []); },
      querySelectorAll(sel) { return this.all().filter(x => sel.split(',').some(s => matchOne(x, s))); }
    };
    return n;
  };
  doc.createElement = make;
  const find = (e, cls) => (String(e.className).split(' ').includes(cls) ? e : e.children.map(x => find(x, cls)).find(Boolean) || null);
  const press = (key, shiftKey) => {
    const e = { key, shiftKey: !!shiftKey, cancelled: false, preventDefault() { this.cancelled = true; } };
    keys.forEach(fn => fn(e));
    return e;
  };
  return { doc, make, find, press };
}

// One page for every test: the frame adds its keydown listener once, to the first document it sees.
const P = page();

// Opens the envelope card with a panel that holds seal art (svg > use[href]) before a link, like home.js builds it.
function openPanel(t) {
  const p = P, first = globalThis.sjFirst;
  const before = { document: globalThis.document, words: first.words, envelopeCard: first.envelopeCard };
  t.after(() => {
    c.cards.close({ quiet: true });
    if (before.document === undefined) delete globalThis.document; else globalThis.document = before.document;
    first.words = before.words;
    first.envelopeCard = before.envelopeCard;
  });
  globalThis.document = p.doc;
  first.words = words;
  const parts = {};
  first.envelopeCard = {
    build: card => {
      card.heading('Your room');
      const svg = p.make('svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      parts.use = svg.appendChild(p.make('use'));
      parts.use.setAttribute('href', '#seal');
      card.body.appendChild(svg);
      parts.link = card.body.appendChild(p.make('a'));
      parts.link.setAttribute('href', 'data:text/calendar,x');
    }
  };
  const host = p.make('div');
  assert.equal(c.cards.open('envelope', { invite: ONE, household: { reply: { answer: 'yes', coming: [true], at: 1 } }, now: () => NOV },
    { root: host, data: 'room' }), true);
  parts.heading = p.find(host, 'fc-t');
  parts.close = p.find(host, 'fc-close');
  return { p, host, ...parts };
}

test('the trap never offers the seal art: no <use> in its list, and Tab from the heading reaches the link', t => {
  const { p, heading, use, link } = openPanel(t);
  assert.equal(p.doc.activeElement, heading, 'the card opens on its heading');
  const e = p.press('Tab');
  assert.equal(use.focusTries, 0, 'the trap tried to focus the <use> in the seal');
  assert.equal(p.doc.activeElement, link, 'Tab from the heading moves to the link');
  assert.ok(e.cancelled, 'the trap moved focus itself');
});

test('the trap still wraps between the link and the close control, both ways', t => {
  const { p, use, link, close } = openPanel(t);
  p.press('Tab');
  assert.equal(p.doc.activeElement, link);
  close.focus();
  assert.ok(p.press('Tab').cancelled);
  assert.equal(p.doc.activeElement, link, 'Tab from the close control wraps to the link');
  assert.ok(p.press('Tab', true).cancelled);
  assert.equal(p.doc.activeElement, close, 'Shift+Tab from the link wraps to the close control');
  assert.equal(use.focusTries, 0);
});
