// With the invitation layer on, the old page is hidden. If the layer never starts (weak signal, a script that failed), the guest gets a reload note, not a blank page.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'first.css'), 'utf8');

function el(tag) {
  return { tag, children: [], attrs: {}, parentNode: null, textContent: '', hidden: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; return c; } };
}
function boot(search = '') {
  const head = html.match(/<script id="optional-head"[^>]*>([\s\S]*?)<\/script>/)[1];
  const timers = [], intervals = [], reloads = [];
  const host = el('div'); host.hidden = true;
  const body = el('body');
  const config = { getAttribute: n => ({ 'data-book-enabled': 'false', 'data-intro-enabled': 'false', 'data-first-enabled': 'true' })[n] };
  const document = { currentScript: config, write() {}, body: null, documentElement: { classList: { add() {} } },
    getElementById: id => (id === 'first' && document.body ? host : null), createElement: el };
  const ctx = { URLSearchParams, window: {}, document, history: { replaceState() {} },
    location: { pathname: '/', search, hash: '', reload: () => reloads.push(1) },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    setInterval: (fn, ms) => { intervals.push({ fn, ms, on: true }); return intervals.length; },
    clearInterval: id => { if (intervals[id - 1]) intervals[id - 1].on = false; } };
  vm.runInNewContext(head, ctx);
  const due = () => { const t = timers.shift(); assert.ok(t, 'a timer is waiting'); t.fn(); return t; };
  const tick = () => intervals.filter(i => i.on).forEach(i => i.fn());
  return { host, body, document, timers, due, tick, reloads, note: () => body.children.find(c => c.id === 'first-slow') };
}

test('a layer that has not started after about 10 s shows a reload note', () => {
  const b = boot();
  b.document.body = b.body;
  const t = b.due();
  assert.ok(t.ms >= 8000 && t.ms <= 12000, 'waits about 10 s, got ' + t.ms);
  const note = b.note();
  assert.ok(note, 'note shown');
  assert.equal(note.attrs.role, 'alert');
  const text = JSON.stringify(note.children.map(c => c.textContent));
  assert.match(text, /check your signal/i);
  const button = note.children.find(c => c.tag === 'button');
  assert.ok(button && /reload/i.test(button.textContent));
  button.onclick();
  assert.equal(b.reloads.length, 1);
});

test('the note goes away once the invitation appears', () => {
  const b = boot();
  b.document.body = b.body;
  b.due();
  assert.ok(b.note());
  b.host.hidden = false;
  b.tick();
  assert.equal(b.note(), undefined);
});

test('no note when the invitation started in time', () => {
  const b = boot();
  b.document.body = b.body;
  b.host.hidden = false;
  b.due();
  assert.equal(b.note(), undefined);
});

test('if the page body is not there yet, it checks again rather than giving up', () => {
  const b = boot();
  b.due();
  assert.equal(b.timers.length, 1, 'tries again');
  b.document.body = b.body;
  b.due();
  assert.ok(b.note());
});

test('first.css lets the note show while the rest of the old page stays hidden', () => {
  const hide = css.indexOf('html.first-on body > :not(#first)'), show = css.indexOf('html.first-on body > #first-slow');
  assert.ok(hide >= 0 && show > hide, 'the note rule comes after the hide rule, with the same weight');
  assert.match(css.slice(show, css.indexOf('}', show)), /display:\s*flex/);
});
