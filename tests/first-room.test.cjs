const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../js/first/core.js');
const store = require('../js/first/store.js');
const data = require('../js/first/plans-data.js');
const plans = require('../js/first/plans.js');
const { words } = require('../js/first/words.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const home = () => require('../js/first/home.js');
const cards = () => require('../js/first/cards.js');

const ROOM_OPENS = Date.UTC(2027, 3, 1, 7);
const YES = { answer: 'yes', coming: [true, true], at: 1 };
const A = { villa: 'santarsa', unit: '5', room: '5B' };
const B = { villa: 'santarsa', unit: '5', room: '5A' };
const withRooms = list => ({ reply: YES, rooms: { list, at: 5 } });

test('saved rooms: only well-formed ones are kept, once each, eight at most', () => {
  assert.deepEqual(core.cleanRooms([A, B]), [A, B]);
  assert.deepEqual(core.cleanRooms({ 0: A, 1: B }), [A, B], 'a list the database gave back as an object');
  assert.deepEqual(core.cleanRooms([A, A]), [A], 'the same room twice is one room');
  assert.deepEqual(core.cleanRooms([A, null, 'santarsa/5/5B', { villa: 'santarsa', unit: '5' }, { villa: 'S', unit: '5', room: '5B' },
    { villa: 'santarsa', unit: '5', room: '../x' }]), [A]);
  assert.deepEqual(core.cleanRooms([Object.assign({ name: 'Somebody' }, A)]), [A], 'nothing but the three parts is kept');
  assert.equal(core.cleanRooms(Array.from({ length: 12 }, (_, i) => ({ villa: 'santarsa', unit: '5', room: 'r' + i }))).length, 8);
  assert.deepEqual(core.cleanRooms(undefined), []);
  assert.deepEqual(core.roomsOf(withRooms([A])), [A]);
  assert.deepEqual(core.roomsOf({ reply: YES }), []);
  assert.deepEqual(core.roomsOf(null), []);
  assert.equal(core.roomKey(A), 'santarsa/5/5B', 'the same key the photos use');
});

test('the invitation keeps a household\'s rooms when it reads the record', () => {
  assert.deepEqual(store.clean(withRooms([A])), { reply: YES, rooms: { list: [A] } });
  assert.deepEqual(store.clean({ rooms: { list: [A], at: 5 } }), { rooms: { list: [A] } });
  assert.deepEqual(store.clean({ reply: YES, rooms: { list: ['nope'], at: 5 } }), { reply: YES });
});

test('the dashboard saves a household\'s rooms as one leaf, and an empty list takes them off', () => {
  assert.deepEqual(core.adminSteps('rooms', { list: [A, B] }), [{ path: 'rooms', value: { list: [A, B], at: { '.sv': 'timestamp' } } }]);
  assert.deepEqual(core.adminSteps('rooms', { list: [] }), [{ path: 'rooms', value: null }]);
  assert.deepEqual(core.adminSteps('rooms', {}), [], 'no list: nothing is written');
  assert.match(core.adminFailureMessage([{ path: 'stay', value: null }, { path: 'rooms', value: null }], 1), /Not done: removed the rooms/);
});

test('Can\'t come and Clear leave the rooms alone: they are the hosts\' to give and take', () => {
  ['no', 'clear', 'yes'].forEach(action => {
    assert.ok(core.adminSteps(action, { peopleCount: 2 }).every(st => st.path !== 'rooms'), action);
  });
});

test('the dashboard rows carry each household\'s rooms, and count how often a room is given', () => {
  const welcome = { tokentokentoken01: { display: 'One', people: ['P', 'Q'] }, tokentokentoken02: { display: 'Two', people: ['R'] } };
  const household = { tokentokentoken01: withRooms([A, B]), tokentokentoken02: withRooms([A]) };
  const rows = core.householdRows(welcome, {}, household);
  assert.deepEqual(rows.find(r => r.token === 'tokentokentoken01').rooms, [A, B]);
  assert.deepEqual(core.householdRows(welcome, {}, {})[0].rooms, []);
  assert.deepEqual(core.roomCounts(rows), { 'santarsa/5/5B': 2, 'santarsa/5/5A': 1 });
});

test('the dashboard offers every bedroom on the plans, by apartment, and nothing without a bed', () => {
  const groups = core.roomChoices(data.PLANS);
  const all = groups.flatMap(g => g.rooms);
  const bedrooms = Object.keys(data.PLANS).flatMap(villa => Object.keys(data.PLANS[villa].units).flatMap(unit =>
    plans.roomsOf(data.PLANS[villa].units[unit]).filter(r => r.room.beds && r.room.beds.length).map(r => villa + '/' + unit + '/' + r.room.id)));
  assert.deepEqual(all.map(c => c.key).sort(), bedrooms.sort());
  assert.ok(all.length > 20);
  all.forEach(c => {
    assert.deepEqual(core.cleanRooms([c]), [{ villa: c.villa, unit: c.unit, room: c.room }], c.key + ' can be saved');
    assert.match(c.label, /, sleeps [1-9]$/);
  });
  const five = groups.find(g => g.label === 'Villa Santarsa, Apartment 5');
  assert.ok(five && five.rooms.some(c => c.room === '5B' && c.short === 'Apartment 5, Bedroom 5B'));
  assert.deepEqual(core.roomChoices(undefined), []);
});

test('the rules let a rooms leaf through with only its three parts, and give guests no way to write it', () => {
  const rules = JSON.parse(read('firebase.rules.json')).rules;
  const rooms = rules.household.$token.rooms;
  assert.ok(rooms, 'household/$token/rooms is named, so $other no longer refuses it');
  assert.equal(rooms['.write'], undefined, 'no write rule of its own: only an admin (the root rule) can save it');
  assert.equal(rooms['.validate'], "newData.hasChildren(['list', 'at'])");
  assert.equal(rooms.at['.validate'], 'newData.val() == now');
  assert.deepEqual(rooms.$other, { '.validate': false });
  const item = rooms.list.$i;
  assert.match(item['.validate'], /\$i\.matches\(\/\^\[0-7\]\$\/\)/);
  assert.deepEqual(Object.keys(item).sort(), ['$other', '.validate', 'room', 'unit', 'villa']);
  assert.deepEqual(item.$other, { '.validate': false });
  assert.deepEqual(rules.household.$token.$other, { '.validate': false });
  assert.match(rules['.write'], /root\.child\('admins'\)\.child\(auth\.uid\)\.exists\(\)/);
});

test('the room envelope is ready from 1 April for a household with a room, and sealed for everyone else', () => {
  const h = home();
  const at = (now, household) => h.envelopes(now, words, household).find(e => e.key === 'room');
  assert.equal(at(ROOM_OPENS - 1, withRooms([A])).state, 'sealed', 'a saved room stays sealed until the day');
  const open = at(ROOM_OPENS, withRooms([A]));
  assert.equal(open.state, 'ready');
  assert.equal(open.stamp, words.home.open);
  assert.equal(open.label, 'Your room, Open');
  assert.equal(at(ROOM_OPENS + 1, { reply: YES }).state, 'sealed', 'no room yet: still in the post');
  assert.equal(at(ROOM_OPENS + 1, undefined).state, 'sealed');
  assert.ok(h.envelopes(Date.UTC(2027, 5, 30), words, withRooms([A])).filter(e => e.key !== 'room').every(e => e.state === 'sealed'));
});

test('a ready envelope opens its own card at once; the home screen repaints the tiles with the household', () => {
  const js = read('js/first/home.js');
  const tap = js.match(/function tapEnvelope\([^)]*\) \{([\s\S]*?)\n {4}\}/);
  assert.match(tap[1], /if \(ready\) \{[^}]*openCard\(READY_CARD\[env\.key\], b\); return; \}/);
  assert.match(js, /const READY_CARD = \{ room: 'myroom' \};/);
  assert.match(js, /r\.paint = \(\) => \{ paintDock\(\); paintTiles\(ctx\.now\(\)\); \};/);
  assert.match(js, /envButtons\[i\]\.lastChild\.textContent = env\.stamp;/);
  const css = read('css/first.css');
  assert.match(css, /#first \.fh-env\.fh-ready \{/);
});

