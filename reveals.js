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
