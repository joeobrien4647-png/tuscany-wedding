(function (root) {
  'use strict';
  // The invitation layer shows only when switched on in index.html, or forced with ?first=1 (?first=0 forces it off).
  // A password reset link (?signin=1) always goes straight to Sign in.
  function shouldShowFirst({ search, enabled, signingIn }) {
    if (signingIn) return false;
    const forced = new URLSearchParams(search || '').get('first');
    if (forced === '1') return true;
    if (forced === '0') return false;
    return !!enabled;
  }

  // Testing only: a local or home-network host with ?wtest=1 (the same check as js/invite.js). loc is like window.location.
  const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/;
  function isLocalTest(loc) {
    try { return LOCAL_HOST.test(loc.hostname) && new URLSearchParams(loc.search).get('wtest') === '1'; } catch (e) { return false; }
  }

  const SENTIMENTAL = /\bour story\b|\blove story\b|\bshe said yes\b|\bhappily ever after\b|\bsoul ?mates?\b|\bfairy ?tale\b|\bmeant to be\b|\btrue love\b/i;
  // Copy rules for every guest-facing line: same four checks as js/storybook.js.
  function copyProblems(text) {
    const s = String(text || ''), problems = [];
    if (s.includes(String.fromCharCode(0x2014))) problems.push('em dash');
    if (s.includes(String.fromCharCode(0xb7))) problems.push('middle dot');
    if (/\.\s*$/.test(s)) problems.push('trailing full stop');
    if (SENTIMENTAL.test(s)) problems.push('sentimental');
    return problems;
  }

  // Dates. Times are UTC; UK is GMT until 28 Mar 2027, then BST.
  const WEDDING_MS = Date.UTC(2027, 4, 28, 23); // Sat 29 May 2027, 00:00 UK
  const REPLIES_CLOSE_MS = Date.UTC(2027, 2, 1); // end of Sun 28 Feb 2027
  const SONGS_CLOSE_MS = Date.UTC(2027, 4, 1, 23); // end of Sat 1 May 2027 UK
  const SHARE_GBP = 150;
  const SHARE_DUE_MS = Date.UTC(2027, 2, 31, 12); // the share is due by Wed 31 Mar 2027
  const LOCKS = Object.freeze([
    Object.freeze({ key: 'estate', opensMs: Date.UTC(2027, 1, 1, 8) }),
    Object.freeze({ key: 'room', opensMs: Date.UTC(2027, 3, 1, 7) }),
    Object.freeze({ key: 'menu', opensMs: Date.UTC(2027, 4, 1, 7) }),
    Object.freeze({ key: 'table', opensMs: Date.UTC(2027, 4, 1, 7) }),
    Object.freeze({ key: 'film', opensMs: Date.UTC(2027, 4, 1, 7) }),
    Object.freeze({ key: 'photos', opensMs: null })
  ]);

  const repliesOpen = nowMs => nowMs < REPLIES_CLOSE_MS;
  const songsOpen = nowMs => nowMs < SONGS_CLOSE_MS;
  // The original site uses UK midnight. A guest guide can supply midnight at the venue.
  const weddingDay = (nowMs, start = WEDDING_MS) => (nowMs < start ? 'before' : nowMs < start + 86400000 ? 'today' : 'after');

  function countdown(targetMs, nowMs) {
    const left = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
    return { days: Math.floor(left / 86400), hours: Math.floor(left % 86400 / 3600), minutes: Math.floor(left % 3600 / 60), seconds: left % 60 };
  }

  const lockState = (lock, nowMs, hasContent) =>
    lock.opensMs !== null && nowMs >= lock.opensMs && hasContent ? 'ready' : 'sealed';
  const nextLock = nowMs => LOCKS.find(l => l.opensMs !== null && l.opensMs > nowMs) || null;

  // A household's rooms as the dashboard saved them: household/<token>/rooms = { list: [{ villa, unit, room }], at }.
  // The names are the ones in plans-data.js; one that is not on the plans is dropped where it is drawn.
  const ROOM_PART = { villa: /^[a-z]{1,16}$/, unit: /^[a-z0-9]{1,8}$/, room: /^[A-Za-z0-9-]{1,16}$/ };
  const MAX_ROOMS = 8;
  const roomKey = r => r.villa + '/' + r.unit + '/' + r.room;
  function cleanRooms(raw) {
    const list = Array.isArray(raw) ? raw : isObj(raw) ? Object.keys(raw).filter(k => /^[0-7]$/.test(k)).sort().map(k => raw[k]) : [];
    const seen = {};
    return list.filter(r => isObj(r) && Object.keys(ROOM_PART).every(k => typeof r[k] === 'string' && ROOM_PART[k].test(r[k])))
      .map(r => ({ villa: r.villa, unit: r.unit, room: r.room }))
      .filter(r => (seen[roomKey(r)] ? false : (seen[roomKey(r)] = true)))
      .slice(0, MAX_ROOMS);
  }
  const roomsOf = household => (isObj(household) && isObj(household.rooms) ? cleanRooms(household.rooms.list) : []);
  // The dashboard's list of bedrooms, by apartment, from the plans (plans-data.js PLANS): [{ label, rooms: [{ key,
  // villa, unit, room, label, short }] }]. A room with no beds is never offered.
  const BED_SLEEPS = { double: 2, single: 1 };
  function roomChoices(plans) {
    if (!isObj(plans)) return [];
    return Object.keys(plans).flatMap(villa => {
      const place = plans[villa], units = isObj(place.units) ? place.units : {};
      return (Array.isArray(place.order) ? place.order : Object.keys(units)).filter(unit => isObj(units[unit])).map(unit => {
        const u = units[unit];
        const rooms = (Array.isArray(u.floors) ? u.floors : []).flatMap(f => (Array.isArray(f.rooms) ? f.rooms : []))
          .filter(room => Array.isArray(room.beds) && room.beds.length > 0)
          .map(room => {
            const sleeps = room.beds.reduce((n, bed) => n + (BED_SLEEPS[bed[0]] || 0) * bed[1], 0);
            return { key: roomKey({ villa, unit, room: room.id }), villa, unit, room: room.id,
              label: room.name + ', sleeps ' + sleeps, short: u.title + ', ' + room.name };
          });
        return { label: place.name + ', ' + u.title, rooms };
      }).filter(group => group.rooms.length > 0);
    });
  }
  // How many households each room has been given to, by room key (two households can share a room on purpose).
  function roomCounts(rows) {
    const counts = {};
    (Array.isArray(rows) ? rows : []).forEach(row => (Array.isArray(row.rooms) ? row.rooms : [])
      .forEach(r => { counts[roomKey(r)] = (counts[roomKey(r)] || 0) + 1; }));
    return counts;
  }
  // How many people each villa is booked for; a villa with no entry has no limit to warn about.
  const VILLA_LIMITS = { santarsa: 31 };
  // The people a dashboard row brings: those coming on a yes, everyone invited before a reply, nobody on a no.
  function rowPeople(row) {
    if (!isObj(row) || row.answer === 'no') return 0;
    if (Array.isArray(row.coming) && row.coming.length) return row.coming.filter(c => c === true).length;
    return Math.max(1, Array.isArray(row.people) ? row.people.length : 0);
  }
  // People placed in each villa, by villa key: a household counts once in every villa it has a room in.
  function villaPeople(rows) {
    const counts = {};
    (Array.isArray(rows) ? rows : []).forEach(row => {
      const villas = {};
      (isObj(row) && Array.isArray(row.rooms) ? row.rooms : []).forEach(r => { if (isObj(r) && typeof r.villa === 'string') villas[r.villa] = true; });
      const people = rowPeople(row);
      if (people > 0) Object.keys(villas).forEach(villa => { counts[villa] = (counts[villa] || 0) + people; });
    });
    return counts;
  }
  // The dashboard's tally for each villa that has a limit and somebody placed: [{ villa, name, people, limit, over }].
  function villaTallies(rows, plans) {
    const counts = villaPeople(rows);
    return Object.keys(VILLA_LIMITS).filter(villa => counts[villa] > 0).map(villa => {
      const place = isObj(plans) && isObj(plans[villa]) ? plans[villa] : null, limit = VILLA_LIMITS[villa];
      return { villa, name: place && typeof place.name === 'string' ? place.name : villa, people: counts[villa], limit,
        over: Math.max(0, counts[villa] - limit) };
    });
  }

  // Household helpers: a household may be null, undefined or {}.
  const replyOf = household => (household && household.reply) || null;
  const stayChoiceOf = household => (household && household.stay && household.stay.choice) || null;
  const saidYes = household => !!replyOf(household) && replyOf(household).answer === 'yes';
  const stayIsOpen = household => saidYes(household) && (!stayChoiceOf(household) || stayChoiceOf(household) === 'later');

  function comingCount(household) {
    if (!saidYes(household)) return 0;
    const coming = replyOf(household).coming;
    return Array.isArray(coming) && coming.length ? coming.filter(c => c === true).length : 1;
  }

  // What a stay at the villas comes to for the people coming. `free` is the places on the invitation that aren't charged
  // (children): they come along, but add nothing to the total. { shares, total, free: the names of those coming free }
  function stayCost(coming, people, free) {
    const here = (Array.isArray(coming) ? coming : []).map((c, i) => (c === true ? i : -1)).filter(i => i >= 0);
    const without = here.filter(i => Array.isArray(free) && free.includes(i));
    const shares = here.length - without.length;
    return { shares, total: '\u00a3' + (SHARE_GBP * shares).toLocaleString('en-GB'), free: without.map(i => (people || [])[i]).filter(Boolean) };
  }
  // Every place on the invitation is marked: they are our guests, and nothing on the site asks them to pay.
  const nothingToPay = (people, free) => Array.isArray(people) && people.length > 0 && Array.isArray(free) && people.every((_, i) => free.includes(i));
  // 'Ada stays free', 'Ada and Bea stay free' (first names), or nothing when everyone coming pays.
  function freeLine(names) {
    if (!names || !names.length) return '';
    const first = names.map(name => name.trim().split(/\s+/)[0]);
    const list = first.length === 1 ? first[0] : first.slice(0, -1).join(', ') + ' and ' + first[first.length - 1];
    return list + (names.length === 1 ? ' stays free' : ' stay free');
  }

  // Replaces each {key} that vars has; unknown placeholders stay as they are.
  function fill(template, vars) {
    const v = vars || {};
    return String(template == null ? '' : template)
      .replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(v, k) ? String(v[k]) : m));
  }

  // The UK calendar date as weekday, day, month: ukDate(Date.UTC(2027, 1, 1, 8)) is 'Mon 1 Feb'.
  const UK_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short' });
  function ukDate(ms) {
    const parts = UK_DATE.formatToParts(new Date(ms));
    const part = type => (parts.find(p => p.type === type) || {}).value;
    return part('weekday') + ' ' + part('day') + ' ' + part('month');
  }

  // The UK calendar date in full: longDate(Date.UTC(2027, 2, 31, 12)) is '31 March 2027'.
  const UK_LONG = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' });
  function longDate(ms) {
    const parts = UK_LONG.formatToParts(new Date(ms));
    const part = type => (parts.find(p => p.type === type) || {}).value;
    return Number(part('day')) + ' ' + part('month') + ' ' + part('year');
  }

  // {share} is the amount (per person for two or more coming); {due} is the day it is due by.
  const shareVars = count => ({ due: longDate(SHARE_DUE_MS), share: '\u00a3' + SHARE_GBP + (count >= 2 ? ' per person' : '') });
  function shareLine(template, count) {
    return fill(template, shareVars(count));
  }
  // The same line in pieces, so a card can set the amount and the day apart: [{ text, fig }], fig true for those two.
  function shareParts(template, count) {
    const vars = shareVars(count);
    return String(template == null ? '' : template).split(/(\{share\}|\{due\})/).filter(Boolean).map(piece => {
      const key = piece === '{share}' ? 'share' : piece === '{due}' ? 'due' : null;
      return { text: key ? vars[key] : piece, fig: !!key };
    });
  }

  const canChangeStay = (household, nowMs) =>
    repliesOpen(nowMs) || !['villa', 'own'].includes(stayChoiceOf(household));

  // travelStamped: this phone holds a stamped Getting there ticket (the database never tells a link).
  // Songs: done with a song or more; glowing for a yes while requests are open; otherwise (or with no time) plain.
  function dockStates(household, travelStamped, nowMs) {
    const choice = stayChoiceOf(household);
    const list = household && household.songs && household.songs.list;
    const songs = Array.isArray(list) && list.length ? 'done' : saidYes(household) && typeof nowMs === 'number' && songsOpen(nowMs) ? 'glow' : 'plain';
    return {
      reply: replyOf(household) ? 'done' : 'glow',
      stay: choice === 'villa' || choice === 'own' ? 'done' : stayIsOpen(household) ? 'glow' : 'plain',
      travel: travelStamped === true ? 'done' : 'plain', weekend: 'plain', songs
    };
  }

  function stayLabel(household, labels) {
    const choice = stayChoiceOf(household);
    if (choice === 'villa') return labels.villa;
    if (choice === 'own') return labels.own;
    return stayIsOpen(household) ? labels.choose : labels.plain;
  }

  function landing({ hasInvite, seenMinute, household, nowMs }) {
    if (!hasInvite) return seenMinute ? 'nolink' : 'minute';
    if (!seenMinute) return 'minute';
    if (household === undefined) return 'wait';
    const reply = replyOf(household);
    if (!reply) return repliesOpen(nowMs) ? 'ask' : 'closed';
    return reply.answer === 'no' ? 'cantcome' : 'home';
  }

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

  // one row per invited household for the admin dashboard; households not in welcome are dropped
  // Questions sent from the guest site's question box (household/<token>/asked), for the hosts' dashboard.
  // The newest waits at the top and the answered ones sink below.
  function questionRows(welcome, household) {
    if (!isObj(welcome) || !isObj(household)) return [];
    const rows = [];
    for (const token of Object.keys(welcome)) {
      const asked = isObj(welcome[token]) && isObj(household[token]) ? household[token].asked : null;
      if (!isObj(asked)) continue;
      for (const id of Object.keys(asked)) {
        const q = asked[id];
        if (!isObj(q) || typeof q.text !== 'string' || !q.text.trim()) continue;
        rows.push({
          token, id, display: typeof welcome[token].display === 'string' ? welcome[token].display : '',
          text: q.text.trim(), from: typeof q.from === 'string' ? q.from : '',
          at: typeof q.at === 'number' ? q.at : null, answered: q.answered === true,
        });
      }
    }
    return rows.sort((a, b) => (a.answered - b.answered) || ((b.at || 0) - (a.at || 0)));
  }
  // The reply is an ordinary email from the hosts' own mail app, with the question quoted.
  function questionReply(row) {
    if (!row || !/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(row.from)) return '';
    const quoted = String(row.text || '').split('\n').map((line) => '> ' + line).join('\n');
    return 'mailto:' + encodeURIComponent(row.from).replace('%40', '@') + '?subject=' + encodeURIComponent('Your question about Tuscany') +
      '&body=' + encodeURIComponent('\n\n' + quoted + '\n');
  }

  function householdRows(welcome, seen, household) {
    if (!isObj(welcome)) return [];
    const seenMap = isObj(seen) ? seen : {};
    const houseMap = isObj(household) ? household : {};
    const rows = Object.keys(welcome).filter((token) => isObj(welcome[token])).map((token) => {
      const w = welcome[token];
      const last = isObj(seenMap[token]) && isObj(seenMap[token].last) ? seenMap[token].last : null;
      const record = isObj(houseMap[token]) ? houseMap[token] : {};
      const reply = isObj(record.reply) ? record.reply : null;
      const stay = isObj(record.stay) ? record.stay : null;
      const answer = reply && (reply.answer === 'yes' || reply.answer === 'no') ? reply.answer : null;
      return {
        token,
        display: typeof w.display === 'string' ? w.display : '',
        people: Array.isArray(w.people) ? w.people.filter((p) => typeof p === 'string') : [],
        openedAt: last && typeof last.at === 'number' ? last.at : null,
        answer,
        coming: answer && Array.isArray(reply.coming) ? reply.coming.map((c) => c === true) : null,
        stay: stay && ['villa', 'own', 'later'].indexOf(stay.choice) >= 0 ? stay.choice : null,
        rooms: roomsOf(record),
      };
    });
    const byName = (a, b) => a.display.toLowerCase().localeCompare(b.display.toLowerCase()) || (a.token < b.token ? -1 : 1);
    return rows.sort((a, b) => (a.answer === null) !== (b.answer === null) ? (a.answer === null ? -1 : 1) : byName(a, b));
  }

  // notChosen: households that said yes and have not picked the villa or their own place
  function householdTotals(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const yes = list.filter((r) => r.answer === 'yes');
    return {
      households: list.length,
      opened: list.filter((r) => r.openedAt !== null).length,
      yes: yes.length,
      cantCome: list.filter((r) => r.answer === 'no').length,
      noReply: list.filter((r) => r.answer === null).length,
      villa: yes.filter((r) => r.stay === 'villa').length,
      own: yes.filter((r) => r.stay === 'own').length,
      notChosen: yes.filter((r) => r.stay !== 'villa' && r.stay !== 'own').length,
    };
  }

  // ---- admin view of the Getting there tickets (travel/<token>/<n>, readable only by the admin sign-in) ----
  // travel-core.js loads after this file, so it is looked up when first needed.
  function travelRules() {
    return (root.sjFirst && root.sjFirst.travel) || (typeof require === 'function' ? require('./travel-core.js') : null);
  }
  // One row per invited household that has a stamped ticket: { token, display, tickets: [{ n, who, from, to, toText,
  // via, last, arrive, leave, at }] }. who is the names it is for (from the invitation, by position) or null for the
  // household's own ticket. Households not in welcome are dropped; so is anything that is not a ticket.
  // Only people who are coming count: a household whose reply is no longer yes shows no tickets, a separate ticket
  // for someone no longer coming is dropped, and who never names anyone who is not coming.
  function travelRows(welcome, travel, household) {
    const rules = travelRules();
    if (!isObj(welcome) || !isObj(travel) || !isObj(household) || !rules) return [];
    const rows = Object.keys(welcome).filter((token) => isObj(welcome[token])).map((token) => {
      const w = welcome[token], people = Array.isArray(w.people) ? w.people : [];
      const saved = Array.isArray(travel[token]) || isObj(travel[token]) ? travel[token] : {};
      const reply = isObj(household[token]) && isObj(household[token].reply) ? household[token].reply : null;
      const coming = reply && reply.answer === 'yes' && Array.isArray(reply.coming) ? reply.coming : null;
      const tickets = [];
      for (let n = 0; coming && n < 8; n++) {
        const t = rules.cleanTicket(saved[n]);
        if (!t || (t.who && !t.who.some((on, i) => on && coming[i] === true))) continue;
        tickets.push({
          n, who: t.who ? people.filter((p, i) => typeof p === 'string' && t.who[i] === true && coming[i] === true) : null,
          from: t.from, to: t.to || null, toText: t.toText || null, via: t.via || null,
          last: t.last, arrive: t.arrive, leave: t.leave, at: typeof t.at === 'number' ? t.at : null,
        });
      }
      return { token, display: typeof w.display === 'string' ? w.display : '', tickets };
    }).filter((r) => r.tickets.length > 0);
    return rows.sort((a, b) => a.display.toLowerCase().localeCompare(b.display.toLowerCase()) || (a.token < b.token ? -1 : 1));
  }

  const TICKET_LAST = { hire: 'hire car', lift: 'getting a lift', taxi: 'taxi', public: 'public transport', own: 'own car' };
  const TICKET_ARRIVE = { early: 'earlier in the week', thu: 'Thu 27', fri: 'Fri 28', sat: 'Sat 29' };
  const TICKET_LEAVE = { sun: 'to Sun 30', mon: 'to Mon 31', later: 'then staying on' };
  const TICKET_FROM = { ABROAD: 'Outside the UK', ITALY: 'Already in Italy', ROAD: 'Driving all the way', TRAIN: 'Train all the way' };
  const ARRIVAL_PLACE = { ROAD: 'By road', TRAIN: 'By train', ITALY: 'Already in Italy' };
  const landsAt = (t) => (t.to === 'OTHER' ? t.toText || 'somewhere else' : t.to);

  // A ticket from travelRows in one plain line for the dashboard, airport codes as saved. Short leaves out the last stretch.
  function ticketLine(t, short) {
    if (!isObj(t)) return '';
    const kind = TICKET_FROM[t.from];
    let trip = kind || t.from + ' to ' + landsAt(t) + (t.via === 'change' ? ' with a change' : '');
    if (t.from === 'ABROAD') trip = kind + ' to ' + landsAt(t);
    if (t.from === 'ITALY') trip = kind + (t.to ? ', landing at ' + landsAt(t) : ', not flying');
    const names = Array.isArray(t.who) && t.who.length ? t.who.join(', ') + ': ' : '';
    const line = [trip].concat(short ? [] : TICKET_LAST[t.last], TICKET_ARRIVE[t.arrive] + ' ' + TICKET_LEAVE[t.leave]).join(', ');
    // After the names the sentence carries on in lower case, but an airport code stays as it is.
    return names + (names && kind ? line.charAt(0).toLowerCase() + line.slice(1) : line);
  }

  // Who lands where on which day, for information: [{ to, arrive, households }], by day then place.
  function arrivals(rows) {
    const groups = {};
    (Array.isArray(rows) ? rows : []).forEach((r) => r.tickets.forEach((t) => {
      const to = t.to ? landsAt(t) : ARRIVAL_PLACE[t.from] || t.from;
      const key = t.arrive + '|' + to;
      groups[key] = groups[key] || { to, arrive: t.arrive, households: [] };
      groups[key].households.push(r.display + (Array.isArray(t.who) && t.who.length ? ' (' + t.who.join(', ') + ')' : ''));
    }));
    const day = (g) => ['early', 'thu', 'fri', 'sat'].indexOf(g.arrive);
    return Object.keys(groups).map((k) => groups[k]).sort((a, b) => day(a) - day(b) || a.to.toLowerCase().localeCompare(b.to.toLowerCase()))
      .map((g) => ({ to: g.to, arrive: g.arrive, households: g.households.slice().sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())) }));
  }
  const arrivalDay = (key) => TICKET_ARRIVE[key] || '';

  // ---- admin hand-edits: pure builders for the one-leaf writes the dashboard makes ----
  const SERVER_TIME = { '.sv': 'timestamp' };
  const clampPeople = (n) => Math.min(8, Math.max(1, Math.floor(Number(n)) || 1));

  // coming: one boolean per person (1 to 8); a yes is never all false, a no always is
  function adminReply(answer, peopleCount, coming) {
    if (answer !== 'yes' && answer !== 'no') return null;
    const n = clampPeople(peopleCount);
    if (answer === 'no') return { answer, coming: Array.from({ length: n }, () => false), at: SERVER_TIME };
    const picked = Array.isArray(coming) ? Array.from({ length: n }, (_, i) => coming[i] === true) : [];
    return { answer, coming: picked.some(Boolean) ? picked : Array.from({ length: n }, () => true), at: SERVER_TIME };
  }

  // the same array when the toggle would leave nobody coming (or the input is malformed)
  function adminToggleComing(coming, i) {
    if (!Array.isArray(coming) || !Number.isInteger(i) || i < 0 || i >= coming.length) return coming;
    const next = coming.map((c, j) => (j === i ? c !== true : c === true));
    return next.some(Boolean) ? next : coming;
  }

  function adminStay(choice) {
    return choice === 'villa' || choice === 'own' || choice === 'later' ? { choice, at: SERVER_TIME } : null;
  }

  // the whole list is saved as one leaf; an empty list removes it
  function adminRooms(list) {
    const rooms = cleanRooms(list);
    return rooms.length ? { list: rooms, at: SERVER_TIME } : null;
  }

  // ordered single-leaf steps: path is 'stay', 'food', 'songs', 'board', 'rooms' or 'reply', value null means remove. A board step
  // also carries its ref, board/picks/<code>, which is outside the household. Stay is always removed before reply is
  // touched, so a stay never outlives its yes; Can't come and Clear take the songs and their board entry off first too.
  // Only Clear removes food: Can't come keeps it (every reader ignores food without a yes), so setting the answer back
  // to yes brings it back.
  const BOARD_CODE = /^[A-Za-z0-9_-]{20}$/;
  const songSteps = pub => [{ path: 'songs', value: null }]
    .concat(typeof pub === 'string' && BOARD_CODE.test(pub) ? [{ path: 'board', ref: 'board/picks/' + pub, value: null }] : []);
  function adminSteps(action, opts) {
    const o = isObj(opts) ? opts : {};
    if (action === 'yes') return [{ path: 'reply', value: adminReply('yes', o.peopleCount) }];
    if (action === 'no') return [{ path: 'stay', value: null }].concat(songSteps(o.pub), [{ path: 'reply', value: adminReply('no', o.peopleCount) }]);
    if (action === 'clear') return [{ path: 'stay', value: null }, { path: 'food', value: null }].concat(songSteps(o.pub), [{ path: 'reply', value: null }]);
    if (action === 'stay') { const v = adminStay(o.choice); return v ? [{ path: 'stay', value: v }] : []; }
    // Rooms are the hosts' to give, so Can't come and Clear leave them; the dashboard takes them off by hand.
    if (action === 'rooms') return Array.isArray(o.list) ? [{ path: 'rooms', value: adminRooms(o.list) }] : [];
    if (action === 'toggle') {
      if (!Array.isArray(o.coming)) return [];
      const next = adminToggleComing(o.coming, o.index);
      return next === o.coming ? [] : [{ path: 'reply', value: adminReply('yes', o.coming.length, next) }];
    }
    return [];
  }

  const describeStep = (st) => (st.path === 'stay' ? (st.value === null ? 'removed the stay choice' : 'saved the stay choice')
    : st.path === 'food' ? 'removed the food needs'
    : st.path === 'songs' ? 'removed the songs'
    : st.path === 'board' ? 'took the songs off the board'
    : st.path === 'rooms' ? (st.value === null ? 'removed the rooms' : 'saved the rooms')
    : (st.value === null ? 'cleared the reply' : 'saved the reply'));

  // what to tell the admin when step number `done` (0-based) failed
  function adminFailureMessage(steps, done, detail) {
    const list = Array.isArray(steps) ? steps : [];
    const why = detail ? ' (' + detail + ')' : '';
    if (list.length <= 1) return 'Could not save that' + why;
    const d = Math.max(0, Math.min(done, list.length));
    const did = list.slice(0, d).map(describeStep), left = list.slice(d).map(describeStep);
    return 'Could not finish that.' + (did.length ? ' Done: ' + did.join(', ') + '.' : ' Nothing was changed.')
      + ' Not done: ' + left.join(', ') + '. Check this row.' + why;
  }

  const api = { shouldShowFirst, isLocalTest, copyProblems, WEDDING_MS, REPLIES_CLOSE_MS, SONGS_CLOSE_MS, SHARE_GBP, SHARE_DUE_MS, LOCKS, repliesOpen, songsOpen, weddingDay, countdown,
    lockState, nextLock, cleanRooms, roomsOf, roomKey, roomChoices, roomCounts, VILLA_LIMITS, villaPeople, villaTallies, comingCount, stayCost, nothingToPay, freeLine, fill, ukDate, longDate, shareLine, shareParts, canChangeStay, dockStates, stayLabel, landing, householdRows, householdTotals, questionRows, questionReply,
    travelRows, ticketLine, arrivals, arrivalDay, adminReply, adminToggleComing, adminStay, adminRooms, adminSteps, adminFailureMessage };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
