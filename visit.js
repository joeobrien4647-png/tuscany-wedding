// Accessible guest guides. The caller checks availability and handles navigation.
(function (root) {
  'use strict';
  const titles = { estate: 'The estate', pass: 'Your travel pass', today: 'Today at La Conca' };
  const italy = { timeZone: 'Europe/Rome' };
  const date = new Intl.DateTimeFormat('en-GB', { ...italy, day: '2-digit', month: '2-digit', year: 'numeric' });
  const clock = new Intl.DateTimeFormat('en-GB', { ...italy, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const firstDay = Date.UTC(2027, 4, 28);
  const delay = 'If you’re running late, message Sophie or Joe directly. Please use Italian time so we know when to expect you';
  const direction = 'Exact times and the entrance to La Conca are still to be confirmed. Please check with Sophie or Joe before you set off';
  const el = (tag, cls, text) => {
    const item = document.createElement(tag);
    item.className = 'visit-' + cls;
    if (text) item.textContent = text;
    if (tag === 'button') item.type = 'button';
    return item;
  };
  const button = (cls, text, action) => {
    const b = el('button', cls, text);
    b.addEventListener('click', action);
    return b;
  };
  let active = null;

  const photoSizes = '(min-width:580px) 510px, max(100vw, min(485px, 44vh))';
  // Asked for as the seal breaks, so the first photo is there when the page leaves its envelope.
  function warm(key) {
    if (key === 'estate') root.sjFirst.postcard(new Image(), 'hero-drone', photoSizes);
  }
  function estate(body, words, resident) {
    const { guide, days } = words.weekend;
    const photos = [
      ['hero-drone', 'An aerial view of La Conca', guide.place, 'Four days together in the Tuscan hills, from Friday 28 to Monday 31 May'],
      ['friday-pool', 'The pool at La Conca', days[0].name, arrivalFor(words, resident).when],
      ['saturday-night', 'La Conca in the evening', days[1].name, 'Saturday’s wedding is outdoors in the afternoon. Bring shoes that work on grass and a layer for the evening'],
      ['sunday-pool', 'The pool and its surroundings', days[2].name, 'Keep Sunday free for the pool and a BBQ. Bring swimwear, shades and flip-flops'],
      ['valley', 'A view across the valley', 'The way to La Conca', direction]
    ];
    const figure = el('figure', 'figure'), frame = el('div', 'frame'), caption = el('figcaption', 'caption');
    const nav = el('div', 'nav'), number = el('span', 'number'), strip = el('div', 'strip');
    let index = 0, drag;
    strip.setAttribute('aria-hidden', 'true');
    strip.append(...photos.map(() => el('span', 'segment')));
    caption.setAttribute('aria-live', 'polite');
    caption.setAttribute('aria-atomic', 'true');
    function show(i) {
      index = (i + photos.length) % photos.length;
      const [file, alt, title, copy] = photos[index];
      const photo = el('img', 'photo');
      photo.alt = alt;
      photo.onload = () => photo.setAttribute('data-ready', '');
      frame.replaceChildren(photo, strip);
      window.sjFirst.postcard(photo,file,photoSizes, () => {
        photo.replaceWith(el('p', 'missing', 'Photo unavailable: ' + alt));
      });
      Array.from(strip.children).forEach((step, j) => step.toggleAttribute('data-current', j === index));
      number.textContent = (index + 1) + ' of ' + photos.length;
      caption.replaceChildren(el('h3', 'feature', title), el('p', 'copy', copy));
    }
    frame.addEventListener('pointerdown', e => {
      drag = e.isPrimary && e.pointerType === 'touch' ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    });
    frame.addEventListener('pointercancel', () => { drag = null; });
    frame.addEventListener('pointerup', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1));
    });
    nav.append(button('prev', 'Previous', () => show(index - 1)), number, button('next', 'Next photo', () => show(index + 1)));
    figure.append(frame, nav, caption);
    body.append(figure);
    body.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        show(index + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    show(0);
  }

  function arrivalFor(words, resident) {
    const arrival = words.travel.arrival;
    return resident ? arrival : { ...arrival,
      when: 'Settle into your own accommodation on Friday afternoon. Join us at La Conca for pizza and drinks in the evening',
      leave: 'We’ll say our goodbyes on Sunday. On Monday, please arrange your own breakfast and journey home'
    };
  }

  function daysFor(words, resident) {
    const days = words.weekend.days.slice();
    if (!resident) {
      days[0] = { ...days[0], intro: 'Join us for pizza and drinks in the evening', parts: [{ when: 'Afternoon', what: 'Settle into your own accommodation' }, days[0].parts[1]] };
      days[3] = { date: days[3].date, name: 'Goodbyes', intro: 'Time to head home', parts: [{ when: 'Morning', what: 'Arrange your own breakfast and journey home' }] };
    }
    return days;
  }

  function today(body, words, resident, now) {
    const days = daysFor(words, resident);
    const time = el('p', 'clock'), summary = el('section', 'day');
    summary.setAttribute('aria-live', 'polite');
    body.append(time, summary);
    let current, timer;
    function itinerary(target, d) {
      const list = el('dl', 'parts');
      d.parts.forEach(part => list.append(el('dt', 'when', part.when), el('dd', 'what', part.what)));
      target.append(list);
      if (d.wear) target.append(el('p', 'label', 'What to wear'), el('p', 'copy', d.wear));
      if (d.bring) target.append(el('p', 'copy', d.bring.join('. ')));
    }
    function update() {
      const ms = now();
      const parts = Object.fromEntries(date.formatToParts(ms).map(p => [p.type, p.value]));
      const index = (Date.UTC(+parts.year, +parts.month - 1, +parts.day) - firstDay) / 86400000;
      time.textContent = clock.format(ms) + ' in Italy';
      clearTimeout(timer);
      timer = setTimeout(update, 60010 - ms % 60000);
      if (index === current) return;
      current = index;
      if (summary.contains(document.activeElement)) body.focus({preventScroll:true});
      summary.replaceChildren();
      body.scrollTop = 0;
      if (index >= days.length) {
        summary.append(el('h3', 'feature', 'Thank you for joining us'), el('p', 'copy', 'Our four days in Tuscany have come to an end'));
        return;
      }
      const d = days[Math.max(0, index)];
      const label = index < 0 ? 'First up' : 'Today';
      summary.append(el('p', 'label', label + ': ' + d.date), el('h3', 'feature', d.name));
      itinerary(summary, d);
      if (index < 3) summary.append(el('p', 'note', 'Please check with Sophie or Joe for exact times and where to meet'));
      if (index >= 0 && days[index + 1]) {
        const next = days[index + 1];
        const tomorrow = el('details', 'tomorrow');
        const peek = el('summary', 'peek', 'Tomorrow: ' + next.name);
        tomorrow.append(peek, el('p', 'label', next.date));
        itinerary(tomorrow, next);
        tomorrow.addEventListener('toggle', () => {
          if (tomorrow.open && tomorrow.isConnected) peek.scrollIntoView({block:'start'});
        });
        summary.append(tomorrow);
      }
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }

  // As on the room card, fetch only the local floor plans and print only matching bedroom labels.
  function roomLabels(sj, household, now) {
    const lock = sj.LOCKS.find(item => item.key === 'room');
    if (household?.stay?.choice !== 'villa' || !lock || sj.lockState(lock, now(), true) !== 'ready') return [];
    return sj.roomsOf(household).flatMap(({ villa, unit, room }) => {
      const place = sj.plansData?.PLANS?.[villa], apartment = place?.units?.[unit];
      const bedroom = apartment?.floors.flatMap(floor => floor.rooms).find(item => item.id === room && item.beds?.length);
      return bedroom ? [[place.name, apartment.title, bedroom.name].filter((s, i, a) => a.indexOf(s) === i).join(', ')] : [];
    });
  }

  function passData(sj, options, resident, rooms) {
    const { profile, invite } = options;
    const words = sj.words;
    // Only confirmed attendees and public labels reach the export. Never serialise a profile.
    const names = invite.people.filter((name, i) => profile.coming[i] === true &&
      typeof name === 'string' && name.trim() && !/[@<>:/\r\n]/.test(name));
    const rows = [];
    if (names.length) rows.push(['Joining us', names.join(', ')]);
    if (resident) {
      rows.push(['Staying at La Conca', 'Friday to Monday, three nights. Breakfast before you leave on Monday morning',
        ...(rooms.length ? rooms : ['Please check your room details with Sophie or Joe'])]);
    } else {
      rows.push([words.weekend.guide.nearby, words.weekend.guide.alternative]);
    }
    rows.push(['Getting there', 'Please arrange your own journey to La Conca', direction]);
    daysFor(words, resident).forEach(day => {
      const lines = day.parts.map(part => part.when + ': ' + part.what);
      if (day.wear) lines.push(day.wear);
      if (day.bring) lines.push(day.bring.join('. '));
      rows.push([day.date + ': ' + day.name, ...lines]);
    });
    rows.push(['Need a hand?', delay]);
    return rows;
  }

  const paperStyle = 'body{font:17px/1.45 system-ui,sans-serif;color:#172336;background:#fffaf0;margin:0 auto;padding:6vw;max-width:36rem;overflow-wrap:anywhere}' +
    'h1,h2{font-family:Georgia,serif;font-weight:normal}h1{font-size:2rem;margin:0}h2{font-size:1.4rem;margin:0 0 .35rem}p{margin:0 0 .25rem}' +
    'section{padding:1rem 0;border-top:1px solid #b5955c;break-inside:avoid}header{padding-bottom:1rem}small{font-size:.85rem}';
  function pass(body, sj, options, resident, now) {
    const save = el('div', 'save'), sheet = el('article', 'sheet'), urls = [];
    const status = el('p', 'note', 'Preparing your pass…');
    status.setAttribute('role', 'status');
    const privacy = el('p', 'privacy'), preview = el('details', 'preview');
    preview.hidden = true;
    body.append(privacy, save, status, preview, sheet);
    let loader, timer, disposed = false;
    function link(name, label, extension, mime, content) {
      const a = el('a', name, label);
      a.download = 'Sophie-Joe-Tuscany-2027.' + extension;
      a.href = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }));
      urls.push(a.href);
      a.addEventListener('click', () => {
        status.textContent = 'Check your downloads and open the file before you travel. Save a fresh copy if your plans change';
      });
      return a;
    }
    function render() {
      if (disposed || urls.length) return;
      clearTimeout(timer);
      const heading = el('header', 'ticket');
      const title = sj.words.weekend.guide.place;
      const dates = sj.words.minute.dates;
      const label = 'Sophie & Joe in Tuscany, Italy';
      heading.append(el('small', 'label', label), el('h3', 'feature', title), el('p', 'copy', dates));
      sheet.append(heading);
      const rooms = resident ? roomLabels(sj, options.household, now) : [];
      const rows = passData(sj, options, resident, rooms);
      rows.forEach(([name, ...lines]) => {
        const section = el('section', 'entry');
        section.append(el('h4', 'entry-name', name), ...lines.map(line => el('p', 'copy', line)));
        sheet.append(section);
      });
      const offline = sheet.cloneNode(true);
      offline.querySelectorAll('h3,h4').forEach(h => {
        const replacement = document.createElement(h.tagName === 'H3' ? 'h1' : 'h2');
        replacement.textContent = h.textContent;
        h.replaceWith(replacement);
      });
      const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\'">' +
        '<title>Sophie &amp; Joe in Tuscany</title><style>' + paperStyle + '</style></head><body>' + offline.innerHTML + '</body></html>';
      const text = [label, title, dates, '', ...rows.map(lines => lines.join('\n') + '\n')].join('\n');
      privacy.textContent = rooms.length ? 'Your room is on this pass. Please keep it private' :
        'Save a copy before you go. You can open it without a signal';
      const formats = el('div', 'formats');
      const image = el('img', 'image');
      image.alt = 'A pocket copy of the stay and weekend details below';
      preview.append(el('summary', 'view', 'View picture here'), image);
      let picture;
      const snap = button('picture', 'Save pass as a picture', async () => {
        if (snap.hasAttribute('aria-busy')) return;
        snap.setAttribute('aria-busy', 'true');
        status.textContent = 'Preparing your picture…';
        try {
          if (!picture) {
            const stay = resident ?
              {title: 'Staying at La Conca', notes: rooms.length ? rooms : ['Check your room with Sophie or Joe']} :
              {title: sj.words.weekend.guide.nearby, notes: ['Settle in nearby before joining us for pizza and drinks']};
            const blob = await root.sjVisit.picture({
              place: title, dates: sj.words.home.launch.dates, stay, direction, days: daysFor(sj.words, resident)
            });
            if (disposed) return;
            if (!blob) throw new Error('No picture');
            picture = URL.createObjectURL(blob);
            urls.push(picture);
            image.src = picture;
            preview.hidden = false;
          }
          status.textContent = 'Picture ready. You can also open it below, then press and hold to save it';
          const a = document.createElement('a');
          a.href = picture;
          a.download = 'Sophie and Joe - Tuscany travel pass.png';
          document.body.append(a);
          a.click();
          a.remove();
        } catch {
          status.textContent = picture ? 'Open the picture below and press and hold to save' :
            'We couldn’t make the picture. You can still save the full pass as a web page or text';
        } finally { snap.removeAttribute('aria-busy'); }
      });
      formats.append(el('span', 'full', 'Full pass'), link('download', 'Web page', 'html', 'text/html', html),
        link('text', 'Plain text', 'txt', 'text/plain', text));
      save.append(snap, formats);
      status.textContent = 'Your picture shows the stay and four days. The full pass adds names and what to wear. Save a fresh copy if plans change';
    }
    if (resident && options.household?.stay?.choice === 'villa' && !sj.plansData && sj.roomsOf(options.household).length) {
      loader = document.createElement('script');
      loader.src = '/js/first/plans-data.js';
      loader.onload = loader.onerror = render;
      timer = setTimeout(render, 3200);
      document.head.append(loader);
    } else render();
    return () => {
      disposed = true;
      clearTimeout(timer);
      if (loader) { loader.onload = loader.onerror = null; loader.remove(); }
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }

  function close(restore = false) {
    if (!active) return;
    const { dialog, dispose, trigger } = active;
    active = null;
    dispose?.();
    if (dialog.open) dialog.close();
    dialog.remove();
    if (restore && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }

  function open(key, options) {
    if (!Object.prototype.hasOwnProperty.call(titles, key)) return false;
    const first = document.getElementById('first'), sj = root.sjFirst;
    close();
    const { trigger, profile, now = Date.now } = options;
    const resident = profile.stay === 'villa';
    const dialog = document.createElement('dialog');
    dialog.className = 'sj-visit';
    dialog.dataset.visit = key;
    if (trigger?.closest('[data-still]') || first.querySelector('.fh-inner[data-still]')) dialog.setAttribute('data-still', '');
    dialog.setAttribute('aria-labelledby', 'visit-title');
    const head = el('header', 'head'), title = el('h2', 'heading', titles[key]);
    title.id = 'visit-title';
    const exit = button('close', 'Close', () => close(true));
    head.append(title, exit);
    const body = el('div', 'body');
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    body.setAttribute('aria-labelledby', title.id);
    const actions = el('footer', 'actions');
    for (const [name, label, callback] of [['weekend', 'See the weekend', options.onWeekend], ['travel', 'Getting there', options.onTravel]]) {
      if (typeof callback === 'function') actions.append(button(name, label, () => { close(true); callback(); }));
    }
    // What this is, and that it is not the last one. The page for the day itself needs neither.
    if (key !== 'today') body.append(el('p', 'about', root.sjCalendar.welcome(key, now(), resident)));
    dialog.append(head, body);
    if (actions.childElementCount) dialog.append(actions);
    const dispose = key === 'pass' ? pass(body, sj, options, resident, now) :
      key === 'today' ? today(body, sj.words, resident, now) : estate(body, sj.words, resident);
    active = { dialog, dispose, trigger };
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(true); });
    dialog.addEventListener('close', () => { if (active?.dialog === dialog) close(true); });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = dialog.querySelectorAll('button, a[href], details:not([hidden]) summary, [tabindex="0"]');
      const last = controls[controls.length - 1];
      if (event.shiftKey ? document.activeElement === exit : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : exit).focus();
      }
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(true);
    });
    first.append(dialog);
    dialog.showModal();
    exit.focus({ preventScroll: true });
    return true;
  }
  root.sjVisit = { open, close, warm, daysFor, arrivalFor, delay };
})(window);
