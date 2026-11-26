'use strict';
// Proves the registrations rules (firebase.rules.json) on the local Firebase database emulator, never the live
// database: the old sign-up and reply form (index.html with js/guest-registration.js), its edit form, the payment
// button and js/guest-participation.js contributions must still save, while a signed-in stranger cannot store
// objects, huge values or extra fields that break the dashboard's Site tab. Invented uids and details only.
// Not part of `node --test`: it needs Java 21 and the emulator jar, which live in C:\dev-scratch. It loads the rules
// file given as its first argument (default: this repo's firebase.rules.json) into the emulator itself.
// From the repo in Git Bash, on a port of your choosing:
//   /c/dev-scratch/java-21/jdk-21.0.13.1+2-jre/bin/java -jar /c/dev-scratch/firebase-emulators/firebase-database-emulator-v4.11.2.jar --port 9501 &
//   FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9501 node scripts/check-registration-rules.cjs
// Prints PASS or FAIL per case and exits 1 on any failure.
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000';
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(HOST)) throw new Error('emulator host must be local: ' + HOST);
const NS = 'demo-tuscany-default-rtdb';
const RULES = process.argv[2] || path.join(__dirname, '..', 'firebase.rules.json');
const ADMIN_UID = 'test-admin-uid', GUEST = 'test-guest-uid', OTHER = 'test-other-uid';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const nowS = Math.floor(Date.now() / 1000);
// An unsigned test token sent as ?auth=: the emulator trusts it as that sign-in, so .write and .validate still run.
const signIn = uid => b64({ alg: 'none', kid: 'fakekid', typ: 'JWT' }) + '.' + b64({
  iss: 'https://securetoken.google.com/demo-tuscany', aud: 'demo-tuscany', iat: nowS, exp: nowS + 3600, auth_time: nowS,
  sub: uid, user_id: uid, firebase: { sign_in_provider: 'password', identities: {} }
}) + '.';
const TOKENS = { admin: signIn(ADMIN_UID), guest: signIn(GUEST), other: signIn(OTHER) };
const SV = { '.sv': 'timestamp' };
const R = (uid, rest) => 'registrations/' + uid + (rest ? '/' + rest : '');

async function call(method, at, body, who) {
  const headers = who === 'owner' ? { Authorization: 'Bearer owner' } : {};
  const auth = TOKENS[who] ? '&auth=' + TOKENS[who] : '';
  const r = await fetch('http://' + HOST + '/' + at + '.json?ns=' + NS + auth, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, text: await r.text() };
}
async function seed(at, value) {
  const r = await call(value === null ? 'DELETE' : 'PUT', at, value === null ? undefined : value, 'owner');
  if (!r.ok) throw new Error('seed ' + at + ': ' + r.status + ' ' + r.text);
}

let passed = 0, failed = 0;
function report(pass, name, detail) {
  if (pass) passed++; else failed++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' (' + detail + ')'));
}
async function expect(name, allowed, method, at, body, who) {
  const r = await call(method, at, body, who);
  report(r.ok === allowed, name, (allowed ? 'expected allowed' : 'expected refused') + ', got ' + r.status + ' ' + r.text.slice(0, 80));
}
// PUT replaces the node; PATCH is what the Firebase SDK's update() sends.
const put = (name, allowed, at, value, who) => expect(name, allowed, 'PUT', at, value, who);
const patch = (name, allowed, at, value, who) => expect(name, allowed, 'PATCH', at, value, who);

// Shaped exactly as index.html registrationFields() plus js/guest-registration.js save() send it on a first save.
const travel = { home: 'MAN', homeOther: '', into: 'PSA', arriveDay: '2027-05-28', arriveTime: 'afternoon', flightIn: 'FR1234', departDay: '2027-05-31', departTime: 'morning', flightOut: '' };
const signup = (uid, extra) => Object.assign({ name: 'Test Guest', email: 'guest@example.test', phone: '07700 900000', address: '1 Test Street',
  diet: 'Vegetarian', access: '', intent: 'yes', travel, uid, updatedAt: SV, createdAt: SV }, extra || {});
const saved = { name: 'Test Guest', email: 'guest@example.test', phone: '', address: '', diet: '', access: '', intent: 'yes', uid: GUEST, updatedAt: 1, createdAt: 1 };

async function reset() {
  await seed('', null);
  await seed('admins/' + ADMIN_UID, true);
}

