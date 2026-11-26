// Plan the drive must not offer "Add <airport> to my reply": only the old front page reads ?into=,
// and with the invitation on, that page never shows, so the promise would be false.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js/getting-there.js'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/getting-there.json'), 'utf8'));

class Element {
  constructor(tag = 'div') { this.tag = tag; this.children = []; this.attrs = {}; this.style = {}; this.hidden = false; this.value = ''; this.listeners = {}; this.textContent = ''; this.innerHTML = ''; const classes = new Set(); this.classList = { toggle(n, on) { if (on === undefined) on = !classes.has(n); if (on) classes.add(n); else classes.delete(n); }, add(n) { classes.add(n); }, remove(n) { classes.delete(n); }, contains(n) { return classes.has(n); } }; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] || null; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k) { for (const fn of this.listeners[k] || []) fn({ target: this }); }
  getBoundingClientRect() { return { width: 350, height: 300, top: 1200, bottom: 1500 }; }
  scrollIntoView() {}
  focus() {}
  querySelector(sel) {
    if (sel === '.gt-calc-slot') return { parentNode: { replaceChild() {} } };
    if (sel === 'figcaption') return this.caption || null;
    return null;
  }
}

async function open(hash) {
  const ids = ['gt-svg','gt-map','gt-map-details','gt-card','gt-loading','gt-chips','gt-from','gt-from-note','gt-card-body','gt-calc','gt-reply-box','gt-reply','gt-reply-hint','gt-result','gt-status','gt-allow','gt-land','gt-day','gt-calc-hint','gt-sun','gt-sun-note','gt-stretch-summary','gt-coords','gt-satnav-note','gt-tips','gt-copy','gt-checked','gt-mini'];
  const nodes = Object.fromEntries(ids.map(id => [id, new Element()]));
  nodes['gt-map'].caption = new Element('figcaption');
  nodes['gt-day'].value = 'fri'; nodes['gt-land'].value = '12:00'; nodes['gt-allow'].value = '45';
  nodes['gt-calc'].hidden = nodes['gt-reply-box'].hidden = true;
  nodes['gt-reply'].setAttribute('href', 'index.html#card');
  const doc = {
    documentElement: { clientHeight: 844 },
    getElementById: id => nodes[id] || null,
    createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag),
    querySelectorAll: sel => sel === '.gt-chip' ? nodes['gt-chips'].children : [],
    querySelector: () => null
  };
  const win = { document: doc, innerHeight: 844, history: {}, console: { warn() {} }, matchMedia: q => ({ matches: q.includes('reduce') || q.includes('max-width') }) };
  const context = { window: win, document: doc, location: { hash }, history: { replaceState() {} }, navigator: {}, console: win.console,
    fetch: url => url.includes('getting-there-map') ? Promise.reject(Error('no map offline'))
      : Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(data)) }),
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
  vm.runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  return { nodes, win };
}

test('picking Pisa keeps the "add to my reply" box hidden and points nowhere new', async () => {
  const { nodes, win } = await open('');
  nodes['gt-chips'].children.find(c => c.getAttribute('data-code') === 'PSA').dispatch('click');
  assert.equal(win.__gtState().current, 'PSA');
  assert.equal(nodes['gt-calc'].hidden, false, 'the drive planner still opens');
  assert.equal(nodes['gt-reply-box'].hidden, true);
  assert.doesNotMatch(nodes['gt-reply'].getAttribute('href') || '', /into=/);
});

test('arriving with #PEG keeps the box hidden too', async () => {
  const { nodes, win } = await open('#PEG');
  assert.equal(win.__gtState().current, 'PEG');
  assert.equal(nodes['gt-reply-box'].hidden, true);
  assert.doesNotMatch(nodes['gt-reply'].getAttribute('href') || '', /into=/);
});

test('getting-there.js never builds an ?into= link', () => {
  assert.ok(!script.includes('into='), 'getting-there.js still builds an ?into= link');
});