(function (root) {
  'use strict';
  // The food needs rules, with no screen in them: what a guest can pick, how a saved entry is cleaned, what is
  // shown and saved, and who is still to be asked. The same limits are enforced by the database rules.
  //   Food      { at, people: FoodEntry[] }         people sorted by i
  //   FoodEntry { i, name, picks: string[], note }  picks in PICKS order, note '' when none
  //   FoodDraft { i, name, picks, note }            what the screens edit
  //   wire      { people?: { '<i>': { name, picks?: { <key>: true }, note? } } }, with at added by the store
  const PICKS = ['vegetarian', 'vegan', 'pescatarian', 'glutenfree', 'dairyfree', 'nuts', 'shellfish', 'nopork', 'noalcohol', 'none'];
  const NOTE_MAX = 300, MAX_PEOPLE = 8;

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.repliesOpen ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const inPicksOrder = list => PICKS.filter(k => list.indexOf(k) >= 0);
  const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  // A line break or other control character in a name or note becomes one space, so a copied list keeps one line per person.
  const oneLine = s => String(s).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
  // Cut by whole characters (never half an emoji), at most max UTF-16 units, as the database counts.
  function cut(s, max) {
    let out = '';
    for (const ch of s) { if (out.length + ch.length > max) break; out += ch; }
    return out;
  }

  // A saved entry may come back as an array with null holes or as an object keyed '0' to '7'.
  function placesOf(raw) {
    if (raw === undefined || raw === null) return [];
    if (Array.isArray(raw)) return raw.length > MAX_PEOPLE ? null : raw.map((p, i) => [i, p]);
    if (!isObject(raw)) return null;
    const keys = Object.keys(raw);
    return keys.every(k => /^[0-7]$/.test(k)) ? keys.map(k => [Number(k), raw[k]]) : null;
  }
  function cleanPerson(i, p) {
    if (!isObject(p) || typeof p.name !== 'string' || !p.name.length || p.name.length > 80) return null;
    const name = oneLine(p.name);
    if (!name) return null;
    let picks = isObject(p.picks) ? PICKS.filter(k => has(p.picks, k) && p.picks[k] === true) : [];
    if (picks.length > 1) picks = picks.filter(k => k !== 'none');   // a need beats "nothing"
    const note = typeof p.note === 'string' && p.note.length <= NOTE_MAX ? oneLine(p.note) : '';
    return picks.length || note ? { i, name, picks, note } : null;
  }
  function cleanFood(raw) {
    if (!isObject(raw) || typeof raw.at !== 'number') return null;
    const places = placesOf(raw.people);
    if (!places) return null;
    const people = places.map(([i, p]) => cleanPerson(i, p)).filter(Boolean).sort((a, b) => a.i - b.i);
    return { at: raw.at, people };
  }

  const namesShown = people => Array.isArray(people) && people.length > 1;
  function foodScreens(people, coming) {
    if (!Array.isArray(people) || !Array.isArray(coming)) return [];
    const out = [];
    people.forEach((name, i) => {
      if (i < MAX_PEOPLE && coming[i] === true && typeof name === 'string' && name.length) out.push({ i, name });
    });
    return out;
  }

  function togglePick(picks, key) {
    if (PICKS.indexOf(key) < 0) return picks;
    if (picks.indexOf(key) >= 0) return picks.filter(k => k !== key);
    return key === 'none' ? ['none'] : inPicksOrder(picks.filter(k => k !== 'none').concat(key));
  }

  function startDraft(food, screens) {
    const saved = food && Array.isArray(food.people) ? food.people : [];
    return screens.map(s => {
      const entry = saved.find(e => e.i === s.i && sameName(e.name, s.name));
      return { i: s.i, name: s.name, picks: entry ? entry.picks.slice() : [], note: entry ? entry.note : '' };
    });
  }

  function foodToSave(draft) {
    const people = {};
    let any = false;
    draft.forEach(d => {
      const name = oneLine(d.name || ''), note = cut(oneLine(d.note || ''), NOTE_MAX).trim(), picks = inPicksOrder(d.picks || []);
      if (!name || (!picks.length && !note)) return;
      const person = { name };
      if (picks.length) person.picks = picks.reduce((o, k) => { o[k] = true; return o; }, {});
      if (note) person.note = note;
      people[d.i] = person;
      any = true;
    });
    return any ? { people } : {};
  }

  // At Done: each pick and the note are sent as this phone has them only where this phone changed them since the
  // step began. Everything else is sent as it is saved now, for the name at that place (a partner may have saved
  // meanwhile), and saved now with nothing there means removed: a draft copied from an older save never brings back
  // what the partner took away. A need beats "nothing". A person the step did not begin with is sent as it is.
  const hasPick = (list, k) => Array.isArray(list) && list.indexOf(k) >= 0;
  function mergeDraft(draftAtStart, draftNow, serverFood) {
    const saved = serverFood && Array.isArray(serverFood.people) ? serverFood.people : [];
    return draftNow.map(d => {
      const was = (draftAtStart || []).find(s => s.i === d.i);
      if (!was) return { i: d.i, name: d.name, picks: d.picks.slice(), note: d.note };
      const entry = saved.find(e => e.i === d.i && sameName(e.name, d.name)) || { picks: [], note: '' };
      let picks = PICKS.filter(k => hasPick(hasPick(d.picks, k) !== hasPick(was.picks, k) ? d.picks : entry.picks, k));
      if (picks.length > 1) picks = picks.filter(k => k !== 'none');
      const note = oneLine(d.note || '') !== oneLine(was.note || '') ? d.note : entry.note;
      return { i: d.i, name: d.name, picks, note };
    });
  }

  const replyOf = household => (household && household.reply) || null;
  const saidYes = household => !!replyOf(household) && replyOf(household).answer === 'yes';
  function foodStatus(household, people) {
    // Counted from the screens, as the step and the dashboard count: a person with no name to show is not asked.
    const screens = foodScreens(people, saidYes(household) ? household.reply.coming : null);
    const food = household && household.food, saved = food && Array.isArray(food.people) ? food.people : [];
    const entries = saved.filter(e => screens.some(s => s.i === e.i && sameName(e.name, s.name)));
    return { coming: screens.length, given: entries.length, entries };
  }
  const canSaveFood = (household, nowMs) => saidYes(household) && core.repliesOpen(nowMs);
  function shouldOfferFood(household, people, nowMs) {
    if (!canSaveFood(household, nowMs)) return false;
    const s = foodStatus(household, people);
    return s.given < s.coming;
  }

  // The Reply card's food line and its one button: add or change while replies are open, see after (when some were
  // given), with the closed line after the cut-off. Nothing at all for a household that has not said yes, or with
  // nobody coming to ask (no names on the invitation).
  function foodCardLine(household, people, nowMs, w) {
    const s = foodStatus(household, people);
    if (!s.coming) return { line: null, action: null, label: null, closed: null };
    const open = canSaveFood(household, nowMs);
    const line = s.given ? core.fill(w.food.line, { n: s.given, total: s.coming }) : w.food.lineNone;
    const action = open ? (s.given ? 'change' : 'add') : (s.given ? 'see' : null);
    return { line, action, label: action ? w.food[action] : null, closed: open ? null : w.food.closed };
  }

  // What Joe and Sophie see, not guest words.
  const PICK_LABELS = { vegetarian: 'Vegetarian', vegan: 'Vegan', pescatarian: 'Pescatarian', glutenfree: 'Gluten free', dairyfree: 'Dairy free',
    nuts: 'Nut allergy', shellfish: 'Shellfish allergy', nopork: 'No pork', noalcohol: 'No alcohol', none: 'Nothing needed' };
  const pickLabels = picks => (Array.isArray(picks) ? picks : []).filter(k => has(PICK_LABELS, k)).map(k => PICK_LABELS[k]).join(', ');

  // The people list as the phone cleans it (js/invite.js names()), so places here are the places the phone saved.
  function invitePeople(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(n => typeof n === 'string' && n.trim()).map(n => n.replace(/\s+/g, ' ').trim().slice(0, 80)).slice(0, MAX_PEOPLE);
  }

  // One row per household that has said yes, one person per person coming, in invitation order. A saved entry counts
  // as theirs only when the name at that place still matches; otherwise savedAs says who it was saved for.
  function foodRows(welcome, household) {
    if (!isObject(welcome) || !isObject(household)) return [];
    const rows = Object.keys(welcome).filter(token => isObject(welcome[token]) && saidYes(household[token])).map(token => {
      const w = welcome[token], h = household[token];
      const saved = (cleanFood(h.food) || { people: [] }).people;
      const people = foodScreens(invitePeople(w.people), h.reply.coming).map(s => {
        const entry = saved.find(e => e.i === s.i);
        const mine = !!entry && sameName(entry.name, s.name);
        return { i: s.i, name: s.name, picks: mine ? entry.picks : [], note: mine ? entry.note : '', answered: mine, savedAs: entry && !mine ? entry.name : null };
      });
      return { token, display: typeof w.display === 'string' ? w.display : '', people };
    });
    return rows.sort((a, b) => a.display.toLowerCase().localeCompare(b.display.toLowerCase()) || (a.token < b.token ? -1 : 1));
  }

  // What to tell the caterer: who has a need, a count per pick, and who is still to be asked.
  function catererList(rows) {
    const all = [];
    (Array.isArray(rows) ? rows : []).forEach(r => (r && Array.isArray(r.people) ? r.people : []).forEach(p => all.push({ display: r.display, p })));
    const needs = all.filter(({ p }) => p.answered && (p.note || p.picks.some(k => k !== 'none')))
      .map(({ display, p }) => ({ name: p.name, display, picks: p.picks, note: p.note, i: p.i }))
      .sort((a, b) => a.display.toLowerCase().localeCompare(b.display.toLowerCase()) || a.i - b.i);
    const counts = PICKS.map(key => ({ key, label: PICK_LABELS[key], n: all.filter(({ p }) => p.answered && p.picks.indexOf(key) >= 0).length })).filter(c => c.n > 0);
    return { needs, counts, coming: all.length, notAnswered: all.filter(({ p }) => !p.answered).length, mismatched: all.filter(({ p }) => p.savedAs !== null).length };
  }

  function catererText(list) {
    const l = list || { needs: [], counts: [], coming: 0, notAnswered: 0, mismatched: 0 };
    const lines = ['Food needs'];
    l.needs.forEach(n => {
      const who = sameName(n.name, n.display) ? n.name : n.name + ' (' + n.display + ')';
      const labels = pickLabels(n.picks), note = n.note ? 'Note: ' + n.note : '';
      lines.push(who + ': ' + [labels, note].filter(Boolean).join('. '));
    });
    if (l.counts.length) lines.push('Totals: ' + l.counts.map(c => c.label + ' ' + c.n).join(', '));
    lines.push(l.notAnswered + ' of ' + l.coming + ' coming have not answered yet');
    if (l.mismatched) lines.push(l.mismatched + ' saved for a name that has since changed: check the dashboard');
    return lines.join('\n');
  }

  const api = { PICKS, PICK_LABELS, foodRows, catererList, catererText, pickLabels, NOTE_MAX, MAX_PEOPLE, cleanFood, foodScreens, namesShown, sameName, togglePick, startDraft,
    foodToSave, mergeDraft, foodStatus, canSaveFood, shouldOfferFood, foodCardLine };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.food = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The guest-facing words, every line chosen by Joe on 23 and 24 Nov 2026 (go-live section 5 lists what changed).
// Keep lines short and plain. Placeholders: {n}, {names}, {date}, {share}, {total} (the food step), and on the Getting
// there card {from}, {to}, {drive}, {km}, {price}. No amounts or payment dates in this file: {share} and {due} (the day
// the share is due by) are filled from js/first/core.js.
(function (root) {
  'use strict';
  const DUE = 'Send your share by {due} to secure your room';

  const words = {
    cover: {
      kicker: 'Sophie & Joe',
      for: 'For',
      forBack: 'Welcome back',
      forNobody: 'You’re invited',
      hint: 'Tap the seal',
      sealLabel: 'Open the invitation',
      foot: 'Tuscany, May 2027'
    },
    minute: {
      skip: 'Skip',
      listen: 'Play music',
      mute: 'Mute',
      pause: 'Pause invitation',
      resume: 'Resume invitation',
      soundOn: 'Sound is on',
      soundOff: 'Sound is off',
      title: 'Tuscany',
      dates: 'Friday 28 to Monday 31 May 2027',
      estateKicker: 'Join us at',
      estate: 'La Conca',
      weekendKicker: 'The plan'
    },
    ask: {
      question: 'Coming to Tuscany?',
      yes: 'Wouldn’t miss it',
      no: 'Can’t make it',
      onlyOne: 'Not all of us can make it',
      who: 'Who can make it?',
      pick: 'Choose everyone who can come',
      confirm: 'Save reply ({n})',
      check: 'We couldn’t check the latest reply. Please try again',
      changed: 'The reply has changed on another phone. Please check before saving',
      back: 'Back',
      replied: 'Your reply is in',
      change: 'Change my answer',
      saving: 'Saving your reply',
      closesNote: 'Let us know by {date}',
      watchAgain: 'Watch the invitation again'
    },
    yes: {
      title: 'Tuscany, here you come',
      line: 'You’re on the list'
    },
    no: {
      title: 'We’ll raise a glass to you',
      line: 'Changed your mind?',
      again: 'Reply again',
      until: 'Change it any time until {date}'
    },
    closed: {
      line: 'Replies have closed',
      message: 'Please message Joe or Sophie'
    },
    nolink: {
      line: 'Please use the link Joe or Sophie sent you'
    },
    home: {
      kicker: 'Ciao',
      launch: {
        weekend: 'The weekend', dates: '28–31 May 2027',
        wear: 'What to wear', pack: 'Save the packing guide',
        travel: 'Getting there', arrival: 'Arrivals and departures',
        calendar: 'Add to calendar'
      },
      countdown: 'days till Tuscany',
      countdownOne: 'day till Tuscany',
      units: { h: 'h', m: 'm', s: 's' },
      nextIn: 'opens in {n} days',
      nextDay: 'opens in 1 day',
      nextSoon: 'opens in {n}',
      remind: 'Remind me',
      remindLabel: 'Add the weekend and the envelope dates to your calendar',
      remindEvent: '{name} opens',
      allOpen: 'Everything is open',
      opens: 'Opens {date}',
      soon: 'Still in the post',
      seeInside: 'see what\'s inside',
      photosOpens: 'Opens in June',
      today: 'Today',
      sealed: 'Sealed until {date}',
      open: 'Open',
      close: 'Close',
      back: 'Back to your trip',
      questions: 'Questions',
      watch: 'Watch the invitation again',
      notYou: 'Not you?',
      // The next step line above the dock: Joe chose all five on 7 Dec 2026.
      step: { kicker: 'Your move', reply: 'Tell us if you\'re coming', stay: 'Bag your bed', food: 'Any food needs?', songs: 'Name your dance floor song' },
      // name and what (what an envelope holds, shown in its info panel): all Joe's, as are seeInside and photosOpens
      // above (kept as they were, 23 Nov 2026). The photos stay in June until their date is known.
      envelopes: {
        estate: { name: 'The estate', what: 'Check out the venue and where you\'ll be staying' },
        room: { name: 'Your room', what: 'Where you\'ll crash after the party' },
        menu: { name: 'The feast', what: 'Check out what\'s on the menu' },
        table: { name: 'Your seat', what: 'Who you\'ll be next to at dinner' },
        film: { name: 'The premiere', what: 'The weekend\'s official trailer, popcorn optional' },
        photos: { name: 'The snaps', what: 'Every photo, the good and the blurry' }
      },
      photosStamp: 'June'
    },
    dock: {
      labels: ['Reply', 'Stay', 'Travel', 'Weekend', 'Songs'],
      stay: { plain: 'Stay', choose: 'Stay?', villa: 'La Conca', own: 'Own place' },
      states: { plain: 'Ready to read', glow: 'Something to do', done: 'Done' },
      label: 'Plan your trip'
    },
    stay: {
      title: 'Where will you stay?',
      get: 'You get',
      need: 'You need to',
      recommended: 'Recommended',
      rooms: 'Tour the rooms',
      villa: {
        title: 'With us at La Conca',
        sub: 'All three nights, everything included',
        get: ['A bed stumbling distance away', 'Fed morning, noon and night', 'Open bar, all weekend', 'Wake up next to the pool'],
        need: [DUE]
      },
      own: {
        title: 'I’ll book my own place',
        sub: 'Stay nearby, we’ll feed you at all three',
        get: ['Welcome night, the wedding and Pool day & BBQ', 'Food and drinks at all three'],
        need: ['Sort your own breakfasts and other lunches', 'Nothing to pay us'],
        miss: 'Fair warning: breakfast, the pool and the late nights all happen at the villa'
      },
      confirm: { villa: 'Stay at La Conca', own: 'Book my own place' },
      share: 'We do ask for {share} to cover the cost of accommodation at the villa, but it also includes all food and drink costs for the entirety of your stay',
      due: DUE,
      word: 'Have a word with us if you need to',
      fixed: 'Locked in! Message Joe or Sophie to change it',
      saving: 'Saving your choice',
      sorted: 'All sorted'
    },
    replyCard: {
      coming: 'On the list',
      closed: 'To change your reply, please message Joe or Sophie'
    },
    // The food step in the Reply card: one screen per person coming. Each pick label fits two per row on a small phone.
    food: {
      title: 'Any food needs?',
      hint: 'Tap all that apply',
      step: '{n} of {total}',
      picks: {
        vegetarian: 'Vegetarian', vegan: 'Vegan', pescatarian: 'Pescatarian', glutenfree: 'Gluten free', dairyfree: 'Dairy free',
        nuts: 'Nut allergy', shellfish: 'Shellfish allergy', nopork: 'No pork', noalcohol: 'No alcohol', none: 'Nothing for me'
      },
      note: 'Anything else?',
      notePlaceholder: 'A short note for the kitchen',
      next: 'Next',
      back: 'Back',
      done: 'Done',
      saving: 'Saving your food needs',
      saved: 'Saved',
      line: 'Food needs given for {n} of {total}',
      lineNone: 'No food needs given yet',
      add: 'Add food needs',
      change: 'Change food needs',
      see: 'See food needs',
      leave: 'Back to your reply',
      closed: 'Locked in! Message Joe or Sophie to change them'
    },
    // The Getting there card. Airports, airlines, drive times and tolls are not here: they come from the data file.
    travel: {
      title: 'Getting there',
      mapLabel: 'A map of your trip',
      arrival: {
        in: 'Friday 28 May', when: 'Arrive in the afternoon, then join us for pizza and drinks in the evening',
        out: 'Monday 31 May', leave: 'We’ll be heading off in the morning, after breakfast for those staying at the villa',
        heading: 'Before you book',
        travel: 'Please arrange your own journey to La Conca. We’ll share the exact times before you travel',
        access: 'If you need a hand with access, message Sophie or Joe before booking',
        plan: 'Plan your journey', note: 'Saving a travel plan here doesn’t book transport',
        finding: 'Finding the villas',
        findingLead: 'A postcode can take you to the wrong part of the estate. These what3words addresses take you right to each villa',
        findingMore: 'We’ll tell you which villa to head to before you travel',
        pins: [{ name: 'Villa Vallorsaia', words: 'godfather.celebrations.loud' }, { name: 'Villa Santarsa', words: 'dignify.gales.shared' }]
      },
      back: 'Back',
      stampMark: 'Confirmed',
      view: { whole: 'Whole trip', close: 'Close up' },
      fields: { from: 'From', to: 'To', last: 'Last stretch', days: 'Days', choose: 'Choose' },
      summary: {
        empty: 'Build your trip',
        comparing: 'Comparing {n} airports',
        comparingOne: 'Flying from {from}',
        trip: '{from} to {to}',
        landing: 'Landing at {to}',
        italy: 'Already in Italy',
        road: 'Driving all the way',
        train: 'By train all the way'
      },
      from: {
        title: 'Where are you setting off from?',
        hint: 'Pick as many airports as you like',
        airports: 'UK airports',
        or: 'Or',
        each: 'Airport by airport',
        compare: 'Compare {n} routes',
        compareOne: 'See 1 route',
        groups: {
          london: 'London', northwest: 'North West', yorkshire: 'Yorkshire and North East', midlands: 'Midlands',
          scotland: 'Scotland', southwest: 'South West and Wales', ni: 'Northern Ireland'
        },
        kinds: { ABROAD: 'Outside the UK', ITALY: 'Already in Italy', ROAD: 'Driving all the way', TRAIN: 'Train all the way' }
      },
      route: {
        title: 'Pick a route',
        landing: 'Where are you landing?',
        again: 'See the routes again',
        sorts: { drive: 'Shortest drive', airport: 'By airport', price: 'Cheapest' },
        usually: 'Usually {names}',
        drive: '{drive} drive',
        check: 'Routes change, so check before you book',
        change: 'Flying with a change?',
        changeFrom: 'Leaving from',
        other: 'Landing somewhere else?',
        otherHint: 'Which airport?',
        otherDone: 'Use this airport',
        notFlying: 'Not flying',
        noDirect: 'No direct flights from here, try flying with a change'
      },
      last: {
        title: 'And the last stretch?',
        options: { hire: 'Hire car', lift: 'Getting a lift', taxi: 'Taxi', public: 'Public transport', own: 'Own car' },
        fact: '{drive}, {km} km',
        liftNote: 'Yours to arrange with whoever’s driving'
      },
      days: {
        title: 'Which days?',
        arriving: 'Arriving',
        leaving: 'Leaving',
        span: '{from} to {to}',
        stay: '{from}, staying on',
        arrive: { early: 'Earlier', thu: 'Thu 27', fri: 'Fri 28', sat: 'Sat 29' },
        leave: { sun: 'Sun 30', mon: 'Mon 31', later: 'Staying on' },
        on: {
          early: 'A longer trip', thu: 'The day before', fri: 'Welcome night', sat: 'The wedding',
          sun: 'Pool day & BBQ', mon: 'Goodbyes', later: 'A longer trip'
        }
      },
      done: {
        title: 'All set?',
        hint: 'Tap any box on the ticket to change it',
        stamp: 'Stamp my ticket',
        review: 'Check before sharing',
        warning: 'This shares your plan with Sophie and Joe. It may replace a ticket saved on another phone. Nothing is booked',
        confirm: 'Share this plan',
        needReply: 'Reply first, then stamp',
        saving: 'Stamping your ticket',
        failed: 'Could not stamp it, please try again',
        retry: 'Try again',
        change: 'What’s changed?',
        parts: { route: 'The route', last: 'The last stretch', days: 'The days' }
      },
      stamped: {
        title: 'Ticket stamped',
        hint: 'Only Joe and Sophie can see your plan',
        change: 'Change something',
        another: 'Someone travelling separately?',
        who: 'Who is this ticket for?',
        next: 'Next',
        remove: 'Remove this ticket',
        ticket: 'Ticket {n}',
        done: 'Done'
      },
      price: { from: 'from about {price}', checked: 'checked {date}', live: 'Not booked yet? See live prices' },
      load: { wait: 'Unfolding the map', failed: 'Could not load the map', retry: 'Try again' }
    },
    // The Weekend screen: four days, each with a short intro, the parts of the day and a few lines, all chosen by Joe.
    // A day's wear, bring, food and where are optional: a line that is not there is not shown.
    // The days' `about` lines, each part's `more` line, Monday's second part and `timings`: written as Sophie and Joe
    // speaking. Joe approved these words on 20 Dec 2026 ("go for all the friendliest versions"). No clock times here.
    weekend: {
      title: 'The weekend',
      vibe: 'Drinks flowing all weekend',
      timings: 'We’ll share detailed timings nearer the time',
      guide: {
        before: 'Weekend, costs & dress codes',
        after: 'What to wear & where to stay',
        place: 'La Conca, Sansepolcro',
        heading: 'What to wear',
        returnReply: 'Back to your reply',
        stay: 'Staying with us',
        cost: '{share} per person covers all three nights, food and drinks. Once you choose the villa, our bank details show with your saved stay. Please send your share by {due}',
        nearby: 'Staying nearby',
        alternative: 'Join us for pizza, the wedding and the BBQ. Food and drinks at all three are on us. Arrange your own accommodation, breakfasts and other lunches',
        breakfast: 'Breakfast at La Conca is for guests staying at the villa',
        save: 'Save the four days as a picture',
        saved: 'Your picture is ready. If it opens in a new tab, press and hold it to save',
        failed: 'We couldn’t save the picture. You can still read the four days here'
      },
      hint: 'Tap a day for the details',
      swipe: 'Swipe for the next day',
      back: 'Back to the four days',
      open: 'Open the day',
      see: 'See the picture',
      unsee: 'Back to the day',
      labels: { wear: 'Dress code', food: 'Food and drink', where: 'Where' },
      days: [
        {
          date: 'Fri 28 May', name: 'Welcome night', intro: 'Arrive, unpack, then pizza and drinks till late',
          about: ['We can’t wait to have you all in one place', 'Come and say hello, we’ll get a drink in your hand, and the pizza’s on its way'],
          parts: [
            { when: 'Afternoon', what: 'Arrive and settle in', more: 'Drop your bags, then come and find us' },
            { when: 'Evening', what: 'Pizza and drinks', more: 'Nothing formal, just all of us together till late' }
          ],
          wear: 'Italian summer: smart casual, linen and shades', food: 'Pizza, and plenty of it'
        },
        {
          date: 'Sat 29 May', name: 'The wedding', intro: 'Dressed up, outdoors and dancing till late',
          about: ['The big one, and we want you right in the middle of it', 'We get married outside in the afternoon, then it’s dinner, drinks and dancing with all of you till late'],
          parts: [
            { when: 'Afternoon', what: 'The wedding', more: 'Outside at La Conca, with all of you around us' },
            { when: 'Evening', what: 'Dinner and dancing', more: 'We’ll feed you well, then see you on the dance floor' }
          ],
          wear: 'Dress to impress, ties optional, colour encouraged',
          bring: ['Dancing shoes that cope with grass', 'A layer for after dark']
        },
        {
          date: 'Sun 30 May', name: 'Pool day & BBQ', intro: 'Recovery mode: pool, cold drinks and a BBQ',
          about: ['A slow one, and you’ve earned it', 'Join us in the pool or flat out beside it, cold drink in hand, with a big BBQ on the go'],
          parts: [{ when: 'All day', what: 'Pool day and a BBQ', more: 'Come down whenever you surface' }],
          wear: 'Swimwear, shades and flip-flops', food: 'A big BBQ'
        },
        {
          date: 'Mon 31 May', name: 'Breakfast and goodbyes', intro: 'Coffee, breakfast, then the road home',
          about: ['One last breakfast together and a proper goodbye before you head home'],
          parts: [{ when: 'Morning', what: 'One last breakfast' }, { when: 'Then', what: 'Goodbyes and safe travels home' }],
          food: 'A proper breakfast'
        }
      ]
    },
    // Each answer is a string or a short list of lines (at most three, at most 44 characters each).
    questions: {
      title: 'Questions',
      gifts: { q: 'Gifts?', a: ['No gifts expected, honestly', 'Contributions to our honeymoon', 'would be incredibly appreciated'] },
      reach: { q: 'How do I reach you?', a: ['Message Joe or Sophie directly', 'The way you normally would'] },
      food: { q: 'Food needs?', a: ['Allergies or a diet we should know about?', 'Add them in your reply, person by person'] },
      cost: {
        q: 'What does it cost?',
        a: ['At La Conca your share is {share}', 'That covers your bed, meals and drinks', 'Due by {due} to secure your room', 'Your own place: nothing to pay us']
      },
      weather: { q: 'Weather and packing?', a: ['Pack for sun by day, a layer by night', 'Forecast to follow nearer the time'] },
      bring: { q: 'Can I bring someone?', a: ['Plus-ones are very limited', 'Please ask Joe or Sophie directly'] }
    },
    songs: {
      title: 'Song requests',
      promise: "No guarantees they'll get played on the weekend",
      yours: 'Your songs',
      board: "Everyone's requests",
      search: 'Search for a song or artist',
      add: 'Add',
      metoo: 'Me too',
      mine: 'Yours',
      remove: 'Remove',
      play: 'Play a preview of {title}',
      apple: 'Apple Music',
      badge: 'Listen on Apple Music',
      count: '{n} requests',
      countOne: '1 request',
      full: "That's your three, remove one to swap",
      empty: 'Be the first to request a song',
      none: 'Nothing found',
      closed: 'Requests are closed',
      replyFirst: 'Reply first, then add songs',
      failed: 'Could not load the requests',
      searchFailed: 'Could not search right now',
      credit: 'Song previews provided courtesy of iTunes'
    },
    wait: {
      line: 'One moment'
    },
    // plan is Joe's (7 Dec 2026); the card's title is the room envelope's name.
    room: {
      plan: 'Show me where'
    },
    errors: {
      save: 'Could not save, please try again',
      load: 'Could not load, please try again',
      retry: 'Try again'
    }
  };

  root.sjFirst = Object.assign(root.sjFirst || {}, { words });
  if (typeof module !== 'undefined' && module.exports) module.exports = { words };
})(typeof window !== 'undefined' ? window : globalThis);

;
(function (root) {
  'use strict';
  // Where a household's reply and stay choice are kept and read: household/<token> over the database's REST API,
  // no sign-in. The song board's public entries go to board/picks/<code> (see songs-core.js). Stamped Getting there tickets go to travel/<token>/<n>, which a link can write and never read, so the
  // phone keeps its own copy of what it stamped (travelCopy). The token is the personal link's own token (see js/invite.js) and only ever goes in the request path.
  // load resolves: a cleaned object, null (the database answered: no record) or undefined (no clear answer).
  // Testing only: ?wtest=1 on a local or home-network server reads .local-test/household/<token>.json and keeps
  // saves in memory for the page's life (same check as js/invite.js).
  const DB = 'household-store';
  const TOKEN = /^[A-Za-z0-9_-]{16,64}$/, WAIT_MS = 15000, SEEN_KEY = 'sj-first-seen';
  const OPTS = { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' };
  const CHOICES = ['villa', 'own', 'later'], MAX_COMING = 8;
  const TRAVEL_KEY = 'sj-first-travel', MAX_TICKETS = 8;
  const memory = {};

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.isLocalTest ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};
  function isLocalTest() {
    return false;
  }
  const base = () => (isLocalTest() ? '.local-test/' : DB + '/');
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // Positions matter (each place is a person), so gaps and null holes become false and nothing shifts.
  function cleanComing(raw) {
    let list;
    if (isObject(raw)) {
      const keys = Object.keys(raw).filter(k => /^\d+$/.test(k));
      if (keys.length !== Object.keys(raw).length) return null;
      const highest = keys.reduce((m, k) => Math.max(m, Number(k)), -1);
      if (highest >= MAX_COMING) return null;
      list = [];
      for (let i = 0; i <= highest; i++) list.push(raw[i]);
    } else if (Array.isArray(raw)) {
      list = Array.from(raw);
    } else return null;
    if (list.length > MAX_COMING) return null;
    list = list.map(v => (v === undefined || v === null ? false : v));
    return list.every(v => typeof v === 'boolean') ? list : null;
  }
  function cleanReply(r) {
    if (!isObject(r) || (r.answer !== 'yes' && r.answer !== 'no') || typeof r.at !== 'number') return null;
    const coming = cleanComing(r.coming);
    return coming ? { answer: r.answer, coming, at: r.at } : null;
  }
  function cleanStay(s) {
    if (!isObject(s) || CHOICES.indexOf(s.choice) < 0 || typeof s.at !== 'number') return null;
    return { choice: s.choice, at: s.at };
  }
  // food-core.js loads before this file on the page; under Node tests it is required when first needed.
  function foodRules() {
    return (root.sjFirst && root.sjFirst.food) || (typeof require === 'function' ? require('./food-core.js') : null);
  }
  // Keeps only the shared shape: { reply?: { answer, coming, at }, stay?: { choice, at }, food?: Food, songs?: Songs,
  // pub?: code, rooms?: { list } }, or null when none is valid. Rooms are the hosts' (the dashboard saves them).
  function clean(raw) {
    if (!isObject(raw)) return null;
    const out = {}, reply = cleanReply(raw.reply), stay = cleanStay(raw.stay);
    const rules = raw.food === undefined ? null : foodRules(), food = rules ? rules.cleanFood(raw.food) : null;
    const sr = raw.songs === undefined && raw.pub === undefined ? null : songRules();
    const songs = sr ? sr.cleanSongs(raw.songs) : null, pub = sr ? sr.cleanPub(raw.pub) : null;
    if (reply) out.reply = reply;
    if (stay) out.stay = stay;
    if (food) out.food = food;
    if (songs) out.songs = songs;
    if (pub) out.pub = pub;
    const rooms = core.roomsOf ? core.roomsOf(raw) : [];
    if (rooms.length) out.rooms = { list: rooms };
    return reply || stay || food || songs || pub || rooms.length ? out : null;
  }

  let send;
  root.sjStoreTransport = {use(handler){send=handler;}};
  async function request(url, init={}) {
    if (!send || !url.startsWith(DB+'/') || !url.endsWith('.json')) return undefined;
    const path=url.slice(DB.length+1,-5);
    const body=init.body ? JSON.parse(init.body) : undefined;
    let timeout;
    try {
      const result=await Promise.race([
        send(path,init.method||'GET',body),
        new Promise((_,reject)=>{timeout=setTimeout(reject,WAIT_MS);})
      ]);
      return {ok:true,status:200,json:()=>Promise.resolve(result)};
    } catch {return undefined;}
    finally {clearTimeout(timeout);}
  }

  function withMemory(token, fromDb) {
    const kept = memory[token];
    return kept ? clean(Object.assign({}, fromDb || {}, kept)) : fromDb;
  }
  // In local-test mode a missing or unreadable file means "no record yet", so saves kept in memory still show.
  function load(token) {
    if (!TOKEN.test(token || '')) return Promise.resolve(undefined);
    const local = isLocalTest(), noAnswer = local ? withMemory(token, null) : undefined;
    return request(base() + 'household/' + token + '.json').then(function (r) {
      if (!r) return undefined;
      if (!r.ok) return noAnswer;
      return r.json().then(function (body) {
        return withMemory(token, body === null ? null : clean(body));
      }, () => noAnswer);
    });
  }

  function put(token, part, value) {
    if (!TOKEN.test(token || '')) return Promise.resolve(false);
    if (isLocalTest()) {
      memory[token] = Object.assign({}, memory[token]);
      memory[token][part] = Object.assign({}, value, { at: Date.now() });
      return Promise.resolve(true);
    }
    const body = Object.assign({}, value, { at: { '.sv': 'timestamp' } });
    return request(base() + 'household/' + token + '/' + part + '.json', { method: 'PUT', body: JSON.stringify(body) })
      .then(r => !!(r && r.ok));
  }
  function saveReply(token, reply) {
    const r = reply || {};
    if (r.answer !== 'yes' && r.answer !== 'no') return Promise.resolve(false);
    // The database drops an empty array and the rules require coming, so it is never sent empty.
    let coming = r.coming == null ? [] : cleanComing(r.coming);
    if (!coming) return Promise.resolve(false);
    if (!coming.length) coming = [r.answer === 'yes'];
    return put(token, 'reply', { answer: r.answer, coming });
  }
  function saveStay(token, choice) {
    if (CHOICES.indexOf(choice) < 0) return Promise.resolve(false);
    return put(token, 'stay', { choice });
  }

  // A whole food entry is saved at once. An empty one (nobody filled in) is a valid save: it clears the household's food.
  function saveFood(token, draft) {
    const rules = foodRules();
    if (!rules || !Array.isArray(draft)) return Promise.resolve(false);
    return put(token, 'food', rules.foodToSave(draft));
  }

  // ---------- The song board ----------
  // songs-core.js loads after this file on the page, so it is looked up when first needed.
  function songRules() {
    return (root.sjFirst && root.sjFirst.songs) || (typeof require === 'function' ? require('./songs-core.js') : null);
  }
  // js/invite.js's code alphabet. A board code is all random, with no time part in it.
  const PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
  const boardMemory = {};
  const answered = r => !!(r && r.ok);
  function removePart(token, part) {
    if (isLocalTest()) {
      // Kept as null, so a test fixture's part stays removed.
      memory[token] = Object.assign({}, memory[token]);
      memory[token][part] = null;
      return Promise.resolve(true);
    }
    return request(DB + '/household/' + token + '/' + part + '.json', { method: 'DELETE' }).then(answered);
  }
  // A household's whole list (0 to 3 songs) is saved at once; an empty list removes it.
  function saveSongs(token, list) {
    const rules = songRules();
    if (!TOKEN.test(token || '') || !rules || !Array.isArray(list) || list.length > rules.MAX_SONGS) return Promise.resolve(false);
    const songs = list.map(s => rules.cleanSong(s));
    if (songs.some((s, i) => !s || songs.findIndex(x => x && x.id === s.id) !== i)) return Promise.resolve(false);
    return songs.length ? put(token, 'songs', { list: songs }) : removePart(token, 'songs');
  }
  function newCode() {
    const r = new Uint8Array(20);
    crypto.getRandomValues(r);
    let k = '';
    for (let i = 0; i < r.length; i++) k += PUSH.charAt(r[i] % 64);
    return k;
  }
  function savedPub(token) {
    return request(DB + '/household/' + token + '/pub.json')
      .then(r => (answered(r) ? r.json().then(b => songRules().cleanPub(b), () => null) : null));
  }
  // The household's board code, made with its first song: songOwner/<code> and household/<token>/pub in one update at
  // the root (the rules check one against the other, so a code is never written alone). When another phone of the
  // household got there first, the update is refused and that phone's code is used.
  function claimPub(token) {
    if (!TOKEN.test(token || '') || !songRules()) return Promise.resolve(null);
    let code;
    try { code = newCode(); } catch (e) { return Promise.resolve(null); }
    if (isLocalTest()) {
      memory[token] = Object.assign({}, memory[token], { pub: code });
      return Promise.resolve(code);
    }
    const both = { ['songOwner/' + code]: token, ['household/' + token + '/pub']: code };
    return request(DB + '/.json', { method: 'PATCH', body: JSON.stringify(both) })
      .then(r => (answered(r) ? code : savedPub(token)));
  }
  // The household's public entry: its song ids in list order, or deleted when it has none.
  function saveBoard(code, ids) {
    const rules = songRules();
    if (!rules || !rules.cleanPub(code) || !Array.isArray(ids) || ids.length > rules.MAX_SONGS
      || !ids.every(id => typeof id === 'string' && rules.ID.test(id))) return Promise.resolve(false);
    if (isLocalTest()) {
      boardMemory[code] = ids.length ? ids.slice() : null;
      return Promise.resolve(true);
    }
    const url = DB + '/board/picks/' + code + '.json';
    return request(url, ids.length ? { method: 'PUT', body: JSON.stringify(ids) } : { method: 'DELETE' }).then(answered);
  }
  function overBoardMemory(board) {
    Object.keys(boardMemory).forEach(code => {
      if (boardMemory[code]) board.picks[code] = boardMemory[code].slice();
      else delete board.picks[code];
    });
    return board;
  }
  // The public board, cleaned, or undefined when there is no clear answer. In local-test mode: the test invitation's
  // own board file (a missing one is an empty board), with this page's saved entries laid over it.
  function loadBoard(token) {
    const rules = songRules();
    if (!rules) return Promise.resolve(undefined);
    if (isLocalTest()) {
      if (!TOKEN.test(token || '')) return Promise.resolve(undefined);
      const empty = () => overBoardMemory(rules.cleanBoard(null));
      return request('.local-test/board/' + token + '.json')
        .then(r => (answered(r) ? r.json().then(b => overBoardMemory(rules.cleanBoard(b)), empty) : empty()));
    }
    return request(DB + '/board.json').then(r => (answered(r) ? r.json().then(b => rules.cleanBoard(b), () => undefined) : undefined));
  }
  // The list goes first: the rules refuse to delete a board entry while its list has songs.
  function clearSongs(token, code) {
    const rules = songRules();
    return saveSongs(token, []).then(done => (done && rules && rules.cleanPub(code) ? saveBoard(code, []) : done));
  }
  // For a household that no longer said yes: nothing to do when it never had songs or a code.
  function clearSongsIfAny(token, household) {
    const h = isObject(household) ? household : {};
    return h.songs || h.pub ? clearSongs(token, h.pub) : Promise.resolve(true);
  }

  // ---------- Getting there tickets ----------
  // travel-core.js loads after this file on the page, so it is looked up when first needed.
  function travelRules() {
    return (root.sjFirst && root.sjFirst.travel) || (typeof require === 'function' ? require('./travel-core.js') : null);
  }
  const ticketSlot = n => Number.isInteger(n) && n >= 0 && n < MAX_TICKETS;
  // Ticket 0 covers the household and names nobody; a later ticket says who it is for.
  function saveTicket(token, n, ticket) {
    const rules = travelRules(), clean = rules ? rules.cleanTicket(ticket) : null;
    if (!TOKEN.test(token || '') || !ticketSlot(n) || !clean || (n === 0) !== !clean.who) return Promise.resolve(false);
    if (isLocalTest()) return Promise.resolve(true);
    const body = Object.assign({}, clean, { at: { '.sv': 'timestamp' } });
    return request(DB + '/travel/' + token + '/' + n + '.json', { method: 'PUT', body: JSON.stringify(body) }).then(r => !!(r && r.ok));
  }
  function removeTicket(token, n) {
    if (!TOKEN.test(token || '') || !ticketSlot(n)) return Promise.resolve(false);
    if (isLocalTest()) return Promise.resolve(true);
    return request(DB + '/travel/' + token + '/' + n + '.json', { method: 'DELETE' }).then(r => !!(r && r.ok));
  }

  // The phone's own copy: { draft: plan | null, tickets: [ticket | null, ...] }. It is marked with a fingerprint of
  // the token (never the token), so another invitation opened on this phone reads nothing.
  function fingerprint(token) {
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < token.length; i++) {
      a = Math.imul(a ^ token.charCodeAt(i), 0x01000193);
      b = Math.imul(b + token.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13);
    }
    return (a >>> 0).toString(16) + (b >>> 0).toString(16);
  }
  const emptyCopy = () => ({ draft: null, tickets: [] });
  const travelCopy = {
    read(token) {
      const rules = travelRules();
      if (!TOKEN.test(token || '') || !rules) return emptyCopy();
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(TRAVEL_KEY)); } catch (e) { return emptyCopy(); }
      if (!isObject(raw) || raw.v !== 1 || raw.id !== fingerprint(token) || !Array.isArray(raw.tickets)) return emptyCopy();
      return { draft: rules.cleanPlan(raw.draft), tickets: raw.tickets.slice(0, MAX_TICKETS).map(t => rules.cleanTicket(t)) };
    },
    write(token, copy) {
      if (!TOKEN.test(token || '') || !isObject(copy)) return;
      const kept = { v: 1, id: fingerprint(token), draft: copy.draft || null, tickets: Array.isArray(copy.tickets) ? copy.tickets : [] };
      try { localStorage.setItem(TRAVEL_KEY, JSON.stringify(kept)); } catch (e) { /* storage blocked: the card still works */ }
    },
    // Is what this phone keeps this household's? False when it keeps nothing.
    holds(token) {
      try { return TOKEN.test(token || '') && JSON.parse(localStorage.getItem(TRAVEL_KEY)).id === fingerprint(token); } catch (e) { return false; }
    },
    clear() { try { localStorage.removeItem(TRAVEL_KEY); } catch (e) { /* nothing kept */ } }
  };

  // The former single flag belongs only to the invitation already remembered on this device.
  function minuteKey(token) {
    return TOKEN.test(token || '') ? SEEN_KEY + '-' + fingerprint(token) : SEEN_KEY;
  }
  function seenMinute(token) {
    try {
      if (localStorage.getItem(minuteKey(token)) === '1') return true;
      if (token && localStorage.getItem(SEEN_KEY) === '1' && localStorage.getItem('sj-invite-kept') === token) {
        markSeen(token);
        return true;
      }
    } catch (e) { /* storage blocked */ }
    return false;
  }
  function markSeen(token) {
    try { localStorage.setItem(minuteKey(token), '1'); } catch (e) { /* still usable without storage */ }
  }

  // The last reveal opened from its envelope on this phone, so each seal breaks once. With storage blocked it holds until the page is left.
  const LETTER_KEY = 'sj-letter-', letters = {};
  function openedLetter(token) {
    if (!TOKEN.test(token || '')) return '';
    const id = fingerprint(token);
    try { return localStorage.getItem(LETTER_KEY + id) || letters[id] || ''; } catch (e) { return letters[id] || ''; }
  }
  function markLetter(token, key) {
    if (!TOKEN.test(token || '')) return;
    const id = fingerprint(token);
    letters[id] = key;
    try { localStorage.setItem(LETTER_KEY + id, key); } catch (e) { /* remembered for this visit */ }
  }

  const api = { load, saveReply, saveStay, saveFood, saveSongs, claimPub, saveBoard, loadBoard, clearSongs, clearSongsIfAny, saveTicket, removeTicket,
    travelCopy, seenMinute, markSeen, openedLetter, markLetter, clean };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.store = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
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

;
// Set sizes before the first URL so the browser can choose one file for the actual crop.
(() => {
  const originals = { 'hero-drone':1920, 'friday-pool':1200, 'saturday-night':1400, 'sunday-pool':1200, valley:1600 };
  function postcard(image, name, sizes, missing) {
    const evening = name === 'night';
    const scene = evening ? 'saturday-night' : name;
    const width = originals[scene];
    const file = n => '/images/postcards/' + scene + '-' + n + '.webp';
    const small = file(480);
    const network = navigator.connection;
    const light = network?.saveData || ['2g','slow-2g'].includes(network?.effectiveType);
    image.decoding = 'async';
    image.draggable = false;
    image.onerror = () => {
      if (image.srcset && !image.currentSrc.endsWith(small)) {
        image.removeAttribute('srcset');
        image.src = small;
      } else if (missing) missing();
      else image.hidden = true;
    };
    if (!light) {
      const widths = width > 1440 ? [480,960,1440] : [480,960];
      const sources = widths.map(n => file(n) + ' ' + n + 'w');
      const large = evening ? '/images/trailer/night.webp' : '/images/venue/' + scene + '.jpg';
      sources.push(large + ' ' + width + 'w');
      image.sizes = sizes;
      image.srcset = sources.join(', ');
    }
    image.src = small;
    return image;
  }
  window.sjFirst.postcard = postcard;
})();

;
// The moment after a reply. The film ends at night asking "Coming to Tuscany?", and a first yes brings the day up over
// La Conca behind the names of everyone coming, while the next screen loads. The picture is the home page's own and it
// never leaves: a card can rise over its foot, and the weekend arrives around it. A no gets the evening view instead.
(root => {
  'use strict';
  const READ = 4400;      // the last words are in at 2.9 s; this leaves time to read them
  const LINGER = 700;     // and a little longer when they go, rather than stay above a card
  const DIM = 450;        // the form goes into the evening before it is taken away
  const SOON = 900;       // a tap moves on, but never the tap that sent the reply
  const SLOW = 7500;      // a guest still waiting is told what for
  const RISE = 1100, LOWER = 420, LEAVE = 1200;
  const EASE = 'cubic-bezier(.32,.08,.2,1)';

  // "Wren", "Wren & Robin", "Wren, Robin & Kit".
  function listed(names) {
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
  }
  // Everyone coming. When that is the whole household, the name written for them on the invitation is used, if there is one.
  function named({ people, display }, coming = people.map(() => true)) {
    const whole = coming.every(Boolean) && display && display !== people.join(' & ');
    return whole ? display : listed(people.filter((person, i) => coming[i]));
  }
  // Where an object-fit: cover picture is drawn inside its box: its left, its top and its scale.
  function drawn({ left, top, width, height, x, y }, wide, high) {
    const scale = Math.max(width / wide, height / high);
    return { left: left + (width - wide * scale) * x, top: top + (height - high * scale) * y, scale };
  }
  // The move that lays one drawing of a picture exactly over another, as a scale about the page's corner and then a shift.
  function over(from, to, wide, high) {
    const a = drawn(from, wide, high), b = drawn(to, wide, high), scale = b.scale / a.scale;
    return { scale, x: b.left - a.left * scale, y: b.top - a.top * scale };
  }
  const maths = { listed, named, drawn, over };
  if (typeof module === 'object' && module.exports) { module.exports = maths; return; }

  const page = document.documentElement;
  const host = () => document.getElementById('first');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const moved = ({ x, y, scale }) => 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  let me = null, warmed = null;

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  // Their names in the film's lettering, each ampersand in gold and kept with the name after it.
  function lettered(tag, text) {
    const node = el(tag, 'sj-names');
    for (const part of text.replace(/& /g, '&\u00a0').split(/(&)/)) node.append(part === '&' ? el('span', '', '&') : part);
    return node;
  }
  function picture() {
    const image = el('img');
    image.alt = '';
    return root.sjFirst.postcard(image, 'hero-drone', '(min-width: 860px) max(100vw, 150vh), max(100vw, 135vh)');
  }
  // While a yes is being checked: the picture and the weekend itself, so neither is waited for afterwards.
  function warm() {
    if (warmed) return;
    warmed = picture();
    root.sjLoadGuide?.().catch(() => {});
  }

  function stop() {
    if (!me) return;
    const it = me;
    me = null;
    clearTimeout(it.slow);
    it.sizes?.disconnect();
    removeEventListener('resize', it.again);
    document.removeEventListener('keydown', it.key);
    page.classList.remove('sj-answered', 'sj-answer-card');
    it.layer.remove();
    host().inert = false;
    it.done();
  }

  function yes(names) {
    stop();
    const layer = el('div'), view = el('div', 'sj-answer-view'), words = el('div', 'sj-answer-words');
    const image = warmed && !warmed.hidden ? warmed : picture(), title = el('h1'), name = lettered('span', names), says = el('span', 'sj-answer-line', 'See you in Tuscany');
    const saved = el('p', 'sj-answer-saved', 'Your reply is saved'), when = el('p', 'sj-answer-when', '28–31 May 2027'), waiting = el('p', 'sj-answer-wait');
    warmed = null;
    layer.id = 'sj-answer';
    waiting.setAttribute('role', 'status');
    saved.id = 'sj-answer-saved';
    title.tabIndex = -1;
    title.setAttribute('aria-describedby', saved.id);
    title.append(name, ' ', says);
    view.append(image);
    words.append(saved, title, when, waiting);
    layer.append(view, el('i', 'sj-answer-night'), el('i', 'sj-answer-sun'), el('i', 'sj-answer-shade'), words);
    const it = { layer, view, words, name, waiting, card: null };
    const began = performance.now();
    it.read = new Promise(resolve => { it.done = resolve; });
    const skip = () => { if (performance.now() - began > SOON) { it.hurried = true; it.done(); } };
    it.key = event => { if (!it.card && ['Enter', ' ', 'Escape'].includes(event.key)) { event.preventDefault(); skip(); } };
    it.again = () => { fit(name, words); if (it.card) make(it); };
    it.slow = setTimeout(() => { waiting.textContent = 'Opening your weekend…'; }, SLOW);
    layer.addEventListener('click', skip);
    document.addEventListener('keydown', it.key);
    addEventListener('resize', it.again);
    me = it;
    host().inert = true;
    page.classList.add('sj-answered');
    document.body.append(layer);
    setTimeout(() => { if (it === me && !it.card) host().replaceChildren(); }, DIM);
    fit(name, words);
    title.focus({ preventScroll: true });
    // Their time starts now that they can be read: a slow phone needs a moment to fit eight names.
    setTimeout(it.done, READ);
    // A whole picture comes up with the light, never half a one. Without it the words stand on the evening blue.
    image.decode().catch(() => {}).then(() => { layer.dataset.day = ''; });
  }
  // As large as the names can be: on one line if that nearly fills the page, or else on three at most. No name is split.
  function fit(name, holder) {
    const most = Math.min(innerWidth * .172, innerHeight * .105, 112), look = getComputedStyle(name), text = document.createRange();
    text.selectNodeContents(name);
    // A card may have scaled the words down (make, below).
    const drawnAt = () => name.getBoundingClientRect().width / name.offsetWidth || 1;
    const wide = () => text.getBoundingClientRect().width / drawnAt() > name.clientWidth - 2 * parseFloat(look.paddingLeft) + .5;
    const tall = () => text.getBoundingClientRect().height / drawnAt() > Math.min(parseFloat(look.lineHeight) * 3.5, innerHeight * .2);
    const shrink = (least, tooBig) => {
      let size = most;
      for (;;) {
        holder.style.setProperty('--size', size + 'px');
        if (!tooBig()) return true;
        if ((size *= .97) < least) return false;
      }
    };
    name.style.whiteSpace = 'nowrap';
    if (shrink(most * .7, wide)) return;
    name.style.whiteSpace = '';
    shrink(22, () => wide() || tall());
  }

  // Resolves once the words have had their time. A card that is over them goes down first.
  async function clear({ leaving = false } = {}) {
    const it = me;
    if (!it) return;
    await it.read;
    if (it !== me) return;
    if (!it.card) {
      if (leaving && !it.hurried) await wait(LINGER);
      return;
    }
    const sheet = it.card.querySelector('.gp-panel');
    host().inert = true;
    if (!still() && sheet?.isConnected) {
      // The picture comes back down with it, or the foot of the page would be bare.
      it.layer.classList.add('is-lowering');
      it.view.style.transform = '';
      sheet.animate([{ transform: getComputedStyle(sheet).transform }, { transform: 'translateY(100%)' }], { duration: LOWER, easing: 'ease-in', fill: 'forwards' });
      await wait(LOWER);
      if (it !== me) return;
    }
    it.sizes?.disconnect();
    it.card = null;
  }

  // The card rises over the foot of the picture, which moves up with it so the villa stays in sight.
  function land(pane) {
    const it = me, sheet = pane.querySelector('.gp-panel');
    it.sizes?.disconnect();
    it.card = pane;
    it.sheet = sheet;
    clearTimeout(it.slow);
    it.waiting.textContent = '';
    it.layer.classList.remove('is-lowering');
    pane.classList.add('is-over-film');
    page.classList.add('sj-answer-card');
    host().inert = false;
    if (!still()) sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: RISE, easing: EASE, fill: 'backwards' });
    it.sizes = new ResizeObserver(() => { if (it === me && it.card) make(it); });
    it.sizes.observe(sheet);
  }
  // Make room for the card. Every measure here is of the layout, so a move still under way changes nothing.
  function make({ layer, view, words, sheet }) {
    const top = innerHeight - sheet.offsetHeight, title = words.querySelector('h1'), last = words.querySelector('.sj-answer-when');
    // The words keep to the space above the card. The small ones give way first.
    const tight = words.offsetTop + last.offsetTop + last.offsetHeight > top - 14;
    const from = words.offsetTop * .5, room = top - 12 - from, scale = Math.min(1, room / title.offsetHeight);
    const start = words.offsetTop + title.offsetTop, middle = start + title.offsetHeight / 2;
    layer.classList.toggle('is-tight', tight);
    layer.classList.toggle('is-covered', tight && scale < .55);
    words.style.transform = tight ? moved({ x: 0, y: from + room / 2 - middle, scale: 1 }) : '';
    title.style.transform = tight ? 'scale(' + scale + ')' : '';
    // On a phone the villa stands between half and two thirds of the way down. It rises to clear the card, but never
    // into the words. A card narrower than the page leaves the picture where it is.
    const said = tight ? from + room / 2 + title.offsetHeight * scale / 2 : words.offsetTop + last.offsetTop + last.offsetHeight;
    const lift = sheet.offsetWidth < innerWidth ? 0 : Math.max(0, Math.min(innerHeight * .64 - top, innerHeight * .2, innerHeight * .48 - said));
    view.style.transform = moved({ x: 0, y: -lift, scale: 1 });
  }

  // The weekend is in place behind the picture. Line the picture up with its own copy there, then let it go.
  async function home() {
    const it = me;
    if (!it) return;
    page.classList.remove('sj-answer-card');
    document.removeEventListener('keydown', it.key);
    const theirs = host().querySelector('.gp-panorama'), ours = it.view.firstChild;
    await Promise.race([theirs?.decode().catch(() => {}), wait(1500)]);
    if (it !== me) return;
    if (!still() && theirs?.dataset.place === 'estate' && ours.naturalWidth) {
      const px = n => n + 'px', stands = image => getComputedStyle(image).objectPosition.split(' ').map(n => parseFloat(n) / 100);
      const { left, top, right, bottom, width, height } = theirs.getBoundingClientRect(), [x, y] = stands(theirs), [ox, oy] = stands(ours);
      const { clientWidth: wide, clientHeight: high } = it.layer, { naturalWidth: w, naturalHeight: h } = ours;
      // A guest who taps on early leaves while the picture is still settling. Hold it where it is.
      const held = getComputedStyle(ours).transform, size = held === 'none' ? 1 : new DOMMatrixReadOnly(held).a;
      const from = { left: wide * (1 - size) / 2, top: high * (1 - size) / 2, width: wide * size, height: high * size, x: ox, y: oy }, at = drawn(from, w, h);
      // The whole photograph now, not only the part this page shows, or its edges would come into view as it moves.
      Object.assign(ours.style, { animation: 'none', position: 'absolute', objectFit: 'fill', left: px(at.left), top: px(at.top), width: px(w * at.scale), height: px(h * at.scale) });
      it.view.style.transform = moved(over(from, { left, top, width, height, x, y }, w, h));
      // On a wide screen the home page keeps it to one side, so it draws in to there.
      const sides = [top, wide - right, high - bottom, left].map(n => px(Math.max(0, Math.round(n))));
      if (sides.some(n => n !== '0px')) {
        it.layer.style.clipPath = 'inset(0px 0px 0px 0px)';
        it.layer.getBoundingClientRect();
        it.layer.classList.add('is-aside');
        it.layer.style.clipPath = 'inset(' + sides.join(' ') + ')';
      }
    }
    it.layer.classList.remove('is-lowering');
    it.layer.classList.add('is-leaving');
    host().inert = false;
    // The home screen offers its heading to the keyboard and the screen reader once, soon after it opens. If the picture
    // was slow the page was still locked then, so it is offered again.
    if (!host().contains(document.activeElement)) host().querySelector('.fh-name')?.focus({ preventScroll: true });
    setTimeout(() => { if (it === me) stop(); }, still() ? 260 : LEAVE);
  }

  // The page goes into the evening, for the next one to come up from.
  function dim() {
    stop();
    if (still()) return Promise.resolve();
    const layer = el('div', 'is-no');
    layer.id = 'sj-answer';
    layer.append(el('i', 'sj-answer-night'));
    me = { layer, done() {} };
    host().inert = true;
    document.body.append(layer);
    return wait(DIM);
  }
  // A no: the evening view fills the page, their names join the words and the ways on wait at the foot.
  function no(pane, names, fresh) {
    const image = el('img', 'gp-scene'), heading = pane.querySelector('h1');
    image.alt = '';
    image.onerror = () => { image.hidden = true; };
    image.src = '/images/trailer/dusk.webp';
    pane.querySelector('.gp-scene')?.replaceWith(image);
    const name = lettered('p', names);
    heading.before(name);
    pane.classList.add('gp-missed');
    const again = () => { if (pane.isConnected) fit(name, pane); else removeEventListener('resize', again); };
    again();
    addEventListener('resize', again);
    if (fresh) pane.classList.add('is-new');
    image.decode().catch(() => {}).then(() => { pane.dataset.day = ''; });
  }

  root.sjAnswer = { ...maths, warm, yes, dim, no, clear, land, home, stop, showing: () => !!me };
})(typeof window === 'object' ? window : globalThis);

