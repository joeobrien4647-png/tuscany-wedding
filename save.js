// Save to your phone: a small button on the main screen, and the guide it opens for the phone in the guest's hand.
// The words of the steps live with the same answer in Questions (faq.js), so the two never disagree.
(function (root) {
  'use strict';
  const saved = 'sj-saved-to-phone';
  let done = false, current = null;

  // Opened from its own icon there is nothing left to save, and no browser buttons to point at.
  const fromIcon = () => root.navigator.standalone === true || root.matchMedia('(display-mode: standalone)').matches;
  const phone = () => fromIcon() ? '' : root.sjFAQ.phone();
  const finished = () => { try { return done || root.localStorage.getItem(saved) === 'yes'; } catch { return done; } };
  const wanted = () => !!phone() && !finished();

  // What to look for on the phone, drawn dark on paper so it reads as a picture and not as one of our own buttons.
  const word = (x, y) => '<text x="' + x + '" y="' + y + '" text-anchor="middle" fill="currentColor" stroke="none">Add</text>';
  const drawings = {
    share: '<path d="M24 22h-4.5a3 3 0 0 0-3 3v19a3 3 0 0 0 3 3h25a3 3 0 0 0 3-3V25a3 3 0 0 0-3-3H40M32 36V12m-7.5 7.5L32 12l7.5 7.5"/>',
    plus: '<rect x="15" y="15" width="34" height="34" rx="8"/><path d="M32 23.5v17M23.5 32h17"/>',
    lines: '<path d="M16 20h32M16 32h32M16 44h32"/>',
    dots: '<g fill="currentColor" stroke="none"><circle cx="32" cy="17" r="4"/><circle cx="32" cy="32" r="4"/><circle cx="32" cy="47" r="4"/></g>',
    add: word(32, 39),
    switch: '<rect x="14" y="10" width="36" height="20" rx="10" fill="#8f897b" stroke="none"/><circle cx="24" cy="20" r="7.5" fill="#fff" stroke="none"/>' + word(32, 53)
  };
  const icon = '<svg class="gp-line" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 3.5H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-14a2 2 0 0 0-2-2h-1M12 2v11M8.5 9.5 12 13l3.5-3.5M10.5 18h3"/></svg>';

  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = 'sv-' + cls;
    if (tag === 'button') el.type = 'button';
    if (text) el.textContent = text;
    return el;
  };

  // On an iPhone the icon keeps the address the page has at that moment. While the guide is open that is the household's
  // own link, so the icon still opens the invitation after Safari has cleared what it kept for this site. The manifest
  // steps aside too, because it names a plain address of its own. The link is only ever in the address bar, and ?saved=1
  // before it says the guest has come from the icon (personal-link.js). sjLent tells a reload of this page from that.
  function lendLink() {
    const plain = root.location.pathname;
    const manifest = document.querySelector('link[rel=manifest]');
    let over = false, lent = false;
    const late = new Promise(resolve => root.setTimeout(resolve, 4000));
    Promise.race([root.sjAccess?.ownLink?.(), late]).then(link => {
      if (over || !link) return;
      lent = true;
      manifest?.remove();
      root.history.replaceState({ ...root.history.state, sjLent: true }, '', plain + '?saved=1#invite=' + link);
    }).catch(() => {/* The plain address still opens the site. */});
    return () => {
      over = true;
      if (!lent) return;
      if (manifest) document.head.append(manifest);
      const { sjLent, ...kept } = root.history.state || {};
      if (root.location.hash) root.history.replaceState(kept, '', plain);
      // Closed with the browser's Back, the link is one step ahead. A clean entry takes its place, and navigation.js
      // steps back from it.
      else root.history.pushState({ ...kept, sjGuestPanel: true }, '', plain);
    };
  }

  function step({ title, hints, draw }, number) {
    const row = make('li', 'step');
    const words = make('div', 'words');
    words.append(make('p', 'title', title), ...hints.map(line => make('p', 'hint', line)));
    const picture = make('span', 'picture');
    picture.dataset.draw = draw;
    picture.setAttribute('aria-hidden', 'true');
    picture.innerHTML = '<svg viewBox="0 0 64 64" focusable="false">' + drawings[draw] + '</svg>';
    row.append(make('span', 'number', String(number)), words, picture);
    return row;
  }

  function open(from) {
    const kind = phone();
    if (!kind || current) return;
    const { guide, seal, clip } = root.sjFAQ.saving(kind);
    const dialog = make('dialog', 'guide');
    dialog.setAttribute('aria-labelledby', 'sv-heading');
    const head = make('header', 'head');
    const heading = make('h2', 'heading', 'Save to your phone');
    heading.id = 'sv-heading';
    heading.tabIndex = -1;
    const shut = make('button', 'close', 'Close');
    head.append(heading, shut);

    const body = make('div', 'body');
    const steps = make('ol', 'steps');
    steps.setAttribute('role', 'list');
    steps.append(...guide.map((one, i) => step(one, i + 1)));
    const last = make('p', 'seal');
    const stamp = make('img', 'stamp');
    stamp.src = '/apple-touch-icon.png';
    stamp.alt = '';
    last.append(stamp, make('span', 'look', seal));
    body.append(make('p', 'why', 'One tap and you’re back here, no link to find'), steps, last);
    // Only Safari and Chrome have a clip: anybody else would be shown a browser that is not theirs.
    const film = clip && root.sjFAQ.film(clip);
    if (film) {
      const watch = make('figure', 'watch');
      film.className = 'sv-film';
      watch.append(make('figcaption', 'caption', 'Or watch how it’s done'), film);
      body.append(watch);
    }

    const foot = make('footer', 'foot');
    const later = make('button', 'later', 'Not now');
    const finish = make('button', 'done', 'Done, it’s on my phone');
    foot.append(later, finish);
    dialog.append(head, body, foot);

    let giveBack = () => {};
    const dismiss = () => {
      if (current !== dismiss) return;
      current = null;
      giveBack();
      film?.pause();
      if (dialog.open) dialog.close();
      dialog.remove();
      const next = from?.isConnected ? from : document.querySelector('#first .fh-faq');
      next?.focus({ preventScroll: true });
    };
    shut.addEventListener('click', dismiss);
    later.addEventListener('click', dismiss);
    finish.addEventListener('click', () => {
      done = true;
      try { root.localStorage.setItem(saved, 'yes'); } catch {/* Hidden until this page is closed. */}
      const pill = document.querySelector('#first .sv-pill');
      pill?.parentElement.removeAttribute('data-save');
      pill?.remove();
      dismiss();
      root.sjFirst.home.toast('All done. You’ll find these steps again in FAQs', 4500);
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('close', dismiss);
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      dismiss();
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
    });

    current = dismiss;
    document.getElementById('first').append(dialog);
    dialog.showModal();
    // The heading, not Close: an iPhone would draw a box round Close as if it were the thing to tap.
    heading.focus({ preventScroll: true });
    if (kind === 'iphone') giveBack = lendLink();
  }

  // The button sits opposite the sound button, on a phone that has not saved the site yet.
  function offer(cover) {
    if (!wanted()) return;
    const pill = make('button', 'pill');
    pill.innerHTML = icon + '<span class="sv-label"><span>Save to</span> <span>phone</span></span>';
    pill.setAttribute('aria-haspopup', 'dialog');
    pill.addEventListener('click', () => open(pill));
    cover.dataset.save = '';
    cover.append(pill);
  }
  root.sjSave = { offer, open, close: () => current?.(), phone, wanted, drawings };
})(window);
