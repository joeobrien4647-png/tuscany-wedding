const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PLANS } = require('../js/first/plans-data.js');
const plans = require('../js/first/plans.js');
const { words } = require('../js/first/words.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const unit11 = plans.unitOf('vallorsaia', '11');
const unit12 = plans.unitOf('vallorsaia', '12');
const everyUnit = Object.values(PLANS).flatMap(v => Object.values(v.units));
const everyFloor = everyUnit.flatMap(u => u.floors.map(floor => ({ unit: u, floor })));
const everyRoom = everyUnit.flatMap(u => plans.roomsOf(u).map(r => r.room));

test('both villas list every apartment they hold, in the order they are shown', () => {
  assert.deepEqual(Object.keys(PLANS), ['vallorsaia', 'santarsa']);
  Object.values(PLANS).forEach(v => {
    assert.deepEqual(v.order.slice().sort(), Object.keys(v.units).sort(), v.name);
    assert.match(v.source, /^https:\/\/laconca\.it\//);
    Object.values(v.units).forEach(u => {
      assert.ok(u.title && u.floors.length >= 1, u.title);
      if (u.floors.length > 1) u.floors.forEach(f => assert.ok(f.name, u.title + ' has a floor with no name'));
    });
  });
});

test('each room has its own id, a shape inside its floor and a label inside its shape', () => {
  everyUnit.forEach(unit => {
    const ids = plans.roomsOf(unit).map(r => r.room.id);
    assert.equal(new Set(ids).size, ids.length, unit.title);
  });
  everyFloor.forEach(({ floor }) => {
    const [w, h] = floor.size;
    floor.rooms.forEach(room => {
      assert.ok(room.shape.length >= 3, room.id);
      room.shape.forEach(([x, y]) => assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, room.id));
      const b = plans.bounds(room.shape);
      assert.ok(room.label[0] > b.x && room.label[0] < b.x + b.w && room.label[1] > b.y && room.label[1] < b.y + b.h, room.id);
      assert.ok(room.name && room.tag && plans.roomLine(room), room.id);
    });
  });
});

test('every room can be tapped on a small phone, and a bedroom is a full finger-sized target', () => {
  // The worst case measured: the sheet is open on a 375 x 600 screen, which leaves the drawing about 323 x 215 px.
  // The drawing adds 10 units of margin on every side. Small rooms are also reached with the previous and next arrows.
  everyFloor.forEach(({ floor }) => {
    const scale = Math.min(323 / (floor.size[0] + 20), 215 / (floor.size[1] + 20));
    floor.rooms.forEach(room => {
      const b = plans.bounds(room.shape), w = b.w * scale, h = b.h * scale, least = room.beds ? 44 : 24;
      assert.ok(w >= least && h >= least, room.id + ' ' + Math.round(w) + ' x ' + Math.round(h));
    });
  });
});

test('beds: what each room says and how many each apartment and villa sleeps', () => {
  assert.equal(plans.bedLine([['double', 1], ['single', 1]]), 'A double bed and a single bed');
  assert.equal(plans.bedLine([['single', 2]]), 'Two single beds');
  assert.equal(plans.bedLine([]), '');
  assert.equal(plans.roomLine(plans.roomById(unit11, '11A')), 'A double bed and a single bed');
  assert.equal(plans.roomLine(plans.roomById(unit11, '11-bath')), 'Shower, basin, loo and bidet');
  assert.equal(plans.roomSleeps(plans.roomById(unit11, '11')), 2);
  assert.equal(plans.unitSleeps(unit11), 5);
  assert.equal(plans.unitSleeps(unit12), 12);
  // La Conca's own plans count 59 beds: 26 at Vallorsaia and 33 at Santarsa.
  assert.equal(plans.villaSleeps('vallorsaia'), 26);
  assert.equal(plans.villaSleeps('santarsa'), 33);
  assert.equal(plans.villaSleeps('nowhere'), 0);
  assert.equal(plans.unitOf('vallorsaia', '99'), null);
  assert.equal(plans.roomById(unit11, 'nope'), null);
  everyRoom.forEach(room => (room.beds || []).forEach(([type, n]) => assert.ok(/^(double|single)$/.test(type) && n >= 1 && n <= 6, room.id)));
});

test('rooms on two floors: which floor a room is on, and previous and next walk every room and wrap', () => {
  const all = plans.roomsOf(unit12).map(r => r.room.id);
  assert.equal(unit12.floors.length, 2);
  assert.equal(plans.floorOf(unit12, '12A'), 0);
  assert.equal(plans.floorOf(unit12, '12D'), 1);
  assert.equal(plans.floorOf(unit12, 'nope'), -1);
  assert.equal(plans.stepRoom(unit12, null, 1), all[0]);
  assert.equal(plans.stepRoom(unit12, null, -1), all[all.length - 1]);
  assert.equal(plans.stepRoom(unit12, all[all.length - 1], 1), all[0]);
  assert.equal(plans.stepRoom(unit12, all[0], -1), all[all.length - 1]);
  let at = null;
  const seen = all.map(() => (at = plans.stepRoom(unit12, at, 1)));
  assert.deepEqual(seen, all);
});

test('your room: the mark needs the villa, the apartment and the room to match', () => {
  const mine = { villa: 'vallorsaia', unit: '11', room: '11A' };
  assert.equal(plans.isMine(mine, 'vallorsaia', '11'), true);
  assert.equal(plans.isMine(mine, 'vallorsaia', '11', '11A'), true);
  assert.equal(plans.isMine(mine, 'vallorsaia', '11', '11'), false);
  assert.equal(plans.isMine(mine, 'santarsa', '11', '11A'), false);
  assert.equal(plans.isMine(null, 'vallorsaia', '11', '11A'), false);
});

test('a door is a leaf and a quarter turn that swings the right way', () => {
  assert.equal(plans.doorPath({ hinge: [0, 0], open: [10, 0], end: [0, 10] }), 'M0 0L10 0A10 10 0 0 1 0 10');
  assert.equal(plans.doorPath({ hinge: [0, 0], open: [0, 10], end: [10, 0] }), 'M0 0L0 10A10 10 0 0 0 10 0');
  everyFloor.forEach(({ unit, floor }) => (floor.doors || []).forEach(d => {
    const leaf = Math.hypot(d.open[0] - d.hinge[0], d.open[1] - d.hinge[1]);
    const gap = Math.hypot(d.end[0] - d.hinge[0], d.end[1] - d.hinge[1]);
    assert.ok(Math.abs(leaf - gap) < 4, unit.title + ' ' + JSON.stringify(d));
  }));
});

test('photos are passed in; the plans themselves name no picture file', () => {
  assert.equal(plans.photoFor({ 'vallorsaia/11/11A': 'x.jpg' }, 'vallorsaia', '11', '11A'), 'x.jpg');
  assert.equal(plans.photoFor(null, 'vallorsaia', '11', '11A'), null);
  ['js/first/plans-data.js', 'js/first/plans.js', 'css/first-plans.css'].forEach(file => {
    assert.doesNotMatch(read(file), /genially|\.jpe?g|\.webp|\.png/i, file);
  });
});

test("La Conca's room photos: one small file for every room marked as having a photo, and no others", () => {
  const { plansPhotos } = require('../js/first/plans-photos.js');
  const marked = Object.entries(PLANS).flatMap(([villa, v]) => v.order.flatMap(key =>
    plans.roomsOf(v.units[key]).filter(r => r.room.photo).map(r => villa + '/' + key + '/' + r.room.id)));
  assert.deepEqual(Object.keys(plansPhotos).sort(), marked.sort());
  assert.equal(marked.length, 37);
  let total = 0;
  for (const [key, file] of Object.entries(plansPhotos)) {
    assert.match(file, /^images\/first\/rooms\/[a-z0-9-]+\.jpg$/, key);
    const size = fs.statSync(path.join(__dirname, '..', file)).size;
    assert.ok(size > 5000 && size < 140000, file + ' is ' + size + ' bytes');
    total += size;
  }
  assert.ok(total < 3500000, 'the photos weigh ' + total + ' bytes in all');
  assert.equal(fs.readdirSync(path.join(__dirname, '..', 'images/first/rooms')).length, 37, 'no stray file in the folder');
  assert.doesNotMatch(read('js/first/plans-photos.js'), /https?:|genially/i, 'the photos are served from the site, never hot-linked');
  const cards = read('js/first/cards.js');
  assert.match(cards, /add\('script', \{ src: 'js\/first\/plans-photos\.js' \}\)/, 'loaded with the rooms, not on first load');
  assert.match(cards, /plans\.mount\(layer, \{ villa: 'vallorsaia', photos: root\.sjFirst\.plansPhotos, onClose: shutRooms \}\)/);
  assert.doesNotMatch(read('index.html'), /plans-photos/);
});

test('no guest is named in the plans: rooms carry La Conca\'s labels and nothing else', () => {
  everyRoom.forEach(room => {
    assert.match(room.id, /^(\d+[A-D]?|\d+-(bath|kitchen|dining)(-\d)?|hobby)$/, room.id);
    assert.match(room.name, /^(Bedroom|Studio) \d+[A-D]?$|^(Bathroom|Shower room|Kitchen|Kitchen and living room|Dining room|Hobby room)$/, room.name);
  });
});

test('the words keep Joe\'s rules: no long dashes, no middle dots, no full stop on a short line', () => {
  const lines = Object.values(plans.WORDS).map(w => (typeof w === 'function' ? w(5) : w)).concat([words.stay.rooms])
    .concat(Object.values(PLANS).map(v => v.name))
    .concat(everyUnit.flatMap(u => [u.title].concat(u.floors.map(f => f.name).filter(Boolean))))
    .concat(everyRoom.flatMap(r => [r.name, r.tag, plans.roomLine(r)]));
  lines.forEach(line => {
    assert.ok(typeof line === 'string' && line.trim(), 'an empty line');
    assert.doesNotMatch(line, /[—–·]/, line);
    assert.doesNotMatch(line, /\.$/, line);
  });
});

test('every style rule sits under #pl, so the invitation\'s own rules never restyle the plans', () => {
  const css = read('css/first-plans.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...css.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap(m => m[2].split(',').map(s => s.trim()));
  assert.ok(selectors.length > 60);
  selectors.forEach(s => assert.match(s, /^#pl\b/, s));
});

test('the styles keep the invitation\'s rules for older iPhones: no gap in a flex row, no dvh, no aspect-ratio without a height', () => {
  const css = read('css/first-plans.css').replace(/\/\*[\s\S]*?\*\//g, '');
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].forEach(m => {
    const sel = m[1].trim(), decls = m[2].split(';').map(d => d.trim()).filter(Boolean), props = decls.map(d => d.split(':')[0].trim());
    if (decls.some(d => /^display\s*:.*flex/.test(d))) assert.ok(!props.some(p => /^(gap|row-gap|column-gap)$/.test(p)), sel + ' uses gap in flex');
    if (props.includes('aspect-ratio')) assert.ok(props.includes('height'), sel + ' aspect-ratio needs a height');
    assert.ok(!props.includes('inset'), sel + ' uses inset');
    assert.doesNotMatch(m[2], /\d(dvh|svh|lvh)\b/, sel);
  });
});

test('the way in: the Stay card\'s villa option has a rooms button, and the plans load only when it is pressed', () => {
  const cards = read('js/first/cards.js'), html = read('index.html');
  assert.ok(words.stay.rooms);
  assert.match(cards, /card\.button\('fc-rooms-go', null, showRooms\)/);
  assert.match(cards, /card\.el\('span', 'fc-rooms-t', w\.stay\.rooms\)/);
  ['css/first-plans.css', 'js/first/plans-data.js', 'js/first/plans.js'].forEach(file => {
    assert.ok(cards.includes('\'' + file + '\''), file + ' is not fetched by the Stay card');
    assert.ok(fs.existsSync(path.join(__dirname, '..', file)), file);
    assert.ok(!html.includes(file), file + ' is part of the first load');
  });
  assert.doesNotMatch(html, /"plans(-data)?"/, 'the plans are in the first load\'s script list');
  // Escape and the card's close control step back from the rooms before they close the card.
  assert.match(cards, /card\.beforeClose\(\(\) => \{ if \(!shutRooms\) return false; shutRooms\(\); return true; \}\)/);
});
