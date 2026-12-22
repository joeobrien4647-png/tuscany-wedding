// The dock's cards: one full-screen card at a time over the home screen, in the look of the prototype's letters, with a
// close control. The frame is shared: it opens a card as a dialog, moves focus into it, makes the screen behind inert,
// closes on Escape or the close control and gives focus back to the control that opened it. Each card's content is its
// own entry in CARDS (Reply and Stay here; Travel, Weekend and Questions are added the same way). Every word and
// name is set with textContent. open(key, ctx, { root, from }) opens a built card, anything else does nothing; close().
(function (root) {
  'use strict';
  const CARD_KEYS = ['reply', 'stay', 'travel', 'weekend', 'songs', 'questions', 'envelope', 'myroom'];
  // An older saved choice of 'later' still reads as undecided everywhere; the card no longer offers it.
  const STAY_KEYS = ['villa', 'own'];

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.LOCKS ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};
  // food-core.js loads before this file on the page; under Node tests it is required when first needed.
  const foodRules = () => (root.sjFirst && root.sjFirst.food) || (typeof require === 'function' ? require('./food-core.js') : null);

  // ---------- Stay: what the card shows ----------
  const confirmLabel = (key, w) => w.stay.confirm[key];
  const PERKS = ['bed', 'meal', 'glass', 'pool'];   // the picture for each line of what the villa gives, in order

  // The two options, the pick (the saved choice, or villa) and whether the choice is fixed now.
  // The share line, the day it is due by and the quiet word live only inside the villa option.
  function stayView(household, nowMs, w) {
    const choice = household && household.stay && household.stay.choice;
    const picked = STAY_KEYS.indexOf(choice) >= 0 ? choice : 'villa';
    const locked = !core.canChangeStay(household, nowMs);
    const count = core.comingCount(household);
    const options = STAY_KEYS.map(key => {
      const s = w.stay[key], villa = key === 'villa';
      return {
        key, title: s.title, sub: s.sub, get: s.get.slice(), need: villa ? s.need.map(line => core.shareLine(line, count)) : s.need.slice(),
        tag: villa ? w.stay.recommended : null,
        share: villa ? core.shareLine(w.stay.share, count) : null,
        word: villa ? w.stay.word : null,
        miss: s.miss || null,   // what staying off site costs you, on the own-place option only
        perks: villa   // what the villa gives is shown off as tiles with a picture each, not a tick list
      };
    });
    return { options, picked, locked, note: locked ? w.stay.fixed : null, confirm: confirmLabel(picked, w) };
  }

  // Saves the choice. On success ctx.household becomes a new object (the home screen's stale-read guard compares by
  // identity); on failure it is left exactly as it was. Resolves true or false.
  function saveStayChoice(store, ctx, choice) {
    const token = (ctx.invite && ctx.invite.token) || '';
    return Promise.resolve(store.saveStay(token, choice)).then(function (ok) {
      if (!ok) return false;
      ctx.household = Object.assign({}, ctx.household, { stay: { choice, at: ctx.now() } });
      return true;
    }, () => false);
  }

  // ---------- Reply: what the card shows ----------
  // Who is coming by name, only when the invitation has more than one person; change only while replies are open.
  // The food line and its button come from foodCardLine.
  function replyView(invite, household, nowMs, w) {
    const reply = (household && household.reply) || null;
    const people = invite && Array.isArray(invite.people) ? invite.people : [];
    const coming = reply && people.length > 1 && Array.isArray(reply.coming) ? people.filter((n, i) => reply.coming[i] === true) : [];
    const open = core.repliesOpen(nowMs);
    return {
      kicker: w.ask.replied,
      title: reply && reply.answer === 'no' ? w.no.title : w.yes.title,
      comingLabel: w.replyCard.coming, coming,
      canChange: open,
      until: open ? core.fill(w.no.until, { date: core.ukDate(core.REPLIES_CLOSE_MS - 1) }) : null,
      closed: open ? null : w.replyCard.closed,
      food: foodRules().foodCardLine(household, people, nowMs, w)
    };
  }

  // ---------- Questions: what the card shows ----------
  const linesOf = a => [].concat(a).filter(l => typeof l === 'string' && l.trim());
  // Bringing someone is asked only by guests invited alone, and is always the last question. Every line goes through
  // shareLine, so the share reaches the cost answer from one place.
  function questionsView(invite, household, w) {
    const people = invite && Array.isArray(invite.people) ? invite.people : [];
    const keys = ['gifts', 'reach', 'food', 'cost', 'weather'].concat(people.length === 1 ? ['bring'] : []);
    const count = core.comingCount(household);
    return keys.map(key => ({ key, q: w.questions[key].q, lines: linesOf(w.questions[key].a).map(l => core.shareLine(l, count)) }));
  }

  // "Not you?": forget the invitation on this phone and load the page again, never with the token.
  function notYou(invite, loc) {
    if (invite && typeof invite.forget === 'function') invite.forget();
    const store = root.sjFirst && root.sjFirst.store;
    if (store && store.travelCopy) store.travelCopy.clear();
    const args = new URLSearchParams(loc.search || '');
    args.delete('w');
    const rest = args.toString();
    loc.replace(loc.pathname + (rest ? '?' + rest : ''));
  }

  // ---------- the frame ----------
  const svg = (inner, size) => '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const ICON = {
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    bed: svg('<path d="M3 19v-9M3 15h18M21 19v-5a3 3 0 0 0-3-3h-7v4"/><circle cx="7" cy="11.5" r="1.6"/>', 22),
    meal: svg('<path d="M6 3v6a2 2 0 0 0 4 0V3M8 3v18M16 21v-8c-2.2-1-2.6-6.5 0-10v10"/>', 22),
    glass: svg('<path d="M7 3h10l-.8 5.5a4.2 4.2 0 0 1-8.4 0zM12 13v8M8.5 21h7"/>', 22),
    pool: svg('<circle cx="12" cy="7" r="3"/><path d="M3 15.5c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0M3 20c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0"/>', 22),
    tick: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg>'
  };
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics */ } };
  const FOCUSABLE = 'button:not([disabled]), a[href], area[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, text, onClick) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function focus(e) { try { e.focus({ preventScroll: true }); } catch (err) { /* not focusable */ } }

  // Each built card: CARDS[key] = { build(card) }. card is what the frame hands a builder:
  //   card.body        the element to fill          card.heading(title, kicker)  sets the title (and an optional kicker)
  //   card.ctx, card.w, card.first                  card.el(tag, cls, text), card.button(cls, text, onClick)
  //   card.rise(e)     marks e to rise in, in order card.close(opts)  closes it ({ quiet: true }: no sound, no focus back)
  //   card.live()      false once the card is gone  card.saved()  closes it and repaints the home screen's dock
  //   card.host        the #first element          card.onClose(fn)  runs fn when the card closes
  //   card.beforeClose(fn)  runs fn when the guest presses the close control or Escape; return true to keep the card open
  //                    (a step back inside the card). Not asked when code closes the card.
  //   card.closeLabel(text)  names the close control while it steps back; with nothing, it is the frame's own name again
  //   card.data              what the opener passed as opts.data (the envelope card: which envelope)
  // The card's background and anything else it needs is styled under #first .fc-<key>.
  const CARDS = {};
  let current = null, listening = false;
  // A stay save still out (it may outlive its card): a second one waits until it settles, so two never race.
  let stayInFlight = null;

  function open(key, ctx, opts) {
    const spec = CARD_KEYS.indexOf(key) >= 0 ? CARDS[key] : null;
    if (!spec || typeof document === 'undefined' || !ctx) return false;
    const o = opts || {}, first = root.sjFirst || {}, w = first.words;
    const host = o.root || document.getElementById('first');
    if (!host || !w) return false;
    if (typeof ctx.now !== 'function') ctx.now = Date.now;
    if (key === 'envelope' && !(first.home && first.home.previewEnvelopes && first.home.previewEnvelopes())) return false;
    if (key === 'myroom' && !(first.home && first.home.roomReady && first.home.roomReady(ctx.now(), ctx.household))) return false;
    close({ quiet: true });

    const box = el('div', 'fc');
    const card = el('section', 'fm-screen fc-card fc-' + key);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'fc-h');
    box.appendChild(card);
    card.appendChild(el('div', 'fc-bg'));
    const inner = el('div', 'fc-inner');
    const kicker = el('p', 'fm-kicker fc-rise');
    kicker.hidden = true;
    const h = el('h2', 'fc-t fc-rise');
    h.id = 'fc-h';
    h.tabIndex = -1;
    const body = el('div', 'fc-body');
    inner.appendChild(kicker);
    inner.appendChild(h);
    inner.appendChild(body);
    card.appendChild(inner);
    const shut = button('fm-round fc-close', null, () => { if (userClose(r)) close(); });
    shut.innerHTML = ICON.close;
    shut.setAttribute('aria-label', w.home.close);
    card.appendChild(shut);

    const r = { key, box, host, opener: o.from || document.activeElement, behind: [], closers: [], guard: null };
    const api = {
      body, ctx, w, first, host, el, button, data: o.data,
      heading(title, kick) { h.textContent = title; kicker.textContent = kick || ''; kicker.hidden = !kick; },
      rise(e) { e.classList.add('fc-rise'); return e; },
      live: () => current === r,
      onClose(fn) { if (typeof fn === 'function') r.closers.push(fn); },
      beforeClose(fn) { if (typeof fn === 'function') r.guard = fn; },
      closeLabel(text) { shut.setAttribute('aria-label', text || w.home.close); },
      close: opts2 => { if (current === r) close(opts2); },
      saved() {
        if (current === r) close();
        if (first.home && typeof first.home.repaint === 'function') first.home.repaint();
      }
    };
    spec.build(api);

    host.appendChild(box);
    // The screen behind cannot be reached by tab or a screen reader while the card is open.
    Array.from(host.children).forEach(e => {
      if (e === box || e.inert) return;
      r.behind.push({ e, hidden: e.getAttribute('aria-hidden') });
      e.inert = true;
      e.setAttribute('aria-hidden', 'true');
    });
    Array.from(box.querySelectorAll('.fc-rise')).forEach((e, i) => e.style.setProperty('--i', String(i)));
    current = r;
    listen();
    focus(h);
    return true;
  }

  // The guest's close control and Escape ask the card first. true: close it. A guard that throws never traps the guest.
  function userClose(r) {
    if (!r || typeof r.guard !== 'function') return true;
    try { return r.guard() !== true; } catch (e) { return true; }
  }

  function close(opts) {
    const r = current, o = opts || {}, first = root.sjFirst || {};
    current = null;
    if (!r) return;
    r.behind.forEach(b => {
      b.e.inert = false;
      if (b.hidden === null) b.e.removeAttribute('aria-hidden'); else b.e.setAttribute('aria-hidden', b.hidden);
    });
    if (r.box.parentNode) r.box.parentNode.removeChild(r.box);
    r.closers.forEach(fn => { try { fn(); } catch (e) { /* a card's tidy-up never blocks closing */ } });
    if (o.quiet) return;
    if (first.sound) first.sound.pop(0.4);
    if (r.opener && r.opener.isConnected) focus(r.opener);
  }

  // Escape closes; Tab stays inside the card (for browsers without inert).
  function onKey(e) {
    const r = current;
    if (!r) return;
    if (e.key === 'Escape') { e.preventDefault(); if (userClose(r)) close(); return; }
    if (e.key !== 'Tab') return;
    const list = Array.from(r.box.querySelectorAll(FOCUSABLE)).filter(x => x.getClientRects().length);
    if (!list.length) return;
    // The heading (tabindex -1) is not in the list, so it counts as outside: Shift+Tab from it stays in the card.
    const a = document.activeElement, head = list[0], tail = list[list.length - 1], inside = list.indexOf(a) >= 0;
    if (e.shiftKey && (a === head || !inside)) { e.preventDefault(); focus(tail); }
    else if (!e.shiftKey && (a === tail || !inside)) { e.preventDefault(); focus(head); }
  }
  function listen() {
    if (listening) return;
    listening = true;
    document.addEventListener('keydown', onKey);
  }

  // ---------- the Reply card ----------
  CARDS.reply = {
    build(card) {
      const { ctx, w, first } = card;
      // The card's main view, painted again when the food step steps back (with the fresh count). Returns the food button.
      function paint() {
        const body = card.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const v = replyView(ctx.invite, ctx.household, ctx.now(), w);
        card.heading(v.title, v.kicker);
        if (v.coming.length) {
          const grp = card.rise(card.el('div', 'fc-grp'));
          grp.appendChild(card.el('span', 'fc-grp-k', v.comingLabel));
          const list = card.el('ul', 'fc-names' + (v.coming.length > 3 ? ' fc-many' : ''));
          v.coming.forEach(name => {
            const li = card.el('li');
            li.innerHTML = ICON.tick;
            li.appendChild(card.el('span', null, name));
            list.appendChild(li);
          });
          grp.appendChild(list);
          body.appendChild(grp);
        }
        const f = v.food;
        let go = null;
        if (f.line) body.appendChild(card.rise(card.el('p', 'fc-p fc-food', f.line)));
        if (f.action) {
          const look = f.action === 'add' ? 'fr-btn fr-gold fc-food-go' : 'fr-btn fr-ghost fc-food-go';
          go = body.appendChild(card.rise(card.button(look, f.label, () => foodStep(f.action === 'see' ? 'read' : 'edit'))));
        }
        if (f.closed) body.appendChild(card.rise(card.el('p', 'fc-p fc-food-closed', f.closed)));
        if (v.canChange) {
          body.appendChild(card.rise(card.el('p', 'fc-p', v.until)));
          body.appendChild(card.rise(card.button('fr-btn fr-ghost fc-change', w.ask.change, change)));
        } else {
          body.appendChild(card.rise(card.el('p', 'fc-p', v.closed)));
        }
        body.appendChild(card.rise(card.button('fr-link fc-notyou', w.home.notYou, () => notYou(root.sjInvite, root.location))));
        return go;
      }
      paint();

      // The food step takes the card's body (js/first/food-card.js); stepping back paints the main view again.
      // A save has already shown its tick: the card closes to the home screen, with the dock painted again.
      function foodStep(mode) {
        first.foodCard.show(card, {
          mode,
          onExit(saved) {
            if (!card.live()) return;
            if (saved) { card.saved(); return; }
            focus(paint() || document.getElementById('fc-h'));
          }
        });
      }

      // Through the reply's own change flow: it reads the household again, then asks; a yes lands home, a no can't-come.
      function change() {
        const host = card.host;
        card.close({ quiet: true });
        if (first.home && typeof first.home.clear === 'function') first.home.clear();
        first.reply.show({ root: host, ctx, mode: 'change' });
      }
    }
  };

  // ---------- the rooms ----------
  // The floor plans (css/first-plans.css, js/first/plans-data.js, plans-photos.js, plans.js) are not part of the first load:
  // they are fetched on the first tap of the Stay card's rooms button. A fetch that fails can be tried again.
  let plansLoading = null;
  function loadPlans() {
    if (plansLoading) return plansLoading;
    const add = (tag, attrs) => new Promise((ok, fail) => {
      const e = Object.assign(document.createElement(tag), attrs);
      e.onload = ok;
      e.onerror = fail;
      document.head.appendChild(e);
    });
    plansLoading = Promise.all([
      add('link', { rel: 'stylesheet', href: 'css/first-plans.css' }),
      add('script', { src: 'js/first/plans-data.js' }).then(() => add('script', { src: 'js/first/plans.js' })),
      add('script', { src: 'js/first/plans-photos.js' })
    ]).then(() => root.sjFirst.plans, err => { plansLoading = null; throw err; });
    return plansLoading;
  }

  // ---------- the Stay card ----------
  // Ported from the prototype's stay screen: options that open to show "You get" and "You need to", one confirm
  // button whose label follows the pick. A choice, not a request: confirming ticks the dock straight away.
  CARDS.stay = {
    build(card) {
      const { ctx, w, first } = card, S = first.sound;
      let view = stayView(ctx.household, ctx.now(), w);
      let picked = view.picked, busy = false, failed = false;
      let roomsBtn = null, shutRooms = null;
      const note = card.el('p', 'fc-note');
      note.setAttribute('role', 'alert');
      note.hidden = true;
      card.beforeClose(() => { if (!shutRooms) return false; shutRooms(); return true; });
      if (first.stayCard) {
        roomsBtn = first.stayCard.build(card, { showRooms, note });
        return;
      }
      card.heading(w.stay.title);

      const opts = card.el('div', 'fc-opts');
      opts.setAttribute('role', 'group');
      opts.setAttribute('aria-labelledby', 'fc-h');
      const items = view.options.map(o => {
        const box = card.rise(card.el('div', 'fc-opt'));
        if (o.key !== 'villa') box.classList.add('fc-opt-quiet');   // the villa is the main choice
        const head = card.button('fc-opt-head', null, () => pick(o.key));
        head.setAttribute('aria-pressed', 'false');
        head.setAttribute('aria-expanded', 'false');
        head.disabled = view.locked;
        head.appendChild(card.el('span', 'fc-radio'));
        head.lastChild.setAttribute('aria-hidden', 'true');
        const t = card.el('span', 'fc-opt-t');
        t.appendChild(card.el('span', 'fc-opt-title', o.title));
        t.appendChild(card.el('span', 'fc-opt-sub', o.sub));
        head.appendChild(t);
        if (o.tag) head.appendChild(card.el('span', 'fc-opt-tag', o.tag));
        box.appendChild(head);

        const more = card.el('div', 'fc-opt-more');
        const moreIn = card.el('div', 'fc-opt-more-in');
        const optBody = card.el('div', 'fc-opt-body');
        const get = card.el('div', 'fc-grp');
        const getKey = card.el('span', 'fc-grp-k', w.stay.get);
        // The rooms button shares the "You get" line, so the card is no taller for it.
        if (o.key === 'villa') {
          const top = card.el('div', 'fc-grp-top');
          roomsBtn = card.button('fc-rooms-go', null, showRooms);
          roomsBtn.appendChild(card.el('span', 'fc-rooms-t', w.stay.rooms));
          top.appendChild(getKey);
          top.appendChild(roomsBtn);
          get.appendChild(top);
        } else get.appendChild(getKey);
        const getList = card.el('ul', o.perks ? 'fc-get fc-perks' : 'fc-get');
        o.get.forEach((line, n) => {
          const li = card.el('li');
          li.innerHTML = o.perks && PERKS[n] ? ICON[PERKS[n]] : ICON.tick;
          li.appendChild(card.el('span', null, line));
          getList.appendChild(li);
        });
        get.appendChild(getList);
        // The villa's share and due lines in pieces: the amount and the day in <strong>, so they stand out from
        // the words around them, which stay as they are.
        const count = core.comingCount(ctx.household);
        const figured = (tag, cls, template) => {
          const e = card.el(tag, cls);
          core.shareParts(template, count).forEach(p => e.appendChild(p.fig ? card.el('strong', 'fc-fig', p.text) : document.createTextNode(p.text)));
          return e;
        };
        if (o.share) get.appendChild(figured('p', 'fc-share', w.stay.share));
        optBody.appendChild(get);
        const need = card.el('div', 'fc-grp');
        need.appendChild(card.el('span', 'fc-grp-k', w.stay.need));
        const needList = card.el('ol', 'fc-todo');
        o.need.forEach((line, n) => {
          const li = card.el('li', null, o.share ? null : line);
          if (o.share) li.appendChild(figured('span', null, w.stay[o.key].need[n]));
          needList.appendChild(li);
        });
        need.appendChild(needList);
        optBody.appendChild(need);
        if (o.word) optBody.appendChild(card.el('p', 'fc-word', o.word));
        if (o.miss) optBody.appendChild(card.el('p', 'fc-word fc-miss', o.miss));
        moreIn.appendChild(optBody);
        more.appendChild(moreIn);
        box.appendChild(more);
        opts.appendChild(box);
        return { key: o.key, box, head };
      });
      card.body.appendChild(opts);

      // One line under the options: the choice is fixed, the save is under way, or it failed. Never more than one.
      const fixed = card.el('p', 'fc-note', view.note);
      fixed.hidden = !view.note;
      const saving = card.el('p', 'fc-note fc-saving', w.stay.saving);
      saving.setAttribute('role', 'status');
      saving.hidden = true;
      // The wrapper rises in, so the button's own saving pulse never restarts that animation.
      const goWrap = card.rise(card.el('div', 'fc-go-wrap'));
      const go = card.button('fr-btn fr-gold fc-go', view.confirm, confirm);
      go.disabled = view.locked;
      goWrap.appendChild(go);
      [fixed, saving, note, goWrap].forEach(e => card.body.appendChild(e));

      // The rooms open over the card; its own close control and Escape step back to the card.
      function showRooms() {
        if (shutRooms || roomsBtn.disabled) return;
        if (!failed) note.hidden = true;
        roomsBtn.disabled = true;
        loadPlans().then(plans => {
          roomsBtn.disabled = false;
          if (!card.live() || shutRooms) return;
          const frame = card.body.closest('.fc-card'), behind = Array.from(frame.children), top = frame.scrollTop;
          const layer = card.el('div', 'fc-rooms');
          shutRooms = () => {
            shutRooms = null;
            frame.removeChild(layer);
            behind.forEach(e => { e.inert = false; });
            frame.classList.remove('fc-rooms-open');
            frame.scrollTop = top;
            focus(roomsBtn);
          };
          behind.forEach(e => { e.inert = true; });
          frame.scrollTop = 0;
          frame.classList.add('fc-rooms-open');
          frame.appendChild(layer);
          plans.mount(layer, { villa: 'vallorsaia', photos: root.sjFirst.plansPhotos, onClose: shutRooms });
          focus(layer.querySelector('button'));
          if (S) S.pop(0.4);
        }, () => {
          roomsBtn.disabled = false;
          if (!card.live()) return;
          note.textContent = w.errors.load;
          note.hidden = false;
        });
      }

      function paint(key) {
        items.forEach(i => {
          const on = i.key === key;
          i.box.classList.toggle('fc-on', on);
          i.head.setAttribute('aria-pressed', on ? 'true' : 'false');
          i.head.setAttribute('aria-expanded', on ? 'true' : 'false');
        });
        go.textContent = confirmLabel(key, w);
      }
      function pick(key) {
        if (busy || view.locked || key === picked && !failed) return;
        picked = key;
        failed = false;
        note.hidden = true;
        paint(key);
        if (S) S.pop(0.5);
        haptic(8);
      }
      function setBusy(on) {
        busy = on;
        items.forEach(i => { i.head.disabled = on; });
        go.disabled = on;
        go.classList.toggle('fr-busy', on);
        if (on) go.setAttribute('aria-busy', 'true'); else go.removeAttribute('aria-busy');
        saving.hidden = !on;
      }
      // After an earlier card's save settles: the choice and whether it is fixed, as they are now.
      function refreshView() {
        view = stayView(ctx.household, ctx.now(), w);
        picked = view.picked;
        paint(picked);
        items.forEach(i => { i.head.disabled = view.locked; });
        go.disabled = view.locked;
        fixed.textContent = view.note || '';
        fixed.hidden = !view.note;
      }
      function confirm() {
        if (busy || stayInFlight) return;
        if (view.locked) return;
        const choice = picked;
        note.hidden = true;
        setBusy(true);
        stayInFlight = saveStayChoice(first.store, ctx, choice).then(function (ok) {
          stayInFlight = null;
          if (!card.live()) {
            busy = false;
            if (ok) card.saved();
            else if (first.home && typeof first.home.toast === 'function') first.home.toast(w.errors.save);
            return;
          }
          setBusy(false);
          if (!ok) {
            failed = true;
            note.textContent = w.errors.save;
            note.hidden = false;
            go.textContent = w.errors.retry;
            // A partner may have said no meanwhile (the database then refuses a stay): a fresh read leaves for can't come.
            if (first.home && typeof first.home.refresh === 'function') first.home.refresh();
            return;
          }
          if (S) S.pop();
          haptic(14);
          card.saved();
        });
      }
      paint(picked);
      if (stayInFlight) {
        setBusy(true);
        stayInFlight.then(() => { if (!card.live()) return; setBusy(false); refreshView(); });
      }
    }
  };

  // ---------- the Travel card ----------
  // Getting there is its own screen: js/first/travel-card.js.
  CARDS.travel = { build: card => root.sjFirst.travelCard.build(card) };

  // ---------- the Weekend card ----------
  // Four day tiles and a day that opens full screen: js/first/weekend-card.js.
  CARDS.weekend = { build: card => root.sjFirst.weekendCard.build(card) };

  // ---------- the Songs card ----------
  // A household's own songs, a search of Apple's catalogue and everyone's requests: js/first/songs-card.js.
  CARDS.songs = { build: card => root.sjFirst.songsCard.build(card) };

  // ---------- the envelope info panel ----------
  // Built by home.js, beside the seal art it reuses; card.data is the envelope's key.
  CARDS.envelope = { build: card => root.sjFirst.envelopeCard.build(card) };

  // ---------- the Your room card: what the room envelope holds once it opens ----------
  // Each saved room that is on the plans: where it is, its name and what is in it. Nobody else's room or name.
  function roomView(household, plans, data) {
    return core.roomsOf(household).map(mine => {
      const place = data.PLANS[mine.villa], unit = plans.unitOf(mine.villa, mine.unit), room = unit ? plans.roomById(unit, mine.room) : null;
      return room ? { mine, where: place.name + ', ' + unit.title, name: room.name, has: plans.roomLine(room) } : null;
    }).filter(Boolean);
  }
  CARDS.myroom = {
    build(card) {
      const w = card.w, S = card.first.sound;
      let shut = null;
      card.heading(w.home.envelopes.room.name);
      const list = card.el('div', 'fc-mr-list');
      const note = card.el('p', 'fc-note');
      note.setAttribute('role', 'status');
      note.hidden = true;
      if (root.sjCalendar) card.body.appendChild(card.el('p', 'fc-note', root.sjCalendar.welcome('room', card.ctx.now(), true)));
      card.body.appendChild(list);
      card.body.appendChild(note);
      const say = text => { note.textContent = text; note.hidden = false; };

      const home = card.first.home;
      const eligible = () => home.roomReady(card.ctx.now(), card.ctx.household);
      if (!eligible()) return say(w.home.soon);
      home.refresh().then(fresh => {
        if (!card.live()) return;
        if (!fresh || !eligible()) return say(w.errors.load);
        return loadPlans();
      }).then(plans => {
        if (!plans || !card.live()) return;
        if (!eligible()) return say(w.home.soon);
        const rooms = roomView(card.ctx.household, plans, root.sjFirst.plansData);
        if (!rooms.length) return say(w.home.soon);
        const all = rooms.map(v => v.mine);
        rooms.forEach(v => {
          const box = card.el('div', 'fc-mr');
          box.appendChild(card.el('p', 'fc-mr-k', v.where));
          box.appendChild(card.el('h3', 'fc-mr-t', v.name));
          box.appendChild(card.el('p', 'fc-mr-has', v.has));
          const go = card.button('fr-btn fr-gold fc-mr-go', w.room.plan, () => showPlan(plans, v.mine, all, go));
          box.appendChild(go);
          list.appendChild(box);
        });
      }, () => { if (card.live()) say(w.errors.load); });

      // The plan lies over the card, open at the guest's apartment with their room picked; its back control returns here.
      function showPlan(plans, mine, all, from) {
        if (shut) return;
        if (!eligible()) return card.close();
        const frame = card.body.closest('.fc-card'), behind = Array.from(frame.children), top = frame.scrollTop;
        const layer = card.el('div', 'fc-rooms');
        shut = () => {
          shut = null;
          frame.removeChild(layer);
          behind.forEach(e => { e.inert = false; });
          frame.classList.remove('fc-rooms-open');
          frame.scrollTop = top;
          focus(from);
        };
        behind.forEach(e => { e.inert = true; });
        frame.scrollTop = 0;
        frame.classList.add('fc-rooms-open');
        frame.appendChild(layer);
        // The room asked for goes first, so the plan opens at it even when two of theirs share an apartment.
        const lit = [mine].concat(all.filter(m => m !== mine));
        plans.mount(layer, { villa: mine.villa, unit: mine.unit, mine: lit, photos: root.sjFirst.plansPhotos, onClose: shut, direct: true });
        focus(layer.querySelector('button'));
        if (S) S.pop(0.4);
      }
      card.beforeClose(() => { if (!shut) return false; shut(); return true; });
    }
  };

  // ---------- the Questions card ----------
  // A short list of questions; one answer open at a time, opening one closes the others.
  CARDS.questions = {
    build(card) {
      const S = card.first.sound;
      card.heading(card.w.questions.title);
      const list = card.el('div', 'fc-qs');
      let openKey = null;
      const items = questionsView(card.ctx.invite, card.ctx.household, card.w).map(e => {
        const box = card.rise(card.el('div', 'fc-q'));
        const head = card.button('fc-q-head', null, () => toggle(e.key));
        head.setAttribute('aria-expanded', 'false');
        head.appendChild(card.el('span', 'fc-q-t', e.q));
        const sign = card.el('span', 'fc-q-sign');
        sign.setAttribute('aria-hidden', 'true');
        head.appendChild(sign);
        box.appendChild(head);
        const more = card.el('div', 'fc-q-more');
        const moreIn = card.el('div', 'fc-q-more-in');
        e.lines.forEach(line => moreIn.appendChild(card.el('p', 'fc-q-a', line)));
        moreIn.id = 'fc-q-' + e.key;
        head.setAttribute('aria-controls', moreIn.id);
        more.appendChild(moreIn);
        box.appendChild(more);
        list.appendChild(box);
        return { key: e.key, box, head };
      });
      card.body.appendChild(list);

      function toggle(key) {
        openKey = key === openKey ? null : key;
        items.forEach(i => {
          const on = i.key === openKey;
          i.box.classList.toggle('fc-on', on);
          i.head.setAttribute('aria-expanded', on ? 'true' : 'false');
        });
        if (S) S.pop(0.4);
        haptic(8);
      }
    }
  };

  const api = { CARD_KEYS, userClose, stayView, roomView, confirmLabel, saveStayChoice, replyView, notYou,
    questionsView,
    cards: { open, close, openKey: () => (current ? current.key : null), built: () => Object.keys(CARDS) } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
