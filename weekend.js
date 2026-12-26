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
  const drawings = {
    fri:'M5 13h34L22 27Zm17 14v10m-8 1h16M13 14 9 4H3m16 15h11M29 12a7 7 0 1 1 7 5M34 5v6m4-3-3 3',
    sat:'M17 32a10 10 0 1 0-.1 0M28 38a10 10 0 1 0-.1 0M11 9l3-5h7l3 5-7 6Zm0 0h13m9 1h7m-3.5-3.5v7M4 33v6m-3-3h6',
    sun:'M4 19q8-5 16 0-1 10-9 9t-7-9Zm20 0q8-5 16 0-1 10-9 9t-7-9Zm-4 1h4M9 21l2-1m18 1 2-1M15 13a7 7 0 0 1 14 0M22 2v2m-11 3 2 2m20-2-2 2M3 35q5-4 10 0t10 0 10 0 8 0',
    mon:'M6 16h25v7q0 11-12 11T6 23ZM31 18h3c11 0 6 11-4 10M3 37h34M14 12c-7-5 5-6 0-10m9 10c-6-4 5-6 0-10'
  };
  const CLIP_WAIT_MS = 450;
  const PETAL_COLOURS = ['#fff1e2', '#f7d9bf', '#f2bfa0', '#eda88f', '#fbe6d6'];
  const CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

  // What the phone says about itself: a slow or metered connection gets small stills, and nothing that moves.
  function network() {
    try { return navigator.connection || {}; } catch { return {}; }
  }
  const light = () => network().saveData === true || ['2g', 'slow-2g'].includes(network().effectiveType);
  function mayMove() {
    let still = false;
    try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* no media queries */ }
    return api.mayMove({ still, saveData: network().saveData === true, effectiveType: network().effectiveType });
  }

  function illustration(el,key){
    const mark=el('span','wj-drawing');
    mark.setAttribute('aria-hidden','true');
    mark.innerHTML='<svg viewBox="0 0 44 42" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="'+drawings[key]+'"/></svg>';
    return mark;
  }

  function photograph(el, key, cover = false, missing) {
    const [name,alt] = photographs[key];
    const photo = el('img', cover ? 'gp-panorama' : 'wj-photo');
    photo.alt = cover ? '' : alt;
    if (cover) photo.dataset.place = key;
    const sizes = cover ? '(min-width: 860px) max(48vw, 135vh), (min-width:600px) and (max-height:480px) 46vw, max(100vw, 135vh)' :
      missing ? '(min-width: 600px) 480px, 80vw' : '(min-width: 840px) max(46vw, 130vh), 100vw';
    return root.sjFirst.postcard(photo,name,sizes,missing);
  }

  // Each day's own picture, the still its moving picture starts from. The open day may ask for the larger file.
  function painting(el, key, cls, large) {
    const art = el('img', cls), files = api.pictureFiles(key);
    art.alt = '';
    art.decoding = 'async';
    art.draggable = false;
    art.onerror = () => {
      const next = api.pictureFallback(key, art.hasAttribute('srcset'));
      if (!next) { art.hidden = true; return; }
      art.removeAttribute('srcset');
      art.removeAttribute('sizes');
      art.src = '/' + next;
    };
    if (large && !light()) {
      art.sizes = '(min-width: 840px) 46vw, 100vw';
      art.srcset = files.srcset.split(', ').map(file => '/' + file).join(', ');
    }
    art.src = '/' + files.src;
    return art;
  }

  // Petals over the wedding's moving picture: each falls on its own timing and sways as it goes. Decoration only.
  function petals(el, count) {
    const box = el('div', 'wj-petals');
    box.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < count; k++) {
      const fall = 7 + (k * 7) % 6, size = 7 + (k * 5) % 8;
      const petal = el('span', 'wj-petal'), leaf = el('i');
      petal.style.left = (4 + (k * 37) % 92) + '%';
      petal.style.animationDuration = fall + 's';
      petal.style.animationDelay = (-(k * 1.9) % fall) + 's';
      leaf.style.width = size + 'px';
      leaf.style.height = Math.round(size * 1.25) + 'px';
      leaf.style.background = PETAL_COLOURS[k % PETAL_COLOURS.length];
      leaf.style.animationDuration = (2.6 + (k % 5) * 0.45) + 's';
      petal.append(leaf);
      box.append(petal);
    }
    return box;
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
    if (w.weekend.timings) {
      rules.push(y += 26);
      y += 70;
      paragraph(w.weekend.timings, ui, mist, 54);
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
    const breakfast = nearby ? 'Please arrange your own breakfast where you’re staying' : guide.breakfast;
    if (nearby) {
      // Monday already covers breakfast in the saved plan. Do not add the villa note.
      looks.find(look => look.key === 'mon').extras = [];
    }
    const frame = body.closest('.fc-card'), close = frame.querySelector('.fc-close');
    const heading = frame.querySelector('.fc-t'), kicker = frame.querySelector('.fm-kicker');
    const cover = el('header', 'wj-cover');
    const trail = [];
    // A guest staying nearby reads Monday as one line: their own breakfast is in the note under it.
    const ownMonday = day => nearby && day.key === 'mon';
    const lead = day => ownMonday(day) ? '' : day.intro;
    const steps = day => ownMonday(day) ? day.parts.slice(0, 1).map(part => ({ when: part.when, what: day.intro })) : day.parts;
    let current, photo, drag, pictureURL, clip, clipTimer;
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

    // The open day's moving picture. Its still is always there first; the clip is asked for after a short wait,
    // never with reduced motion, data saving or a slow connection, and shows once it is really playing.
    function stopClip() {
      clearTimeout(clipTimer);
      clipTimer = 0;
      const playing = clip;
      clip = null;
      cover.classList.remove('wj-moving');
      if (!playing) return;
      try {
        playing.pause();
        playing.removeAttribute('src');
        playing.load();
      } catch { /* already gone */ }
      playing.remove();
      cover.querySelector('.wj-petals')?.remove();
    }
    const clipState = key => ({ moves: mayMove(), open: true, live: card.live(), hidden: document.hidden, idx: current, day: key });
    function playClip() {
      const playing = clip;
      let started;
      try { started = playing.play(); } catch { stopClip(); return; }
      started?.catch(error => { if (clip === playing && api.clipDrops(error)) stopClip(); });
    }
    function startClip(key, still) {
      stopClip();
      if (!mayMove()) return;
      clipTimer = setTimeout(() => {
        clipTimer = 0;
        if (!api.clipPlays(clipState(key)) || !still.isConnected) return;
        const film = el('video', 'wj-clip');
        film.muted = true;
        film.loop = true;
        film.playsInline = true;
        film.preload = 'auto';
        film.tabIndex = -1;
        for (const name of ['muted', 'playsinline', 'disablepictureinpicture']) film.setAttribute(name, '');
        film.setAttribute('aria-hidden', 'true');
        film.addEventListener('playing', () => { if (clip === film) cover.classList.add('wj-moving'); });
        film.addEventListener('error', () => { if (clip === film) stopClip(); });
        film.src = '/' + api.clipFile(key);
        clip = film;
        still.after(film);
        const count = Math.ceil(api.petalCount(key) / 2);
        if (count) film.after(petals(el, count));
        playClip();
      }, CLIP_WAIT_MS);
    }
    function restClip() {
      if (document.hidden) clip?.pause();
      else if (clip) playClip();
      else if (!clipTimer && days.some(d => d.key === current)) {
        const still = cover.querySelector('.wj-still');
        if (still && !still.hidden) startClip(current, still);
      }
    }
    document.addEventListener('visibilitychange', restClip);
    card.onClose(() => {
      document.removeEventListener('visibilitychange', restClip);
      stopClip();
    });

    function timings() {
      const note = el('p', 'wj-times'), mark = el('span', 'wj-clock');
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = CLOCK;
      note.append(mark, el('span', '', view.timings));
      return note;
    }

    function index() {
      const list = el('div', 'wk-tiles'), opening = el('div', 'wj-opening');
      opening.append(el('p', 'wk-range', w.minute.dates));
      if (view.vibe) opening.append(el('p', 'wj-vibe', view.vibe));
      const entries = el('div', 'fc-days');
      const calendar=root.sjCalendar, at=ctx.now?.()??Date.now();
      const today=calendar?.today(at)?days[Math.floor((at-calendar.dates.today)/86400000)]:null;
      for (const day of days) {
        const tile = button('fc-day', '', () => visit(day.key, '[data-open="' + day.key + '"]'));
        tile.dataset.open = day.key;
        if(day===today)tile.setAttribute('aria-current','date');
        const copy = el('span', 'wj-copy'), go = el('span', 'wj-go');
        go.setAttribute('aria-hidden', 'true');
        copy.append(el('span', 'wj-date', day.date), el('span', 'fc-day-t', day.name));
        if (day.intro) copy.append(el('span', 'wj-summary', day.intro));
        tile.append(painting(el, day.key, 'wj-art'), illustration(el, day.key), go, copy);
        entries.append(tile);
      }
      list.append(opening, entries);
      if (view.timings) list.append(timings());
      const more = outfits();
      const jump = button('wk-guide-link', guide.after, () => land(more.firstChild, mayMove()));
      jump.setAttribute('aria-controls', more.firstChild.id);
      list.append(jump);
      return [list, more, lodging(), keepsake()];
    }

    // Every day's outfit, read together under the four posters. Each day's page has its own as well.
    function outfits() {
      const panel = el('section', 'wj-looks'), title = packTitle();
      panel.setAttribute('aria-labelledby', title.id);
      panel.append(title);
      for (const look of looks.filter(look => look.wear)) {
        const row = el('div', 'wj-look'), copy = el('div');
        row.dataset.pack = look.key;
        copy.append(el('p', 'wj-date', look.date + ', ' + look.name), el('p', 'wj-theme', look.wear));
        look.extras.forEach(item => copy.append(el('p', 'wj-also', item)));
        row.append(illustration(el, look.key), copy);
        panel.append(row);
      }
      return panel;
    }

    function packTitle() {
      const title = el('h3', 'wk-pack-title', guide.heading);
      title.id = 'wj-outfits';
      title.tabIndex = before ? 0 : -1;
      return title;
    }

    function land(target, smooth) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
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
      if (lead(day)) page.append(el('p', 'wj-lead', lead(day)));
      if (day.about.length) {
        const about = el('div', 'wj-about');
        for (const line of day.about) about.append(el('p', '', line));
        page.append(about);
      }
      // The day in the order it happens. A part's tag is a part of the day until its time is known.
      const order = el('ol', 'wj-order');
      steps(day).forEach(({ when, what, more }, i) => {
        const step = el('li', 'wj-step');
        step.style.setProperty('--i', String(i));
        if (when) step.append(el('span', 'wj-when', when));
        step.append(el('span', 'wj-what', what));
        if (more) step.append(el('span', 'wj-more', more));
        order.append(step);
      });
      const plan = el('dl', 'wj-plan');
      page.append(order, plan);
      if (view.timings) page.append(timings());
      for (const row of day.rows) {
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
      if (!plan.children.length) plan.remove();
      // The real place, under the day's own picture.
      const place = el('figure', 'wj-place'), shot = photograph(el, day.key, false, () => { place.hidden = true; });
      place.append(shot, el('figcaption', '', shot.alt));
      shot.alt = '';
      page.append(place);
      if (day.key === 'mon') {
        page.append(button('wk-guide-link', 'Your accommodation', () => visit('index', '.wk-guide-link', '#wj-stay')));
      }
      page.append(button('wj-back', view.back, () => {
        if (!stepBack()) show('index');
      }));
      return page;
    }

    function lodging() {
      const panel = el('section', 'wk-lodging');
      panel.id = 'wj-stay';
      panel.setAttribute('aria-labelledby', 'wj-primary');
      if (!before) panel.tabIndex = 0;
      const cost = root.sjCalendar?.villaCost?.(ctx.now?.() ?? Date.now(), stay === 'villa', first.nothingToPay?.(ctx.invite?.people, ctx.invite?.free)) || first.shareLine(guide.cost, 1);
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
      for (const line of [arrival.in + ': ' + arrival.when, arrival.out + ': ' + arrival.leave, arrival.travel, arrival.findingMore, arrival.access]) {
        arrive.append(el('p', '', line));
      }
      panel.append(arrive);
      return panel;
    }

    function jumpTo(label, target) {
      const jump = button('wj-stay-link', label, () => land(target));
      jump.setAttribute('aria-controls', target.id);
      return jump;
    }

    // The four days and what to wear, as a picture to keep.
    function keepsake() {
      const panel = el('div', 'wj-keepsake');
      const preview = el('details', 'wj-preview'), summary = el('summary', '', 'View the picture here');
      const output = el('img');
      output.alt = 'The same four days and what to wear as the guide below';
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
      return panel;
    }

    // Before the reply: costs, dress codes and the plan on one page. Afterwards all of it lives under the four posters.
    function wardrobe() {
      const panel = el('div', 'wk-guide'), shortcuts = el('div', 'wj-progress'), title = packTitle();
      shortcuts.append(el('p', 'wk-range', w.home.launch.dates), jumpTo('Dress codes', title));
      panel.append(shortcuts, lodging(), title, keepsake());
      if (view.timings) panel.append(timings());
      for (const [i, look] of looks.entries()) {
        const row = el('section', 'wk-look wj-day');
        row.dataset.pack = look.key;
        const scene = el('div', 'wj-scene'), image = el('img');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.src = '/images/first/' + look.key + '.webp';
        image.srcset = '/images/first/' + look.key + '.webp 640w, /images/first/' + look.key + '-lg.webp 1280w';
        image.sizes = '(min-width: 600px) 530px, 100vw';
        const title = el('h3', '', look.name);
        title.id = 'wj-' + look.key;
        title.tabIndex = -1;
        row.setAttribute('aria-labelledby', title.id);
        scene.append(image, el('p', 'wj-date', look.date), title);
        row.append(scene);
        if (look.wear) {
          row.append(el('p', 'wj-theme', look.wear));
          look.extras.forEach(item => row.append(el('p', 'wj-also', item)));
        } else {
          row.append(el('p', 'wj-also', breakfast));
        }
        const agenda = el('details', 'wj-agenda'), summary = el('summary', '', 'What’s on');
        summary.tabIndex = 0;
        agenda.open = true;
        agenda.append(summary);
        if (lead(days[i])) agenda.append(el('p', 'wk-outline', lead(days[i])));
        for (const { when, what } of steps(days[i])) {
          agenda.append(el('p', 'wk-outline', [when, what].filter(Boolean).join(': ')));
        }
        row.append(agenda);
        panel.append(row);
      }
      panel.append(button('wj-back', backLabel(), () => card.close()));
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
      releasePicture();
      current = key;
      drag = null;
      const day = days.find(d => d.key === key);
      const isGuide = key === 'guide';
      const scene = day ? key : 'estate';
      cover.dataset.view = key;
      if (cover.dataset.scene !== scene) {
        stopClip();
        cover.dataset.scene = scene;
        if (day) {
          const still = painting(el, scene, 'wj-still', true);
          cover.replaceChildren(still, illustration(el, scene), kicker, heading);
          startClip(scene, still);
        } else {
          photo = photograph(el, scene);
          cover.replaceChildren(photo, kicker, heading);
        }
      }
      card.heading(day ? day.name : view.title, day ? day.date : guide.place);
      body.tabIndex = isGuide ? 0 : -1;
      body.replaceChildren(...(day ? [showDay(day)] : isGuide ? [wardrobe()] : index()));
      close.classList.toggle('wj-return', trail.length > 0);
      card.closeLabel(trail.length || isGuide ? backLabel() : undefined);
      frame.scrollTop = 0;
      body.scrollTop = scrollTop;
      if (card.live()) {
        const next = (target && body.querySelector(target)) || heading;
        if (target === '#wj-stay') return land(next);
        next.focus({ preventScroll: true });
        if (target) next.scrollIntoView({ block: 'nearest' });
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
    show(direct ? direct.key : before ? 'guide' : 'index');
    // Asked for the outfits: open on them, once the card is on the page.
    if (card.data === 'guide') Promise.resolve().then(() => { if (card.live()) land(body.querySelector('#wj-outfits')); });
  }

  api.cover = (el, key) => photograph(el, key, true);
  api.illustration = illustration;
  api.build = build;
})(window);