;
// Public milestones use UK time. The on-site guide follows Italian dates.
(function(root){
  'use strict';
  const sj=root.sjFirst;
  const locks=Object.fromEntries(sj.LOCKS.map(l=>[l.key,l.opensMs]));
  const dates=Object.freeze({
    estate:locks.estate, songs:Date.UTC(2027,2,1,8), room:locks.room,
    menu:Date.UTC(2027,3,17,7), film:locks.film, closing:sj.SONGS_CLOSE_MS,
    pass:Date.UTC(2027,4,21,7), today:Date.UTC(2027,4,27,22), photos:null
  });
  const end=Date.UTC(2027,4,31,22);
  const weddingMs=dates.today+86400000;
  const afterPayment=Date.UTC(2027,2,31,23); // Midnight in the UK, after 31 March.
  function paymentDue(now){
    return sj.shareLine(now<afterPayment?'Please send your share by {due}':'The payment date was {due}',1);
  }
  // The bank details themselves are only ever read from the database, by a household with a saved villa stay.
  function paymentNote(now,resident=true){
    return paymentDue(now)+(resident?'. Our bank details are with your saved stay':
      '. If you choose the villa, our bank details show with your saved stay');
  }
  function villaCost(now,resident,ours){
    if(ours)return 'Nothing to pay us. All three nights, food and drinks are included';
    return sj.shareLine('{share} per person covers all three nights, food and drinks.',1)+' '+paymentNote(now,resident);
  }
  function roomNote(now,ready){
    if(ready)return 'Your room details are ready to view';
    return now<dates.room?'We’re aiming to share confirmed rooms on '+label('room'):
      'We’ll show your room here once it’s confirmed';
  }
  const localDay=ms=>Math.floor((ms-dates.today)/86400000);
  const format=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'Europe/London'});
  const label=key=>key==='today'?'28–31 May':key==='photos'?'After the weekend':
    format.format(dates[key]-(key==='closing'?1:0));
  const today=ms=>ms>=dates.today && ms<end;
  const rows=resident=>[
    ['estate','The estate','Come and look around La Conca, from the hills to the pool'],
    ['songs','The playlist','Help us make it: one song for pizza night, one for the dance floor and one for the pool'],
    resident?['room','Your room','We’ll show your room here once it’s confirmed']:
      ['room','Getting there','Plan your journey to La Conca. We’ll confirm the entrance before you set off'],
    ['menu','Food & drinks','We’ll share the menu once it’s confirmed. Please tell us about any allergies in your reply'],
    ['film','Weekend trailer','A little taste of our four days together. Popcorn optional'],
    ['closing','Last song requests','Add or change your picks by the end of 1 May, UK time'],
    ['pass','Travel pass','Save your arrival details on your phone to use without a signal'],
    ['today','Today at La Conca','See what’s happening each day, in local Italian time'],
    ['photos','The photos','We’ll share the album here when the photographs are ready']
  ];
  const highlights=['estate','songs','room','menu','film','pass'];
  // What a reveal is, in a few words: under its sealed letter, then at the top of its own page.
  const about=(key,resident)=>({
    estate:'a first look around La Conca', songs:'a song to pick for each day',
    room:resident?'where you’ll be sleeping':'how to find us at La Conca',
    menu:'what we’ll all be eating and drinking', film:'a little taste of our four days together',
    closing:'your last chance to pick a song', pass:'your weekend details in one place', today:'what’s happening each day',
    photos:'the whole weekend in pictures'
  })[key]||'';
  const SOON='More exciting reveals coming very soon';
  const soon=after=>highlights.some(key=>dates[key]>after)?SOON:'';
  // One line for the top of a page that came out of a letter.
  function welcome(key,now,resident){
    const words=about(key,resident);
    return [words.charAt(0).toUpperCase()+words.slice(1),soon(now)].filter(Boolean).join('. ');
  }
  function action(key,now,resident,roomReady){
    if(key==='songs')return sj.songsOpen(now)?'Add your songs':'View your songs';
    if(dates[key]==null || now<dates[key])return '';
    switch(key){
      case 'estate':return 'Explore La Conca';
      case 'room':return !resident?'Plan your arrival':roomReady?'View your room':'';
      case 'pass':return 'Open travel pass';
      case 'today':{
        if(!today(now))return '';
        const i=localDay(now);
        const day=sj.words.weekend.days[i];
        return 'Today: '+(i===3&&!resident?'Goodbyes':day.name);
      }
      default:return '';
    }
  }
  function status(key,now){
    if(key==='photos')return label(key);
    if(key==='closing')return sj.songsOpen(now)?'Deadline '+label(key):'Requests closed';
    if(key==='today')return today(now)?'Today in Tuscany':now>=end?'Thank you for joining us':label(key);
    if(key==='songs')return !sj.songsOpen(now)?'Requests closed':now<dates.songs?'Open now':'Open until 1 May';
    if(dates[key]>now)return 'Planned for '+label(key);
    return ({film:'Premiere to follow',menu:'Menu to follow',room:'Details to follow'})[key]||label(key);
  }
  function feature(now,resident,roomReady){
    if(today(now))return 'today';
    if(now>=dates.pass && now<end)return 'pass';
    if(now>=dates.room && now<dates.menu && (roomReady||!resident))return 'room';
    if(now>=dates.songs && sj.songsOpen(now))return 'songs';
    if(now>=dates.estate && now<dates.pass)return 'estate';
    return null;
  }
  // The newest reveal with a page waits, sealed, until this phone opens it. Opening it settles the earlier ones.
  function waiting(now,resident,roomReady,opened){
    if(now>=dates.today)return null;
    const key=highlights.filter(k=>dates[k]<=now && (k!=='songs'||sj.songsOpen(now)) && action(k,now,resident,roomReady)).pop();
    return key && highlights.indexOf(key)>highlights.indexOf(opened)?key:null;
  }
  function nextChange(now){
    if(today(now))return dates.today+(localDay(now)+1)*86400000;
    let release=Object.values(dates).find(time=>time!==null && time>now);
    if(now<afterPayment)release=Math.min(afterPayment,release);
    return sj.repliesOpen(now)?Math.min(release,sj.REPLIES_CLOSE_MS):release;
  }
  // The board's gold emblems: the ones on the home screen's seals, and these drawn to match, each in a box of 200.
  // One wears a padlock, the film's, until there is something to open.
  const drawn={
    songs:'M83.8 125.4 83.6 125.8 83.1 126 80.8 125.4 78.6 125.2 75.8 125.3 73.5 125.7 71.2 126.4 69 127.4 66.9 128.6 65.1 130.1 63.5 131.7 62.2 133.4 61.3 135.2 60.6 137.4 60.5 139.3 60.7 141 61.5 142.9 62.5 144.4 63.6 145.4 64.9 146.2 66.3 146.9 67.9 147.4 70 147.7 71.8 147.8 75.5 147.4 77.8 146.7 79.6 146 82.9 144.1 84.4 142.9 85.9 141.3 87 139.9 87.9 138.5 88.7 136.3 89 134.2 89.5 133.4 89.5 89.7 89.7 89.2 133.2 79 133.6 79.1 133.8 79.6 133.7 114.1 133.4 114.4 133.1 114.5 131.2 114 129.5 113.7 127.2 113.7 125.4 113.9 123.1 114.3 121.2 114.9 117.8 116.6 114.8 118.9 113.5 120.2 112.3 121.9 111.5 123.4 110.9 124.9 110.6 126.3 110.5 128.1 110.8 129.9 111.4 131.2 112.4 132.6 113.6 133.9 114.9 134.7 116.7 135.6 118.8 136.1 120.9 136.3 122.8 136.3 125.1 136 127.4 135.4 129.6 134.5 131.7 133.4 133.7 132 135.4 130.5 136.5 129.1 137.5 127.7 138.2 126.2 138.8 124.4 139 122.8 139.5 121.9 139.5 52.9 139.3 52.3 138.7 52.2 84.3 65 83.9 65.3 83.8 65.7ZM90.3 80.8 89.8 80.7 89.5 80.2 89.5 75.7 89.6 75.4 89.9 75.2 133 65 133.4 65.1 133.7 65.5 133.8 70.1 133.6 70.5 133.3 70.7Z',
    closing:'M67.8 50.4 67 50.6 66 51 65.1 51.7 64.4 52.5 64.1 53.3 63.9 54.4 64 57.4 64.4 58.4 65.1 59.3 65.7 59.8 66.7 60.3 67.8 60.5 72.3 60.5 72.2 66.7 72.5 71.1 73.3 74.7 73.9 76.4 74.8 78.2 76 79.9 78.7 82.5 89.1 90.7 92.2 93.5 93.8 95.4 95.1 97.2 95.7 99.1 95.8 100 95.7 100.9 95.1 102.8 93.8 104.6 92.2 106.5 89.1 109.3 78.7 117.5 76 120.1 74.8 121.8 73.9 123.6 73.3 125.3 72.5 128.9 72.2 133.3 72.3 139.5 67.3 139.6 66 140 65.1 140.7 64.3 141.8 63.9 143.4 63.9 145.9 64.1 146.7 64.6 147.7 65.3 148.5 66.2 149.1 67 149.4 68.1 149.6 131.9 149.6 133.3 149.3 134.3 148.9 135.4 147.7 136 146.4 136.1 143.7 135.9 142.3 135.4 141.3 134.9 140.7 134 140 133.3 139.7 132.2 139.5 127.7 139.5 127.8 133.3 127.5 128.9 126.7 125.3 126.1 123.6 125.2 121.8 124 120.1 121.3 117.5 110.9 109.3 107.8 106.5 106.2 104.6 104.9 102.8 104.3 100.9 104.2 100 104.3 99.1 104.9 97.2 106.2 95.4 107.8 93.5 110.9 90.7 121.3 82.5 124 79.9 125.2 78.2 126.1 76.4 126.7 74.7 127.5 71.1 127.8 66.7 127.7 60.5 132.7 60.4 134 60 134.9 59.3 135.7 58.2 136.1 56.6 136.1 54.1 135.9 53.3 135.4 52.3 134.9 51.7 134 51 133 50.6 131.9 50.4ZM123.2 65.2 123.1 68.9 122.7 71.9 121.8 74.6 120.9 76.3 119.1 78.3 117.3 79.8 109.1 86.2 105.7 89.2 103.4 91.5 101.3 94.4 101.1 92.7 100.8 92.3 100.2 92 101.9 89.8 104.1 87.7 106.5 85.5 116.9 77.3 114.4 77.4 112.4 77.6 109.8 78.3 103.7 80.2 101.9 80.5 100 80.7 98.1 80.5 96.3 80.2 90.2 78.3 87.6 77.6 85.6 77.4 83.1 77.3 93.5 85.5 95.9 87.7 98.1 89.8 99.8 92 99.2 92.3 98.9 92.7 98.7 94.4 96.6 91.5 94.3 89.2 90.9 86.2 82.7 79.8 79.6 76.9 78.8 75.8 77.9 74 77.3 71.9 77 69.7 76.9 64.3 123.1 64.3ZM101.5 106 103.4 108.5 105.7 110.8 109.1 113.8 117.3 120.2 119.1 121.7 120.9 123.7 122.1 126 122.8 128.8 123.1 131.8 123.1 135.7 76.9 135.7 76.9 131.8 77.2 128.8 77.9 126 79.1 123.7 80.9 121.7 82.7 120.2 90.9 113.8 94.3 110.8 96.6 108.5 98.7 105.6 98.7 116.1 97.2 116.5 95.1 117.6 92.3 119.5 85.3 124.8 83.2 126 79.7 127.5 79.2 130.5 79 133.5 121 133.5 120.8 130.5 120.3 127.5 116.8 126 114.7 124.8 107.7 119.5 104.9 117.6 102.8 116.5 101.3 116.1 101.3 105.6Z',
    pass:'M119.9 64.9 119.9 66.2 119.8 67.2 119.4 68.5 118.8 69.6 117.9 70.5 116.9 71.3 116 71.8 114.8 72.2 113.3 72.4 112 72.2 110.8 71.8 109.7 71.2 108.7 70.3 107.9 69.3 107.3 68.2 107 67 52.6 76.6 51.6 76.8 50.2 77.4 49.3 78 48.2 79 47.2 80.2 46.4 82.1 46.1 83.6 46.2 85.6 54.4 131.9 54.8 133.4 55.2 134.3 56.1 135.6 56.8 136.3 58.5 137.5 59.9 138.1 61.4 138.3 62.9 138.3 117.9 128.7 117.8 127.4 117.9 126.1 118.3 124.9 118.9 123.8 119.8 122.8 120.8 122 121.9 121.4 123.2 121.1 124.4 121 125.7 121.2 126.9 121.5 128 122.2 129 123 129.8 124 130.4 125.2 130.7 126.4 147.9 123.3 149.8 122.6 151.1 121.7 151.8 121 153 119.3 153.6 117.9 153.9 116.4 153.8 114.9 145.6 68.1 145.2 66.6 144.8 65.7 143.6 64 142 62.8 140.1 61.9 138.1 61.6 136.5 61.8 119.8 64.7ZM117.5 79.2 117.5 79.9 117.3 80.5 116.8 81 116.2 81.2 115.5 81.3 114.9 81 114.4 80.5 114.1 79.9 114.1 79.2 114.4 78.6 114.8 78.1 115.5 77.8 116.1 77.8 116.8 78.1 117.3 78.6ZM118.7 86 118.7 86.7 118.5 87.3 118 87.8 117.4 88.1 116.7 88.1 116.1 87.9 115.6 87.4 115.3 86.8 115.3 86.1 115.6 85.4 116.1 85 116.7 84.7 117.4 84.7 118 84.9 118.5 85.4ZM119.9 92.8 120 93.5 119.7 94.2 119.3 94.7 118.7 94.9 118 95 117.3 94.7 116.8 94.3 116.6 93.7 116.5 93 116.8 92.3 117.2 91.8 117.8 91.6 118.5 91.5 119.1 91.8 119.6 92.2ZM121.1 99.7 121.2 100.4 120.9 101 120.5 101.5 119.9 101.8 119.2 101.8 118.6 101.6 118.1 101.1 117.8 100.5 117.7 99.8 118 99.2 118.4 98.7 119 98.4 119.7 98.4 120.4 98.6 120.9 99.1ZM126.1 81.3 137.8 79.2 138.8 79.5 139.5 80 139.9 80.8 140.1 81.9 139.7 83.1 139.2 83.6 138.5 83.9 126.7 86 125.9 85.8 125.2 85.3 124.7 84.6 124.5 83.6 124.5 82.9 124.9 82.1 125.5 81.5ZM128.1 92.4 139.8 90.4 140.8 90.6 141.4 91.1 141.8 91.9 142 93 141.9 93.7 141.5 94.3 140.5 95 128.7 97.1 127.8 96.9 127.1 96.4 126.7 95.7 126.5 94.7 126.5 94 126.8 93.3 127.3 92.8ZM122.4 106.6 122.4 107.3 122.1 107.9 121.6 108.4 121 108.7 120.3 108.7 119.7 108.4 119.2 107.9 119 107.3 119 106.6 119.2 106 119.7 105.5 120.3 105.3 121 105.2 121.6 105.5 122.1 106ZM130.1 103.5 135.5 102.6 136.3 102.7 137.2 103.1 137.7 103.8 138 104.9 137.9 105.8 137.4 106.6 136.5 107.2 131 108.2 130.1 108.2 129.3 107.8 128.8 107.2 128.6 106.6 128.4 105.6 128.5 104.9 128.9 104.3 129.4 103.8ZM123.6 113.4 123.6 114.1 123.4 114.7 122.9 115.2 122.3 115.5 121.6 115.5 121 115.3 120.5 114.8 120.2 114.2 120.2 113.5 120.4 112.9 120.8 112.4 121.5 112.1 122.1 112.1 122.8 112.3 123.3 112.8ZM58.6 111.7 58.2 111.2 58.3 110.5 61.5 107.8 68.8 109.5 69.4 109.5 75.4 104.2 75.6 103.8 75.6 103.3 75.3 102.8 60.5 93.2 60.3 92.6 60.5 92.1 64.7 88.3 65.4 88.3 86 94.3 86.6 94.1 93.8 87.6 94.7 87 96 86.7 97.3 86.8 98.5 87.4 99.4 88.5 99.8 89.6 99.9 90.5 99.7 91.5 99.2 92.5 91.6 99.5 91.3 100 95.1 121.4 94.8 122.1 90.7 125.7 90.1 125.8 89.6 125.4 81.7 109.9 81.3 109.5 80.8 109.5 80.4 109.6 74.4 115 74.3 115.6 75.3 123 75.1 123.5 72.4 125.8 72 126.1 71.5 126 71.1 125.6 68.7 120.4 68.2 120.2 67 120.3 66 120.1 65 119.5 64.2 118.8 63.8 118.1 63.5 117.1 63.5 116.2 63.7 115.1 63.4 114.5Z',
    today:'M99.5 57.8 99 57.2 98.4 56.8 97.6 56.6 96.9 56.6 96.1 56.9 95.5 57.3 95.1 57.8 94.7 58.6 93.4 70.6 93.6 71.5 94 72.2 94.7 72.8 95.5 73.1 96.5 73.2 97.5 72.8 98.2 72.1 98.7 71.2 99.9 59.3 99.9 58.6ZM77.2 60.1 75.9 59.9 75.2 60.1 74.5 60.5 73.9 61.1 73.6 61.8 73.5 62.4 73.6 63.3 78.5 74.4 79.1 75 79.8 75.5 80.7 75.6 81.5 75.5 82.5 75 83.1 74.3 83.4 73.3 83.3 72.2 78.5 61.3 78 60.6ZM119.9 66.6 119.7 66 119.3 65.2 118.8 64.7 118.1 64.3 116.7 64.3 115.9 64.6 115.4 65 108.2 74.9 107.9 75.7 107.9 76.5 108.2 77.3 108.7 78 109.6 78.6 110.6 78.8 111.6 78.5 112.5 77.9 119.5 68.3 119.8 67.5ZM59.4 73.4 58.6 73.5 58 73.9 57.5 74.3 57 75.1 56.9 75.7 56.9 76.6 57.2 77.2 57.7 77.9 67.5 85.1 68.3 85.3 69.2 85.3 70 85.1 70.7 84.6 71.2 83.7 71.4 82.7 71.2 81.7 70.6 80.8 60.9 73.8 60.3 73.5ZM132.1 70.3 128.8 81.3 127.2 88.1 126.1 94.9 125.8 100.2 126.2 104.5 126.5 106.2 127.1 107.9 128.8 111.3 132.6 117 136.3 111.3 138 107.9 138.6 106.2 138.9 104.5 139.2 102.1 139.3 99.6 138.8 93.5 137.8 87.2 136 80.3 132.6 68.6ZM113.5 92.6 112 89.3 110.8 87.5 109.5 85.8 108 84.3 106.4 82.9 103.3 80.9 100 79.5 98 78.9 95.8 78.5 92.2 78.3 90.1 78.5 88 78.9 85.9 79.5 83.9 80.3 80.7 82 79 83.3 77.4 84.8 75.1 87.5 73.2 90.6 72.4 92.6 71.7 94.6 71.1 98.2 71 102.2 75.6 101.6 80.3 101.3 85.2 101.4 89.2 101.8 91.5 102.3 94.6 103.2 107 107.9 110.2 108.6 113.2 108.9 114.4 105.3 114.8 103.2 114.9 101 114.9 98.9 114.7 96.7 114.2 94.6ZM50.3 93.8 49.4 94.9 49.2 95.7 49.2 96.4 49.4 97.1 49.9 97.8 50.4 98.2 51.2 98.6 63.3 99.8 64.1 99.7 64.9 99.3 65.4 98.6 65.8 97.8 65.8 96.8 65.5 95.8 64.8 95.1 63.8 94.6 51.9 93.4 51.1 93.5ZM145 104.6 142.3 105.8 141.8 107.9 141 109.9 139.7 112.4 138.3 114.7 135.2 119.4 134.1 120.2 132.7 120.6 132 120.5 131 120.2 129.9 119.4 126.5 114.2 125 111.7 120.4 112.4 116.9 112.8 113.3 112.8 109.6 112.5 106.8 111.9 104 111 92.4 106.7 89.5 105.9 86.8 105.5 83.1 105.3 78.6 105.3 74.2 105.7 69.9 106.5 65.7 107.6 61.3 109.5 56.9 111.8 48.1 117 48.1 126 58 121.7 64.8 119.4 69.6 118.4 72.9 118.1 76.3 118 80.9 118.2 85.5 118.6 98.4 120.4 103.3 121.5 115.1 125.1 119.4 126 123.4 126.3 125.4 126.2 127.5 125.9 131 124.9 134.7 123.6 139.7 121.6 149.1 117.4 150.9 116.7 151.9 116.6 151.9 101.2ZM144.9 123.7 137.5 126.8 132.2 128.7 127 130 124.6 130.2 122.3 130.3 118.8 129.9 115.3 129.2 102.2 125.4 96.5 124.1 87.4 122.8 80.7 122.2 75.3 122 70.1 122.3 65.9 123.2 61.6 124.5 57.4 126.2 48.1 130.2 48.1 137.3 48.8 139.5 49.5 140.7 50.5 141.7 52.4 142.9 54.7 143.4 145.8 143.4 148 142.7 149.5 141.7 151 139.9 151.7 138.2 151.9 136.4 151.9 120.6Z',
    arrival:'M98.2 52.1 95.6 52.4 92.9 53 90.4 53.8 87.9 54.9 85.6 56.2 83.4 57.7 81.4 59.4 79.5 61.3 77.8 63.4 76.4 65.7 75.2 68.1 74.2 70.6 73.4 73.1 73 75.8 72.7 80.2 73 82.9 73.6 86.4 74.5 88.9 75.9 92.2 98.1 131.5 98.9 132.3 100.1 132.6 101.2 132.2 101.9 131.5 124.5 91.4 125.5 88.9 126.6 85.5 127.1 82 127.3 78.4 127 75.8 126.6 73.1 125.8 70.6 124.8 68.1 123.6 65.7 122.2 63.4 120.5 61.3 118.6 59.4 116.6 57.7 114.4 56.2 112.1 54.9 108.8 53.5 106.2 52.8 103.6 52.3 100.9 52.1ZM111.4 80.1 111.1 82.3 110.3 84.4 109.1 86.3 107.5 87.9 105.7 89.2 103.7 90.2 101.5 90.7 99.3 90.7 97 90.4 94.9 89.6 93 88.4 91.4 86.9 90.1 85 89.2 83 88.7 80.8 88.6 78.6 88.9 76.4 89.7 74.3 90.9 72.4 92.5 70.7 94.3 69.4 96.3 68.5 98.5 68 100.7 67.9 103 68.3 105.1 69.1 107 70.2 108.6 71.8 109.9 73.6 110.8 75.6 111.3 77.8ZM143.8 131.5 142.9 129.6 141.2 127.7 138.1 125.5 134.9 123.9 131.1 122.4 125.6 120.8 120.7 119.8 115 118.9 112 124.3 117.6 125 123.2 126.1 127.2 127.1 131 128.6 133.7 130.3 134.9 131.8 135.1 132.4 135.2 133.3 134.9 134.2 134.3 135.1 132.5 136.5 129.9 137.9 125.7 139.3 121.4 140.3 116.6 141.1 111.3 141.7 105.7 142.1 100 142.2 94.3 142.1 88.7 141.7 83.4 141.1 78.6 140.3 74.3 139.3 70.1 137.9 67.5 136.5 65.7 135.1 65.1 134.2 64.8 133.3 64.9 132.4 65.1 131.8 66.3 130.3 69 128.6 72.1 127.4 76.8 126.1 82.4 125 88 124.3 85 118.9 79.3 119.8 73.2 121.1 68.9 122.4 64.2 124.3 60.5 126.4 57.9 128.7 56.6 130.6 56.1 132 56 133 56.2 134.5 56.8 135.9 57.9 137.3 59.3 138.7 61.9 140.5 64.2 141.7 66.9 142.9 69.9 143.9 73.2 144.9 78 146 85.9 147.2 94.3 147.8 102.9 147.9 112.8 147.3 120.7 146.2 127.9 144.6 134 142.5 136.6 141.3 138.8 140.1 140.7 138.7 142.1 137.3 143.2 135.9 143.8 134.5 144 133Z'
  };
  const padlock='<g class="srj-lock" transform="translate(75 71) scale(2.08)"><path d="M8 11.6V8.2a4 4 0 0 1 8 0v3.4M4.6 13.3a2.4 2.4 0 0 1 2.4-2.4h10a2.4 2.4 0 0 1 2.4 2.4v5.5a2.4 2.4 0 0 1-2.4 2.4H7a2.4 2.4 0 0 1-2.4-2.4Z" fill="none" stroke="#0f2433" stroke-opacity=".8" stroke-width="4.6" stroke-linejoin="round"/>'+
    '<path d="M8 11.6V8.2a4 4 0 0 1 8 0v3.4" fill="none" stroke="#f3da9c" stroke-width="2.2" stroke-linecap="round"/><rect x="4.6" y="10.9" width="14.8" height="10.3" rx="2.4" fill="GOLD"/>'+
    '<circle cx="12" cy="15.2" r="1.6" fill="#231a0c"/><path d="M12 15.6v2.6" stroke="#231a0c" stroke-width="1.5" stroke-linecap="round"/></g>';
  function emblem(key,locked){
    const seal=sj.EMBLEMS?.[key], gold='url(#srj-gold-'+key+')';
    return '<svg viewBox="38 38 124 124" focusable="false"><defs><linearGradient id="srj-gold-'+key+'" x1="0" y1="0" x2="1" y2="1">'+
      '<stop offset="0" stop-color="#fff0c9"/><stop offset=".5" stop-color="#e6c178"/><stop offset="1" stop-color="#b98a42"/></linearGradient></defs>'+
      '<path class="srj-emblem" fill="'+gold+'" fill-rule="evenodd"'+(drawn[key]?' d="'+drawn[key]+'"':seal?' transform="'+seal.at+'" d="'+seal.d+'"':'')+'/>'+
      (locked?padlock.replace('GOLD',gold):'')+'</svg>';
  }
  // The villa's name is never split over two lines.
  const oneLine=text=>text.replace(/La Conca/g,'La\u00a0Conca');
  function arrange(list,{time,resident,next,expanded,answered}){
    const names=['Coming next',answered?'Open now':'After your reply','Still to come','Earlier dates'];
    const focus=next || (today(time)?'today':'photos');
    if(focus==='today' && today(time))names[0]='At La Conca';
    if(focus==='songs'||focus==='closing')names[0]=focus==='songs'?'In the spotlight':'Last call';
    if(focus==='photos')names[0]='After the weekend';
    const groups=names.map(()=>[]);
    for(const row of Array.from(list.children)){
      const key=row.dataset.reveal;
      if(key==='menu'&&!sj.repliesOpen(time)){
        row.querySelector('.srj-copy').textContent='We’ll share the menu once it’s confirmed. Please message us directly about changes to allergies or food needs';
      }
      const open=row.querySelector('.srj-open,.srj-room');
      const done=(key==='closing' && time>=dates.closing)||(key==='today' && time>=end);
      const available=open || (!answered && action(key,time,resident,false));
      const group=key===focus?0:available?1:done?3:2;
      groups[group].push(row);
      row.dataset.section=['next','open','later','earlier'][group];
      const stamp=row.querySelector('.srj-stamp');
      const body=row.querySelector('.srj-body');
      const when=body.querySelector('.srj-kicker');
      if(!answered && key==='songs' && sj.songsOpen(time))when.textContent='Add songs after your reply';
      if(open && group===1 && key==='songs'){
        body.querySelector('.srj-copy').textContent=sj.songsOpen(time)?'One song for each of the three days':'You can still see the songs you picked';
      }
      for(const part of ['.srj-title','.srj-copy']){
        const says=body.querySelector(part);
        if(says)says.textContent=oneLine(says.textContent);
      }
      // A deadline is not something to unlock, and the next reveal is the one that is lit.
      stamp.innerHTML=emblem(key==='room'&&!resident?'arrival':key,!open && key!=='closing' && (group===1||group===2));
      when.hidden=when.textContent===names[group];
      if(group<2)row.dataset.wide='';
      if(!open && group!==0){
        const fold=document.createElement('details');
        const tab=document.createElement('summary');
        const copy=body.querySelector('.srj-copy');
        const brief=document.createElement('p');
        const words=about(key,resident);
        fold.open=expanded.has(key);
        brief.className='srj-about';
        brief.textContent=oneLine(words.charAt(0).toUpperCase()+words.slice(1));
        if(group<3)body.append(brief);
        const planned='Planned for ', day=when.textContent;
        if(day.startsWith(planned)){
          const lead=document.createElement('span');
          lead.className='srj-planned';
          lead.textContent=planned;
          when.replaceChildren(lead,day.slice(planned.length));
        }
        tab.append(stamp,body);
        fold.append(tab,copy);
        row.append(fold);
      }
    }
    const fragment=document.createDocumentFragment();
    groups.forEach((group,i)=>{
      if(!group.length)return;
      const label=document.createElement('li');
      label.className='srj-group';
      label.setAttribute('role','presentation');
      label.textContent=names[i];
      if(i>1 && group.length%2)group[group.length-1].dataset.wide='';
      fragment.append(label,...group);
    });
    list.replaceChildren(fragment);
    if(answered)root.sjCalendar.offerDates?.(list,time,resident);
  }

  sj.words.home.countdown='days to our wedding';
  sj.words.home.countdownOne='day to our wedding';
  sj.words.home.today='Our wedding day';
  sj.words.home.step.songs='Add your three songs';
  sj.words.dock.labels[sj.words.dock.labels.indexOf('Songs')]='Playlist';
  root.sjCalendar={dates,rows,highlights,end,weddingMs,afterPayment,paymentDue,paymentNote,villaCost,roomNote,localDay,label,action,status,feature,waiting,today,nextChange,arrange,about,soon,welcome};
})(window);