async function main() {
  await seed('.settings/rules', JSON.parse(fs.readFileSync(RULES, 'utf8')));
  await reset();

  console.log('1. The old form still saves');
  await patch('1a first save with travel (update)', true, R(GUEST), signup(GUEST), 'guest');
  await reset();
  await patch('1b first save with no travel (travel: null)', true, R(GUEST), signup(GUEST, { travel: null, intent: 'no' }), 'guest');
  await patch('1c first save, intent maybe', true, R(GUEST), signup(GUEST, { intent: 'maybe' }), 'guest');
  await patch('1d 300-character address, diet and access (the form slices at 300)', true, R(GUEST), signup(GUEST, { address: 'a'.repeat(300), diet: 'd'.repeat(300), access: 'x'.repeat(300) }), 'guest');
  await seed(R(GUEST), saved);
  await patch('1e edit form: intent, details and travel/<key> paths', true, R(GUEST), { intent: 'maybe', phone: '07700 900001', diet: 'Vegan', 'travel/home': 'OTHER', 'travel/homeOther': 'Cork', 'travel/flightIn': 'EI123', updatedAt: SV }, 'guest');
  await patch('1f payment button: paymentSent', true, R(GUEST), { paymentSent: SV }, 'guest');
  await patch('1g contributions/song as guest-participation.js sends it', true, R(GUEST, 'contributions/song'), { text: 'Test song by Test band', updatedAt: SV }, 'guest');
  await patch('1h contributions/memory, 4000 characters', true, R(GUEST, 'contributions/memory'), { text: 'm'.repeat(4000), updatedAt: SV }, 'guest');
  await seed(R(GUEST), Object.assign({}, saved, { partner: { name: 'Test Partner', intent: 'yes', diet: 'Vegan', access: '' } }));
  await patch('1i a saved partner is kept while the guest edits', true, R(GUEST), { phone: '07700 900002', updatedAt: SV }, 'guest');
  await seed(R(GUEST), Object.assign({}, saved, { legacyField: 'kept' }));
  await patch('1j an older record with a field the form no longer writes can still be edited', true, R(GUEST), { phone: '07700 900003', updatedAt: SV }, 'guest');

  console.log('2. Admin writes');
  await put('2a admin writes a whole registration with a partner', true, R(OTHER), Object.assign(signup(OTHER), { partner: { name: 'Test Partner', intent: 'no' } }), 'admin');
  await put('2b admin deletes a registration', true, R(OTHER), null, 'admin');
  await put('2c admin writes are still validated', false, R(OTHER), signup(OTHER, { name: { x: 1 } }), 'admin');

  await reset();
  console.log('3. What a signed-in stranger must not store');
  const refused = {
    'an object-typed name': signup(GUEST, { name: { x: 1 } }),
    'an object-typed intent': signup(GUEST, { intent: { x: 1 } }),
    'an object-typed email': signup(GUEST, { email: { x: 1 } }),
    'a number for phone': signup(GUEST, { phone: 7700900000 }),
    'an intent the form never sends': signup(GUEST, { intent: 'definitely' }),
    'a 1.5 MB name': signup(GUEST, { name: 'n'.repeat(1.5 * 1024 * 1024) }),
    'a 201-character name': signup(GUEST, { name: 'n'.repeat(201) }),
    'a 301-character diet': signup(GUEST, { diet: 'd'.repeat(301) }),
    'an unknown extra field': signup(GUEST, { junk: 'x' }),
    'an object under an unknown field': signup(GUEST, { junk: { deep: 'x' } }),
    'an unknown field in travel': signup(GUEST, { travel: Object.assign({}, travel, { junk: 'x' }) }),
    'a 61-character travel value': signup(GUEST, { travel: Object.assign({}, travel, { homeOther: 'h'.repeat(61) }) }),
    'travel as a string': signup(GUEST, { travel: 'MAN to PSA' }),
    'partner as a string': signup(GUEST, { partner: 'Test Partner' }),
    'contributions as a string': signup(GUEST, { contributions: 'x' }),
    'an object-typed partner name': signup(GUEST, { partner: { name: { x: 1 }, intent: 'yes' } }),
    'an unknown field in partner': signup(GUEST, { partner: { name: 'Test Partner', intent: 'yes', junk: 'x' } }),
    'a uid that is not the record\'s own': signup(GUEST, { uid: OTHER }),
    'updatedAt as a string': signup(GUEST, { updatedAt: 'today' }),
    'a missing name': (({ name, ...rest }) => rest)(signup(GUEST))
  };
  for (const name of Object.keys(refused)) { await seed(R(GUEST), null); await patch('3 refuses ' + name, false, R(GUEST), refused[name], 'guest'); }
  await seed(R(GUEST), saved);
  await patch('3 refuses an unknown field added by update', false, R(GUEST), { junk: 'x' }, 'guest');
  await patch('3 refuses an object-typed name added by update', false, R(GUEST), { name: { x: 1 } }, 'guest');
  await patch('3 refuses a 241-character song', false, R(GUEST, 'contributions/song'), { text: 's'.repeat(241), updatedAt: SV }, 'guest');
  await put('3 refuses a song that is a plain string', false, R(GUEST, 'contributions/song'), 'x', 'guest');
  await patch('3 refuses an empty song', false, R(GUEST, 'contributions/song'), { text: '', updatedAt: SV }, 'guest');
  await patch('3 refuses an unknown contribution kind', false, R(GUEST, 'contributions/junk'), { text: 'x', updatedAt: SV }, 'guest');
  await patch('3 refuses an extra field in a contribution', false, R(GUEST, 'contributions/song'), { text: 'x', updatedAt: SV, junk: 'x' }, 'guest');
  await patch('3 refuses a write to another uid', false, R(OTHER), signup(OTHER), 'guest');
  await patch('3 refuses a write with no sign-in', false, R(GUEST), signup(GUEST));

  console.log((failed ? 'FAILED: ' : 'ALL PASS: ') + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
