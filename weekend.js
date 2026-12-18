// The private invitation shares the original card frame, approved words and swipe rules.
(function (root) {
  'use strict';
  const api = root.sjFirst.weekendCard;
  const photographs = {
    estate: ['hero-drone', 'La Conca and its pool in the Tuscan hills'],
    fri: ['friday-pool', 'Sunlight through the trees beside the pool'],
    sat: ['saturday-night', 'Strings of lights at La Conca in the evening'],
    sun: ['sunday-pool', 'The swimming pool overlooking the valley'],
    mon: ['valley', 'The view across the valley from La Conca']
  };
  // The weak map keeps local ticks available even when the device blocks storage.
  const packing = new WeakMap();
  const packLabels = { fri:'Friday’s packing list', sat:'Saturday’s packing list', sun:'Sunday’s packing list', mon:'Your accommodation' };
  const drawings = {
    fri:'M5 13h34L22 27Zm17 14v10m-8 1h16M13 14 9 4H3m16 15h11M29 12a7 7 0 1 1 7 5M34 5v6m4-3-3 3',
    sat:'M17 32a10 10 0 1 0-.1 0M28 38a10 10 0 1 0-.1 0M11 9l3-5h7l3 5-7 6Zm0 0h13m9 1h7m-3.5-3.5v7M4 33v6m-3-3h6',
    sun:'M4 19q8-5 16 0-1 10-9 9t-7-9Zm20 0q8-5 16 0-1 10-9 9t-7-9Zm-4 1h4M9 21l2-1m18 1 2-1M15 13a7 7 0 0 1 14 0M22 2v2m-11 3 2 2m20-2-2 2M3 35q5-4 10 0t10 0 10 0 8 0',
    mon:'M6 16h25v7q0 11-12 11T6 23ZM31 18h3c11 0 6 11-4 10M3 37h34M14 12c-7-5 5-6 0-10m9 10c-6-4 5-6 0-10'
  };
  function illustration(el,key){
    const mark=el('span','wj-drawing');
    mark.setAttribute('aria-hidden','true');
    mark.innerHTML='<svg viewBox="0 0 44 42" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="'+drawings[key]+'"/></svg>';
    return mark;
  }

  function photograph(el, key, cover = false) {
    const [name,alt] = photographs[key];
    const photo = el('img', cover ? 'gp-panorama' : 'wj-photo');
    photo.alt = cover ? '' : alt;
    if (cover) photo.dataset.place = key;
    const sizes = cover ? '(min-width: 860px) max(48vw, 135vh), (min-width:600px) and (max-height:480px) 46vw, max(100vw, 135vh)' :
      '(min-width: 840px) max(46vw, 130vh), 100vw';
    return root.sjFirst.postcard(photo,name,sizes);
  }

  // Measure each line before sizing the paper. The guide still works when fonts or the photo fail.
  async function picture(w, days, photo) {
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d');
    const gold = '#f4d297', silk = '#fff9ef', mist = '#c3d4d3', night = '#0d1c2b';
    const display = '500 62px "Bodoni Moda", Georgia, serif';
    const signature = '116px Italianno, Georgia, serif';
    const ui = '43px Jost, sans-serif', wear = '500 46px Jost, sans-serif';
    const pending = photo.decode ? [photo.decode()] : [];
    if (document.fonts) for (const font of [display, signature, ui, wear]) pending.push(document.fonts.load(font));
    await Promise.race([Promise.allSettled(pending), new Promise(resolve => setTimeout(resolve, 1800))]);

    const lines = [], rules = [];
    let y = 0;
    function paragraph(text, font, colour, step) {
      c.font = font;
      let line = '';
      function add() {
        lines.push({ text: line, y, font, colour });
        y += step;
      }
      for (const word of text.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (line && c.measureText(next).width > 1060) {
          add();
          line = word;
        } else line = next;
      }
      if (line) add();
    }
    const hasPhoto = photo.complete && photo.naturalWidth > 0;
    y = hasPhoto ? 340 : 140;
    paragraph(w.cover.kicker, signature, silk, 72);
    paragraph(w.weekend.guide.place + ', ' + w.home.launch.dates, ui, gold, 30);
    for (const day of days) {
      rules.push(y += 26);
      y += 91;
      c.font = ui;
      const dateX = 1130 - c.measureText(day.date).width;
      c.font = display;
      if (c.measureText(day.name).width + 100 < dateX) {
        lines.push({ text: day.date, x: dateX, y, font: ui, colour: gold });
      } else paragraph(day.date, ui, gold, 78);
      paragraph(day.name, display, silk, 68);
      for (const part of day.plan) paragraph(part, ui, mist, 54);
      y += 12;
      if (day.wear) paragraph(day.wear, wear, gold, 60);
      for (const note of day.extras) paragraph(note, ui, silk, 54);
    }
    canvas.width = 1200;
    canvas.height = y + 32;
    c.fillStyle = night;
    c.fillRect(0, 0, canvas.width, canvas.height);
    if (hasPhoto) {
      const height = photo.naturalHeight * 1200 / photo.naturalWidth;
      c.drawImage(photo, 0, 195 - height * .60, 1200, height);
      const veil = c.createLinearGradient(0, 100, 0, 375);
      veil.addColorStop(0, 'rgba(13,28,43,0)');
      veil.addColorStop(.65, 'rgba(13,28,43,.78)');
      veil.addColorStop(1, night);
      c.fillStyle = veil;
      c.fillRect(0, 100, 1200, height);
    }
    c.fillStyle = '#59716f';
    for (const rule of rules) c.fillRect(70, rule, 1060, 2);
    for (const line of lines) {
      c.font = line.font;
      c.fillStyle = line.colour;
      c.fillText(line.text, line.x || 70, line.y, 1060);
    }
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }

  function build(card) {
    const { el, button, first, body, w, ctx } = card;
    const before = card.data === 'before-reply';
    const stay = before ? null : ctx.household?.stay?.choice;
    const nearby = stay === 'own';
    const itineraryWords = nearby ? { ...w, weekend: { ...w.weekend, days: root.sjVisit.daysFor(w, false) } } : w;
    const view = api.weekendView(itineraryWords), days = view.days, looks = api.guideDays(itineraryWords);
    const guide = w.weekend.guide, arrival = root.sjVisit.arrivalFor(w, !nearby);
    const breakfast = nearby ? 'Please arrange your own breakfast where you’re staying.' : guide.breakfast;
    if (nearby) {
      // Monday already covers breakfast in the saved plan. Do not add the villa note.
      looks.find(look => look.key === 'mon').extras = [];
    }
    const frame = body.closest('.fc-card'), close = frame.querySelector('.fc-close');
    const heading = frame.querySelector('.fc-t'), kicker = frame.querySelector('.fm-kicker');
    const cover = el('header', 'wj-cover');
    const trail = [];
    let current, photo, drag, pictureURL;
    frame.classList.add('wj');
    body.before(cover);
    cover.append(kicker, heading);
    body.setAttribute('role', 'region');
    body.setAttribute('aria-labelledby', heading.id);

    function releasePicture() {
      const url = pictureURL;
      pictureURL = null;
      if (url) setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    card.onClose(releasePicture);

    function index() {
      const list = el('div', 'wk-tiles');
      list.append(el('p', 'wk-range', w.minute.dates));
      const entries = el('div', 'fc-days');
      const calendar=root.sjCalendar, at=ctx.now?.()??Date.now();
      const today=calendar?.today(at)?days[Math.floor((at-calendar.dates.today)/86400000)]:null;
      for (const day of days) {
        const row = button('fc-day', '', () => visit(day.key, '[data-open="' + day.key + '"]'));
        row.dataset.open = day.key;
        if(day===today)row.setAttribute('aria-current','date');
        const copy = el('span', 'wj-copy');
        copy.append(el('span', 'fc-day-t', day.name),
          el('span', 'wj-summary', day.key === 'mon' ? breakfast : day.intro));
        row.append(el('span', 'wj-date', day.date), copy);
        entries.append(row);
      }
      list.append(entries, guideLink());
      return list;
    }

    function guideLink(day) {
      const destination = !day ? null : day.key === 'mon' ? '#wj-stay' : '[data-pack="' + day.key + '"] summary';
      return button('wk-guide-link', day ? packLabels[day.key] : guide.after, () => visit('guide', '.wk-guide-link', destination));
    }

    function itinerary(day) {
      return day.parts.map(({ when, what }) => {
        if (day.key === 'sun' || day.key === 'mon') what = day.intro;
        return { when, what };
      });
    }

    function showDay(day) {
      const page = el('div', 'wk-day');
      page.dataset.day = day.key;
      const rail = el('div', 'wj-days');
      rail.setAttribute('role', 'group');
      rail.setAttribute('aria-label', 'Choose a day');
      for (const option of days) {
        const tab = button('wj-switch', option.date.replace(/ May$/, ''), () => switchDay(option));
        tab.dataset.open = option.key;
        tab.setAttribute('aria-label', api.dayLabel(option));
        tab.setAttribute('aria-pressed', String(option === day));
        rail.append(tab);
      }
      page.append(rail);
      if (day.key === 'fri') page.append(el('p', 'wj-lead', view.vibe));
      if (day.key === 'sat') page.append(el('p', 'wj-lead', day.intro));
      const plan = el('dl', 'wj-plan');
      for (const { when, what } of itinerary(day)) {
        plan.append(el('dt', '', when), el('dd', '', what));
      }
      page.append(plan);
      for (const row of day.rows) {
        // These meals are already in the running order.
        if (row.kind === 'food' && ['fri', 'sun', 'mon'].includes(day.key)) continue;
        if (row.kind === 'wear') {
          const dress = el('section', 'wj-dress');
          const title = el('h3', '', row.label);
          title.prepend(illustration(el,day.key));
          dress.append(title, el('p', 'wk-wear', row.text));
          if (row.tags.length) {
            const extras = el('ul', 'wj-bring');
            for (const item of row.tags) extras.append(el('li', 'wk-extra', item));
            dress.append(extras);
          }
          page.append(dress);
        } else plan.append(el('dt', '', row.label), el('dd', '', row.text));
      }
      if (day.key === 'mon') {
        const note = el('section', 'wj-dress');
        const title = el('h3', '', stay === 'own' ? guide.nearby : guide.stay);
        title.prepend(illustration(el,day.key));
        note.append(title, el('p', '', breakfast));
        page.append(note);
      }
      page.append(guideLink(day), button('wj-back', view.back, () => {
        if (!stepBack()) show('index');
      }));
      return page;
    }

    function lodging() {
      const panel = el('section', 'wk-lodging');
      panel.id = 'wj-stay';
      panel.setAttribute('aria-labelledby', 'wj-primary');
      if (!before) panel.tabIndex = 0;
      const cost = root.sjCalendar?.villaCost?.(ctx.now?.() ?? Date.now()) || first.shareLine(guide.cost, 1);
      const near = [guide.nearby, guide.alternative, w.questions.cost.a[3]];
      const villa = [guide.stay, cost];
      const options = stay === 'own' ? [near, villa] : [villa, near];
      options.forEach(([title, ...lines], i) => {
        const folded = i === 1 && ['villa', 'own'].includes(stay);
        const section = el(folded ? 'details' : 'div');
        const label = el(folded ? 'summary' : 'h3', '', title);
        if (!i) label.id = 'wj-primary';
        if (folded) label.tabIndex = 0;
        section.append(label);
        for (const line of lines) section.append(el('p', '', line));
        panel.append(section);
      });
      const arrive = el('details', 'wk-arrive');
      const summary = el('summary', '', w.home.launch.arrival);
      summary.tabIndex = 0;
      arrive.append(summary);
      for (const line of [arrival.when, arrival.leave, arrival.travel, arrival.access]) {
        arrive.append(el('p', '', line));
      }
      panel.append(arrive);
      return panel;
    }

    function jumpTo(label, target) {
      const jump = button('wj-stay-link', label, () => {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
      });
      jump.setAttribute('aria-controls', target.id);
      return jump;
    }

    function wardrobe() {
      const panel = el('div', 'wk-guide'), stayPanel = lodging();
      if (before) {
        const shortcuts = el('div', 'wj-progress');
        const title = el('h3', 'wk-pack-title', guide.heading);
        title.id = 'wj-outfits';
        title.tabIndex = 0;
        shortcuts.append(el('p', 'wk-range', w.home.launch.dates), jumpTo('Dress codes', title));
        panel.append(shortcuts, stayPanel, title);
      }
      const preview = el('details', 'wj-preview'), summary = el('summary', '', 'View the picture here');
      const output = el('img');
      output.alt = 'The same four days and packing notes as the guide below';
      summary.tabIndex = 0;
      preview.hidden = true;
      preview.append(summary, output);
      const save = button('wk-keep', guide.save, async () => {
        if (save.getAttribute('aria-busy') === 'true') return;
        save.setAttribute('aria-busy', 'true');
        save.setAttribute('aria-disabled', 'true');
        releasePicture();
        preview.hidden = true;
        preview.open = false;
        output.removeAttribute('src');
        status.textContent = 'Preparing your picture…';
        try {
          const blob = await picture(w, looks, photo);
          if (!card.live() || !save.isConnected) return;
          if (!blob) throw new Error();
          pictureURL = URL.createObjectURL(blob);
          output.src = pictureURL;
          preview.hidden = false;
          status.textContent = guide.saved;
          const link = el('a');
          if ('download' in link) {
            link.href = pictureURL;
            link.download = 'Sophie and Joe - Four days in Tuscany.png';
            status.append(link);
            link.click();
            link.remove();
          } else preview.open = true;
        } catch {
          status.textContent = guide.failed;
        } finally {
          save.removeAttribute('aria-disabled');
          save.removeAttribute('aria-busy');
        }
      });
      const status = el('p', 'wk-save-status');
      status.setAttribute('role', 'status');
      panel.append(save, status, preview);
      const copy = !before && first.store?.packingCopy;
      const token = ctx.invite?.token;
      const itemKeys = looks.flatMap(look => look.wear ? [look.key,...look.extras.map((_,i)=>look.key+i)] : []);
      if (!packing.has(ctx)) {
        const selected = copy ? copy.read(token).filter(key=>itemKeys.includes(key)) : [];
        packing.set(ctx, { ticks:new Set(selected), stored:!!copy });
      }
      const memory = packing.get(ctx), packed = memory.ticks;
      const count = el('span', 'wj-count');
      count.setAttribute('role', 'status');
      const intro = el('div', 'wj-progress');
      if (before) intro.append(el('span', '', 'Tick as you pack'), count);
      else {
        const label = stay === 'own' ? guide.nearby : stay === 'villa' ? guide.stay : 'Where to stay';
        intro.append(count, jumpTo(label, stayPanel));
      }
      panel.append(intro);
      const total = itemKeys.length;
      const track = el('progress','wj-thread');
      track.setAttribute('aria-hidden','true');
      track.max = total;
      panel.append(track);
      const hint = el('p', 'wj-memory');
      const ephemeral = 'These ticks stay here until you leave this page.';
      const kept = 'Saved on this device until you sign out.';
      hint.textContent = memory.stored ? (packed.size ? kept : 'Tick items as you pack. Your list stays on this device.') : ephemeral;
      const recount = () => {
        count.textContent = packed.size === total ? 'All ' + total + ' packed!' : packed.size + ' of ' + total + ' packed';
        track.value = packed.size;
        panel.toggleAttribute('data-packed',packed.size === total);
      };
      recount();
      function check(row, item, key, cls) {
        const label = el('label', 'wj-item'), input = el('input');
        input.type = 'checkbox';
        input.checked = packed.has(key);
        input.addEventListener('change', () => {
          if (input.checked) packed.add(key);
          else packed.delete(key);
          if (copy) {
            memory.stored = copy.write(token,Array.from(packed));
            hint.textContent = memory.stored ? kept : ephemeral;
          }
          recount();
        });
        label.append(input, el('span', cls, item));
        row.append(label);
      }
      for (const [i, look] of looks.entries()) {
        const row = el('section', 'wk-look');
        row.dataset.pack = look.key;
        const agenda = el('details', 'wj-agenda'), summary = el('summary');
        summary.tabIndex = 0;
        agenda.open = before;
        const title = el('h3', '', look.name);
        title.id = 'wj-' + look.key;
        title.prepend(el('span', 'wj-date', look.date));
        row.setAttribute('aria-labelledby', title.id);
        summary.append(title);
        agenda.append(summary);
        for (const { when, what } of itinerary(days[i])) {
          agenda.append(el('p', 'wk-outline', [when, what].filter(Boolean).join(' – ')));
        }
        row.append(agenda);
        if (look.wear) {
          check(row, look.wear, look.key, 'wk-wear');
          look.extras.forEach((item, i) => check(row, item, look.key + i, 'wk-extra'));
        } else {
          row.append(el('p', 'wj-summary', breakfast));
        }
        panel.append(row);
      }
      panel.append(hint);
      if (!before) panel.append(stayPanel);
      panel.append(button('wj-back', backLabel(), () => { if (!stepBack()) card.close(); }));
      return panel;
    }

    function visit(key, target, destination) {
      trail.push({ key: current, target, top: body.scrollTop });
      show(key, destination);
    }
    function backLabel() {
      const previous = trail[trail.length - 1];
      if (!previous) return before ? guide.returnReply : w.home.back;
      const day = days.find(d => d.key === previous.key);
      return day ? 'Back to ' + day.date : view.back;
    }
    function stepBack() {
      const previous = trail.pop();
      if (!previous) return false;
      show(previous.key, previous.target, previous.top);
      return true;
    }
    function switchDay(day) {
      if (day && current !== day.key) show(day.key, '[aria-pressed="true"]');
    }
    function show(key, target, scrollTop = 0) {
      if (current === 'guide') releasePicture();
      current = key;
      drag = null;
      const day = days.find(d => d.key === key);
      const isGuide = key === 'guide';
      const scene = day ? key : 'estate';
      if (cover.dataset.scene !== scene) {
        cover.dataset.scene = scene;
        photo = photograph(el, scene);
        cover.replaceChildren(photo, kicker, heading);
      }
      card.heading(day ? day.name : isGuide ? (before ? view.title : guide.heading) : view.title,
        day ? day.date : guide.place);
      body.tabIndex = isGuide ? 0 : -1;
      body.replaceChildren(day ? showDay(day) : isGuide ? wardrobe() : index());
      close.classList.toggle('wj-return', trail.length > 0);
      card.closeLabel(trail.length || isGuide ? backLabel() : undefined);
      frame.scrollTop = 0;
      body.scrollTop = scrollTop;
      if (card.live()) {
        const next = (target && body.querySelector(target)) || heading;
        next.focus({ preventScroll: true });
        if (target) {
          if (isGuide) next.closest('[data-pack]')?.setAttribute('data-chosen','');
          next.scrollIntoView({ block: isGuide ? 'start' : 'nearest' });
        }
      }
    }
    frame.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const i = days.findIndex(d => d.key === current);
      if (i < 0) return;
      const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: days.length - 1 }[event.key];
      if (next === undefined || (!event.key.startsWith('Arrow') && !event.target.closest('.wj-days'))) return;
      event.preventDefault();
      switchDay(days[next]);
    });
    frame.addEventListener('pointerdown', event => {
      drag = null;
      if (!event.isPrimary || event.pointerType !== 'touch' || event.target.closest('button')) return;
      const i = days.findIndex(d => d.key === current);
      if (i >= 0) drag = { i, id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp };
    });
    frame.addEventListener('pointercancel', () => { drag = null; });
    frame.addEventListener('pointerup', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const { i, x, y, t } = drag;
      drag = null;
      const dx = event.clientX - x;
      if (Math.abs(dx) < 32 || Math.abs(dx) < Math.abs(event.clientY - y) * 1.5) return;
      switchDay(days[api.settle(i, dx, body.clientWidth, event.timeStamp - t, days.length)]);
    });
    card.beforeClose(stepBack);
    const direct = days.find(d => d.key === card.data);
    show(direct ? direct.key : (before || card.data === 'guide') ? 'guide' : 'index');
  }

  api.cover = (el, key) => photograph(el, key, true);
  api.illustration = illustration;
  api.build = build;
})(window);