;
// Local guest preview. Dates are a plan. A room needs both permission and content.
(function (root) {
  'use strict';
  const mounted = new WeakMap();
  const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
  const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' });
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = 'srj-' + cls;
    if (text) el.textContent = text;
    if (tag === 'button') el.type = 'button';
    return el;
  };

  function envelope() {
    const art = node('span', 'envelope');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = '<svg viewBox="0 0 66 49" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" focusable="false">' +
      '<rect x="3" y="5" width="60" height="40" rx="2.5" fill="#1e2232"/>' +
      '<path d="M4 44l21-19m37 19L41 25M4 6l25 21q4 3 8 0L62 6M7 5l23 18q3 3 6 0L59 5"/>' +
      '<path d="M33 17c3-1 5 1 6 4 3 2 2 5 1 7-1 4-4 4-7 5-3-1-7-2-7-5-2-2-2-6 1-7 1-3 3-4 6-4Z" stroke-width="1" fill="#984634"/>' +
      '<path d="M33 20l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="currentColor" stroke="none"/></svg>';
    return art;
  }

  function ticket() {
    const art = node('span', 'ticket');
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = '<svg viewBox="0 0 66 49" fill="none" stroke="currentColor" stroke-width="1.6" focusable="false">' +
      '<g transform="rotate(-9 33 24)"><path fill="#f2d598" d="M4 8h58v12a5 5 0 0 0 0 10v11H4V30a5 5 0 0 0 0-10Z"/>' +
      '<path d="M46 9v31" stroke-dasharray="3 3"/><path d="M12 13h29M12 36h29M52 14v20M56 14v20"/>' +
      '<path fill="currentColor" d="m26 17 2.2 5 5.5.6-4.2 3.7 1.2 5.4-4.7-2.8-4.7 2.8 1.2-5.4-4.2-3.7 5.5-.6Z"/></g></svg>';
    return art;
  }

  // The home screen's next reveal: a sealed letter, with the time left until it opens.
  const WAX = 'M194 100C195 111 195 123 191 133C187 143 179 152 171 160C164 167 155 173 145 179C136 184 126 189 116 192C106 194 94 194 84 193C73 191 63 186 53 181C44 176 33 170 26 162C19 154 14 143 11 132C8 122 8 111 8 100C8 89 8 78 11 68C15 58 22 49 29 40C36 32 43 23 52 17C61 11 73 8 83 6C94 5 105 7 116 9C127 11 138 13 147 18C156 23 165 32 171 40C177 49 181 59 185 69C188 79 192 89 194 100Z';
  function wax(key) {
    const emblem = root.sjFirst.EMBLEMS?.[key];
    const mark = emblem ? '<path fill-rule="evenodd" transform="' + emblem.at + '" d="' + emblem.d + '"/>' :
      '<text x="100" y="117" font-family="Bodoni Moda,Didot,serif" font-style="italic" font-weight="500" font-size="50" text-anchor="middle">S&amp;J</text>';
    return '<svg viewBox="0 0 200 200" focusable="false"><defs>' +
      '<radialGradient id="srj-wax" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="#d4634a"/><stop offset=".36" stop-color="#a53024"/><stop offset=".8" stop-color="#6b1811"/><stop offset="1" stop-color="#430c08"/></radialGradient>' +
      '<radialGradient id="srj-well" cx="62%" cy="68%" r="74%"><stop offset="0" stop-color="#b03c2f"/><stop offset="1" stop-color="#701c14"/></radialGradient>' +
      '<linearGradient id="srj-gild" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0c9"/><stop offset=".5" stop-color="#e6c178"/><stop offset="1" stop-color="#b98a42"/></linearGradient></defs>' +
      '<g id="srj-art"><path fill="url(#srj-wax)" d="' + WAX + '"/><circle cx="100" cy="100" r="66" fill="url(#srj-well)"/>' +
      '<g fill="none"><circle cx="101.4" cy="101.8" r="66" stroke="#3c0a07" stroke-opacity=".6" stroke-width="3"/>' +
      '<circle cx="98.8" cy="98.5" r="66" stroke="#f3a58c" stroke-opacity=".4" stroke-width="1.8"/></g>' +
      '<g transform="translate(1.8 2.2)" fill="#2a0604" fill-opacity=".75">' + mark + '</g><g fill="url(#srj-gild)">' + mark + '</g></g></svg>';
  }
  function letter() {
    const flap = node('span', 'flap'), seal = node('span', 'seal'), left = node('span', 'left');
    const large = node('span', 'days'), small = node('span', 'clock');
    flap.setAttribute('aria-hidden', 'true');
    seal.setAttribute('aria-hidden', 'true');
    flap.innerHTML = '<svg viewBox="0 0 360 128" preserveAspectRatio="none" focusable="false"><defs>' +
      '<linearGradient id="srj-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3f66"/><stop offset="1" stop-color="#1d2c4c"/></linearGradient></defs>' +
      '<path class="srj-shade" d="M-4 4 162 74q18 7 36 0L364 4V-9H-4Z" fill="#060c1b" fill-opacity=".42"/>' +
      '<path class="srj-fold" d="M-4-2 162 67q18 7 36 0L364-2Z" fill="url(#srj-paper)" stroke="#f3da9c" stroke-opacity=".62" vector-effect="non-scaling-stroke"/></svg>';
    left.append(large, small);
    let shown;
    return {
      parts: [flap, seal, left],
      sealed(key) {
        if (shown !== key) seal.innerHTML = wax(shown = key);
      },
      // Its day has come.
      ready() {
        left.hidden = false;
        small.textContent = '';
        return large.textContent = 'Open now';
      },
      // Days, then hours, then minutes. Seconds only run on the last day, so this clock stays quieter than the wedding's.
      count(due, time) {
        left.hidden = !due;
        if (!due) return '';
        const { days, hours, minutes, seconds } = root.sjFirst.countdown(due, time);
        const two = n => String(n).padStart(2, '0');
        [large.textContent, small.textContent] =
          days ? [days + (days === 1 ? ' day' : ' days'), hours + ' h ' + two(minutes) + ' m'] :
          hours ? [hours + ' h', minutes + ' m ' + two(seconds) + ' s'] :
          minutes ? [minutes + ' m', seconds + ' s'] : [seconds + ' s', '\u00a0'];
        return large.textContent;
      }
    };
  }

  function schedule(teaser, rows, at) {
    teaser.classList.add('srj-schedule');
    const heading = node('span', 'schedule-head');
    heading.append(node('span', 'kicker', 'Planned dates'), node('span', 'more', 'See all reveals'));
    const dates = node('span', 'dates');
    // One date on the overview, one entry per release in the full list.
    const stops = new Map();
    for (const [key, title] of rows) {
      if (key === 'photos') continue;
      const date = at(key) ?? key;
      if (!stops.has(date)) {
        const stop = node('span', 'stop');
        const stamp = node('span', 'date');
        stop.append(stamp);
        dates.append(stop);
        stops.set(date, { key, stamp, stop });
      }
      stops.get(date).stop.append(node('span', 'event', title));
    }
    const after = node('span', 'after');
    after.append(node('span', 'wedding', 'Our wedding on ' + shortDate.format(root.sjFirst.WEDDING_MS)),
      node('span', 'photos', 'Photos afterwards'));
    teaser.append(heading, dates, after);
    return Array.from(stops.values());
  }

  function mount(container, options) {
    mounted.get(container)?.();
    const first = document.getElementById('first');
    const locks = root.sjFirst.LOCKS;
    const plan = root.sjCalendar;
    const at = key => plan ? plan.dates[key] : locks.find(item => item.key === key)?.opensMs ?? null;
    const now = () => options.now();
    const ready = () => options.resident && at('room') !== null && now() >= at('room') &&
      typeof options.openRoom === 'function' && options.roomReady?.() === true;
    const rows = plan ? plan.rows(options.resident) : [
      ['estate', 'The estate', 'A first look at the villas, the courtyard and the view from the pool'],
      options.resident
        ? ['room', 'Your room', 'We’ll show you where you’re staying once your room is confirmed']
        : ['room', 'Getting there', 'Please arrange your journey to La Conca. We’ll confirm the meeting point before you travel'],
      ['film', 'Weekend trailer', 'A sneak peek at our four days in Tuscany. Popcorn optional'],
      ['menu', 'Menu & tables', 'What’s for dinner and who you’ll be sitting next to'],
      ['photos', 'The photos', 'We’ll share the album here when the photographs are ready']
    ].sort(([a], [b]) => (at(a) ?? Infinity) - (at(b) ?? Infinity));
    const teaser = node('button', 'teaser');
    teaser.setAttribute('aria-haspopup', 'dialog');
    teaser.setAttribute('aria-expanded', 'false');
    const answered = options.answered === true;
    const stamps = answered && !plan ? schedule(teaser, rows, at) : null;
    const feature = plan && answered ? node('button', 'feature') : null;
    const opened = () => options.opened?.() || '';
    function launch(key, trigger) {
      const time = now(), room = ready();
      if (!answered || !plan.action(key, time, options.resident, room)) { refresh(); return false; }
      dismiss(true);
      if (key === plan.waiting(time, options.resident, room, opened())) options.onOpened?.(key);
      options.openPlan(key, trigger);
      if (!opening) refresh();
      return true;
    }
    if (feature) {
      teaser.classList.add('srj-schedule');
      feature.hidden = true;
      feature.addEventListener('click', () => launch(feature.dataset.key, feature));
      container.append(feature);
    }
    let eyebrow, caption, more, sealed, opening, coming;
    if (!stamps) {
      const info = node('span', 'info');
      more = node('span', 'more', 'See all reveals');
      eyebrow = node('span', 'kicker');
      caption = node('span', 'caption');
      if (feature) {
        sealed = letter();
        const [flap, seal, left] = sealed.parts;
        teaser.classList.add('srj-letter');
        info.append(caption, eyebrow);
        teaser.append(flap, more, seal, info, left);
      } else {
        info.append(eyebrow, caption);
        teaser.append(envelope(), info, more);
      }
    }
    container.append(teaser);
    // Under the letter: what is inside it, then that it is not the last one.
    const about = node('span', 'about'), soon = node('span', 'soon');
    if (sealed) {
      container.append(coming = node('p', 'coming'));
      coming.append(about, soon);
    }

    let modal, list, close, intro, timer, beat, requested, opener;
    // The letter's own clock: once a minute, then every second on the last day.
    function count(key, waits) {
      clearTimeout(beat);
      const due = key && !waits ? at(key) : null, time = now();
      const left = waits ? sealed.ready() : sealed.count(due, time);
      teaser.setAttribute('aria-label', [caption.textContent, eyebrow.textContent, left, more.textContent].filter(Boolean).join('. '));
      if (due > time) beat = setTimeout(count, due - time > 86400000 ? (due - time) % 60000 + 20 : (due - time) % 1000 + 20, key);
    }
    function refresh() {
      clearTimeout(timer);
      const time = now();
      const next = rows.find(([key]) => at(key) !== null && at(key) > time);
      const roomAvailable = (answered || modal) && ready();
      const waits = feature && plan.waiting(time, options.resident, roomAvailable, opened());
      if (feature) {
        // A letter still sealed has no button yet, so the last one opened keeps its place.
        const current = plan.feature(time, options.resident, roomAvailable);
        const key = current && current === waits ? opened() : current;
        feature.dataset.key = key || '';
        feature.textContent = key ? plan.action(key, time, options.resident, roomAvailable) : '';
        feature.hidden = !feature.textContent;
      }
      if (coming && !opening) {
        const key = waits || next?.[0];
        coming.hidden = !key;
        about.textContent = !key ? '' : key === 'closing' ? 'Your last chance to pick a song' : 'Inside: ' + plan.about(key, options.resident);
        soon.textContent = key ? plan.soon(waits ? time : at(key)) : '';
        coming.toggleAttribute('data-more', !!soon.textContent);
      }
      options.onRefresh?.(time, feature);
      if (opening) {
        // The envelope is being opened. It moves on once the page is out.
      } else if (waits) {
        teaser.dataset.ready = waits;
        eyebrow.textContent = '';
        caption.textContent = rows.find(([key]) => key === waits)[1];
        more.textContent = plan.action(waits, time, options.resident, roomAvailable);
        sealed.sealed(waits);
        count(waits, true);
      } else if (feature) {
        const key = next?.[0];
        delete teaser.dataset.ready;
        more.textContent = 'See all reveals';
        const when = key === 'closing' ? 'By 1 May' : key === 'today' ? 'From 28 May' :
          next ? 'Next ' + shortDate.format(at(key)) : plan.today(time) ? 'This weekend' : 'After the weekend';
        eyebrow.textContent = when;
        caption.textContent = next ? next[1] : plan.today(time) ? 'Travel pass & more' : 'Photos to follow';
        sealed.sealed(key || (plan.today(time) ? 'pass' : 'photos'));
        count(key);
      } else if (stamps) {
        stamps.forEach(({ stamp, key }) => {
          const due = at(key);
          const live = key === 'room' && roomAvailable;
          stamp.textContent = live ? 'Ready' : due !== null && due > time ? shortDate.format(due) : 'To follow';
          stamp.classList.toggle('srj-ready', live);
        });
      } else {
        eyebrow.textContent = next ? 'Next planned reveal' : 'Our weekend in Tuscany';
        caption.textContent = next ? next[1] + ', ' + (plan ? plan.label(next[0]) : dateFormat.format(at(next[0]))) : 'Photos, date to follow';
      }
      const boundary = plan ? plan.nextChange(time) : next ? at(next[0]) : null;
      if (boundary > time) timer = setTimeout(refresh, Math.min(boundary - time + 15, 2147483647));
      if (!modal) return;
      intro.hidden = !next;
      const active = document.activeElement;
      const hadFocus = list.contains(active);
      const focused = hadFocus && active.closest('[data-reveal]')?.dataset.reveal;
      const position = list.scrollTop;
      const expanded = new Set(Array.from(list.querySelectorAll('details[open]'), item => item.closest('li').dataset.reveal));
      list.replaceChildren();
      rows.forEach(([key, title, description], i) => {
        const due = at(key);
        const live = key === 'room' && roomAvailable;
        const row = node('li', 'row');
        row.dataset.reveal = key;
        if (requested === key) row.setAttribute('data-requested', '');
        const stamp = node('span', 'stamp');
        stamp.setAttribute('aria-hidden', 'true');
        stamp.append(key === 'film' ? ticket() : envelope(), node('span', 'number', String(i + 1).padStart(2, '0')));
        const body = node('div', 'body');
        const when = live ? 'Ready' : plan ? plan.status(key, time) : due === null ? 'Date to follow' :
          due > time ? 'Planned for ' + dateFormat.format(due) :
          key === 'film' ? 'Premiere to follow' : 'Details to follow';
        body.append(node('p', 'kicker', when), node('h3', 'title', title));
        if (live) {
          const open = node('button', 'room', 'View your room');
          open.addEventListener('click', () => {
            if (!ready()) { refresh(); return; }
            dismiss(true);
            options.openRoom();
          });
          body.append(open);
        } else {
          body.append(node('p', 'copy', description));
          const label = plan && answered && plan.action(key, time, options.resident, roomAvailable);
          if (label) {
            const open = node('button', 'open', label);
            open.addEventListener('click', () => launch(key, teaser));
            body.append(open);
          }
        }
        row.append(stamp, body);
        list.append(row);
      });
      if (plan?.arrange) {
        plan.arrange(list, { time, resident: options.resident, next: next?.[0], expanded, answered });
        list.scrollTop = position;
      }
      if (hadFocus) {
        const target = focused && list.querySelector('[data-reveal="' + focused + '"] :is(summary,button)');
        (target || (active === list ? list : close)).focus({ preventScroll: true });
      }
    }

    function dismiss(restore) {
      if (!modal) return;
      const panel = modal;
      modal = null;
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('focusin', retain, true);
      if (panel.open && typeof panel.close === 'function') panel.close();
      panel.remove();
      teaser.setAttribute('aria-expanded', 'false');
      if (restore) (opener?.isConnected ? opener : teaser).focus({ preventScroll: true });
      opener = requested = null;
    }
    function retain(e) {
      if (modal && !modal.contains(e.target)) close.focus({ preventScroll: true });
    }
    function keydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); dismiss(true);
      } else if (e.key === 'Tab') {
        const buttons = Array.from(modal.querySelectorAll('button, summary, [tabindex="0"]'));
        const i = buttons.indexOf(document.activeElement);
        e.preventDefault(); e.stopPropagation();
        buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
    }
    function show(key, origin) {
      if (modal || first.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])')) return;
      requested = rows.some(([id]) => id === key) ? key : null;
      opener = origin || teaser;
      modal = node('dialog', 'dialog');
      if (plan?.arrange) modal.classList.add('srj-illustrated');
      if (container.closest('[data-still]')) modal.setAttribute('data-still', '');
      modal.setAttribute('aria-labelledby', 'srj-titles');
      modal.setAttribute('aria-modal', 'true');
      const head = node('div', 'head');
      const title = node('h2', 'heading', 'What’s to come');
      title.id = 'srj-titles';
      close = node('button', 'close', 'Close');
      head.append(title, close);
      list = node('ol', 'list');
      list.tabIndex = 0;
      list.setAttribute('aria-label', 'Planned reveals');
      intro = node('p', 'intro', 'Each of these opens on its own date, with a new part of the weekend inside. More exciting reveals coming very soon');
      modal.append(head, intro, list);
      first.append(modal);
      teaser.setAttribute('aria-expanded', 'true');
      refresh();
      close.addEventListener('click', () => dismiss(true));
      modal.addEventListener('cancel', e => { e.preventDefault(); dismiss(true); });
      modal.addEventListener('click', e => {
        if (e.target !== modal) return;
        const box = modal.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dismiss(true);
      });
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.setAttribute('open', '');
      document.addEventListener('keydown', keydown, true);
      document.addEventListener('focusin', retain, true);
      const row = list.querySelector('[data-requested]');
      if (!row) return close.focus({ preventScroll: true });
      const details = row.querySelector('details');
      if (details) details.open = true;
      (row.querySelector('summary, button') || list).focus({ preventScroll: true });
      const view = list.getBoundingClientRect(), box = row.getBoundingClientRect();
      list.scrollTop += box.top - view.top - Math.max(0, (view.height - box.height) / 2);
    }
    // On its day the seal breaks, the page comes out and the envelope moves on to the next reveal.
    function breakSeal(key) {
      if (opening) return;
      if (!root.sjFirst.openLetter) { launch(key, teaser); return; }
      options.warm?.(key);
      opening = root.sjFirst.openLetter(teaser, {
        page: () => launch(key, teaser),
        moveOn() { opening = null; refresh(); }
      });
    }
    const reveal = () => teaser.dataset.ready ? breakSeal(teaser.dataset.ready) : show();
    function cleanup() {
      clearTimeout(timer);
      clearTimeout(beat);
      opening?.();
      dismiss(false);
      document.removeEventListener('visibilitychange', refresh);
      teaser.removeEventListener('click', reveal);
      feature?.remove();
      teaser.remove();
      coming?.remove();
      if (mounted.get(container) === cleanup) mounted.delete(container);
    }
    cleanup.refresh = refresh;
    cleanup.openAt = show;
    mounted.set(container, cleanup);
    teaser.addEventListener('click', reveal);
    document.addEventListener('visibilitychange', refresh);
    refresh();
    return cleanup;
  }
  root.sjReveals = { mount };
})(window);

