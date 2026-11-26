const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const store = require('../js/first/store.js');
// The emulator check (scripts/check-song-rules.cjs) proves what these rules allow; this keeps their shape in the file,
// so songOwner cannot fill with codes no household owns: a code is written only together with the household's own
// single write-once pub, and only by a household whose reply is yes.
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase.rules.json'), 'utf8')).rules;
const ownerWrite = rules.songOwner.$pub['.write'];
const pubWrite = rules.household.$token.pub['.write'];
const TOKEN = 'tok_SONGOWNERABCDEF';

test('songOwner/$pub needs the household pub, written with it, to be this code', () => {
  assert.ok(ownerWrite.includes("newData.parent().parent().child('household').child(newData.val()).child('pub').val() === $pub"));
});
test('songOwner/$pub needs the household to have said yes', () => {
  assert.ok(ownerWrite.includes("root.child('household').child(newData.val()).child('reply').child('answer').val() === 'yes'"));
});
test('songOwner/$pub stays write-once for a 20-character code naming a real invitation', () => {
  assert.ok(ownerWrite.startsWith('!data.exists() && $pub.matches(/^[A-Za-z0-9_-]{20}$/)'));
  assert.ok(ownerWrite.includes("root.child('welcome').child(newData.val()).exists()"));
});
test('pub checks songOwner as it will be after the write, so the joint write validates', () => {
  assert.ok(pubWrite.startsWith('!data.exists()'));
  assert.ok(pubWrite.includes("newData.parent().parent().parent().child('songOwner').child(newData.val()).val() === $token"));
  assert.ok(!pubWrite.includes("root.child('songOwner')"));
});

const res = (body, ok = true) => ({ ok, status: ok ? 200 : 401, json: () => Promise.resolve(body) });
test('claimPub writes songOwner and pub in one update at the root', async () => {
  const calls = [];
  const saved = globalThis.fetch;
  globalThis.fetch = (url, opts) => { calls.push({ url, opts }); return Promise.resolve(res({})); };
  let code;
  try { code = await store.claimPub(TOKEN); } finally { globalThis.fetch = saved; }
  assert.match(code, /^[A-Za-z0-9_-]{20}$/);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/[^/]+\/\.json$/);
  assert.equal(calls[0].opts.method, 'PATCH');
  assert.deepEqual(JSON.parse(calls[0].opts.body), { ['songOwner/' + code]: TOKEN, ['household/' + TOKEN + '/pub']: code });
});
