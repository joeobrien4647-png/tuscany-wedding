const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const s = require('../js/first/songs-core.js');
const songsCard = require('../js/first/songs-card.js');
const cardJs = fs.readFileSync(path.join(__dirname, '..', 'js/first/songs-card.js'), 'utf8');

// Invented songs, codes and households only: one song from two albums (two Apple ids), and one other song.
const ALBUM = { id: '1000000001', title: 'Mr. Brightside', artist: 'The Killers' };
const SINGLE = { id: '1000000002', title: 'Mr. Brightside', artist: 'The Killers' };
const OTHER = { id: '1000000003', title: 'Other Song', artist: 'Band Three' };
const CODE1 = 'testcode000000000001', CODE2 = 'testcode000000000002', CODE3 = 'testcode000000000003', CODE9 = 'testcode000000000009';
const YES = { answer: 'yes', coming: [true], at: 1 };
const yes = (list, pub) => ({ reply: YES, songs: { at: 1, list }, pub });
const found = song => ({ ...song, art: null, preview: null, link: null });
const KNOWN = { [ALBUM.id]: found(ALBUM), [SINGLE.id]: found(SINGLE), [OTHER.id]: found(OTHER) };
const appleTrack = (song, album) => ({ wrapperType: 'track', kind: 'song', trackId: Number(song.id), trackName: song.title, artistName: song.artist, collectionName: album });

