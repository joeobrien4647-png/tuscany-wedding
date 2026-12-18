(function (root) {
  'use strict';
  // The song board rules, with no screen in them: how a household's songs and the public board are cleaned, how the
  // board is counted, what Apple's answers become, and the dashboard's rows and writes. The same limits are enforced
  // by the database rules (firebase.rules.json).
  //   Song  { id, title, artist, day? }                day is private; older requests have none
  //   Songs { at, list: Song[] }                       1 to 3 songs, no id twice
  //   Board { picks: { <code>: id[] }, hidden: { <id>: true } }
  //   Found { id, title, artist, art, preview, link }  from Apple; art, preview and link may be null
  //   Step  { ref, value }                             one dashboard write, value null means remove
  const MAX_SONGS = 3, TEXT_MAX = 200, SEARCH_MIN = 2, SEARCH_LIMIT = 8, LOOKUP_CHUNK = 50;
  const APPLE_ID = /^[0-9]{1,12}$/, ID = /^(?:[0-9]{1,12}|m_[0-9a-f]{24})$/, CODE = /^[A-Za-z0-9_-]{20}$/;
  const DAYS = Object.freeze(['fri', 'sat', 'sun']);
  const DAY_LABELS = Object.freeze({ fri: 'Friday welcome', sat: 'Saturday dancing', sun: 'Sunday pool', unassigned: 'Unassigned' });
  const APPLE = 'https://itunes.apple.com/';

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.songsOpen ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isId = v => typeof v === 'string' && ID.test(v);
  const isAppleId = v => typeof v === 'string' && APPLE_ID.test(v);
  const dayOf = song => has(song, 'day') && DAYS.includes(song.day) ? song.day : 'unassigned';
  const saidYes = h => isObject(h) && isObject(h.reply) && h.reply.answer === 'yes';
  // A line break or other control character becomes one space, so a song stays on one line.
  const oneLine = s => String(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
  // Cut by whole characters (never half an emoji), at most max UTF-16 units, as the database counts.
  function cut(s, max) {
    let out = '';
    for (const ch of s) { if (out.length + ch.length > max) break; out += ch; }
    return out;
  }
  // Apple's links go into src and href, so only plain https addresses are kept.
  const httpsUrl = v => (typeof v === 'string' && /^https:\/\/[^\s"'<>\\]+$/.test(v) ? v : null);
  const byName = (a, b) => a.toLowerCase().localeCompare(b.toLowerCase());
  const byCount = (a, b) => b.n - a.n || a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  // A saved list may come back as an array (with null holes) or as an object keyed by slot; anything else is junk.
  function entriesOf(raw) {
    if (Array.isArray(raw)) return raw;
    if (!isObject(raw)) return null;
    const keys = Object.keys(raw);
    return keys.every(k => /^[0-9]+$/.test(k)) ? keys.map(Number).sort((a, b) => a - b).map(k => raw[k]) : null;
  }
  function cleanText(v) {
    if (typeof v !== 'string' || !v.length || v.length > TEXT_MAX) return null;
    return oneLine(v) || null;
  }
  function cleanSong(raw) {
    if (!isObject(raw) || !isId(raw.id)) return null;
    const title = cleanText(raw.title), artist = cleanText(raw.artist);
    if (!title || !artist) return null;
    const song = { id: raw.id, title, artist };
    if (dayOf(raw) !== 'unassigned') song.day = raw.day;
    return song;
  }
  function cleanList(raw) {
    const out = [];
    (entriesOf(raw) || []).forEach(entry => {
      const song = cleanSong(entry);
      if (song && out.length < MAX_SONGS && !out.some(s => s.id === song.id)) out.push(song);
    });
    return out;
  }
  function cleanSongs(raw) {
    if (!isObject(raw) || typeof raw.at !== 'number') return null;
    const list = cleanList(raw.list);
    return list.length ? { at: raw.at, list } : null;
  }
  const cleanPub = raw => (typeof raw === 'string' && CODE.test(raw) ? raw : null);
  function cleanIds(raw) {
    const out = [];
    (entriesOf(raw) || []).forEach(id => { if (isId(id) && out.length < MAX_SONGS && out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  function cleanBoard(raw) {
    const picks = {}, hidden = {}, b = isObject(raw) ? raw : {};
    if (isObject(b.picks)) Object.keys(b.picks).forEach(code => {
      const ids = CODE.test(code) ? cleanIds(b.picks[code]) : [];
      if (ids.length) picks[code] = ids;
    });
    if (isObject(b.hidden)) Object.keys(b.hidden).forEach(id => { if (ID.test(id) && b.hidden[id] === true) hidden[id] = true; });
    return { picks, hidden };
  }

  function addSong(list, song) {
    const l = Array.isArray(list) ? list : [], s = cleanSong(song);
    if (!s || l.length >= MAX_SONGS || l.some(x => x.id === s.id || keyOf(x) === keyOf(s))) return null;
    return l.concat([s]);
  }
  const removeSong = (list, id) => (Array.isArray(list) ? list : []).filter(s => s.id !== id);
  const idsOf = list => (Array.isArray(list) ? list : []).map(s => s.id);

  // One song can have several Apple ids (an album and a single, a remaster). They share a key: the title and artist
  // without case, extra spaces, a remaster note or a featured artist.
  function songKey(title, artist) {
    const plain = v => oneLine(typeof v === 'string' ? v : '').toLowerCase()
      .replace(/\s*[([][^)\]]*\bremaster[^)\]]*[)\]]/g, ' ')
      .replace(/\s+-\s+[^-]*\bremaster.*$/, ' ')
      .replace(/\s*[([]\s*(?:feat|ft|featuring)\b[^)\]]*[)\]]/g, ' ')
      .replace(/\s+(?:feat|ft)\.\s.*$/, ' ')
      .replace(/\s+/g, ' ').trim();
    return plain(title) + '\n' + plain(artist);
  }
  const keyOf = s => songKey(s.title, s.artist);
  const requestKey = s => dayOf(s) + '\n' + keyOf(s);
  // The first of each song, so a search shows one entry per song.
  function uniqueSongs(list) {
    const seen = {};
    return (Array.isArray(list) ? list : []).filter(f => {
      if (!isObject(f) || has(seen, keyOf(f))) return false;
      seen[keyOf(f)] = true;
      return true;
    });
  }
  // A group's id: the one most households hold, then the lowest.
  const topId = counts => Object.keys(counts).sort((x, y) => counts[y] - counts[x] || (x < y ? -1 : x > y ? 1 : 0))[0];

  // Every requested song that is not taken down, one row per song, with how many households want it. This household
  // is counted from its own list (the board entry may be behind it), and its songs show even when Apple did not
  // return them. A row's id is this household's own when it is theirs, else the one most households hold.
  function boardRows(board, ownCode, ownList, known) {
    const b = cleanBoard(board), mine = cleanList(ownList), k = isObject(known) ? known : {}, groups = {};
    const infoOf = id => (has(k, id) && isObject(k[id]) ? k[id] : null) || mine.find(s => s.id === id) || null;
    const hold = (who, id) => {
      const info = b.hidden[id] ? null : infoOf(id);
      if (!info) return;
      const key = keyOf(info), g = groups[key] = groups[key] || { who: {}, ids: {} };
      g.who[who] = true;
      g.ids[id] = (g.ids[id] || 0) + 1;
    };
    Object.keys(b.picks).forEach(code => { if (code !== ownCode) b.picks[code].forEach(id => hold(code, id)); });
    mine.forEach(s => hold('', s.id));
    return Object.keys(groups).map(key => {
      const g = groups[key], own = mine.find(s => has(g.ids, s.id)), id = own ? own.id : topId(g.ids), from = infoOf(id);
      return { id, n: Object.keys(g.who).length, mine: !!own, title: from.title, artist: from.artist, art: from.art || null, preview: from.preview || null, link: from.link || null };
    }).sort(byCount);
  }

  // The ids this household's board entry should hold when it is out of line with the list (empty ids: delete it).
  function boardRepair(board, ownCode, ownList) {
    if (!cleanPub(ownCode)) return null;
    const entry = cleanBoard(board).picks[ownCode] || [], ids = idsOf(cleanList(ownList));
    return entry.length === ids.length && entry.every((id, i) => id === ids[i]) ? null : { ids };
  }

  const searchKey = term => (typeof term === 'string' ? term : '').replace(/\s+/g, ' ').trim().toLowerCase();
  function searchUrl(term) {
    const key = searchKey(term);
    if (Array.from(key).length < SEARCH_MIN) return null;
    // No media=music: with it Apple redirects every iPhone browser to its Music app, which a fetch cannot follow.
    return APPLE + 'search?term=' + encodeURIComponent(key) + '&country=GB&entity=song&limit=' + SEARCH_LIMIT;
  }
  function lookupUrls(ids) {
    const list = [], urls = [];
    (Array.isArray(ids) ? ids : []).forEach(id => { if (isAppleId(id) && list.indexOf(id) < 0) list.push(id); });
    for (let i = 0; i < list.length; i += LOOKUP_CHUNK) urls.push(APPLE + 'lookup?id=' + list.slice(i, i + LOOKUP_CHUNK).join(',') + '&country=GB');
    return urls;
  }
  const appleText = v => (typeof v === 'string' ? cut(oneLine(v), TEXT_MAX).trim() : '');
  function fromApple(r) {
    if (!isObject(r) || r.wrapperType !== 'track' || r.kind !== 'song') return null;
    const id = Number.isSafeInteger(r.trackId) ? String(r.trackId) : r.trackId;
    const title = appleText(r.trackName), artist = appleText(r.artistName);
    if (!isAppleId(id) || !title || !artist) return null;
    const art = httpsUrl(r.artworkUrl100);
    return { id, title, artist, art: art ? art.replace(/100x100bb(?=\.[a-z]+$)/, '200x200bb') : null, preview: httpsUrl(r.previewUrl), link: httpsUrl(r.trackViewUrl) };
  }
  function fromAppleBody(body) {
    const out = [];
    (isObject(body) && Array.isArray(body.results) ? body.results : []).forEach(r => {
      const f = fromApple(r);
      if (f && !out.some(x => x.id === f.id)) out.push(f);
    });
    return out;
  }

  // What the Songs card shows: closed from the close time; before it, open for a yes and reply first otherwise.
  function songsView(household, nowMs) {
    const songs = cleanSongs(isObject(household) ? household.songs : null), mine = songs ? songs.list : [];
    const state = !core.songsOpen(nowMs) ? 'closed' : saidYes(household) ? 'open' : 'replyFirst';
    return { state, mine, full: mine.length >= MAX_SONGS };
  }

  // ---- the dashboard: every household's private list, so it works without Apple ----
  const savedList = (household, token) => (isObject(household[token]) ? cleanSongs(household[token].songs) : null) || { list: [] };
  // One row per song and day from listed yes households, plus the board entries of no listed yes household (a
  // household taken off the list, or one whose take-down stopped part way), so the count matches the guests' board.
  // Such an entry is named from any saved list that has the song, else from known (Apple's answer for orphanIds, by
  // id), else by its id alone with no artist; it adds no household name.
  function savedNames(household) {
    const named = {};
    Object.keys(household).forEach(token => savedList(household, token).list.forEach(s => { if (!has(named, s.id)) named[s.id] = s; }));
    return named;
  }
  const yesTokens = (welcome, household) => Object.keys(welcome).filter(token => isObject(welcome[token]) && saidYes(household[token]));
  function orphanCodes(welcome, household, b) {
    const pubs = {};
    yesTokens(welcome, household).forEach(token => { const code = cleanPub(household[token].pub); if (code) pubs[code] = true; });
    return Object.keys(b.picks).filter(code => !pubs[code]);
  }
  // The board ids of no listed yes household that no saved list names and that are not taken down: the dashboard
  // asks Apple for their names.
  function orphanIds(welcome, household, board) {
    if (!isObject(welcome) || !isObject(household)) return [];
    const b = cleanBoard(board), named = savedNames(household), out = [];
    orphanCodes(welcome, household, b).forEach(code => b.picks[code].forEach(id => {
      if (isAppleId(id) && !b.hidden[id] && !has(named, id) && out.indexOf(id) < 0) out.push(id);
    }));
    return out.sort();
  }
  function songRows(welcome, household, board, known) {
    if (!isObject(welcome) || !isObject(household)) return [];
    const b = cleanBoard(board), groups = {}, named = savedNames(household), k = isObject(known) ? known : {};
    const knownSong = id => { const s = isAppleId(id) && has(k, id) ? cleanSong(k[id]) : null; return s && s.id === id ? s : null; };
    const hold = (who, s, display) => {
      if (b.hidden[s.id]) return;
      const key = requestKey(s), g = groups[key] = groups[key] || { who: {}, ids: {}, songs: {}, households: [] };
      if (!g.who[who]) { g.who[who] = true; if (display !== null) g.households.push(display); }
      g.ids[s.id] = (g.ids[s.id] || 0) + 1;
      if (!has(g.songs, s.id)) g.songs[s.id] = s;
    };
    yesTokens(welcome, household).forEach(token => {
      const display = typeof welcome[token].display === 'string' ? welcome[token].display : '';
      savedList(household, token).list.forEach(s => hold('h:' + token, s, display));
    });
    orphanCodes(welcome, household, b).forEach(code => b.picks[code].forEach(id => {
      // A public pick contains only an ID. Never borrow the day from someone else's private request.
      const info = has(named, id) ? named[id] : knownSong(id);
      hold('p:' + code, { id, title: info ? info.title : id, artist: info ? info.artist : '' }, null);
    }));
    return Object.keys(groups).map(key => {
      const g = groups[key], id = topId(g.ids), s = g.songs[id];
      const row = { id, title: s.title, artist: s.artist, n: Object.keys(g.who).length, households: g.households.sort(byName) };
      if (s.day) row.day = s.day;
      return row;
    }).sort(byCount);
  }
  function playlistGroups(rows) {
    const list = (Array.isArray(rows) ? rows : []).filter(isObject);
    return DAYS.concat('unassigned').map(key => ({
      key, label: DAY_LABELS[key], rows: list.filter(row => dayOf(row) === key)
    })).filter(group => group.rows.length);
  }

  // The DJ gets track names and counts only. The old flat format stays intact for wholly undated lists.
  function djText(rows) {
    const groups = playlistGroups(rows);
    const dated = groups.some(group => group.key !== 'unassigned');
    const lines = ['Song requests'];
    for (const group of groups) {
      const songs = new Map();
      group.rows.forEach(row => {
        const title = cleanText(row.title), artist = cleanText(row.artist);
        if (!title || !artist || !Number.isSafeInteger(row.n) || row.n < 1) return;
        const key = songKey(title, artist);
        if (songs.has(key)) songs.get(key).n += row.n;
        else songs.set(key, { title, artist, n: row.n });
      });
      if (!songs.size) continue;
      if (dated) lines.push('', group.label);
      songs.forEach(r => lines.push(r.title + ', ' + r.artist + ' (' + r.n + ')'));
    }
    if (lines.length === 1) lines.push('No requests yet');
    return lines.join('\n');
  }
  // Taking a song down: hidden first, so no phone can add it again meanwhile, for every id the saved lists hold for
  // the same song; then each list that has one, each followed by its board entry (the rules check an entry against
  // the list already saved). Given welcome, only listed households are written: the rules refuse a list for a
  // household that is not, which would stop the take-down part way.
  function removeSteps(household, id, welcome) {
    if (!isId(id)) return [];
    const all = isObject(household) ? household : {}, tokens = Object.keys(all);
    const listed = isObject(welcome) ? token => has(welcome, token) && welcome[token] != null : () => true;
    let key = null;
    tokens.forEach(token => savedList(all, token).list.forEach(s => { if (s.id === id && key === null) key = keyOf(s); }));
    const ids = [id];
    if (key !== null) tokens.forEach(token => savedList(all, token).list.forEach(s => { if (keyOf(s) === key && ids.indexOf(s.id) < 0) ids.push(s.id); }));
    const steps = ids.map(x => ({ ref: 'board/hidden/' + x, value: true }));
    tokens.filter(listed).forEach(token => {
      const songs = savedList(all, token);
      if (!songs.list.some(s => ids.indexOf(s.id) >= 0)) return;
      const list = songs.list.filter(s => ids.indexOf(s.id) < 0), code = cleanPub(all[token].pub);
      steps.push({ ref: 'household/' + token + '/songs', value: list.length ? { list, at: { '.sv': 'timestamp' } } : null });
      if (code) steps.push({ ref: 'board/picks/' + code, value: list.length ? idsOf(list) : null });
    });
    return steps;
  }
  const allowSteps = id => (isId(id) ? [{ ref: 'board/hidden/' + id, value: null }] : []);
  const hiddenIds = board => Object.keys(cleanBoard(board).hidden).sort();

  const api = { MAX_SONGS, TEXT_MAX, SEARCH_MIN, SEARCH_LIMIT, LOOKUP_CHUNK, ID, APPLE_ID, DAYS, CODE, cleanSong, cleanSongs, cleanPub, cleanBoard,
    addSong, removeSong, idsOf, songKey, uniqueSongs, boardRows, boardRepair, searchUrl, searchKey, lookupUrls, fromApple, fromAppleBody, songsView,
    songRows, orphanIds, playlistGroups, djText, removeSteps, allowSteps, hiddenIds };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.songs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
