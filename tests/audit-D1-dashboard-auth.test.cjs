const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dashboard = fs.readFileSync(path.join(__dirname, '../dashboard.html'), 'utf8');
const script = dashboard.match(/<script type="text\/babel">([\s\S]*?)<\/script>/)[1];
const authGate = script.slice(script.indexOf('function AuthGate()'), script.indexOf('ReactDOM.createRoot'));

// Every useStorage key that is kept in this browser's localStorage (no noCache option).
const cachedKeys = script.split('\n')
  .filter(line => /useStorage\("/.test(line) && !/noCache:\s*true/.test(line))
  .map(line => line.match(/useStorage\("([^"]+)"/)[1]);

function loadSignOut() {
  const keys = script.match(/const CACHED_KEYS = \[[\s\S]*?\];/);
  const fn = script.match(/async function signOutDashboard\(\) \{[\s\S]*?\n    \}/);
  assert.ok(keys, 'dashboard declares CACHED_KEYS');
  assert.ok(fn, 'dashboard has an async signOutDashboard()');
  const store = new Map();
  const calls = [];
  const sandbox = {
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    firebase: { auth: () => ({ signOut: () => { calls.push('signOut'); return Promise.resolve(); } }) },
  };
  vm.createContext(sandbox);
  vm.runInContext(keys[0] + '\n' + fn[0] + '\nthis.signOutDashboard = signOutDashboard;', sandbox);
  return { sandbox, store, calls };
}

test('D1: the dashboard keeps planning data in localStorage under known keys', () => {
  assert.ok(cachedKeys.includes('wedding-guests-v4'));
  assert.ok(cachedKeys.length >= 20, 'found ' + cachedKeys.length);
});

test('D1: signing out calls firebase.auth().signOut() and clears every cached key and sj-admin', async () => {
  const { sandbox, store, calls } = loadSignOut();
  for (const k of cachedKeys) store.set(k, '{"x":1}');
  store.set('sj-admin', '1');
  store.set('unrelated', 'keep');
  await sandbox.signOutDashboard();
  assert.deepEqual(calls, ['signOut']);
  for (const k of cachedKeys) assert.equal(store.has(k), false, k + ' left in localStorage');
  assert.equal(store.has('sj-admin'), false);
  assert.equal(store.get('unrelated'), 'keep');
});

test('D1: the cached data is cleared even if signOut fails', async () => {
  const { sandbox, store } = loadSignOut();
  sandbox.firebase = { auth: () => ({ signOut: () => Promise.reject(new Error('offline')) }) };
  store.set('wedding-guests-v4', '[]');
  store.set('sj-admin', '1');
  await sandbox.signOutDashboard().catch(() => {});
  assert.equal(store.has('wedding-guests-v4'), false);
  assert.equal(store.has('sj-admin'), false);
});

test('D1: the dashboard header has a Sign out button wired to signOutDashboard', () => {
  const header = script.slice(script.indexOf('function WeddingDashboard('), script.indexOf('function AuthGate()'));
  assert.match(header, /onClick=\{signOutDashboard\}[^>]*>Sign out<\/button>/);
});

test('D1: AuthGate reads admins/<uid> before rendering WeddingDashboard', () => {
  const read = authGate.search(/\.ref\("admins\/" \+ user\.uid\)\.once\("value"\)/);
  assert.ok(read > 0, 'AuthGate reads admins/<uid> once');
  assert.match(authGate, /if \(user && admin === true\) return <WeddingDashboard authUser=\{user\} \/>;/);
  assert.doesNotMatch(authGate, /if \(user\) return <WeddingDashboard/);
});

test('D1: a signed-in account that is not an admin sees the failure line and Sign out, not the dashboard', () => {
  const denied = authGate.slice(authGate.indexOf('if (user && admin === false)'));
  assert.ok(authGate.includes('if (user && admin === false)'));
  assert.match(denied, /Check you are signed in as an admin/);
  assert.match(denied, /onClick=\{signOutDashboard\}[^>]*>Sign out<\/button>/);
});

test('D1: sj-admin is set only after the admin check succeeds', () => {
  const read = authGate.indexOf('.ref("admins/" + user.uid)');
  const set = authGate.indexOf('localStorage.setItem("sj-admin", "1")');
  assert.ok(read > 0 && set > read, 'setItem("sj-admin") follows the admins read');
  assert.equal(script.split('localStorage.setItem("sj-admin"').length - 1, 1, 'set in one place only');
});