test('songKey matches one song across case, spacing, a remaster note and a featured artist', () => {
  const key = s.songKey('Mr. Brightside', 'The Killers');
  assert.equal(s.songKey('  mr.  BRIGHTSIDE ', 'the killers'), key);
  assert.equal(s.songKey('Mr. Brightside (Remastered 2024)', 'The Killers'), key);
  assert.equal(s.songKey('Mr. Brightside [2011 Remaster]', 'The Killers'), key);
  assert.equal(s.songKey('Mr. Brightside - Remastered 2011', 'The Killers'), key);
  assert.equal(s.songKey('Mr. Brightside (feat. Someone Else)', 'The Killers'), key);
  assert.equal(s.songKey('Mr. Brightside', 'The Killers feat. Someone Else'), key);
  assert.notEqual(s.songKey('Mr. Brightside', 'Another Band'), key);
  assert.notEqual(s.songKey('Mr. Brightside (Live)', 'The Killers'), key);
  assert.notEqual(s.songKey('Feathers', 'The Killers'), s.songKey('', 'The Killers'));
});
test('boardRows shows one song from two albums as one row, counting households', () => {
  const rows = s.boardRows({ picks: { [CODE1]: [ALBUM.id], [CODE2]: [SINGLE.id] }, hidden: {} }, CODE9, [], KNOWN);
  assert.deepEqual(rows.map(r => [r.title, r.n]), [['Mr. Brightside', 2]]);
});
test('boardRows counts a household holding both ids once, and the row carries the id most households hold', () => {
  const rows = s.boardRows({ picks: { [CODE1]: [ALBUM.id, SINGLE.id], [CODE2]: [SINGLE.id] }, hidden: {} }, CODE9, [], KNOWN);
  assert.deepEqual(rows.map(r => [r.id, r.n]), [[SINGLE.id, 2]]);
});
test('boardRows counts your own song together with the same song under another id, as yours', () => {
  const rows = s.boardRows({ picks: { [CODE1]: [ALBUM.id], [CODE2]: [OTHER.id] }, hidden: {} }, CODE3, [SINGLE], KNOWN);
  assert.deepEqual(rows.map(r => [r.id, r.n, r.mine]), [[SINGLE.id, 2, true], [OTHER.id, 1, false]]);
});
test('uniqueSongs keeps the first of two catalogue entries of one song; fromAppleBody keeps both ids for lookups', () => {
  const body = { results: [appleTrack(ALBUM, 'Hot Fuss'), appleTrack(SINGLE, 'Mr. Brightside - Single'), appleTrack(OTHER, 'Three')] };
  const all = s.fromAppleBody(body);
  assert.deepEqual(all.map(f => f.id), [ALBUM.id, SINGLE.id, OTHER.id]);
  assert.deepEqual(s.uniqueSongs(all).map(f => f.id), [ALBUM.id, OTHER.id]);
  assert.deepEqual(s.uniqueSongs(null), []);
});
test('songRows and djText list one song from two albums once, with both households', () => {
  const welcome = { tokAAAAAAAAAAAAAAAA: { display: 'House One' }, tokBBBBBBBBBBBBBBBB: { display: 'House Two' } };
  const household = { tokAAAAAAAAAAAAAAAA: yes([ALBUM], CODE1), tokBBBBBBBBBBBBBBBB: yes([SINGLE, OTHER], CODE2) };
  const rows = s.songRows(welcome, household, null);
  assert.deepEqual(rows.map(r => [r.title, r.n, r.households]), [['Mr. Brightside', 2, ['House One', 'House Two']], ['Other Song', 1, ['House Two']]]);
  assert.equal(s.djText(rows), 'Song requests\nMr. Brightside, The Killers (2)\nOther Song, Band Three (1)');
  assert.equal(s.djText([{ title: 'Mr. Brightside', artist: 'The Killers', n: 1 }, { title: 'Mr. Brightside', artist: 'The Killers', n: 1 }]),
    'Song requests\nMr. Brightside, The Killers (2)');
});
test('songRows counts a board entry whose household is no longer listed, so the DJ list matches the board', () => {
  const welcome = { tokAAAAAAAAAAAAAAAA: { display: 'House One' } };
  const household = { tokAAAAAAAAAAAAAAAA: yes([ALBUM], CODE1), tokGONEGONEGONEGONE: yes([SINGLE, OTHER], CODE2) };
  const board = { picks: { [CODE1]: [ALBUM.id], [CODE2]: [SINGLE.id, OTHER.id], [CODE3]: ['1000000004'] }, hidden: { [OTHER.id]: true } };
  const rows = s.songRows(welcome, household, board);
  assert.deepEqual(rows.map(r => [r.id, r.title, r.n, r.households]), [
    [ALBUM.id, 'Mr. Brightside', 2, ['House One']],
    ['1000000004', '1000000004', 1, []]
  ]);
  assert.equal(s.djText(rows), 'Song requests\nMr. Brightside, The Killers (2)', 'an id with no name yet stays out of the DJ text');
});
const ORPHAN_WELCOME = { tokAAAAAAAAAAAAAAAA: { display: 'House One' } };
const ORPHAN_HOUSEHOLD = { tokAAAAAAAAAAAAAAAA: yes([ALBUM], CODE1), tokGONEGONEGONEGONE: yes([SINGLE, OTHER], CODE2) };
const ORPHAN_BOARD = { picks: { [CODE1]: [ALBUM.id], [CODE2]: [SINGLE.id, OTHER.id], [CODE3]: ['1000000004', '1000000006'] }, hidden: { [OTHER.id]: true, '1000000006': true } };
test('orphanIds lists the board ids under no listed household that no saved list names, for the Apple lookup', () => {
  assert.deepEqual(s.orphanIds(ORPHAN_WELCOME, ORPHAN_HOUSEHOLD, ORPHAN_BOARD), ['1000000004']);
  assert.deepEqual(s.orphanIds(ORPHAN_WELCOME, ORPHAN_HOUSEHOLD, null), []);
  assert.deepEqual(s.orphanIds(null, ORPHAN_HOUSEHOLD, ORPHAN_BOARD), []);
});
test('songRows names such an id from the Apple answer, and joins it to the same song under another id', () => {
  const some = found({ id: '1000000004', title: 'Some Song', artist: 'Some Artist' });
  const named = s.songRows(ORPHAN_WELCOME, ORPHAN_HOUSEHOLD, ORPHAN_BOARD, { '1000000004': some });
  assert.deepEqual(named.map(r => [r.id, r.title, r.artist, r.n, r.households]), [
    [ALBUM.id, 'Mr. Brightside', 'The Killers', 2, ['House One']],
    ['1000000004', 'Some Song', 'Some Artist', 1, []]
  ]);
  assert.equal(s.djText(named), 'Song requests\nMr. Brightside, The Killers (2)\nSome Song, Some Artist (1)');
  const same = s.songRows(ORPHAN_WELCOME, ORPHAN_HOUSEHOLD, ORPHAN_BOARD, { '1000000004': found({ id: '1000000004', title: 'Mr. Brightside', artist: 'The Killers' }) });
  assert.deepEqual(same.map(r => [r.id, r.n]), [[ALBUM.id, 3]]);
  const junk = s.songRows(ORPHAN_WELCOME, ORPHAN_HOUSEHOLD, ORPHAN_BOARD, { '1000000004': { id: '1000000004', title: 'No Artist' } });
  assert.deepEqual(junk.map(r => [r.title, r.artist]), [['Mr. Brightside', 'The Killers'], ['1000000004', '']], 'a broken answer leaves the id');
});
test('removeSteps with welcome skips a leftover household the rules would refuse, so the take-down finishes', () => {
  const household = { tokGONEGONEGONEGONE: yes([OTHER, ALBUM], CODE1), tokBBBBBBBBBBBBBBBB: yes([OTHER], CODE2) };
  const welcome = { tokBBBBBBBBBBBBBBBB: { display: 'House Two' } };
  assert.deepEqual(s.removeSteps(household, OTHER.id, welcome), [
    { ref: 'board/hidden/' + OTHER.id, value: true },
    { ref: 'household/tokBBBBBBBBBBBBBBBB/songs', value: null },
    { ref: 'board/picks/' + CODE2, value: null }
  ]);
  assert.equal(s.removeSteps(household, OTHER.id).length, 5, 'without welcome every household key is walked, as before');
});
test('removeSteps takes down every id the saved lists hold for the same song', () => {
  const household = { tokAAAAAAAAAAAAAAAA: yes([ALBUM, OTHER], CODE1), tokBBBBBBBBBBBBBBBB: yes([SINGLE], CODE2) };
  const welcome = { tokAAAAAAAAAAAAAAAA: {}, tokBBBBBBBBBBBBBBBB: {} };
  assert.deepEqual(s.removeSteps(household, ALBUM.id, welcome), [
    { ref: 'board/hidden/' + ALBUM.id, value: true },
    { ref: 'board/hidden/' + SINGLE.id, value: true },
    { ref: 'household/tokAAAAAAAAAAAAAAAA/songs', value: { list: [OTHER], at: { '.sv': 'timestamp' } } },
    { ref: 'board/picks/' + CODE1, value: [OTHER.id] },
    { ref: 'household/tokBBBBBBBBBBBBBBBB/songs', value: null },
    { ref: 'board/picks/' + CODE2, value: null }
  ]);
});
function changeRig(load, board) {
  const calls = [];
  const store = {
    load: () => Promise.resolve(load),
    loadBoard: tok => { calls.push('loadBoard ' + tok); return Promise.resolve(board); },
    claimPub: () => Promise.resolve(CODE1),
    saveSongs: (tok, list) => { calls.push('saveSongs ' + list.map(x => x.id).join()); return Promise.resolve(true); },
    saveBoard: (code, ids) => { calls.push('saveBoard ' + code + ' ' + ids.join()); return Promise.resolve(true); }
  };
  return { calls, deps: { store } };
}
const settle = () => new Promise(r => setTimeout(r, 0));
test('applyChange drops a song taken down from the list before it saves, so the rules accept the save', async () => {
  const TOKEN = 'tok_SONGSCARDABCDEFG', HIDDEN = { picks: {}, hidden: { [ALBUM.id]: true } };
  const saves = calls => calls.filter(c => !c.startsWith('loadBoard'));
  const added = changeRig(yes([ALBUM, OTHER], CODE1), HIDDEN);
  const res = await songsCard.applyChange(added.deps, yes([ALBUM, OTHER], CODE1), TOKEN, { add: found({ id: '1000000005', title: 'New', artist: 'Band' }) });
  await settle();
  assert.equal(res.ok, true);
  assert.deepEqual(saves(added.calls), ['saveSongs ' + OTHER.id + ',1000000005', 'saveBoard ' + CODE1 + ' ' + OTHER.id + ',1000000005']);
  assert.deepEqual(res.household.songs.list.map(x => x.id), [OTHER.id, '1000000005']);
  const removed = changeRig(yes([ALBUM, OTHER], CODE1), HIDDEN);
  assert.equal((await songsCard.applyChange(removed.deps, yes([ALBUM, OTHER], CODE1), TOKEN, { remove: OTHER.id })).ok, true);
  await settle();
  assert.deepEqual(saves(removed.calls), ['saveSongs ', 'saveBoard ' + CODE1 + ' ']);
  const gone = changeRig(yes([ALBUM], CODE1), HIDDEN);
  assert.equal((await songsCard.applyChange(gone.deps, yes([ALBUM], CODE1), TOKEN, { remove: ALBUM.id })).ok, true);
  await settle();
  assert.deepEqual(saves(gone.calls), ['saveSongs ', 'saveBoard ' + CODE1 + ' '], 'a song taken down can still be removed');
  const noBoard = changeRig(yes([OTHER], CODE1), undefined);
  assert.equal((await songsCard.applyChange(noBoard.deps, yes([OTHER], CODE1), TOKEN, { add: found(ALBUM) })).ok, true, 'no board answer: saved as before');
});
test('the search shows one entry per song, and Me too for a song already on the board under another id', () => {
  const body = cardJs.slice(cardJs.indexOf('function paintResults()'), cardJs.indexOf('function paintBoard()'));
  assert.ok(body.includes('songs.uniqueSongs('));
  assert.ok(body.includes('W.metoo'));
  assert.ok(body.includes('change({ add: onBoard }, b)'));
});