;
// Give an open panel a single Back entry. All entries use the already-clean address.
// The card's own close action handles nested days, travel steps and unsaved changes.
(() => {
  const root=document.getElementById('first');
  if(!root || !window.history.pushState)return;
  const marker='sjGuestPanel';
  let unwinding=false;
  const button=()=>root.querySelector('dialog[open] :is(.faq-close,.sv-close,.srj-close,.visit-close,.gp-record-close)')
    || root.querySelector('.fc-travel .tc-tray .tc-back:enabled')
    || root.querySelector('.fc-card .fc-close')
    || root.querySelector('.gp-controls .gp-back')
    || root.querySelector('.gp-account[open] > .gp-manage');
  function back(){
    const action=button();
    action?.click();
    if(action?.matches('.gp-manage'))action.focus({preventScroll:true});
  }
  const marked=()=>history.state?.[marker]===true;
  function follow(){
    if(unwinding || document.getElementById('sj-cinema') || location.search || location.hash)return;
    if(button()){
      if(!marked()){
        try{history.pushState({...history.state,[marker]:true},'',location.pathname);}
        catch{/* The on-screen Back control is still available. */}
      }
    }else if(marked()){
      unwinding=true;
      history.back();
    }
  }
  addEventListener('popstate',()=>{
    if(unwinding)unwinding=false;
    else if(!marked())back();
    follow();
  });
  // The account disclosure is nested in the home screen and toggles without a new child.
  root.addEventListener('toggle',event=>{
    if(event.target.matches('.gp-account'))follow();
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||document.getElementById('sj-cinema'))return;
    if(button()?.matches('.gp-manage')){
      event.preventDefault();
      back();
    }
  },true);
  // Screens, dialogs and cards are direct children of the guest host.
  const observer=new MutationObserver(follow);
  observer.observe(root,{childList:true});
  follow();
})();
