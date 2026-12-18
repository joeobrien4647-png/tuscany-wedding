// The reply: "Are you coming?", its answers, and the quiet screens around it (can't come, already replied, replies
// closed, no link, one moment). One screen shows at a time, over the minute's stage; every word is set with textContent.
// show({ root, ctx, mode, onSaved }) with mode 'ask' | 'closed' | 'nolink' | 'cantcome' | 'already', plus 'wait'
// (with onRetry and failed) for app.js, and 'change' (reads the household again, then asks) for the Reply card.
// ask also takes onWatch, a way to watch the invitation again.
(function (root) {
  'use strict';
  const HOME_AFTER_MS = 3200, HOME_AFTER_REDUCED_MS = 900, ALREADY_MS = 2400, WAIT_MS = 15000;
  // On a slow read keep the draft, so an unseen reply cannot be overwritten.
  const FRESH_MS = 4000;

  // who: 'all', 'none', or the index of the one person coming. Never an empty coming, never a yes with nobody coming.
  function replyFor(people, who) {
    const count = Array.isArray(people) ? people.length : 0;
    const everyone = value => Array.from({ length: Math.max(1, count) }, () => value);
    if (who === 'all') return { answer: 'yes', coming: everyone(true) };
    if (who === 'none') return { answer: 'no', coming: everyone(false) };
    if (Number.isInteger(who) && who >= 0 && who < count) {
      const coming = everyone(false);
      coming[who] = true;
      return { answer: 'yes', coming };
    }
    return null;
  }

  function groupReply(people, picks) {
    if (!Array.isArray(people) || people.length < 3 || people.length > 8 ||
        !Array.isArray(picks) || picks.length !== people.length ||
        !Array.from(picks).every(v => typeof v === 'boolean') || !picks.some(Boolean)) return null;
    return { answer: 'yes', coming: picks.slice() };
  }

  // Fireworks only for a new yes: a yes saved again (say, only one of a couple now coming) stays quiet.
  const firstYes = (before, choice) => !!choice && choice.answer === 'yes' && !(before && before.answer === 'yes');

  // Where Back on the asked-again question returns to: the screen whose change control was tapped
  // ('change' is the Reply card on the home screen). A wait in between keeps the origin it was given.
  const changeOrigin = (mode, backTo) => backTo || (mode === 'change' ? 'home' : mode);

  // A reply as it matters for a partner's change: who is coming, not when it was saved.
  const replyKey = r => (r ? JSON.stringify([r.answer, r.coming]) : '');

  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics */ } };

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
  function heading(cls, text) {
    const h = el('h2', cls, text);
    h.tabIndex = -1;
    return h;
  }

  let current = null;

  // Takes the current screen away and stops its timers and any fireworks still running.
  function clear() {
    const fx = root.sjFirst && root.sjFirst.fx;
    if (fx && typeof fx.stop === 'function') fx.stop();
    const r = current;
    current = null;
    if (!r) return;
    r.timers.forEach(t => root.clearTimeout(t));
    if (r.box.parentNode) r.box.parentNode.removeChild(r.box);
  }

  function celebrate(first) {
    if (first.sound) first.sound.chime();
    haptic([12, 50, 18]);
    if (first.fx) first.fx.show();
  }

  function show(opts) {
    const o = opts || {}, first = root.sjFirst || {}, w = first.words;
    const ctx = o.ctx || {};
    if (typeof ctx.now !== 'function') ctx.now = Date.now;
    const invite = ctx.invite || null, people = invite && Array.isArray(invite.people) ? invite.people : [];
    clear();
    const box = el('div', 'fr');
    o.root.appendChild(box);
    o.root.hidden = false;
    const r = { box, timers: [] };
    current = r;
    const live = () => current === r;
    const after = (ms, fn) => { r.timers.push(root.setTimeout(() => { if (live()) fn(); }, ms)); };
    const again = mode => show(Object.assign({}, o, { mode, backTo: null }));
    const open = () => first.repliesOpen(ctx.now());
    // Only the yes screen sets offerFood: home then opens the Reply card, offering the food step, when someone coming
    // has not given theirs yet. The already-replied screen and Back never offer.
    let offerFood = false;
    function goHome() {
      const home = first.home;
      if (!(home && typeof home.show === 'function')) return;
      const offer = offerFood && !!(first.food && first.food.shouldOfferFood(ctx.household, people, ctx.now()));
      clear();
      home.show(offer ? { root: o.root, ctx, open: 'reply' } : { root: o.root, ctx });
    }
    function screen(cls) {
      const s = el('section', 'fm-screen ' + cls);
      box.appendChild(s);
      return s;
    }
    function focus(h) { try { h.focus({ preventScroll: true }); } catch (e) { /* not focusable yet */ } }

    function centre(kicker, title, line) {
      const s = screen('fr-center');
      if (kicker) s.appendChild(el('p', 'fm-kicker', kicker));
      const h = heading('fr-title', title);
      s.appendChild(h);
      if (line) s.appendChild(el('p', 'fm-sub fr-line', line));
      after(30, () => focus(h));
      return s;
    }
    // The change control on the can't-come and already-replied screens: only while replies are open.
    function changeControl(s, label, cls) {
      if (open()) s.appendChild(button(cls, label, changeAnswer));
    }
    // Back to the question with the answer as it is now: a partner may have changed it from their own phone.
    function changeAnswer() {
      if (!invite) return;
      const back = { backTo: changeOrigin(o.mode, o.backTo) };
      show(Object.assign({}, o, back, { mode: 'wait', failed: false, onRetry: changeAnswer }));
      const waiting = current;
      first.store.load(invite.token).then(function (household) {
        if (current !== waiting) return;
        if (household === undefined) { show(Object.assign({}, o, back, { mode: 'wait', failed: true, onRetry: changeAnswer })); return; }
        ctx.household = household;
        show(Object.assign({}, o, back, { mode: 'ask' }));
      });
    }

    const mode = o.mode;
    if (mode === 'ask') return ask();
    if (mode === 'change') return changeAnswer();
    if (mode === 'yes') {
      centre(null, w.yes.title, w.yes.line).classList.add('fr-yes');
      offerFood = true;
      after(reduced() ? HOME_AFTER_REDUCED_MS : HOME_AFTER_MS, goHome);
      return;
    }
    if (mode === 'cantcome') {
      const s = centre(null, w.no.title, open() ? w.no.line : w.closed.message);
      changeControl(s, w.no.again, 'fr-link');
      return;
    }
    if (mode === 'already') {
      const yes = !!(ctx.household && ctx.household.reply && ctx.household.reply.answer === 'yes');
      const s = centre(w.ask.replied, yes ? w.yes.title : w.no.title, open() ? null : w.closed.message);
      changeControl(s, w.ask.change, 'fr-link');
      if (yes) after(ALREADY_MS, goHome);
      return;
    }
    if (mode === 'closed') { centre(null, w.closed.line, w.closed.message); return; }
    if (mode === 'nolink') { centre(w.cover.kicker, w.nolink.line, null).classList.add('fr-nolink'); return; }
    if (mode === 'wait') {
      const s = screen('fr-center fr-wait');
      s.appendChild(el('p', 'fm-sub fr-line', w.wait.line));
      const failedNote = el('p', 'fr-err', w.errors.load);
      failedNote.setAttribute('role', 'alert');
      const retry = button('fr-btn fr-ghost fr-wide', w.errors.retry, () => { if (typeof o.onRetry === 'function') o.onRetry(); });
      // On the way to a change: a way back to where they were, beside Try again.
      const back = o.backTo ? button('fr-link fr-back', w.ask.back, () => { if (o.backTo === 'home') goHome(); else again(o.backTo); }) : null;
      const offerRetry = () => { s.appendChild(failedNote); s.appendChild(retry); if (back) s.appendChild(back); };
      if (o.failed) offerRetry(); else after(WAIT_MS, offerRetry);
      return;
    }

    function ask() {
      const reply = ctx.household && ctx.household.reply;
      let busy = false, last = null;
      const s = screen('fr-ask');
      const panel = el('div', 'fr-panel');
      panel.setAttribute('role', 'group');
      s.appendChild(panel);
      const by = el('p', 'fr-by', first.fill(w.ask.closesNote, { date: first.ukDate(first.REPLIES_CLOSE_MS - 1) }));
      const q = heading('fr-q', w.ask.question);
      q.id = 'fr-q';
      panel.setAttribute('aria-labelledby', 'fr-q');
      panel.appendChild(by);
      panel.appendChild(q);

      const choices = el('div', 'fr-choices');
      const yes = button('fr-btn fr-gold', w.ask.yes, () => send(replyFor(people, 'all'), [yes]));
      const row = el('div', 'fr-row');
      const no = button('fr-btn fr-ghost', w.ask.no, () => send(replyFor(people, 'none'), [no]));
      row.appendChild(no);
      if (first.cards && first.weekendCard && w.weekend.guide) {
        const plan = button('fr-guide', w.weekend.guide.before, () => {
          if (!busy) first.cards.open('weekend', ctx, { from: plan, data: 'before-reply' });
        });
        plan.setAttribute('aria-haspopup', 'dialog');
        choices.appendChild(plan);
      }
      choices.appendChild(yes);
      choices.appendChild(row);
      // Two answers, yes and no. A household of more than one also gets a quiet link for when not all of them can come.
      let onlyOne = null;
      if (people.length > 1) {
        onlyOne = button('fr-link fr-some', w.ask.onlyOne, pickWho);
        choices.appendChild(onlyOne);
      }
      panel.appendChild(choices);

      // A pair can answer in one tap. Larger households confirm the names together.
      const who = el('div', 'fr-who');
      who.hidden = true;
      const list = el('div', 'fr-people');
      if (people.length > 3) list.classList.add('fr-many');
      const group = people.length > 2;
      const picks = people.map((_, i) => !!(reply && reply.answer === 'yes' && reply.coming[i]));
      if (group) { who.classList.add('fr-group'); who.appendChild(el('p', 'fr-pick', w.ask.pick)); }
      const personButtons = people.map((name, i) => {
        const b = button('fr-btn fr-ghost fr-person', name, () => {
          if (busy) return;
          if (!group) return send(replyFor(people, i), [onlyOne, b]);
          picks[i] = !picks[i];
          last = null;
          note.hidden = retry.hidden = true;
          paintGroup();
        });
        list.appendChild(b);
        return b;
      });
      who.appendChild(list);
      const confirm = group && button('fr-btn fr-confirm', '', () => {
        send(groupReply(people, picks), [onlyOne, confirm].concat(personButtons.filter((_, i) => picks[i])));
      });
      if (confirm) who.appendChild(confirm);
      function paintGroup() {
        if (!group) return;
        const total = picks.filter(Boolean).length;
        confirm.textContent = first.fill(w.ask.confirm, { n: total });
        confirm.disabled = busy || !total;
        personButtons.forEach((b, i) => {
          b.classList.toggle('fr-on', picks[i]);
          b.setAttribute('aria-pressed', String(picks[i]));
        });
      }
      who.appendChild(button('fr-link', w.ask.back, () => { if (!busy) showChoices(); }));
      panel.appendChild(who);

      const saving = el('p', 'fr-saving', w.ask.saving);
      saving.setAttribute('role', 'status');
      saving.hidden = true;
      panel.appendChild(saving);
      const note = el('p', 'fr-err');
      note.setAttribute('role', 'alert');
      if (o.changed) note.textContent = w.ask.changed;
      note.hidden = !o.changed;
      const retry = button('fr-link', w.errors.retry, () => { if (last) send(last.reply, last.chosen); });
      retry.hidden = true;
      panel.appendChild(note);
      panel.appendChild(retry);
      if (typeof o.onWatch === 'function') panel.appendChild(button('fr-link fr-watch', w.ask.watchAgain, () => { if (!busy) o.onWatch(); }));
      // Asked again from a change control: a way back to where they were, saving nothing.
      let backBtn = null;
      if (o.backTo) {
        backBtn = button('fr-link fr-back', w.ask.back, goBack);
        panel.appendChild(backBtn);
      }
      function goBack() {
        if (busy) return;
        if (o.backTo === 'home') { goHome(); return; }
        again(o.backTo);
      }

      const all = [yes, no].concat(onlyOne ? [onlyOne] : [], personButtons, confirm ? [confirm] : []);
      function mark(chosen) {
        all.forEach(b => { b.classList.remove('fr-on'); b.removeAttribute('aria-pressed'); });
        chosen.filter(Boolean).forEach(b => { b.classList.add('fr-on'); b.setAttribute('aria-pressed', 'true'); });
      }
      function pickWho() {
        if (busy) return;
        if (backBtn) backBtn.hidden = true;
        choices.hidden = true; who.hidden = false;
        paintGroup();
        q.textContent = w.ask.who;
        focus(q);
      }
      function showChoices() {
        last = null;
        retry.hidden = note.hidden = true;
        who.hidden = true; choices.hidden = false;
        if (backBtn) backBtn.hidden = false;
        q.textContent = w.ask.question;
        focus(q);
      }

      // The answer already given, when they come back to change it.
      if (reply) {
        const someone = Array.isArray(reply.coming) ? reply.coming.indexOf(true) : -1;
        const partly = reply.answer === 'yes' && onlyOne && reply.coming.some(c => !c);
        if (reply.answer === 'no') mark([no]);
        else if (partly) mark([onlyOne, personButtons[someone]]);
        else mark([yes]);
      }

      function send(choice, chosen) {
        if (busy || !choice || !people.length) return;   // no people list: nothing to say who is coming
        if (!open()) { again('closed'); return; }
        busy = true;
        last = { reply: choice, chosen };
        mark(chosen);
        note.hidden = true; retry.hidden = true; saving.hidden = false;
        all.forEach(b => { b.disabled = true; });
        chosen.filter(Boolean).forEach(b => { b.classList.add('fr-busy'); b.setAttribute('aria-busy', 'true'); });
        panel.setAttribute('aria-busy', 'true');
        const token = invite ? invite.token : '';
        // Recheck a partner's response just before saving. Keep the draft if that read fails.
        function finishSaving() {
          busy = false;
          saving.hidden = true;
          all.forEach(b => { b.classList.remove('fr-busy'); b.removeAttribute('aria-busy'); b.disabled = false; });
          panel.removeAttribute('aria-busy');
        }
        readFresh(token).then(function (household) {
          if (!live()) return;
          if (!open()) { again('closed'); return; }
          if (household === undefined) {
            finishSaving();
            note.textContent = w.ask.check;
            note.hidden = retry.hidden = false;
            return;
          }
          const stored = replyKey(household && household.reply);
          if (stored !== replyKey(reply) && stored !== replyKey(choice)) {
            ctx.household = household;
            show(Object.assign({}, o, { mode: 'ask', changed: true }));
            return;
          }
          ctx.household = stored === replyKey(reply) ? household : Object.assign({}, household, { reply });
          first.store.saveReply(token, choice).then(function (ok) {
            if (!live()) return;
            finishSaving();
            if (!ok) {
              note.textContent = w.errors.save;
              note.hidden = false;
              retry.hidden = false;
              return;
            }
            saved(choice);
          });
        });
      }
      function readFresh(token) {
        return new Promise(function (resolve) {
          const timer = root.setTimeout(() => resolve(undefined), FRESH_MS);
          const done = household => { root.clearTimeout(timer); resolve(household); };
          let read;
          try { read = first.store.load(token); } catch (e) { read = undefined; }
          Promise.resolve(read).then(done, () => done(undefined));
        });
      }
      function saved(choice) {
        const was = ctx.household, before = was && was.reply;
        const next = Object.assign({}, was, { reply: { answer: choice.answer, coming: choice.coming, at: ctx.now() } });
        if (choice.answer !== 'yes') {
          // A no takes the household's songs off the board (the list, then its board entry); the board code stays.
          // Not waited for: the can't-come screen repairs a clear that failed, on the next visit.
          delete next.songs;
          const token = invite ? invite.token : '';
          if (first.store && typeof first.store.clearSongsIfAny === 'function') Promise.resolve().then(() => first.store.clearSongsIfAny(token, was)).catch(() => false);
        }
        ctx.household = next;
        if (typeof o.onSaved === 'function') o.onSaved(ctx.household.reply);
        if (choice.answer !== 'yes') {
          if (first.sound) first.sound.pop(0.7);
          again('cantcome');
          return;
        }
        again('yes');
        if (firstYes(before, choice)) celebrate(first);
      }
      after(30, () => focus(q));
    }
  }

  const api = { replyFor, groupReply, firstYes, changeOrigin, reply: { show, clear } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
