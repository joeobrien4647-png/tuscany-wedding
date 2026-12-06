// The floor plan: one apartment drawn as the site's own plan. Tap a room and a sheet rises with what is in it and,
// when a photo is given, La Conca's photo of it. mount(host, { villa, unit, mine, photos }) draws it; every word is
// set with textContent. Photos are passed in, never held here: copying La Conca's photos into the site waits on
// their OK, so until then a room with a photo shows a link to La Conca's own plan.
(function (root) {
  'use strict';
  const data = root.sjFirst && root.sjFirst.plansData ? root.sjFirst.plansData
    : typeof require === 'function' ? require('./plans-data.js') : { PLANS: {} };

  // Plain placeholders until Joe writes his own.
  const WORDS = {
    hint: 'Tap a room',
    close: 'Close',
    mine: 'Your room',
    credit: 'Photo: La Conca',
    photoLink: 'See this room on La Conca\'s plan',
    sleeps: n => 'Sleeps ' + n,
    joined: 'The single beds can be pushed together'
  };

  // ---------- what the plan says (no page needed) ----------
  const COUNT = ['', 'a', 'two', 'three', 'four', 'five', 'six'];
  const SLEEPS = { double: 2, single: 1 };
  const unitOf = (villa, unit) => (data.PLANS[villa] && data.PLANS[villa].units[unit]) || null;
  const roomById = (unit, id) => (unit ? unit.rooms.find(r => r.id === id) : null) || null;
  const roomSleeps = room => (room.beds || []).reduce((n, [type, count]) => n + (SLEEPS[type] || 0) * count, 0);
  const unitSleeps = unit => unit.rooms.reduce((n, r) => n + roomSleeps(r), 0);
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
  // A door's leaf and its swing: a line from the hinge to the open leaf, then a quarter turn back to the doorway.
  function doorPath({ hinge, open, end }) {
    const r = Math.hypot(end[0] - hinge[0], end[1] - hinge[1]);
    const cross = (open[0] - hinge[0]) * (end[1] - hinge[1]) - (open[1] - hinge[1]) * (end[0] - hinge[0]);
    return 'M' + hinge.join(' ') + 'L' + open.join(' ') + 'A' + r + ' ' + r + ' 0 0 ' + (cross > 0 ? 1 : 0) + ' ' + end.join(' ');
  }
  const points = shape => shape.map(p => p.join(',')).join(' ');
  const photoFor = (photos, villa, unit, id) => (photos && photos[villa + '/' + unit + '/' + id]) || null;

  // ---------- drawing ----------
  const NS = 'http://www.w3.org/2000/svg';
  function svg(doc, name, attrs, parent) {
    const node = doc.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(k => node.setAttribute(k, attrs[k]));
    if (parent) parent.appendChild(node);
    return node;
  }
  const rect = (doc, g, x, y, w, h, extra) => svg(doc, 'rect', Object.assign({ x, y, width: w, height: h }, extra), g);
  const DRAW = {
    box(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h); },
    table(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 2 }); },
    bed(doc, g, x, y, w, h, head, double) {
      rect(doc, g, x, y, w, h, { rx: 2 });
      const px = head === 'right' ? x + w - 24 : x + 4;
      const pillows = double ? [[y + 4, h / 2 - 6], [y + h / 2 + 2, h / 2 - 6]] : [[y + 5, h - 10]];
      pillows.forEach(([py, ph]) => rect(doc, g, px, py, 20, ph, { rx: 3 }));
      const fold = head === 'right' ? x + w - 34 : x + 34;
      svg(doc, 'path', { d: 'M' + fold + ' ' + y + 'V' + (y + h) }, g);
    },
    basin(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 6 }); svg(doc, 'circle', { cx: x + w / 2, cy: y + h / 2, r: 2 }, g); },
    wc(doc, g, x, y, w, h) { svg(doc, 'ellipse', { cx: x + w / 2, cy: y + h / 2 - 2, rx: w / 2, ry: h / 2 - 2 }, g); rect(doc, g, x + 2, y + h - 5, w - 4, 5); },
    bidet(doc, g, x, y, w, h) { svg(doc, 'ellipse', { cx: x + w / 2, cy: y + h / 2 - 1, rx: w / 2 - 1, ry: h / 2 - 1 }, g); svg(doc, 'circle', { cx: x + w / 2, cy: y + h / 2, r: 1.5 }, g); },
    shower(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 2 }); svg(doc, 'path', { d: 'M' + x + ' ' + y + 'L' + (x + w) + ' ' + (y + h) + 'M' + (x + w) + ' ' + y + 'L' + x + ' ' + (y + h) }, g); },
    stove(doc, g, x, y, w, h) { rect(doc, g, x, y, w, h, { rx: 3, class: 'pl-solid' }); },
    counter(doc, g, x, y, w, h) {
      rect(doc, g, x, y, w, h);
      rect(doc, g, x + 30, y + 3, 22, h - 6, { rx: 2 });
      [[x + w - 22, y + 6], [x + w - 10, y + 6], [x + w - 22, y + 14], [x + w - 10, y + 14]].forEach(([cx, cy]) => svg(doc, 'circle', { cx, cy, r: 3 }, g));
    }
  };

  function drawPlan(doc, unit, { mine, onPick }) {
    const [w, h] = unit.size, pad = 10;
    const plan = svg(doc, 'svg', { class: 'pl-svg', viewBox: [-pad, -pad, w + pad * 2, h + pad * 2].join(' '), role: 'group', 'aria-label': unit.title });
    const rooms = {};
    unit.rooms.forEach(room => {
      const g = svg(doc, 'g', { class: 'pl-room' + (room.id === mine ? ' is-mine' : ''), role: 'button', tabindex: '0', 'aria-pressed': 'false' }, plan);
      g.setAttribute('aria-label', room.name + (room.id === mine ? ', ' + WORDS.mine : ''));
      svg(doc, 'polygon', { class: 'pl-floor', points: points(room.shape) }, g);
      const items = svg(doc, 'g', { class: 'pl-items' }, g);
      (room.items || []).forEach(([kind, ...at]) => DRAW[kind](doc, items, ...at));
      const label = svg(doc, 'text', { class: 'pl-tag', x: room.label[0], y: room.label[1], 'text-anchor': 'middle' }, g);
      label.textContent = room.tag;
      if (room.photo) svg(doc, 'circle', { class: 'pl-dot', cx: room.label[0], cy: room.label[1] + 10, r: 3 }, g);
      if (room.id === mine) {
        const key = svg(doc, 'text', { class: 'pl-mine', x: room.label[0], y: room.label[1] - 16, 'text-anchor': 'middle' }, g);
        key.textContent = WORDS.mine;
      }
      g.addEventListener('click', () => onPick(room.id));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(room.id); } });
      rooms[room.id] = g;
    });
    const fixed = svg(doc, 'g', { class: 'pl-fixed', 'aria-hidden': 'true' }, plan);
    unit.walls.forEach(([x1, y1, x2, y2]) => svg(doc, 'line', { class: 'pl-wall', x1, y1, x2, y2 }, fixed));
    svg(doc, 'path', { class: 'pl-shell', 'fill-rule': 'evenodd', d: 'M' + points(unit.shell.outer) + 'ZM' + points(unit.shell.inner) + 'Z' }, fixed);
    unit.gaps.forEach(([x, y, gw, gh, kind]) => {
      rect(doc, fixed, x, y, gw, gh, { class: 'pl-gap' });
      if (kind !== 'window') return;
      const along = gw > gh;
      [0.25, 0.75].forEach(t => svg(doc, 'line', along
        ? { class: 'pl-pane', x1: x, y1: y + gh * t, x2: x + gw, y2: y + gh * t }
        : { class: 'pl-pane', x1: x + gw * t, y1: y, x2: x + gw * t, y2: y + gh }, fixed));
    });
    unit.doors.forEach(d => svg(doc, 'path', { class: 'pl-door', d: doorPath(d) }, fixed));
    return { plan, rooms };
  }

  // ---------- the screen ----------
  function mount(host, { villa, unit: unitKey, mine, photos }) {
    const doc = host.ownerDocument, place = data.PLANS[villa], unit = unitOf(villa, unitKey);
    if (!unit) return null;
    const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    host.textContent = '';
    const wrap = el('div', 'pl');
    const head = el('header', 'pl-head');
    head.appendChild(el('p', 'pl-k', place.name));
    head.appendChild(el('h1', 'pl-t', unit.title));
    head.appendChild(el('p', 'pl-sub', WORDS.sleeps(unitSleeps(unit))));
    const paper = el('div', 'pl-paper');
    const hint = el('p', 'pl-hint', WORDS.hint);
    const sheet = el('section', 'pl-sheet');
    sheet.setAttribute('aria-live', 'polite');
    const inner = el('div', 'pl-sheet-in');
    sheet.appendChild(inner);

    let picked = null;
    const drawn = drawPlan(doc, unit, { mine, onPick: id => pick(picked === id ? null : id) });
    paper.appendChild(drawn.plan);

    function fillSheet(room) {
      inner.textContent = '';
      const top = el('div', 'pl-sheet-head');
      const names = el('div');
      if (room.id === mine) names.appendChild(el('p', 'pl-k pl-k-mine', WORDS.mine));
      names.appendChild(el('h2', 'pl-room-t', room.name));
      top.appendChild(names);
      const x = el('button', 'pl-x', '×');
      x.type = 'button';
      x.setAttribute('aria-label', WORDS.close);
      x.addEventListener('click', () => pick(null));
      top.appendChild(x);
      inner.appendChild(top);
      inner.appendChild(el('p', 'pl-has', roomLine(room)));
      if (room.beds && room.beds.some(([type, n]) => type === 'single' && n > 1)) inner.appendChild(el('p', 'pl-note', WORDS.joined));
      if (!room.photo) return;
      const src = photoFor(photos, villa, unitKey, room.id);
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
      picked = id;
      const room = roomById(unit, id);
      Object.keys(drawn.rooms).forEach(key => {
        drawn.rooms[key].classList.toggle('is-picked', key === id);
        drawn.rooms[key].setAttribute('aria-pressed', key === id ? 'true' : 'false');
      });
      wrap.classList.toggle('has-pick', !!room);
      if (room) fillSheet(room);
    }

    wrap.appendChild(head);
    wrap.appendChild(paper);
    wrap.appendChild(hint);
    wrap.appendChild(sheet);
    host.appendChild(wrap);
    if (mine && roomById(unit, mine)) pick(mine);
    return { pick, picked: () => picked };
  }

  const api = { WORDS, unitOf, roomById, roomSleeps, unitSleeps, bedLine, roomLine, bounds, doorPath, photoFor, mount };
  root.sjFirst = Object.assign(root.sjFirst || {}, { plans: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
