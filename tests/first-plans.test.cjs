const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PLANS } = require('../js/first/plans-data.js');
const plans = require('../js/first/plans.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const unit11 = plans.unitOf('vallorsaia', '11');
const everyUnit = Object.values(PLANS).flatMap(v => Object.values(v.units));

test('each room has its own id, a shape inside the plan and a label inside its shape', () => {
  everyUnit.forEach(unit => {
    const [w, h] = unit.size, ids = unit.rooms.map(r => r.id);
    assert.equal(new Set(ids).size, ids.length);
    unit.rooms.forEach(room => {
      assert.ok(room.shape.length >= 3, room.id);
      room.shape.forEach(([x, y]) => assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, room.id));
      const b = plans.bounds(room.shape);
      assert.ok(room.label[0] > b.x && room.label[0] < b.x + b.w && room.label[1] > b.y && room.label[1] < b.y + b.h, room.id);
      assert.ok(room.name && room.tag && plans.roomLine(room), room.id);
    });
  });
});

test('every room is a finger-sized target on a small phone', () => {
  // The worst case measured: the sheet is open on a 375 x 600 screen and the plan is drawn about 225 px tall.
  everyUnit.forEach(unit => {
    const scale = 225 / unit.size[1];
    unit.rooms.forEach(room => {
      const b = plans.bounds(room.shape);
      assert.ok(b.w * scale >= 44 && b.h * scale >= 44, room.id + ' ' + Math.round(b.w * scale) + ' x ' + Math.round(b.h * scale));
    });
  });
});

test('beds: what each room says and how many the apartment sleeps', () => {
  assert.equal(plans.bedLine([['double', 1], ['single', 1]]), 'A double bed and a single bed');
  assert.equal(plans.bedLine([['single', 2]]), 'Two single beds');
  assert.equal(plans.bedLine([]), '');
  assert.equal(plans.roomLine(plans.roomById(unit11, '11A')), 'A double bed and a single bed');
  assert.equal(plans.roomLine(plans.roomById(unit11, '11-bath')), 'Shower, basin, loo and bidet');
  assert.equal(plans.roomSleeps(plans.roomById(unit11, '11-twin')), 2);
  assert.equal(plans.unitSleeps(unit11), 5);
  assert.equal(plans.unitOf('vallorsaia', '99'), null);
  assert.equal(plans.roomById(unit11, 'nope'), null);
});

test('a door is a leaf and a quarter turn that swings the right way', () => {
  assert.equal(plans.doorPath({ hinge: [0, 0], open: [10, 0], end: [0, 10] }), 'M0 0L10 0A10 10 0 0 1 0 10');
  assert.equal(plans.doorPath({ hinge: [0, 0], open: [0, 10], end: [10, 0] }), 'M0 0L0 10A10 10 0 0 0 10 0');
  everyUnit.forEach(unit => unit.doors.forEach(d => {
    const leaf = Math.hypot(d.open[0] - d.hinge[0], d.open[1] - d.hinge[1]);
    const gap = Math.hypot(d.end[0] - d.hinge[0], d.end[1] - d.hinge[1]);
    assert.ok(Math.abs(leaf - gap) < 4, JSON.stringify(d));
  }));
});

test('photos are passed in, never held in the repo', () => {
  assert.equal(plans.photoFor({ 'vallorsaia/11/11A': 'x.jpg' }, 'vallorsaia', '11', '11A'), 'x.jpg');
  assert.equal(plans.photoFor(null, 'vallorsaia', '11', '11A'), null);
  ['js/first/plans-data.js', 'js/first/plans.js', 'css/first-plans.css', 'plans-slice.html'].forEach(file => {
    const text = read(file);
    assert.doesNotMatch(text, /genially|\.jpe?g|\.webp|\.png/i, file);
  });
  Object.values(PLANS).forEach(v => assert.match(v.source, /^https:\/\/laconca\.it\//));
});

test('the words keep Joe\'s rules: no long dashes, no middle dots, no full stop on a short line', () => {
  const lines = Object.values(plans.WORDS).map(w => (typeof w === 'function' ? w(5) : w))
    .concat(everyUnit.flatMap(u => [u.title].concat(u.rooms.flatMap(r => [r.name, r.tag, plans.roomLine(r)]))));
  lines.forEach(line => {
    assert.doesNotMatch(line, /[—–·]/, line);
    assert.doesNotMatch(line, /\.$/, line);
  });
});