test('the Your room card says where each saved room is, from the plans, and drops one that is not on them', () => {
  const view = cards().roomView(withRooms([A, { villa: 'santarsa', unit: '5', room: 'nowhere' }, { villa: 'vallorsaia', unit: '10', room: '10' }]), plans, data);
  assert.deepEqual(view.map(v => v.mine), [A, { villa: 'vallorsaia', unit: '10', room: '10' }]);
  assert.equal(view[0].where, 'Villa Santarsa, Apartment 5');
  assert.equal(view[0].name, 'Bedroom 5B');
  assert.equal(view[0].has, plans.roomLine(plans.roomById(plans.unitOf('santarsa', '5'), '5B')));
  assert.equal(view[1].where, 'Villa Vallorsaia, Apartment 10');
  assert.deepEqual(cards().roomView({ reply: YES }, plans, data), []);
});

test('the Your room card is a built card that loads the plans only when opened and opens the plan at the room', () => {
  const c = cards(), js = read('js/first/cards.js');
  assert.ok(c.CARD_KEYS.includes('myroom'));
  assert.match(js, /CARDS\.myroom = \{/);
  assert.match(js, /plans\.mount\(layer, \{ villa: mine\.villa, unit: mine\.unit, mine: lit, photos: root\.sjFirst\.plansPhotos, onClose: shut, direct: true \}\)/);
  assert.match(js, /if \(!rooms\.length\) return say\(w\.home\.soon\);/);
  assert.doesNotMatch(read('index.html'), /plans-data|plans\.js/, 'the plans are still not part of first load');
  assert.equal(words.room.plan, 'See it on the plan');
});

test('the plan lights every room of a household, in one apartment or two', () => {
  const mine = [A, B, { villa: 'vallorsaia', unit: '10', room: '10' }];
  assert.equal(plans.isMine(mine, 'santarsa', '5'), true);
  assert.equal(plans.isMine(mine, 'santarsa', '5', '5A'), true);
  assert.equal(plans.isMine(mine, 'santarsa', '5', '5-bath'), false);
  assert.equal(plans.isMine(mine, 'santarsa', '6'), false);
  assert.equal(plans.isMine(mine, 'vallorsaia', '10', '10'), true);
  assert.deepEqual(plans.mineIn(mine, 'santarsa', '5'), ['5B', '5A']);
  assert.deepEqual(plans.mineIn(A, 'santarsa', '5'), ['5B'], 'one room on its own still works');
  assert.deepEqual(plans.mineIn(null, 'santarsa', '5'), []);
  assert.equal(plans.isMine(null, 'santarsa', '5'), false);
  const js = read('js/first/plans.js');
  assert.match(js, /const leave = direct && onClose;/);
  assert.match(js, /leave \? WORDS\.close : WORDS\.back, \(\) => \(leave \? onClose\(\) : showList\(key\)\)/);
});

test('the dashboard has a room box on each household that has not said no', () => {
  const html = read('dashboard.html');
  assert.match(html, /<script src="js\/first\/plans-data\.js"><\/script>/);
  assert.match(html, /const putRooms = \(r, list\) => run\(r, "rooms", \{ list \}\);/);
  assert.match(html, /\{r\.answer !== "no" && \(\s*<div data-room-row/);
  assert.match(html, /<select data-room-add/);
  assert.match(html, /sjFirst\.roomChoices\(\(sjFirst\.plansData \|\| \{\}\)\.PLANS\)/);
});

test('no guest is named anywhere in the room code or its fixtures', () => {
  ['js/first/core.js', 'js/first/cards.js', 'js/first/home.js', 'js/first/plans.js'].forEach(file => {
    assert.doesNotMatch(read(file), /Floor plan for wedding|\.pptx/i, file);
  });
});

const S = { villa: 'santarsa', unit: '5', room: '5B' }, S2 = { villa: 'santarsa', unit: '5', room: '5A' }, V = { villa: 'vallorsaia', unit: '10', room: '10' };
const yesRow = (n, rooms) => ({ answer: 'yes', coming: Array.from({ length: n }, () => true), people: [], rooms });

test('villaPeople counts the people coming in each household that has a room in the villa', () => {
  const rows = [
    yesRow(2, [S, S2]),
    { answer: 'yes', coming: [true, false, true], people: ['P', 'Q', 'R'], rooms: [S] },
    { answer: null, coming: null, people: ['P', 'Q'], rooms: [S] },
    { answer: null, coming: null, people: [], rooms: [S] },
    { answer: 'no', coming: [false, false], people: ['P', 'Q'], rooms: [S] },
    yesRow(2, [V]),
    yesRow(4, []),
  ];
  assert.deepEqual(core.villaPeople(rows), { santarsa: 7, vallorsaia: 2 });
  assert.deepEqual(core.villaPeople([yesRow(3, [S, V])]), { santarsa: 3, vallorsaia: 3 });
  assert.deepEqual(core.villaPeople(undefined), {});
  assert.deepEqual(core.villaPeople([null, {}, { rooms: 'x' }]), {});
});

test('villaTallies: Villa Santarsa is fine at 31 and over at 32; a villa with no limit is not listed', () => {
  assert.deepEqual(core.VILLA_LIMITS, { santarsa: 31 });
  const full = Array.from({ length: 15 }, () => yesRow(2, [S])).concat([yesRow(1, [S2]), yesRow(8, [V])]);
  assert.deepEqual(core.villaTallies(full, data.PLANS), [{ villa: 'santarsa', name: 'Villa Santarsa', people: 31, limit: 31, over: 0 }]);
  assert.deepEqual(core.villaTallies(full.concat([yesRow(1, [S])]), data.PLANS),
    [{ villa: 'santarsa', name: 'Villa Santarsa', people: 32, limit: 31, over: 1 }]);
  assert.deepEqual(core.villaTallies([yesRow(8, [V])], data.PLANS), []);
  assert.deepEqual(core.villaTallies([], data.PLANS), []);
  assert.deepEqual(core.villaTallies([yesRow(2, [S])], undefined), [{ villa: 'santarsa', name: 'santarsa', people: 2, limit: 31, over: 0 }]);
});

test('the dashboard shows the villa tally above the households and warns when a villa is over', () => {
  const html = read('dashboard.html');
  assert.match(html, /const villaTallies = sjFirst\.villaTallies\(rows, \(sjFirst\.plansData \|\| \{\}\)\.PLANS\);/);
  assert.match(html, /<div key=\{v\.villa\} data-villa-tally data-villa-over=\{v\.over > 0 \? "yes" : "no"\}/);
  assert.match(html, /v\.over \+ " over the limit of " \+ v\.limit/);
});
