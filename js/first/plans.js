// The floor plans: pick a villa and an apartment, then tap a room and a sheet rises with what is in it and, when a
// photo is given, La Conca's photo of it. mount(host, { villa, unit, mine, photos, onClose, direct }) draws it; every word
// is set with textContent. Photos are passed in (js/first/plans-photos.js lists La Conca's, used with their OK); a
// room marked as having a photo with none passed in shows a link to La Conca's own plan instead.
(function (root) {
  'use strict';
  const data = root.sjFirst && root.sjFirst.plansData ? root.sjFirst.plansData
    : typeof require === 'function' ? require('./plans-data.js') : { PLANS: {} };

  // Plain placeholders until Joe writes his own.
  const WORDS = {
    kicker: 'La Conca',
    title: 'The rooms',
    hint: 'Tap a room',
    close: 'Close',
    back: 'All apartments',
    prev: 'Previous room',
    next: 'Next room',
    mine: 'Your room',
    credit: 'Photo: La Conca',
    photoLink: 'See this room on La Conca\'s plan',
    sleeps: n => 'Sleeps ' + n,
    joined: 'The single beds can be pushed together'
  };

  // ---------- what the plans say (no page needed) ----------
  const COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six'];
  const SLEEPS = { double: 2, single: 1 };
  const unitOf = (villa, unit) => (data.PLANS[villa] && data.PLANS[villa].units[unit]) || null;
  const roomsOf = unit => (unit ? unit.floors.flatMap((floor, at) => floor.rooms.map(room => ({ room, floor: at }))) : []);
  const roomById = (unit, id) => { const hit = roomsOf(unit).find(r => r.room.id === id); return hit ? hit.room : null; };
  const floorOf = (unit, id) => { const hit = roomsOf(unit).find(r => r.room.id === id); return hit ? hit.floor : -1; };
  const roomSleeps = room => (room.beds || []).reduce((n, [type, count]) => n + (SLEEPS[type] || 0) * count, 0);
  const unitSleeps = unit => roomsOf(unit).reduce((n, r) => n + roomSleeps(r.room), 0);
  const villaSleeps = villa => Object.values((data.PLANS[villa] || { units: {} }).units).reduce((n, unit) => n + unitSleeps(unit), 0);
  function bedLine(beds) {
    const parts = (beds || []).map(([type, n]) => COUNT[n] + ' ' + type + (n === 1 ? ' bed' : ' beds'));
    const line = parts.join(' and ');
    return line ? line[0].toUpperCase() + line.slice(1) : '';
  }
  const roomLine = room => room.has || bedLine(room.beds);
  function bounds(shape) {
    const xs = shape.map(p => p[0]), ys = shape.map(p => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  // The room after (step 1) or before (step -1) this one, going round every floor of the apartment.
  function stepRoom(unit, id, step) {
    const all = roomsOf(unit), at = all.findIndex(r => r.room.id === id);
    if (!all.length) return null;
    if (at < 0) return all[step < 0 ? all.length - 1 : 0].room.id;
    return all[(at + step + all.length) % all.length].room.id;
  }
  // A door's leaf and its swing: a line from the hinge to the open leaf, then a quarter turn back to the doorway.
  function doorPath({ hinge, open, end }) {
    const r = Math.hypot(end[0] - hinge[0], end[1] - hinge[1]);
    const cross = (open[0] - hinge[0]) * (end[1] - hinge[1]) - (open[1] - hinge[1]) * (end[0] - hinge[0]);
    return 'M' + hinge.join(' ') + 'L' + open.join(' ') + 'A' + r + ' ' + r + ' 0 0 ' + (cross > 0 ? 1 : 0) + ' ' + end.join(' ');
  }
  const points = shape => shape.map(p => p.join(',')).join(' ');
  const photoFor = (photos, villa, unit, id) => (photos && photos[villa + '/' + unit + '/' + id]) || null;
  // mine: one { villa, unit, room } or a list of them (a household with more than one room).
  const mineList = mine => (Array.isArray(mine) ? mine : mine ? [mine] : []);
  const isMine = (mine, villa, unit, id) => mineList(mine).some(m => m.villa === villa && m.unit === unit && (id == null || m.room === id));
  const mineIn = (mine, villa, unit) => mineList(mine).filter(m => m.villa === villa && m.unit === unit).map(m => m.room);

  // ---------- drawing ----------
  const NS = 'http://www.w3.org/2000/svg';
  function svg(doc, name, attrs, parent) {
    const node = doc.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(k => node.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(node);
    return node;
  }
  const rect = (doc, g, x, y, w, h, extra) => svg(doc, 'rect', Object.assign({ x, y, width: w, height: h }, extra), g);
  const oval = (doc, g, x, y, w, h) => svg(doc, 'ellipse', { cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2 }, g);
  const DRAW = {
    box(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h); },
    counter(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h); },
    table(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 2 }); },
    // head: which end the pillows are at (left, right, top or bottom).
    bed(doc, g, x, y, w, h, head, double) {
      rect(doc, g, x, y, w, h, { rx: 2 });
      const flat = head === 'left' || head === 'right', near = head === 'left' || head === 'top';
      const len = flat ? w : h, across = flat ? h : w;
      const at = near ? 4 : len - 24, fold = near ? 34 : len - 34;
      const slots = double ? [[4, across / 2 - 6], [across / 2 + 2, across / 2 - 6]] : [[5, across - 10]];
      slots.forEach(([a, size]) => (flat ? rect(doc, g, x + at, y + a, 20, size, { rx: 3 }) : rect(doc, g, x + a, y + at, size, 20, { rx: 3 })));
      svg(doc, 'path', { d: flat ? 'M' + (x + fold) + ' ' + y + 'V' + (y + h) : 'M' + x + ' ' + (y + fold) + 'H' + (x + w) }, g);
    },
    basin(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 5 }); svg(doc, 'circle', { cx: x + w / 2, cy: y + h / 2, r: 2 }, g); },
    sink(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 3 }); svg(doc, 'circle', { cx: x + w / 2, cy: y + h / 2, r: 2 }, g); },
    // side: where the cistern is (b, t, l or r).
    wc(doc, g, x, y, w, h, side) {
      const t = 5;
      if (side === 't') { rect(doc, g, x + 2, y, w - 4, t); oval(doc, g, x, y + t, w, h - t); }
      else if (side === 'l') { rect(doc, g, x, y + 2, t, h - 4); oval(doc, g, x + t, y, w - t, h); }
      else if (side === 'r') { rect(doc, g, x + w - t, y + 2, t, h - 4); oval(doc, g, x, y, w - t, h); }
      else { rect(doc, g, x + 2, y + h - t, w - 4, t); oval(doc, g, x, y, w, h - t); }
    },
    bidet(doc, g, x, y, w, h) { oval(doc, g, x + 1, y + 1, w - 2, h - 2); svg(doc, 'circle', { cx: x + w / 2, cy: y + h / 2, r: 1.5 }, g); },
    shower(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 2 }); svg(doc, 'path', { d: 'M' + x + ' ' + y + 'L' + (x + w) + ' ' + (y + h) + 'M' + (x + w) + ' ' + y + 'L' + x + ' ' + (y + h) }, g); },
    bath(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 3 }); rect(doc, g, x + 4, y + 4, w - 8, h - 8, { rx: Math.min(w, h) / 2 - 4 }); },
    stove(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 3, class: 'pl-solid' }); },
    hob(doc, g, x, y, w, h) {
      rect(doc, g, x, y, w, h);
      [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].forEach(([a, b]) => svg(doc, 'circle', { cx: x + w * a, cy: y + h * b, r: Math.min(w, h) / 7 }, g));
    },
    fridge(doc, g, x, y, w, h) {
      rect(doc, g, x, y, w, h);
      const cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) / 4;
      svg(doc, 'path', { d: 'M' + (cx - r) + ' ' + cy + 'H' + (cx + r) + 'M' + cx + ' ' + (cy - r) + 'V' + (cy + r) + 'M' + (cx - r * 0.7) + ' ' + (cy - r * 0.7) + 'L' + (cx + r * 0.7) + ' ' + (cy + r * 0.7) + 'M' + (cx + r * 0.7) + ' ' + (cy - r * 0.7) + 'L' + (cx - r * 0.7) + ' ' + (cy + r * 0.7) }, g);
    },
    sofa(doc, g, x, y, w, h) {
      rect(doc, g, x, y, w, h, { rx: 5 });
      svg(doc, 'path', { d: w > h ? 'M' + (x + 4) + ' ' + (y + h * 0.35) + 'H' + (x + w - 4) : 'M' + (x + w * 0.35) + ' ' + (y + 4) + 'V' + (y + h - 4) }, g);
    },
    // way: x when the steps run left to right, y when they run up and down the page.
    stairs(doc, g, x, y, w, h, way) {
      rect(doc, g, x, y, w, h);
      const n = Math.max(3, Math.round((way === 'x' ? w : h) / 9));
      let d = '';
      for (let i = 1; i < n; i++) d += way === 'x' ? 'M' + (x + (w * i) / n) + ' ' + y + 'V' + (y + h) : 'M' + x + ' ' + (y + (h * i) / n) + 'H' + (x + w);
      svg(doc, 'path', { d }, g);
    },
    rail(doc, g, x, y, w) {
      let d = 'M' + x + ' ' + y + 'H' + (x + w);
      for (let i = 1; i < 6; i++) d += 'M' + (x + (w * i) / 6) + ' ' + (y - 4) + 'V' + (y + 4);
      svg(doc, 'path', { d }, g);
    },
    foosball(doc, g, x, y, w, h) {
      rect(doc, g, x, y, w, h, { rx: 2 });
      let d = '';
      for (let i = 1; i < 6; i++) d += 'M' + (x + (w * i) / 6) + ' ' + (y - 4) + 'V' + (y + h + 4);
      svg(doc, 'path', { d }, g);
    }
  };
  const drawItems = (doc, g, items) => (items || []).forEach(([kind, ...at]) => DRAW[kind](doc, g, ...at));

  // One floor as a drawing. Small (the picker's thumbnail) draws the same plan with nothing to tap or read.
  function drawFloor(doc, floor, { label, mineId, mineIds, onPick, small }) {
    const [w, h] = floor.size, pad = 10;
    const plan = svg(doc, 'svg', { class: 'pl-svg', viewBox: [-pad, -pad, w + pad * 2, h + pad * 2].join(' ') });
    if (small) plan.setAttribute('aria-hidden', 'true');
    else { plan.setAttribute('role', 'group'); plan.setAttribute('aria-label', label); }
    const rooms = {};
    floor.rooms.forEach(room => {
      const mine = room.id === mineId || (mineIds || []).indexOf(room.id) >= 0;
      const g = svg(doc, 'g', { class: 'pl-room' + (mine ? ' is-mine' : '') }, plan);
      svg(doc, 'polygon', { class: 'pl-floor', points: points(room.shape) }, g);
      drawItems(doc, svg(doc, 'g', { class: 'pl-items' }, g), room.items);
      if (small) return;
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-pressed', 'false');
      g.setAttribute('aria-label', room.name + (mine ? ', ' + WORDS.mine : ''));
      const tag = svg(doc, 'text', { class: 'pl-tag', x: room.label[0], y: room.label[1], 'text-anchor': 'middle' }, g);
      tag.textContent = room.tag;
      if (room.photo) svg(doc, 'circle', { class: 'pl-dot', cx: room.label[0], cy: room.label[1] + 10, r: 3 }, g);
      if (mine) svg(doc, 'text', { class: 'pl-mine', x: room.label[0], y: room.label[1] - 16, 'text-anchor': 'middle' }, g).textContent = WORDS.mine;
      g.addEventListener('click', () => onPick(room.id));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(room.id); } });
      rooms[room.id] = g;
    });
    const fixed = svg(doc, 'g', { class: 'pl-fixed', 'aria-hidden': 'true' }, plan);
    drawItems(doc, svg(doc, 'g', { class: 'pl-items' }, fixed), floor.extras);
    (floor.walls || []).forEach(([x1, y1, x2, y2]) => svg(doc, 'line', { class: 'pl-wall', x1, y1, x2, y2 }, fixed));
    (floor.solids || []).forEach(([x, y, sw, sh]) => rect(doc, fixed, x, y, sw, sh, { class: 'pl-shell' }));
    svg(doc, 'path', { class: 'pl-shell', 'fill-rule': 'evenodd', d: 'M' + points(floor.shell.outer) + 'ZM' + points(floor.shell.inner) + 'Z' }, fixed);
    (floor.gaps || []).forEach(([x, y, gw, gh, kind]) => {
      rect(doc, fixed, x, y, gw, gh, { class: 'pl-gap' });
      if (kind !== 'window') return;
      const along = gw > gh;
      [0.25, 0.75].forEach(t => svg(doc, 'line', along
        ? { class: 'pl-pane', x1: x, y1: y + gh * t, x2: x + gw, y2: y + gh * t }
        : { class: 'pl-pane', x1: x + gw * t, y1: y, x2: x + gw * t, y2: y + gh }, fixed));
    });
    (floor.doors || []).forEach(d => svg(doc, 'path', { class: 'pl-door', d: doorPath(d) }, fixed));
    return { plan, rooms };
  }

  // ---------- the screens ----------
  // mine is { villa, unit, room }, a list of them, or nothing. onClose, when given, adds a close control to the picker.
  // direct (with onClose): the plan was opened at one apartment, so its back control closes the plan.
  function mount(host, { villa, unit, mine, photos, onClose, direct }) {
    const doc = host.ownerDocument;
    const villas = Object.keys(data.PLANS);
    const firstMine = mineList(mine)[0];
    const state = { villa: data.PLANS[villa] ? villa : (firstMine && data.PLANS[firstMine.villa] ? firstMine.villa : villas[0]), unit: null, floor: 0, picked: null };
    const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const button = (cls, text, label, fn) => {
      const b = el('button', cls, text);
      b.type = 'button';
      if (label) b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      return b;
    };
    host.textContent = '';
    const wrap = el('div', 'pl');
    wrap.id = 'pl';
    host.appendChild(wrap);

    function showList(focusUnit) {
      state.unit = null; state.picked = null;
      wrap.className = 'pl pl-list';
      wrap.textContent = '';
      const place = data.PLANS[state.villa];
      const head = el('header', 'pl-head');
      const names = el('div', 'pl-names');
      names.appendChild(el('p', 'pl-k', WORDS.kicker));
      names.appendChild(el('h1', 'pl-t', WORDS.title));
      head.appendChild(names);
      if (onClose) head.appendChild(button('pl-x', '×', WORDS.close, onClose));
      wrap.appendChild(head);

      const tabs = el('div', 'pl-tabs');
      tabs.setAttribute('role', 'group');
      villas.forEach(key => {
        const tab = button('pl-tab', data.PLANS[key].name, null, () => { state.villa = key; showList(); });
        tab.setAttribute('aria-pressed', key === state.villa ? 'true' : 'false');
        tabs.appendChild(tab);
      });
      wrap.appendChild(tabs);

      const grid = el('div', 'pl-grid');
      let focus = null;
      (place.order || Object.keys(place.units)).forEach(key => {
        const u = place.units[key], sleeps = unitSleeps(u);
        const tile = button('pl-tile', null, null, () => showUnit(key));
        const thumb = el('span', 'pl-thumb');
        thumb.appendChild(drawFloor(doc, u.floors[0], { small: true }).plan);
        tile.appendChild(thumb);
        tile.appendChild(el('span', 'pl-tile-t', u.title));
        if (sleeps) tile.appendChild(el('span', 'pl-tile-s', WORDS.sleeps(sleeps)));
        if (isMine(mine, state.villa, key)) { tile.classList.add('is-mine'); tile.appendChild(el('span', 'pl-tile-m', WORDS.mine)); }
        grid.appendChild(tile);
        if (key === focusUnit) focus = tile;
      });
      wrap.appendChild(grid);
      if (focus) focus.focus();
    }

    function showUnit(key, roomId) {
      const place = data.PLANS[state.villa], u = unitOf(state.villa, key);
      if (!u) return showList();
      state.unit = key;
      state.floor = roomId && floorOf(u, roomId) >= 0 ? floorOf(u, roomId) : 0;
      drawUnit(roomId || null);
      const back = wrap.querySelector('.pl-back');
      if (back && !roomId) back.focus();

      function drawUnit(pickId) {
        wrap.className = 'pl pl-unit';
        wrap.textContent = '';
        const floor = u.floors[state.floor], sleeps = unitSleeps(u);
        const mineIds = mineIn(mine, state.villa, key);
        const head = el('header', 'pl-head');
        const leave = direct && onClose;
        head.appendChild(button('pl-back', '‹', leave ? WORDS.close : WORDS.back, () => (leave ? onClose() : showList(key))));
        const names = el('div', 'pl-names');
        names.appendChild(el('p', 'pl-k', place.name));
        names.appendChild(el('h1', 'pl-t', u.title));
        const sub = sleeps ? el('p', 'pl-sub', WORDS.sleeps(sleeps)) : null;
        head.appendChild(names);
        if (u.floors.length < 2) { if (sub) names.appendChild(sub); }
        else {
          const meta = el('div', 'pl-meta');
          meta.appendChild(sub || el('span'));
          const floors = el('div', 'pl-floors');
          floors.setAttribute('role', 'group');
          u.floors.forEach((f, at) => {
            const tab = button('pl-tab', f.name, null, () => { state.floor = at; drawUnit(null); });
            tab.setAttribute('aria-pressed', at === state.floor ? 'true' : 'false');
            floors.appendChild(tab);
          });
          meta.appendChild(floors);
          head.appendChild(meta);
        }
        wrap.appendChild(head);

        const paper = el('div', 'pl-paper');
        const drawn = drawFloor(doc, floor, { label: u.title + (floor.name ? ', ' + floor.name : ''), mineIds, onPick: id => pick(state.picked === id ? null : id) });
        paper.appendChild(drawn.plan);
        paper.appendChild(button('pl-step pl-prev', '‹', WORDS.prev, () => go(-1)));
        paper.appendChild(button('pl-step pl-next', '›', WORDS.next, () => go(1)));
        wrap.appendChild(paper);
        wrap.appendChild(el('p', 'pl-hint', WORDS.hint));
        const sheet = el('section', 'pl-sheet');
        sheet.setAttribute('aria-live', 'polite');
        const inner = el('div', 'pl-sheet-in');
        sheet.appendChild(inner);
        wrap.appendChild(sheet);
        state.picked = null;
        if (pickId) pick(pickId);

        function go(step) {
          const next = stepRoom(u, state.picked, step);
          if (floorOf(u, next) === state.floor) return pick(next);
          state.floor = floorOf(u, next);
          drawUnit(next);
          const stepper = wrap.querySelector(step > 0 ? '.pl-next' : '.pl-prev');
          if (stepper) stepper.focus();
        }
        function fillSheet(room) {
          inner.textContent = '';
          const top = el('div', 'pl-sheet-head');
          const title = el('div', 'pl-names');
          if (mineIds.indexOf(room.id) >= 0) title.appendChild(el('p', 'pl-k', WORDS.mine));
          title.appendChild(el('h2', 'pl-room-t', room.name));
          top.appendChild(title);
          top.appendChild(button('pl-x', '×', WORDS.close, () => pick(null)));
          inner.appendChild(top);
          inner.appendChild(el('p', 'pl-has', roomLine(room)));
          if (room.beds && room.beds.some(([type, n]) => type === 'single' && n > 1)) inner.appendChild(el('p', 'pl-note', WORDS.joined));
          if (!room.photo) return;
          const src = photoFor(photos, state.villa, key, room.id);
          if (src) {
            const fig = el('figure', 'pl-photo');
            const img = el('img');
            img.alt = room.name;
            img.decoding = 'async';
            img.src = src;
            fig.appendChild(img);
            fig.appendChild(el('figcaption', 'pl-credit', WORDS.credit));
            inner.appendChild(fig);
          } else {
            const link = el('a', 'pl-link', WORDS.photoLink);
            link.href = place.source;
            link.target = '_blank';
            link.rel = 'noopener';
            inner.appendChild(link);
          }
        }
        function pick(id) {
          const room = roomById(u, id);
          state.picked = room ? id : null;
          Object.keys(drawn.rooms).forEach(k => {
            drawn.rooms[k].classList.toggle('is-picked', k === state.picked);
            drawn.rooms[k].setAttribute('aria-pressed', k === state.picked ? 'true' : 'false');
          });
          wrap.classList.toggle('has-pick', !!room);
          if (room) fillSheet(room);
        }
      }
    }

    if (unit && unitOf(state.villa, unit)) showUnit(unit, mineIn(mine, state.villa, unit)[0] || null);
    else showList();
    return { showList, showUnit, state: () => Object.assign({}, state) };
  }

  const api = { WORDS, unitOf, roomsOf, roomById, floorOf, roomSleeps, unitSleeps, villaSleeps, bedLine, roomLine, bounds, stepRoom, doorPath, photoFor, isMine, mineIn, drawFloor, mount };
  root.sjFirst = Object.assign(root.sjFirst || {}, { plans: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
