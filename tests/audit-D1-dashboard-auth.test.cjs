const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dashboard = fs.readFileSync(path.join(__dirname, '../dashboard.html'), 'utf8');
const script = dashboard.match(/<script type="text\/babel">([\s\S]*?)<\/script>/)[1];
const authGate = script.slice(script.indexOf('function AuthGate()'), script.indexOf('ReactDOM.createRoot'));
const adminWatchMatch = script.match(/const ADMIN_CHECK_WAIT_MS = \d+;\s*function watchAdmin\(uid, report\) \{[\s\S]*?\n    \}/);
const adminWatch = adminWatchMatch ? adminWatchMatch[0] : '';

// Every useStorage key that is kept in this browser's localStorage (no noCache option).
const cachedKeys = script.split('\n')
  .filter(line => /useStorage\("/.test(line) && !/noCache:\s*true/.test(line))
  .map(line => line.match(/useStorage\("([^"]+)"/)[1]);

function loadSignOut() {
  const keys = script.match(/const CACHED_KEYS = \[[\s\S]*?\];/);
  const pending = script.match(/const pendingWrites = new Set\(\);\s*function trackWrite\(p\) \{[\s\S]*?\n    \}/);
  const fn = script.match(/async function signOutDashboard\(\) \{[\s\S]*?\n    \}/);
  assert.ok(keys, 'dashboard declares CACHED_KEYS');
  assert.ok(pending, 'dashboard tracks pending writes with trackWrite()');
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
  vm.runInContext(keys[0] + '\n' + pending[0] + '\n' + fn[0] + '\nthis.signOutDashboard = signOutDashboard; this.trackWrite = trackWrite;', sandbox);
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
  assert.match(adminWatch, /\.ref\("admins\/" \+ uid\)\.once\("value"\)/, 'watchAdmin reads admins/<uid> once');
  assert.match(authGate, /return watchAdmin\(uid, ok => setAdminCheck\(\{ uid, ok \}\)\);/, 'AuthGate runs watchAdmin for the signed-in uid');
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
  const read = adminWatch.indexOf('.ref("admins/" + uid)');
  const set = adminWatch.indexOf('localStorage.setItem("sj-admin", "1")');
  assert.ok(read > 0 && set > read, 'setItem("sj-admin") follows the admins read');
  assert.equal(script.split('localStorage.setItem("sj-admin"').length - 1, 1, 'set in one place only');
});

// Review findings: the admin check must not wait forever offline, and Sign out must not drop queued edits.

function loadWatchAdmin(store) {
  assert.ok(adminWatch, 'dashboard has watchAdmin(uid, report) with ADMIN_CHECK_WAIT_MS');
  const timers = [];
  const reads = [];
  let answer;
  const sandbox = {
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    setTimeout: (fn, ms) => { const t = { fn, ms, cleared: false }; timers.push(t); return t; },
    clearTimeout: t => { if (t) t.cleared = true; },
    firebase: { database: () => ({ ref: p => ({ once: () => { reads.push(p); return new Promise((res, rej) => { answer = { res, rej }; }); } }) }) },
  };
  vm.createContext(sandbox);
  vm.runInContext(adminWatch + '\nthis.watchAdmin = watchAdmin; this.WAIT = ADMIN_CHECK_WAIT_MS;', sandbox);
  const fire = () => timers.filter(t => !t.cleared).forEach(t => { t.cleared = true; t.fn(); });
  return { sandbox, timers, reads, fire, answer: () => answer };
}
const tick = () => new Promise(r => setImmediate(r));

test('D1 review: offline, a browser an earlier check confirmed as admin opens from its cache after the wait', () => {
  const w = loadWatchAdmin(new Map([['sj-admin', '1']]));
  const seen = [];
  w.sandbox.watchAdmin('u1', ok => seen.push(ok));
  assert.deepEqual(w.reads, ['admins/u1']);
  assert.ok(w.sandbox.WAIT >= 3000 && w.sandbox.WAIT <= 15000, 'wait is a few seconds: ' + w.sandbox.WAIT);
  assert.deepEqual(seen, [], 'nothing reported before the wait');
  w.fire();
  assert.deepEqual(seen, [true]);
});

test('D1 review: offline, a browser with no confirmed admin gets the failure line (with Sign out) after the wait', async () => {
  const store = new Map();
  const w = loadWatchAdmin(store);
  const seen = [];
  w.sandbox.watchAdmin('u1', ok => seen.push(ok));
  w.fire();
  assert.deepEqual(seen, [false]);
  // The read still decides when it finally answers.
  w.answer().res({ exists: () => true });
  await tick(); await tick();
  assert.deepEqual(seen, [false, true]);
  assert.equal(store.get('sj-admin'), '1');
});

test('D1 review: a read that says not an admin clears sj-admin and cancels the wait', async () => {
  const store = new Map([['sj-admin', '1']]);
  const w = loadWatchAdmin(store);
  const seen = [];
  w.sandbox.watchAdmin('u1', ok => seen.push(ok));
  w.answer().rej(new Error('permission_denied'));
  await tick(); await tick();
  assert.deepEqual(seen, [false]);
  assert.equal(store.has('sj-admin'), false);
  assert.ok(w.timers.every(t => t.cleared), 'wait cancelled once the read answered');
});

test('D1 review: stopping the watch (sign out or a new user) reports nothing more', async () => {
  const w = loadWatchAdmin(new Map([['sj-admin', '1']]));
  const seen = [];
  const stop = w.sandbox.watchAdmin('u1', ok => seen.push(ok));
  stop();
  w.fire();
  w.answer().res({ exists: () => true });
  await tick(); await tick();
  assert.deepEqual(seen, []);
});

test('D1 review: Sign out waits for queued edits before signing out and clearing the cache', async () => {
  const { sandbox, store, calls } = loadSignOut();
  store.set('wedding-seating-v3', '{"t":1}');
  let flush, refuse;
  sandbox.trackWrite(new Promise(r => { flush = r; }));
  sandbox.trackWrite(new Promise((_, rej) => { refuse = rej; }));
  const out = sandbox.signOutDashboard();
  await tick(); await tick();
  assert.deepEqual(calls, [], 'signOut waits while a write is still queued');
  assert.equal(store.get('wedding-seating-v3'), '{"t":1}', 'cache kept while a write is still queued');
  flush(); refuse(new Error('refused'));
  await out;
  assert.deepEqual(calls, ['signOut']);
  assert.equal(store.has('wedding-seating-v3'), false);
});

test('D1 review: useStorage edits are tracked as pending writes', () => {
  assert.match(script, /if \(fbOk\.current\) trackWrite\(db\.ref\(key\)\.set\(next\)\);/);
});

test('D1 review: the header Sign out is disabled while the dashboard is offline', () => {
  const header = script.slice(script.indexOf('function WeddingDashboard('), script.indexOf('function AuthGate()'));
  assert.match(header, /<button onClick=\{signOutDashboard\} disabled=\{!fbConnected\}[^>]*>Sign out<\/button>/);
});
