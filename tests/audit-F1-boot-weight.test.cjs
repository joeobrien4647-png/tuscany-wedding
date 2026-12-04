const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
const OLD_SCRIPTS = /firebasejs\/[^"']*\/firebase-(app|auth|database)-compat\.js|js\/guest-registration\.js|js\/guest-welcome\.js/;

function head(search) {
  const code = html.match(/<script id="optional-head"[^>]*>([\s\S]*?)<\/script>/)[1];
  const window = {}, writes = [];
  const settings = { getAttribute: name => ({ 'data-book-enabled': 'false', 'data-intro-enabled': 'false', 'data-first-enabled': 'true' })[name] };
  vm.runInNewContext(code, { URLSearchParams, window, location: { pathname: '/', search, hash: '' },
    history: { state: null, replaceState() {} }, setTimeout() {},
    document: { currentScript: settings, write: s => writes.push(s), documentElement: { classList: { add() {} } } } });
  return window;
}

function writer(window) {
  const code = inline.find(code => OLD_SCRIPTS.test(code));
  assert.ok(code, 'the old page scripts are written from an inline script');
  const writes = [];
  vm.runInNewContext(code, { window, document: { write: s => writes.push(s) } });
  return writes.join('');
}

test('no plain script tag for the Firebase SDK or the old page scripts sits in the markup', () => {
  const markup = html.replace(/<script(\s[^>]*)?>[\s\S]*?<\/script>/g, (tag, attrs) => (attrs && /\bsrc=/.test(attrs) ? tag : ''));
  for (const tag of markup.match(/<script\b[^>]*>/g) || []) assert.doesNotMatch(tag, OLD_SCRIPTS, tag);
});

test('the head switch records the layer, and signin=1 or first=0 leave it unset', () => {
  assert.equal(head('').sjFirstOn, true);
  assert.equal(head('?w=fictional').sjFirstOn, true);
  assert.notEqual(head('?signin=1').sjFirstOn, true);
  assert.notEqual(head('?first=0').sjFirstOn, true);
});

test('the SDK and old page scripts are written only when the layer is off, in the old order with their hashes', () => {
  assert.equal(writer({ sjFirstOn: true }), '');
  const text = writer({});
  const order = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-database-compat.js', 'js/guest-registration.js', 'js/guest-welcome.js'];
  let last = -1;
  for (const name of order) {
    const at = text.indexOf(name);
    assert.ok(at > last, name);
    last = at;
  }
  const sdk = text.match(/<script\b[^>]*gstatic[^>]*>/g);
  assert.equal(sdk.length, 3);
  for (const tag of sdk) {
    assert.match(tag, /integrity="sha384-[A-Za-z0-9+/]{64}"/);
    assert.match(tag, /crossorigin="anonymous"/);
    assert.doesNotMatch(tag, /\b(async|defer)\b/, 'they must stay parser-blocking for the old sign-in block');
  }
});

test('the old sign-in block returns under the layer before it touches firebase', () => {
  const block = inline.at(-1);
  assert.ok(block.indexOf('sjFirstOn') >= 0 && block.indexOf('sjFirstOn') < block.indexOf('firebase.initializeApp'));
  const touched = [];
  const firebase = new Proxy({}, { get(_, key) { touched.push(key); throw new Error('firebase touched'); } });
  vm.runInNewContext(block, { window: { sjFirstOn: true }, firebase,
    document: { getElementById(id) { touched.push(id); return { hidden: false }; } } });
  assert.deepEqual(touched, []);
});

test('the hidden old hero and names image do not load eagerly', () => {
  for (const src of ['images/save-the-date/landscape-960.webp', 'images/save-the-date/names.svg']) {
    const tag = html.match(new RegExp('<img src="' + src.replace(/[.\/]/g, '\\$&') + '"[^>]*>'))[0];
    assert.match(tag, /\bloading="lazy"/, src);
  }
});
