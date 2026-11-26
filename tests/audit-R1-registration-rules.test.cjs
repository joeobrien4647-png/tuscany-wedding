const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
// The emulator check (scripts/check-registration-rules.cjs) proves what these rules allow; this keeps their shape in
// the file, so a signed-in stranger cannot store objects, huge values or extra fields that blank the dashboard.
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase.rules.json'), 'utf8')).rules;
const reg = rules.registrations.$uid;
const v = node => node && node['.validate'];

test('registrations/$uid refuses fields the old form never writes', () => {
  assert.equal(reg.$other && reg.$other['.validate'], false);
  for (const child of ['travel', 'partner', 'contributions']) assert.equal(reg[child].$other['.validate'], false, child);
  assert.equal(reg.contributions.song.$other['.validate'], false);
  assert.equal(reg.contributions.memory.$other['.validate'], false);
});

test('every text field the old form writes is a string with a length limit', () => {
  for (const field of ['name', 'email', 'phone', 'address', 'diet', 'access']) {
    assert.match(v(reg[field]) || '', /newData\.isString\(\) && newData\.val\(\)\.length <= \d+/, field);
  }
  for (const field of ['home', 'homeOther', 'into', 'arriveDay', 'arriveTime', 'flightIn', 'departDay', 'departTime', 'flightOut']) {
    assert.match(v(reg.travel[field]) || '', /newData\.isString\(\) && newData\.val\(\)\.length <= 60/, 'travel/' + field);
  }
  for (const field of ['name', 'diet', 'access']) assert.match(v(reg.partner[field]) || '', /newData\.isString\(\)/, 'partner/' + field);
});

test('the form\'s 300-character free text still fits', () => {
  // index.html slices address, diet and access (and edited phone) to 300 characters before saving.
  for (const field of ['phone', 'address', 'diet', 'access']) {
    const limit = Number(/length <= (\d+)/.exec(v(reg[field]))[1]);
    assert.ok(limit >= 300, field + ' allows ' + limit);
  }
});

test('intent is one of the values the old form sends', () => {
  for (const node of [reg.intent, reg.partner.intent]) {
    const allowed = [...v(node).matchAll(/newData\.val\(\) === '([a-z]+)'/g)].map(m => m[1]).sort();
    assert.deepEqual(allowed, ['maybe', 'no', 'yes']);
  }
});

test('contribution limits match js/guest-participation.js', () => {
  assert.match(v(reg.contributions.song.text), /length <= 240\b/);
  assert.match(v(reg.contributions.memory.text), /length <= 4000\b/);
});

test('who may write a registration is unchanged', () => {
  assert.equal(reg['.write'], "auth != null && (auth.uid === $uid || root.child('admins').child(auth.uid).exists())");
  assert.equal(reg['.validate'], "newData.hasChildren(['name', 'email', 'intent'])");
});
