// The invitation's sound: its own opening music through Web Audio so it can fade, plus a few synthesised touches.
// Ported from the first-minute prototype. Safe before any tap: until the browser allows audio, every call is silent.
(function (root) {
  'use strict';
  const MUSIC_SRC = 'audio/first-opening.mp3';   // made for the opening; the old storybook keeps the film's track
  const KEY = 'sj-first-sound';
  const hasDom = typeof document !== 'undefined';
  const read = k => { try { return root.localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) { /* not remembered on this phone */ } };

  let el = null, ac = null, master = null, mg = null, wired = false, wanted = false, ducked = false, noiseBuf = null;
  let isOn = read(KEY) !== 'off';

  const saveData = () => { try { return !!(root.navigator.connection && root.navigator.connection.saveData); } catch (e) { return false; } };
  // The track is made, and fetched, only when it is about to be needed: a minute about to play, or the first unlock.
  // With Save-Data on it is never fetched ahead; it loads when it plays.
  function media() {
    if (!el && hasDom) {
      el = new Audio();
      el.preload = saveData() ? 'none' : 'auto';
      el.onended = el.onerror = inactive;
      el.src = MUSIC_SRC;
    }
    return el;
  }
  function prepare() { media(); }
  // Browsers refuse audio until a tap; where the browser can say so, wait for one instead of making a context it will block.
  const tapped = () => !(root.navigator && root.navigator.userActivation && !root.navigator.userActivation.hasBeenActive);

  function ctx() {
    if (ac) return ac;
    if (!tapped()) return null;
    try { if (root.navigator.audioSession) root.navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try { ac = new AC(); master = ac.createGain(); master.gain.value = isOn ? 1 : 0; master.connect(ac.destination); } catch (e) { ac = null; }
    return ac;
  }
  function unlock() { media(); const c = ctx(); if (c && c.state !== 'running' && c.resume) c.resume().catch(() => {}); }
  function inactive(error) {
    if (error && error.name === 'AbortError') return;
    wanted = false;
    if (hasDom && document.dispatchEvent) document.dispatchEvent(new Event('sj-music-change'));
  }
  function play(m) { try { const p = m.play(); if (p && p.catch) p.catch(inactive); } catch (e) { inactive(e); } }
  function music() {
    const m = media();
    if (!m) return;
    const c = ctx();
    wanted = true;
    ducked = false;
    if (c && !wired) {
      try { const src = c.createMediaElementSource(m); mg = c.createGain(); mg.gain.value = 0.0001; src.connect(mg); mg.connect(master); wired = true; } catch (e) { mg = null; }
    }
    try { m.currentTime = 0; } catch (e) { /* not loaded yet */ }
    if (!mg) { m.muted = !isOn; try { m.volume = 0.5; } catch (e) { /* iOS keeps its own volume */ } }
    play(m);
    if (mg) { const t = c.currentTime; mg.gain.cancelScheduledValues(t); mg.gain.setValueAtTime(0.0001, t); mg.gain.exponentialRampToValueAtTime(0.42, t + 2.6); }
  }
  function quiet() {
    wanted = false;
    ducked = false;
    if (mg && ac) mg.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25);
    root.setTimeout(() => { if (!wanted && el) el.pause(); }, 1400);
  }
  // A song preview over the music: duck(true) fades the music out and pauses it once faded (at once without Web Audio);
  // duck(false) plays it on from where it was and fades it back in, only while the music is wanted.
  function duck(down) {
    if (down) {
      if (ducked) return;
      ducked = true;
      if (!el) return;
      if (mg && ac) {
        const t = ac.currentTime;
        mg.gain.cancelScheduledValues(t); mg.gain.setValueAtTime(mg.gain.value, t); mg.gain.setTargetAtTime(0.0001, t, 0.25);
        root.setTimeout(() => { if (ducked && el) el.pause(); }, 1400);
      } else el.pause();
      return;
    }
    if (!ducked) return;
    ducked = false;
    // While the page is hidden the music stays paused; the visibility handler plays it on when the guest comes back.
    if (!wanted || !el || (hasDom && document.hidden)) return;
    unlock();
    play(el);
    if (mg && ac) { const t = ac.currentTime; mg.gain.cancelScheduledValues(t); mg.gain.setValueAtTime(0.0001, t); mg.gain.exponentialRampToValueAtTime(0.42, t + 1.6); }
  }
  function tone(freq, t0, dur, vol, type) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, freq, q, vol, type) {
    if (!ac) return;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0, Math.random() * 0.4); s.stop(t0 + dur + 0.05);
  }
  function crack() { if (!ctx()) return; const t = ac.currentTime + 0.01; noise(t, 0.06, 2800, 1.4, 0.55); noise(t + 0.025, 0.14, 950, 0.9, 0.4); tone(96, t, 0.3, 0.3); noise(t + 0.1, 1.3, 6000, 0.5, 0.045, 'highpass'); }
  function chime() { if (!ctx()) return; const t = ac.currentTime + 0.01; [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.075, 1.5, 0.075)); }
  function pop(v) { if (!ctx()) return; const k = v || 1, t = ac.currentTime + 0.005; tone(660, t, 0.14, 0.06 * k, 'triangle'); noise(t, 0.05, 3200, 1, 0.07 * k); }
  function boom() { if (!ac) return; const t = ac.currentTime + 0.005; noise(t, 0.6, 260, 0.7, 0.2, 'lowpass'); noise(t + 0.06, 1.1, 4200, 0.5, 0.035, 'highpass'); }
  function toggle() {
    // A saved preference must not make silent autoplay look or sound enabled.
    const start = !wanted;
    isOn = start || !isOn; write(KEY, isOn ? 'on' : 'off');
    if (master && ac) master.gain.setTargetAtTime(isOn ? 1 : 0, ac.currentTime, 0.06);
    if (!mg && el) el.muted = !isOn;
    if (start) music();
    else if (ducked && isOn) duck(false);
    return isOn;
  }
  const on = () => wanted && isOn;

  if (hasDom) {
    document.addEventListener('visibilitychange', () => {
      if (!el) return;
      if (document.hidden) { if (wanted) el.pause(); return; }
      if (wanted && !ducked) { unlock(); play(el); }
    });
  }

  const api = { sound: { prepare, unlock, music, quiet, duck, crack, chime, pop, boom, toggle, on } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The invitation's light: gold dust when a seal cracks, and the fireworks run. Ported from the first-minute prototype.
// Draws on the canvas the minute hands it with attach(canvas); before that, and with reduced motion, it draws nothing.
(function (root) {
  'use strict';
  let c = null, g = null, W = 0, H = 0, parts = [], raf = 0, last = 0, listening = false, timers = [];
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const boom = () => { const s = root.sjFirst && root.sjFirst.sound; if (s) s.boom(); };

  function size() {
    if (!c) return;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    W = root.innerWidth; H = root.innerHeight;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Stops everything: rockets still waiting to launch, the frame loop and every spark, and clears the canvas.
  function stop() {
    timers.forEach(t => root.clearTimeout(t)); timers = [];
    if (raf) { root.cancelAnimationFrame(raf); raf = 0; }
    last = 0; parts = [];
    if (g) g.clearRect(0, 0, W, H);
  }
  function attach(canvas) {
    const ok = canvas && canvas.getContext && canvas.getContext('2d');
    stop();
    c = ok ? canvas : null; g = ok || null;
    if (!c) return;
    if (!listening) { root.addEventListener('resize', size); listening = true; }
    size();
  }
  function add(p) { if (!c) return; parts.push(p); if (!raf) raf = root.requestAnimationFrame(loop); }
  function loop(now) {
    const dt = last ? Math.min(2.5, (now - last) / 16.67) : 1; last = now;
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      const dr = Math.pow(p.drag, dt);
      p.vx *= dr; p.vy = p.vy * dr + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
      if (p.rocket) {
        if (p.y <= p.ty || p.vy > -0.6) { parts.splice(i, 1); burst(p.x, p.y, p.h); boom(); continue; }
        if (Math.random() < 0.7) add({ x: p.x, y: p.y + 4, vx: (Math.random() - 0.5) * 0.7, vy: Math.random() * 0.9, drag: 0.92, grav: 0.03, life: 0.7, decay: 0.035, r: 1.3, h: 38, s: 90, l: 72, trail: 1 });
      }
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      const a = p.life < 0.35 ? p.life / 0.35 : 1;
      const tw = p.twinkle ? 0.5 + 0.5 * Math.sin(now / 38 + p.seed) : 1;
      g.strokeStyle = 'hsla(' + p.h + ',' + p.s + '%,' + p.l + '%,' + (a * tw).toFixed(3) + ')';
      g.lineWidth = p.r;
      g.beginPath(); g.moveTo(p.x - p.vx * p.trail, p.y - p.vy * p.trail); g.lineTo(p.x + 0.01, p.y + 0.01); g.stroke();
    }
    if (parts.length) raf = root.requestAnimationFrame(loop); else { raf = 0; last = 0; g.clearRect(0, 0, W, H); }
  }
  function dust(x, y) {
    if (reduced()) return;
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.4 + Math.random() * 6;
      add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.4, drag: 0.94, grav: 0.07, life: 1, decay: 0.011 + Math.random() * 0.018, r: 1 + Math.random() * 2.3, h: 36 + Math.random() * 14, s: 85, l: 62 + Math.random() * 22, trail: 1.3, twinkle: true, seed: Math.random() * 99 });
    }
  }
  function burst(x, y, hue) {
    if (reduced()) return;
    const n = 110, base = 3.5 + Math.random() * 1.8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.09, sp = base * (0.72 + Math.random() * 0.38);
      add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.964, grav: 0.045, life: 1, decay: 0.0085 + Math.random() * 0.006, r: 1.5 + Math.random() * 1.3, h: hue + Math.random() * 14 - 7, s: hue > 300 ? 70 : 88, l: 64 + Math.random() * 20, trail: 2.6, twinkle: Math.random() < 0.35, seed: Math.random() * 99 });
    }
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, sp = Math.random() * 1.5;
      add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 0.9, grav: 0.01, life: 1, decay: 0.05, r: 3.4, h: 45, s: 100, l: 92, trail: 0.5 });
    }
  }
  function show() {
    stop();
    if (reduced() || !c) return;
    const plan = [[0.3, 0.24, 40], [0.72, 0.18, 28], [0.5, 0.33, 48], [0.2, 0.4, 350], [0.8, 0.38, 42]];
    plan.forEach((p, i) => timers.push(root.setTimeout(() => {
      add({ rocket: true, x: W * p[0], y: H + 8, ty: H * p[1], vx: (Math.random() - 0.5) * 0.6, vy: -(13 + H * 0.012), drag: 0.995, grav: 0.3, life: 9, decay: 0, r: 2.4, h: p[2], s: 90, l: 80, trail: 1.6 });
    }, i * 200)));
  }

  const api = { fx: { attach, dust, burst, show, stop } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// An arriving guest sees their name on the moving drive. The seal stays available for
// reduced motion, data saver and autoplay restrictions. The night scene stays behind the reply.
(function (root) {
  'use strict';
  const VIDEO_SRC = 'video/drive-hero-open-720.mp4';   // the first five seconds of drive-hero-720: the estate covers the drive 4.5 s in
  const POSTER_SRC = 'video/drive-hero-poster.jpg';
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const NAME_MAX = 60;
  const END_MS = 11000;   // the prototype ended at 9500, under a second after the last day had settled: too short to read four

  // The name for the cover, as plain text: '' when there is none.
  function coverLine(invite) {
    const display = invite && typeof invite.display === 'string' ? invite.display.replace(/\s+/g, ' ').trim() : '';
    return display.slice(0, NAME_MAX).trim();
  }
  const nameSize = text => (text.length > 26 ? 'longer' : text.length > 13 ? 'long' : '');

  const svg = (inner, w) => '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const ICON = {
    soundOn: svg('<path d="M4 9.5h3.6L12.5 5.5v13l-4.9-4H4z"/><path d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a7.8 7.8 0 0 1 0 11.2"/>'),
    soundOff: svg('<path d="M4 9.5h3.6L12.5 5.5v13l-4.9-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>')
  };
  const SEAL_VIEW = 'viewBox="-20 -20 240 240" aria-hidden="true" focusable="false"';
  const CRACK = 'M102 4 L95 30 L106 53 L94 78 L105 99 L95 123 L107 147 L96 171';

  // A seal ready to break: its two halves, cut along the crack, and the line of light that runs down it.
  const sealHalves = (art, view) =>
    '<span class="fm-half fm-half-l"><svg ' + view + '><g clip-path="url(#fm-c-l)">' + art + '</g></svg></span>' +
    '<span class="fm-half fm-half-r"><svg ' + view + '><g clip-path="url(#fm-c-r)">' + art + '</g></svg></span>' +
    '<svg class="fm-crack" ' + view + '><path class="fm-crack-path" d="' + CRACK + ' L103 196" fill="none" stroke="#ffe0a8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Every seal on the site breaks this way. size is its width next to the cover's, so a small one does not fly apart.
  function crackSeal(seal, anim, still, size = 1) {
    const q = sel => seal.querySelector(sel);
    const crack = q('.fm-crack-path');
    let len = 200;
    try { len = crack.getTotalLength(); } catch (e) { /* keep the estimate */ }
    crack.style.strokeDasharray = String(len);
    anim(q('.fm-crack'), [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 560, easing: 'linear' });
    anim(crack, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 200, easing: 'ease-out' });
    const fall = side => still ? [{ opacity: 1 }, { opacity: 0 }] : [
      { opacity: 1, transform: 'none' },
      { opacity: 1, transform: 'translate(' + side * 7 * size + 'px, ' + -2 * size + 'px) rotate(' + side * 5 + 'deg)', offset: 0.2 },
      { opacity: 0, transform: 'translate(' + side * 52 * size + 'px, ' + 130 * size + 'px) rotate(' + side * 40 + 'deg)' }
    ];
    anim(q('.fm-half-l'), fall(-1), { duration: 1050, delay: 120, easing: 'cubic-bezier(.45,0,.7,.25)' });
    anim(q('.fm-half-r'), fall(1), { duration: 1050, delay: 120, easing: 'cubic-bezier(.45,0,.7,.25)' });
  }

  // Fixed markup only: every word is set afterwards with textContent.
  const MARKUP = [
    '<svg class="fm-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>',
    '<radialGradient id="fm-wax" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="#c9573f"/><stop offset=".38" stop-color="#9a2c21"/><stop offset=".8" stop-color="#5e1510"/><stop offset="1" stop-color="#3e0b08"/></radialGradient>',
    '<radialGradient id="fm-well" cx="62%" cy="66%" r="72%"><stop offset="0" stop-color="#a8372b"/><stop offset="1" stop-color="#6b1a13"/></radialGradient>',
    '<linearGradient id="fm-gild" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbeac0"/><stop offset=".5" stop-color="#ddb66a"/><stop offset="1" stop-color="#9c7130"/></linearGradient>',
    '<clipPath id="fm-c-l"><path d="M-30 -30 L102 -30 L' + CRACK.slice(1) + ' L103 230 L-30 230 Z"/></clipPath>',
    '<clipPath id="fm-c-r"><path d="M230 -30 L102 -30 L' + CRACK.slice(1) + ' L103 230 L230 230 Z"/></clipPath>',
    '<g id="fm-seal-art"><g id="fm-seal-wax"><path id="fm-seal-blob" fill="url(#fm-wax)" d="M100 6 A94 94 0 1 1 99.9 6 Z"/>',
    '<circle cx="100" cy="100" r="64" fill="url(#fm-well)"/>',
    '<circle cx="101.2" cy="101.6" r="64" fill="none" stroke="#3c0a07" stroke-opacity=".55" stroke-width="2.6"/>',
    '<circle cx="99" cy="98.8" r="64" fill="none" stroke="#ee9479" stroke-opacity=".32" stroke-width="1.4"/>',
    '<circle cx="100" cy="100" r="55" fill="none" stroke="#561209" stroke-opacity=".5" stroke-width="1.1" stroke-dasharray="1.4 3.4"/>',
    '</g><g font-family="\'Bodoni Moda\', Didot, \'Times New Roman\', serif" font-style="italic" font-weight="500" font-size="48" text-anchor="middle">',
    '<text x="101.5" y="117.6" fill="#330805" fill-opacity=".6">S&amp;J</text><text x="99" y="115" fill="#ef8d70" fill-opacity=".42">S&amp;J</text><text x="100" y="116.2" fill="#8c241b">S&amp;J</text>',
    '</g></g></defs></svg>',
    '<div class="fm-stage" aria-hidden="true">',
    '<div class="fm-layer fm-cover-bg"></div>',
    '<video class="fm-layer fm-media fm-drive" muted playsinline preload="none" disablepictureinpicture></video>',
    '<div class="fm-layer fm-media fm-still fm-estate"></div>',
    '<div class="fm-layer fm-media fm-still fm-night"></div>',
    '<div class="fm-layer fm-shade"></div><div class="fm-layer fm-vignette"></div><div class="fm-layer fm-flash"></div>',
    '<canvas class="fm-layer fm-fx"></canvas><div class="fm-layer fm-grain"></div>',
    '</div>',
    '<section class="fm-screen fm-cover">',
    '<div class="fm-cover-top"><p class="fm-kicker fm-cover-kicker"></p><p class="fm-for"></p><h1 class="fm-name"></h1></div>',
    '<div class="fm-seal-wrap"><button class="fm-seal" type="button"><span class="fm-seal-press">',
    '<svg class="fm-seal-whole" ' + SEAL_VIEW + '><use href="#fm-seal-art"/></svg>',
    sealHalves('<use href="#fm-seal-art"/>', SEAL_VIEW),
    '</span></button><p class="fm-hint"></p></div>',
    '<p class="fm-foot"></p>',
    '</section>',
    '<section class="fm-screen fm-reveal" hidden>',
    '<div class="fm-scene fm-s1"><p class="fm-kicker"></p><h2 class="fm-big"></h2><p class="fm-sub"></p></div>',
    '<div class="fm-scene fm-s2"><p class="fm-kicker"></p><h2 class="fm-big"></h2></div>',
    '<div class="fm-scene fm-s3"><p class="fm-kicker"></p><ol class="fm-days"></ol></div>',
    '</section>',
    '<button class="fm-round fm-sound" type="button"></button>',
    '<button class="fm-round fm-pause" type="button" hidden></button>',
    '<button class="fm-skip" type="button"><span class="fm-skip-t"></span>' + svg('<path d="M9 6l6 6-6 6"/>', 14) + '</button>'
  ].join('');

  // A wax blob with a slightly uneven edge (the same seed every time).
  function blobPath() {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const n = 40, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const bulge = Math.max(0, Math.sin(a * 3 + 0.8)) * 0.035 + Math.max(0, Math.sin(a * 7 + 2.1)) * 0.02;
      const r = 92 * (1 + (rnd() - 0.5) * 0.045 + bulge);
      pts.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r]);
    }
    const f = v => v.toFixed(1);
    let d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + 'Z';
  }

  // Film grain: a small noise tile, made once.
  let grainUrl = null;
  function grain() {
    if (grainUrl !== null) return grainUrl;
    grainUrl = '';
    try {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), img = g.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      g.putImageData(img, 0, 0);
      grainUrl = c.toDataURL();
    } catch (e) { /* no grain, still fine */ }
    return grainUrl;
  }

  const silent = { prepare() {}, unlock() {}, music() {}, quiet() {}, crack() {}, chime() {}, pop() {}, boom() {}, toggle() { return false; }, on() { return false; } };
  const still = { attach() {}, dust() {}, burst() {}, show() {} };
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics in this browser */ } };
  const saveData = () => { try { return !!(root.navigator.connection && root.navigator.connection.saveData); } catch (e) { return false; } };

  let current = null;

  function stop() {
    const r = current;
    if (!r) return;
    current = null;
    r.dispose();
    r.later.forEach(t => root.clearTimeout(t));
    r.anims.forEach(a => { try { a.cancel(); } catch (e) { /* already gone */ } });
    // A detached video keeps downloading while it has a src: take it away and reset the element.
    try { r.drive.pause(); r.drive.removeAttribute('src'); r.drive.load(); } catch (e) { /* nothing playing */ }
    r.sound.quiet();
    if (r.box.parentNode) r.box.parentNode.removeChild(r.box);
  }

  function play(opts) {
    const o = opts || {};
    const first = root.sjFirst || {};
    const w = first.words;
    const S = first.sound || silent, F = first.fx || still;
    const host = o.root;
    stop();


    const box = document.createElement('div');
    box.className = 'fm';
    box.innerHTML = MARKUP;
    host.insertBefore(box, host.firstChild);
    host.hidden = false;

    const q = sel => box.querySelector(sel);
    const REDUCE = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const r = { box, timers: [], later: [], anims: [], opened: false, done: false, sound: S, drive: q('.fm-drive') };
    current = r;
    const live = () => current === r;
    // Preserve the unread portion when a guest backgrounds the page or pauses it.
    let paused = false, held = false, resumeDrive = false;
    function schedule(cue) {
      cue.due = root.performance.now() + cue.left;
      cue.id = root.setTimeout(() => {
        r.timers.splice(r.timers.indexOf(cue), 1);
        if (live() && !r.done) cue.fn();
      }, cue.left);
    }
    function at(ms, fn) {
      const cue = { left: ms, fn };
      r.timers.push(cue);
      if (!held) schedule(cue);
    }
    const later = (ms, fn) => { r.later.push(root.setTimeout(() => { if (live()) fn(); }, ms)); };
    const clearTimers = () => { r.timers.forEach(cue => root.clearTimeout(cue.id)); r.timers = []; };

    function anim(el, frames, a) {
      if (!el || !el.animate) return null;
      const made = el.animate(frames, Object.assign({ duration: 600, easing: EASE, fill: 'both' }, a));
      r.anims.push(made);
      return made;
    }
    const fadeIn = (el, d = 900, delay = 0) => anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: d, delay, easing: 'ease' });
    const fadeTo = (el, to, d = 500, delay = 0) => anim(el, [{ opacity: getComputedStyle(el).opacity }, { opacity: to }], { duration: d, delay, easing: 'ease' });
    const rise = (el, delay = 0, d = 800) => anim(el, REDUCE ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: d, delay });
    const settle = (el, delay = 0) => anim(el, REDUCE ? [{ opacity: 0 }, { opacity: 1 }] : [
      { opacity: 0, filter: 'blur(14px)', letterSpacing: '.2em', transform: 'translateY(10px) scale(1.04)' },
      { opacity: 1, filter: 'blur(0px)', letterSpacing: '-.01em', transform: 'none' }
    ], { duration: 1600, delay });
    const drift = (el, from, to, d) => (REDUCE ? null : anim(el, [{ transform: from }, { transform: to }], { duration: d, easing: 'linear' }));

    const cover = q('.fm-cover'), reveal = q('.fm-reveal'), seal = q('.fm-seal'), skip = q('.fm-skip'), soundBtn = q('.fm-sound');
    const pause = q('.fm-pause');
    const stage = q('.fm-stage'), drive = r.drive, estate = q('.fm-estate'), night = q('.fm-night'), coverBg = q('.fm-cover-bg');
    const s1 = q('.fm-s1'), s2 = q('.fm-s2'), s3 = q('.fm-s3');

    // Words, all as text.
    const name = coverLine(o.invite);
    const nameEl = q('.fm-name'), forEl = q('.fm-for');
    q('.fm-cover-kicker').textContent = w.cover.kicker;
    forEl.textContent = w.cover.for;
    forEl.hidden = !name;
    nameEl.textContent = name || w.cover.forNobody;
    const size = nameSize(nameEl.textContent);
    if (size) nameEl.setAttribute('data-size', size);
    seal.setAttribute('aria-label', w.cover.sealLabel);
    q('.fm-hint').textContent = w.cover.hint;
    q('.fm-foot').textContent = w.cover.foot;
    s1.querySelector('.fm-kicker').textContent = w.cover.kicker;
    s1.querySelector('.fm-big').textContent = w.minute.title;
    s1.querySelector('.fm-sub').textContent = w.minute.dates;
    s2.querySelector('.fm-kicker').textContent = w.minute.estateKicker;
    s2.querySelector('.fm-big').textContent = w.minute.estate;
    s3.querySelector('.fm-kicker').textContent = w.minute.weekendKicker;
    const days = s3.querySelector('.fm-days');
    w.weekend.days.forEach(day => {
      const li = document.createElement('li'), d = document.createElement('span'), t = document.createElement('span');
      d.className = 'fm-d'; d.textContent = day.date;
      t.className = 'fm-t'; t.textContent = day.name;
      li.appendChild(d); li.appendChild(t); days.appendChild(li);
    });
    q('.fm-skip-t').textContent = w.minute.skip;
    skip.setAttribute('aria-label', w.minute.skip);

    function soundIcon() {
      const on = S.on();
      soundBtn.innerHTML = on ? ICON.soundOn : ICON.soundOff;
      if (!r.done && !o.quick) {
        const label = document.createElement('span');
        label.textContent = on ? w.minute.mute : w.minute.listen;
        soundBtn.appendChild(label);
      }
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      soundBtn.setAttribute('aria-label', on ? w.minute.soundOn : w.minute.soundOff);
    }
    soundIcon();

    q('#fm-seal-blob').setAttribute('d', blobPath());
    const tile = grain();
    if (tile) q('.fm-grain').style.backgroundImage = 'url(' + tile + ')';
    drive.muted = true;
    F.attach(q('.fm-fx'));

    const automatic = !REDUCE && !saveData();
    const pauseIcon = svg('<path d="M9 5v14M15 5v14"/>');
    const playIcon = svg('<path d="M7 4l12 8-12 8z"/>');
    function updatePause() {
      pause.innerHTML = paused ? playIcon : pauseIcon;
      pause.setAttribute('aria-label', paused ? w.minute.resume : w.minute.pause);
    }
    function playDrive(failed) {
      try {
        const pending = drive.play();
        if (pending && pending.catch) pending.catch(failed);
      } catch (error) { failed(error); }
    }
    function hold() {
      const shouldHold = paused || document.hidden;
      if (held === shouldHold || r.done) return;
      held = shouldHold;
      if (held) {
        for (const cue of r.timers) {
          root.clearTimeout(cue.id);
          cue.left = Math.max(0, cue.due - root.performance.now());
        }
        resumeDrive = !!drive.src && !drive.ended && (!drive.paused || !r.opened);
        drive.pause();
        r.pausedAnims = (box.getAnimations ? box.getAnimations({ subtree: true }) : r.anims)
          .filter(a => a.playState === 'running');
        r.pausedAnims.forEach(a => a.pause());
      } else {
        r.timers.forEach(schedule);
        r.pausedAnims.forEach(a => a.play());
        if (resumeDrive) playDrive(blocked);
      }
    }
    r.dispose = () => {
      clearTimers();
      document.removeEventListener('visibilitychange', hold);
      document.removeEventListener('sj-music-change', soundIcon);
    };
    document.addEventListener('sj-music-change', soundIcon);
    pause.addEventListener('click', () => {
      paused = !paused;
      updatePause();
      hold();
      if (S.duck) S.duck(paused);
    });
    let warmed = false;
    function warm() {
      if (warmed || !live()) return;
      warmed = true;
      stage.classList.add('fm-ready');
      drive.poster = POSTER_SRC;
      if (automatic) { drive.preload = 'auto'; drive.src = VIDEO_SRC; }
    }

    function finish() {
      if (r.done) return;
      if (paused) { paused = false; hold(); if (S.duck) S.duck(false); }
      r.done = true;
      clearTimers();
      document.removeEventListener('visibilitychange', hold);
      pause.hidden = true;
      box.classList.remove('fm-playing');
      soundIcon();
      if (!skip.hidden) { fadeTo(skip, 0, 250); later(260, () => { skip.hidden = true; }); }
      if (!reveal.hidden) { fadeTo(s3, 0, 400); later(420, () => { reveal.hidden = true; }); }
      if (typeof o.onDone === 'function') o.onDone();
    }

    function openInvite() {
      if (r.opened || r.done) return;
      r.opened = true;
      S.unlock(); S.crack(); if (!S.on()) S.music(); soundIcon();
      haptic(18);
      warm();
      seal.classList.add('fm-open');
      crackSeal(seal, anim, REDUCE);
      const b = seal.getBoundingClientRect();
      at(140, () => F.dust(b.left + b.width / 2, b.top + b.height / 2));
      if (!REDUCE) anim(q('.fm-flash'), [{ opacity: 0 }, { opacity: 0.88, offset: 0.22 }, { opacity: 0 }], { duration: 1000, delay: 120, easing: 'ease-out' });
      fadeTo(q('.fm-cover-top'), 0, 450, 60);
      fadeTo(q('.fm-hint'), 0, 300, 0);
      fadeTo(q('.fm-foot'), 0, 450, 60);
      fadeTo(coverBg, 0, 1100, 200);
      at(1250, () => { cover.hidden = true; });
      runReveal(false);
    }

    // A blocked play request keeps the original one-tap route. A broken file
    // still gets the complete title sequence over the poster.
    function blocked(error) {
      if (r.done || r.opened || !live() || held || !error || error.name !== 'NotAllowedError') return;
      clearTimers();
      box.classList.remove('fm-arriving');
      drive.style.opacity = '0';
      drive.onplaying = null;
      drive.onerror = null;
    }
    function arrive() {
      if (r.done || r.opened || !live() || held || !box.classList.contains('fm-arriving')) return;
      r.opened = true;
      clearTimers();
      drive.onplaying = drive.onerror = null;
      fadeTo(coverBg, 0, 350);
      at(1550, () => fadeTo(cover, 0, 400));
      at(1970, () => { cover.hidden = true; });
      runReveal(true);
    }

    function runReveal(moving) {
      box.classList.add('fm-playing');
      updatePause();
      pause.hidden = false;
      reveal.hidden = false;
      if (!moving) {
        if (drive.src) playDrive(() => {});
        fadeIn(drive, 800);
      }
      drift(drive, 'scale(1.065)', 'scale(1)', 4600);
      at(moving ? 1800 : 850, () => {
        rise(s1.querySelector('.fm-kicker'), 0, 540);
        rise(s1.querySelector('.fm-big'), 100, 690);
        rise(s1.querySelector('.fm-sub'), 320, 580);
      });
      at(3910, () => fadeTo(s1, 0, 410));
      at(3650, () => { fadeIn(estate, 1100); drift(estate, 'scale(1.18) translate3d(0, 2%, 0)', 'scale(1.03)', 5400); });
      at(4300, () => { rise(s2.querySelector('.fm-kicker'), 0, 900); settle(s2.querySelector('.fm-big'), 180); });
      at(6000, () => drive.pause());
      at(6500, () => fadeTo(s2, 0, 450));
      at(6650, () => { fadeIn(night, 1100); drift(night, 'scale(1.14)', 'scale(1)', 7500); });
      at(7150, () => { rise(s3.querySelector('.fm-kicker'), 0, 800); Array.from(s3.querySelectorAll('li')).forEach((li, i) => rise(li, 160 + i * 170, 750)); });
      at(END_MS, finish);
    }

    function skipToEnd() {
      if (r.done) return;
      clearTimers();
      stage.classList.add('fm-ready');
      fadeTo(night, 1, 500);
      fadeTo(coverBg, 0, 400);
      later(500, () => drive.pause());
      [cover, reveal].forEach(el => {
        if (el.hidden) return;
        fadeTo(el, 0, 300);
        later(320, () => { el.hidden = true; });
      });
      finish();
    }

    seal.addEventListener('click', openInvite);
    skip.addEventListener('click', skipToEnd);
    soundBtn.addEventListener('click', () => {
      if (paused) { paused = false; updatePause(); hold(); }
      S.unlock(); S.toggle(); soundIcon();
    });

    if (o.quick) {
      warmed = true;
      stage.classList.add('fm-ready');
      cover.hidden = true;
      night.style.opacity = '1';
      coverBg.style.opacity = '0';
      skip.hidden = true;
      finish();
      return;
    }
    document.addEventListener('visibilitychange', hold);
    if (automatic) {
      box.classList.add('fm-arriving');
      drive.style.opacity = '1';
      drive.onplaying = drive.onerror = arrive;
      warm();
      // A stalled decode must never block the invitation or its reply.
      at(1700, arrive);
      if (document.hidden) hold();
      else playDrive(blocked);
    } else {
      warm();
    }
  }

  const api = { coverLine, sealHalves, crackSeal, minute: { play } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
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

;
// Home after a yes: the countdown, weekend shortcuts, a room when released and the five planning cards.
// The six-envelope preview is reserved for local fixtures until there are destinations for the other letters.
// show({ root, ctx }) draws it and ticks once a second; refresh() reads the household again (also when the page is
// visible again) and leaves for the can't-come screen if the answer is now no. Cards open through cards.open when it exists;
// repaint() paints the dock again after a card has saved, without a read. show({ open: key }) opens that card once home
// has landed (the Reply card, offering the food step after a saved yes).
(function (root) {
  'use strict';
  const TOAST_MS = 2300, COUNT_UP_MS = 1300, OPEN_AFTER_MS = 500, PANEL_AFTER_MS = 220;
  const DOCK_KEYS = ['reply', 'stay', 'travel', 'weekend', 'songs'];
  const DOCK_ICONS = ['reply', 'stay', 'drive', 'weekend', 'songs'];

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.LOCKS ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};

  // food-core.js loads before this file on the page; under Node tests it is required here.
  const foodRules = () => (root.sjFirst && root.sjFirst.food) || (typeof require === 'function' ? require('./food-core.js') : null);

  const pad = n => String(n).padStart(2, '0');
  const clockText = (c, u) => c.hours + ' ' + u.h + ' ' + pad(c.minutes) + ' ' + u.m + ' ' + pad(c.seconds) + ' ' + u.s;

  const previewEnvelopes = () => core.isLocalTest(root.location) && new URLSearchParams(root.location.search).get('envelopes') === '1';
  // Display eligibility only. Provisional allocations must stay out of any guest-readable record.
  const roomLock = core.LOCKS.find(lock => lock.key === 'room');
  const hasInside = (key, household) => key === 'room' && core.comingCount(household) > 0 &&
    household.stay && household.stay.choice === 'villa' && core.roomsOf(household).length > 0;
  const roomReady = (now, household) => core.lockState(roomLock, now, hasInside('room', household)) === 'ready';
  // The card a ready envelope opens.
  const READY_CARD = { room: 'myroom' };

  // The six envelopes as the screen shows them. One with something inside is ready from its date; the rest are sealed.
  function envelopes(nowMs, w, household) {
    return core.LOCKS.map(lock => {
      const name = w.home.envelopes[lock.key].name;
      const state = core.lockState(lock, nowMs, hasInside(lock.key, household));
      if (state === 'ready') return { key: lock.key, name, stamp: w.home.open, state, label: name + ', ' + w.home.open };
      const stamp = lock.opensMs === null ? w.home.photosStamp : core.ukDate(lock.opensMs);
      // Past its date with nothing inside yet: it is nearly ready, never "opens" on a date gone by.
      const due = lock.opensMs !== null && nowMs >= lock.opensMs;
      // The spoken name stays short; a tap opens the panel that says what it holds (envelopeInfo).
      return {
        key: lock.key, name, stamp,
        state,
        label: name + ', ' + (due ? w.home.soon : core.fill(w.home.sealed, { date: stamp })) + ', ' + w.home.seeInside
      };
    });
  }

  // The five dock items: plain, glowing (something to do) or done, from the household and the time.
  function dockItems(household, w, travelStamped, nowMs) {
    const states = core.dockStates(household, travelStamped, nowMs);
    return DOCK_KEYS.map((key, i) => {
      const label = key === 'stay' ? core.stayLabel(household, w.dock.stay) : w.dock.labels[i];
      const state = states[key];
      return { key, label, state, aria: label + ', ' + w.dock.states[state] };
    });
  }

  // The one thing this household has left to do, or null: reply, then where to stay, then food needs, then a song.
  // It reads the dock's own states, so the line and the glowing button never disagree. card is the card it opens
  // (food needs live in the Reply card). Travel and Weekend are for reading, so they are never a step.
  function nextStep(household, people, nowMs, w) {
    const states = core.dockStates(household, false, nowMs), food = foodRules();
    const key = states.reply === 'glow' ? (core.repliesOpen(nowMs) ? 'reply' : null)
      : states.stay === 'glow' ? 'stay'
      : food && food.shouldOfferFood(household, people, nowMs) ? 'food'
      : states.songs === 'glow' ? 'songs' : null;
    return key ? { key, card: key === 'food' ? 'reply' : key, label: w.home.step[key] } : null;
  }

  // Whether this phone holds a stamped Getting there ticket for this invitation.
  function travelStamped(ctx) {
    const store = (root.sjFirst || {}).store, token = ctx && ctx.invite && ctx.invite.token;
    return !!(store && store.travelCopy && token) && store.travelCopy.read(token).tickets.some(Boolean);
  }

  function bigCount(nowMs, w, start = core.WEDDING_MS) {
    const c = core.countdown(start, nowMs);
    return { days: c.days, label: c.days === 1 ? w.home.countdownOne : w.home.countdown, clock: clockText(c, w.home.units) };
  }

  // The next envelope by name and how long until it opens, or null after the last dated one.
  // Remind me: a calendar file of the weekend and the envelopes' opening days, or, on Android, where Google Calendar
  // cannot read such a file, Google Calendar's own form for the next envelope's day (or, with a key, that envelope's).
  // No envelope left, or the named one has no date or is past it: no link.
  const SITE = 'https://sophieandjoe2027.com', DATES_FILE = 'tuscany-2027-dates.ics';
  const UK_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });
  function calendarDay(ms) {
    const parts = UK_DAY.formatToParts(new Date(ms)), part = t => parts.find(p => p.type === t).value;
    return part('year') + part('month') + part('day');
  }
  function remindHref(nowMs, ua, w, key) {
    const lock = key ? core.LOCKS.find(l => l.key === key && l.opensMs !== null && l.opensMs > nowMs) || null : core.nextLock(nowMs);
    if (!lock) return null;
    if (!/Android/i.test(ua || '')) return DATES_FILE;
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
      encodeURIComponent(core.fill(w.home.remindEvent, { name: w.home.envelopes[lock.key].name })) +
      '&dates=' + calendarDay(lock.opensMs) + '/' + calendarDay(lock.opensMs + 86400000) + '&details=' + encodeURIComponent(SITE);
  }

  // What an envelope's info panel says: its name, what it holds, when it opens, and Remind me for its own day.
  function envelopeInfo(key, nowMs, ua, w) {
    const lock = core.LOCKS.find(l => l.key === key), words = lock ? w.home.envelopes[key] : null;
    if (!words) return null;
    const when = lock.opensMs === null ? w.home.photosOpens
      : nowMs >= lock.opensMs ? w.home.soon : core.fill(w.home.opens, { date: core.ukDate(lock.opensMs) });
    return { key, name: words.name, what: words.what || '', when, remind: remindHref(nowMs, ua, w, key) };
  }

  // Whole UK calendar days from one moment's date to another's, so two mornings away is 2 days.
  function ukDaysBetween(fromMs, toMs) {
    const at = ms => { const d = calendarDay(ms); return Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)); };
    return Math.round((at(toMs) - at(fromMs)) / 86400000);
  }

  function nextLine(nowMs, w) {
    const lock = core.nextLock(nowMs);
    if (!lock) return null;
    const days = ukDaysBetween(nowMs, lock.opensMs);
    const when = days >= 2 ? core.fill(w.home.nextIn, { n: days })
      : days === 1 ? w.home.nextDay : core.fill(w.home.nextSoon, { n: clockText(core.countdown(lock.opensMs, nowMs), w.home.units) });
    return w.home.envelopes[lock.key].name + ' ' + when;
  }

  // What a fresh read of the household does: no clear answer keeps the screen, a no leaves for can't come, and no
  // reply at all (cleared or deleted) goes back to the question while replies are open, to the closed screen after.
  function afterRefresh(household, nowMs) {
    if (household === undefined || (household !== null && typeof household !== 'object')) return 'keep';
    const reply = household && household.reply;
    if (!reply) return core.repliesOpen(nowMs) ? 'ask' : 'closed';
    return reply.answer === 'no' ? 'cantcome' : 'render';
  }

  // Whether a fresh read brings a different stay choice (a partner chose on their own phone).
  const choiceOf = h => (h && h.stay && h.stay.choice) || null;
  const stayChanged = (before, after) => choiceOf(before) !== choiceOf(after);

  const svg = (inner, size) => '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const ICON = {
    reply: svg('<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="M4 7l8 6 8-6"/>'),
    stay: svg('<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>'),
    drive: svg('<path d="M12 21s-6-5.4-6-10.6a6 6 0 0 1 12 0C18 15.6 12 21 12 21z"/><circle cx="12" cy="10.4" r="2.2"/>'),
    songs: svg('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
    weekend: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 16),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.7v.1"/>', 16),
    go: svg('<path d="M9 6l6 6-6 6"/>', 16),
    soundOn: svg('<path d="M4 9.5h3.6L12.5 5.5v13l-4.9-4H4z"/><path d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.4a7.8 7.8 0 0 1 0 11.2"/>'),
    soundOff: svg('<path d="M4 9.5h3.6L12.5 5.5v13l-4.9-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>')
  };
  // The envelope's flap and its wax seal (the minute's seal art, drawn small).
  const FLAP = '<svg class="fh-flap" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M0 0 L50 46 L100 0" fill="rgba(245, 236, 220, .04)" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>';
  const WAX = '<svg class="fh-wax" viewBox="-20 -20 240 240" aria-hidden="true" focusable="false"><use href="#fm-seal-art"/></svg>';
  // An envelope with an emblem of what it holds: the seal's wax without the S&J, the emblem pressed in and brushed
  // with gold so it reads at a glance. Each path sits in its own 2048 box; at moves it into the seal's well.
  const EMBLEMS = {
    estate: { at: 'translate(100 100) scale(.0696) translate(-1024 -1024)', d: 'M 1387.4 912.2 C 1399.3 911.3 1406.1 912.3 1413.6 921.8 C 1429.7 922.5 1445.8 923.1 1461.9 923.4 L 1462.5 936.9 C 1478.5 936.8 1494.5 936.8 1510.5 936.9 C 1506.8 944.7 1501.9 953.4 1497.9 961.1 L 1474.8 961.1 L 1474.4 1116.8 C 1485.1 1117.9 1514.8 1119.5 1523.1 1121.7 C 1525.4 1124 1524.6 1124 1524.9 1128.3 C 1529.3 1134.4 1580.4 1131.5 1586.8 1137.1 L 1586.9 1141.9 C 1591.1 1148.6 1642.6 1145.7 1648.9 1151.6 C 1648.9 1153 1648.7 1155 1649 1156.4 C 1650.5 1162.9 1705.2 1159.8 1713 1166 L 1713.1 1170.9 C 1716.3 1175.7 1758.9 1176.5 1768.7 1178.8 C 1771.1 1181.4 1770.3 1180.8 1770.8 1185.3 C 1774.7 1189.7 1821.4 1191.8 1830.9 1192.7 C 1826.2 1202.7 1820.7 1213.3 1815.8 1223.3 C 1805 1222.6 1789.6 1220.1 1778.6 1218.6 C 1778.2 1273.4 1778.2 1328.1 1778.6 1382.9 C 1717.2 1381.4 1649.7 1382.8 1587.7 1382.8 L 1204.5 1383 L 829.4 1382.5 C 889.9 1289.8 883.8 1130.7 880.7 1023.8 C 888.7 1022.8 934.9 1017.1 939 1015.3 C 939.2 1012 938.8 1013 940.2 1010.4 C 958.8 1005.8 982.3 1004.9 1001.3 1000.6 C 1010 998.4 1014.1 992.5 1023.7 993.6 C 1029.2 993.7 1030.1 998.6 1033 1000.8 C 1041 1006.8 1081 1003 1085.8 1008.6 C 1085.6 1011.5 1085.1 1013.3 1086.6 1015.8 C 1090.2 1018.1 1136.9 1021.7 1145.6 1022.5 L 1145.3 1032.6 C 1154 1033.5 1200.8 1036.4 1205.2 1039.7 C 1205 1042.5 1205 1042.9 1205.4 1045.8 C 1211.3 1050.8 1255 1050.1 1265.2 1054.1 C 1266 1056.9 1265.9 1058.1 1266.1 1061 C 1269.3 1063.9 1300.4 1065.3 1307 1065.8 C 1306.8 1031 1307 996.2 1307.6 961.3 L 1285.2 961 L 1272 938.1 C 1288 938.1 1306.2 937 1322.2 936.3 L 1322.4 923.6 C 1338.6 922.9 1355.4 922.4 1371.5 921 C 1376.2 916 1381.1 914.1 1387.4 912.2 z M 764.8 565.4 C 771 569.1 781.5 608.8 784.1 618.2 C 807.5 700.8 822.1 785.6 832.9 870.8 C 844.6 962.7 853.2 1055.3 850.7 1148.1 C 848.8 1209.9 840.6 1298.6 809.6 1353.7 C 804.8 1362.2 797 1369.7 790 1376.3 C 789.1 1398.2 788.3 1473.6 766.9 1482.3 C 764.8 1481.7 761 1480.4 759.7 1478.7 C 744 1457.9 743.8 1401 743.6 1376.2 C 718.7 1355.2 707.7 1320 700.4 1289.4 C 658.9 1115.1 693.8 846.5 734.4 670.4 C 739.3 648.9 755 581.2 764.8 565.4 z M 643.9 1083.7 L 646.3 1082.2 C 647.4 1078.1 647.4 1077.6 647.4 1073.4 L 648.6 1072.4 C 649.9 1076.3 648.6 1113.8 648.5 1120.8 C 649.6 1196.2 656.4 1277 685.7 1347.8 C 690.5 1359.2 698.1 1371.4 704.6 1382 L 271.8 1382.1 L 271.6 1199.7 C 258.6 1201 245.7 1202.7 232.8 1204.8 C 227.1 1196.5 222 1187 217 1178.1 C 227.6 1176.8 271.6 1173.1 277.3 1170.3 C 277.6 1168 277.7 1166.8 278.2 1164.5 C 284 1159.1 334.1 1158.6 341.5 1154.5 L 342.3 1150.3 C 346.5 1146.7 392.5 1143.2 402.5 1141.7 C 404.9 1139.6 404.1 1139.8 404.7 1135.5 C 409.4 1130.7 458.7 1130.9 465.5 1126.6 L 466.1 1121.1 C 469.7 1116.4 520 1115.3 529 1112 L 529.3 1107.1 C 533.4 1101.4 582 1102.7 587.8 1097.3 C 587.9 1094.3 587.8 1093.8 588.5 1090.8 C 595.5 1087.7 633.7 1084.6 643.9 1083.7 z' },
    room: { at: 'translate(100 100) scale(.0881) translate(-1022 -1040)', d: 'M 860.6 500.4 C 865 499.8 874.2 499.5 878.8 499.9 C 1037.8 512.4 1082.7 717.1 971.4 816 C 968.9 827.6 970.3 840.7 979.2 849.6 C 988.9 858.9 1001.7 850.9 1013.2 850.3 C 1030 849 1033.5 865.5 1033.1 879.1 C 1032.4 899 1013.1 904 1001.4 915.2 C 1011.3 926.9 1036.2 949.8 1048.1 961.2 L 1127.7 1037.9 L 1400.6 1302.9 L 1475 1375 C 1487.2 1387 1499.9 1398.7 1511 1411.7 C 1528.7 1432.5 1526.2 1464.2 1508.4 1484.1 C 1498.6 1494.9 1484.8 1501.1 1470.3 1501.4 C 1442.6 1502 1416.8 1470.5 1396.8 1451.5 C 1376.2 1470.8 1351.3 1500.3 1331.1 1521.7 C 1318.1 1535.4 1287 1567.9 1277.2 1581.7 C 1256.3 1560.3 1235.2 1539.1 1213.8 1518.2 C 1220.3 1511.7 1234.8 1493.9 1239.9 1486.3 C 1235.8 1482 1232.8 1479.6 1228.2 1476 C 1219.5 1486.5 1211.3 1495.9 1202.1 1506 C 1186.3 1490.9 1170.2 1473.9 1154.7 1458.2 C 1147.8 1451.4 1140.9 1444.3 1134.1 1437.4 C 1141.8 1426.1 1156.6 1409.4 1165.8 1398.5 C 1173 1406.3 1180.7 1414 1188.2 1421.7 C 1199.3 1408.8 1210.1 1395 1220.8 1381.7 L 1198.9 1361 C 1214.7 1342.6 1231.1 1324.7 1246.8 1306.2 L 1002.4 1066.5 C 977.8 1042.7 951.3 1016 926.2 993.3 C 918 1002.3 911.4 1014.7 903.5 1022.2 C 884.4 1028.6 862.8 1020.3 858 999.7 C 857.4 996.7 859.1 987.1 859.6 983.7 C 861.8 969.7 846.4 960.2 834.5 958.2 C 829.6 957.4 818 957.8 814.9 961.4 C 805 972.8 799.2 983.2 786.4 992.2 C 748.3 1018.5 701.5 1028.8 655.9 1021 C 611.2 1012.8 571.8 986.9 546.7 949.1 C 497.2 876.1 517.9 787.4 590.1 738.7 C 557 712.9 532.1 691.4 535.6 645 C 540.3 580.9 601 518.1 667.5 522.4 C 704.3 524.8 716.6 543 739.1 568.7 L 744.1 562.6 C 776.2 523.7 809.9 505.2 860.6 500.4 z M 820.1 604.4 C 925.5 594.4 1010.2 751.4 882.7 792 C 879.6 793 873.3 793.3 869.9 793.5 C 852.1 794.7 837.6 794.7 823.1 806.6 C 785.4 837.5 823.2 884.9 782.8 914.8 C 762.6 929.7 741.3 934.7 716.5 931.9 C 711.7 930.9 708 929.9 703.3 928.4 C 673.5 918.5 648.9 897.2 634.7 869.2 C 619.8 839.9 621.7 815.3 631.8 784.9 C 658.7 802.1 683.8 806.9 709.4 782.9 C 724.9 786.6 747.1 792.7 762 786.6 C 802.1 770.1 806.8 726.1 794.7 691 C 817.6 659.9 816.3 641.8 799.1 608.7 C 807.2 606.1 811.8 605.3 820.1 604.4 z M 722.1 628.3 C 733 629.1 743.2 633.3 748.6 643.6 C 751.1 648.3 751.5 653.8 749.6 658.9 C 745.3 671.2 730.8 677.3 719.9 682.7 C 731.5 686.1 744.2 689.9 749.4 702.3 C 752 708.6 751.9 715.7 749.1 721.8 C 739.5 743.3 713.9 738.3 704.9 719.6 C 701.6 712.7 700.5 709.5 698.3 702.2 C 694.4 722 691.5 735.9 670 742.2 C 649.5 742.5 644.1 728.8 645.1 710.9 C 653.1 697.1 667.8 691.9 681.7 685.4 C 673.6 685.2 670.2 684.5 662.5 682.8 C 636.5 677.2 633.6 644.6 658.3 634.8 C 664.6 632.2 671.8 632.4 678 635.4 C 688.7 640.5 692.2 649.8 695.9 660 C 701 645 704.5 631.3 722.1 628.3 z' },
    menu: { at: 'translate(100 100) scale(.0714) translate(-1024 -1026)', d: 'M 626.6 403.7 C 650 420.4 681.7 463.2 696.3 487.5 C 747.4 572.3 762.6 668.8 774.9 765.2 C 776.7 779.9 846.6 894.8 866.3 889.2 C 869.7 885.2 871.2 849.8 872.7 839.9 C 792.9 825.8 775.2 709.3 814 649.8 C 835.5 616.8 873.6 609.4 906.3 631.5 C 920.4 640.5 924.8 655.1 932.8 668.3 C 963.9 719.7 954.5 830.5 881 840.5 C 880.5 873.3 886.8 917.2 904.2 944.9 C 911.5 956.5 921.6 968.4 930.4 978.9 C 943.8 995.2 957.8 1011.1 972.2 1026.5 C 971.8 1008.7 967.6 987.5 965.3 969.5 C 962.1 943.8 960.4 918 960.4 892.1 C 960.4 868.2 962.3 830 966.5 806.5 C 978.7 737.1 1005.7 650.6 1056.2 600 C 1089.6 711.2 1057.1 865.3 1013.2 970 C 1002.9 994.7 991 1013.8 989 1041 C 995.6 1048.8 1003.8 1055 1011.9 1061.3 C 1021.5 1053.7 1030.5 1045.3 1039.4 1036.7 C 1074.8 1003.4 1108.8 965.7 1147.1 935.7 C 1187.2 904.4 1222.6 864.6 1219.4 810.1 C 1217 769.7 1214.1 750.3 1242.1 717.6 C 1267 688.7 1293.4 664.9 1321.1 638.7 C 1362.9 599.3 1405 560.1 1447.3 521.2 L 1509.1 462.8 C 1519 453.6 1534.7 438.4 1545.5 431.5 C 1556 429.9 1563.1 442.4 1556.1 451.1 C 1550.5 458 1544.4 464.4 1538.4 471 L 1504.7 507.6 C 1457.2 558.8 1409.3 609.7 1361.1 660.2 C 1348 674.2 1334.1 688.3 1321.8 702.7 C 1318.2 709.6 1324.6 719.5 1330.6 721.5 C 1339.8 724.5 1346.8 712.4 1352.9 705.5 C 1358.5 699.2 1364.2 693.1 1370.2 687.1 C 1424.6 631.5 1479.4 576.3 1534.6 521.4 C 1548.1 507.9 1561.7 494.4 1575.3 481 C 1581.2 475.3 1586.6 468.7 1595.5 472.3 C 1603.1 475.4 1605.4 484 1600.3 490.5 C 1594.2 498.2 1587.3 505.2 1580.7 512.4 L 1546.3 549.7 L 1413.9 690.4 C 1403.8 700.9 1364.9 739.1 1360.1 750.2 C 1360.4 753.3 1360.8 755.4 1362.6 758.2 C 1364.3 760.9 1367 762.8 1370.1 763.4 C 1381.4 765.6 1392.5 749.8 1399.8 742.2 C 1409.1 732.6 1418.5 723.1 1428.1 713.8 C 1450.6 691.6 1470.6 670.1 1492.6 647.6 L 1585.2 553.4 C 1599.4 539 1614.5 522.6 1629.7 509.8 C 1635.8 504.8 1652.5 515 1641.5 528.2 C 1636.3 534.5 1628.6 543.3 1622.9 549.6 L 1588.3 588 L 1444.6 746.5 C 1438.7 753 1434 758 1426.9 766.2 C 1418.2 776.1 1396.2 792 1413.9 805.7 C 1417 808.1 1425.2 807.4 1428 804.7 C 1444.8 788.8 1463.1 767.5 1478.6 750.5 C 1528.9 695.1 1580.1 640.5 1632 586.7 C 1639.4 579 1666 549.9 1673.3 546.5 C 1683 545.8 1689.6 556.5 1684.8 563 C 1670.5 582.7 1654 601.8 1638.2 620.5 L 1487 799.4 C 1468.5 821 1450.1 843.4 1431.1 864.5 C 1405.9 892.6 1385.3 914.2 1344.8 910.4 C 1329.2 908.6 1314.9 906.6 1299 907.2 C 1237.9 909.8 1209.8 942.4 1171.7 984.8 C 1158 1000 1144.1 1015 1130 1029.9 C 1000.1 1167.1 875.6 1304 760.6 1454.3 C 737.3 1484.8 714.7 1515.9 693 1547.5 C 679.8 1566.7 664.3 1591.4 649.6 1608.7 C 632.7 1627.8 605.6 1644.8 579.8 1645.7 C 535 1647.3 492 1607 492.1 1561.9 C 492.1 1537.5 502.9 1510.2 518.9 1491.8 C 533 1475.5 552.2 1462.8 568.5 1448.8 C 599.3 1423.6 631.5 1399.4 662.2 1374 C 744.8 1305.8 825.5 1235.4 904.4 1162.8 C 934.7 1135 971.8 1102.5 1000.2 1072.8 C 989.3 1068.3 972.5 1064 960.9 1062.2 C 936.6 1079.8 888.4 1106.2 860.9 1119.5 C 765.9 1165.3 700.1 1193.8 593.4 1181.1 C 603.5 1168 623.4 1148.2 636.7 1137.7 C 709.6 1080.6 795.1 1042 888.9 1041.5 C 918.8 1041.4 946.2 1044.8 975.7 1047.8 C 966.7 1041.4 959.2 1030.9 951.6 1025.8 C 921.9 1005.8 880.4 983.5 847.6 969.8 C 841.7 999.3 815.3 1020.1 785.7 1022 C 743.9 1024.5 703.6 1012.9 670.8 986.2 C 639.8 961 624.4 916.6 652.4 883.1 C 667.5 866 697.3 859.7 718.6 858.4 C 763.4 855.4 821.7 872 841 916.7 C 847.6 932.1 848.1 944.6 848.9 960.9 C 873 966.5 889.2 972.1 912.3 980.6 C 905.9 971.5 895.4 959.7 887.9 950.7 L 846.2 898.9 C 834.2 884.2 819.6 863.4 807.5 850.1 C 796.9 842.4 776 828.3 764 825.2 C 707.8 811 649.7 805.7 593.7 791.2 C 520.8 772.3 452.8 738.2 398.6 685.3 C 384.3 671.3 369.4 655.3 359.2 637.9 C 405.1 634.4 440.7 642.5 484 653 C 560.5 671 630.8 706.1 695.3 750.7 C 719 767.2 740.4 786.2 762.7 804.3 C 764.2 805.5 781 812.4 784 813.8 C 777.2 802.2 770.5 787.4 763.3 776.6 C 756.5 767.6 748.2 759.4 741.1 750.8 C 675.6 671.9 631.6 574.5 624.3 471.6 C 622.8 450.3 622.1 424.8 626.6 403.7 z M 1075.5 1111.1 C 1078.3 1113.8 1085.8 1124.4 1088.6 1128 C 1099 1141.8 1109.8 1155.1 1122.9 1166.4 C 1142.8 1183.5 1166 1193.6 1189 1205.7 C 1209.8 1216.6 1230.3 1228.3 1250.3 1240.6 C 1405 1336.3 1488.2 1439 1557.4 1605.9 L 1545.8 1600 C 1448.4 1555.5 1371.3 1508 1296 1430.5 C 1265.4 1399.1 1245.5 1377.2 1219.7 1340.7 C 1191.5 1300.6 1171.5 1258.9 1143.7 1219.2 C 1118.9 1183.7 1087.8 1160.3 1058.3 1130.5 C 1063.9 1123.3 1069.1 1117.6 1075.5 1111.1 z' },
    table: { at: 'translate(100 100) scale(.1754) translate(-1024 -1024)', d: 'M 1007.5 832.1 C 1112.6 822.6 1205.5 900 1215.1 1005.1 C 1224.7 1110.2 1147.3 1203.1 1042.2 1212.7 C 937.1 1222.3 844.1 1144.8 834.6 1039.8 C 825 934.7 902.4 841.7 1007.5 832.1 z M 1015.6 692.4 C 1048.8 689.8 1125 703.5 1099.2 753 C 1101.8 766.6 1102.1 769 1095.2 781 C 1107.1 789.7 1107.7 814.5 1101.2 826.6 L 1098 827 C 1090.3 823.9 1093.3 815.6 1093.1 808.6 C 1092.2 760.6 1086.6 746.4 1037.2 739.8 C 1018.3 738.6 988.9 740.8 972.7 752.6 C 956.3 764.9 958.7 789.1 957.9 807.4 C 957.7 814.1 962.1 821.7 955 826 C 950.8 826.1 952.6 826.7 949.3 824.9 C 946.3 820.6 945.6 809.5 945.4 804.3 C 945.1 794.9 949.1 788.3 955.8 782.2 C 955.9 779.6 953.2 776.9 951.4 774.4 C 950.2 765.2 950.2 761.4 950.6 752.1 C 927.5 709.8 985.4 694.9 1015.6 692.4 z M 1095.4 1219.5 C 1107.1 1220.3 1105.1 1230.7 1105.4 1240.4 C 1105.8 1254.1 1103.1 1258 1093.8 1267 L 1094.6 1269.1 C 1106.5 1275.7 1096.5 1290.2 1099.7 1296.1 C 1121.8 1337.7 1065.2 1353.1 1032.4 1354.6 C 1009 1355.7 972.9 1349.9 951.7 1330.2 C 942 1317 945.3 1306.1 951.7 1292.4 C 950.1 1286 949.5 1271.4 955 1266.9 C 962.8 1268.1 960.5 1281.3 966 1286.7 C 993.1 1312.2 1051.7 1312.2 1081 1290.8 C 1099.6 1277.3 1086.8 1227.3 1095.4 1219.5 z M 1224.4 1044.6 C 1236.3 1047.8 1255.3 1056.3 1250.7 1071.6 L 1251.8 1072.8 C 1263 1070.8 1268.1 1074.4 1276.2 1082 C 1305.2 1083.3 1311.9 1097.2 1310.8 1125 C 1309.3 1159.6 1296.8 1191.9 1270.1 1214.9 C 1250.6 1231.6 1231.5 1241.2 1213.3 1217 C 1193.1 1215.7 1201.8 1209.9 1191 1201.6 C 1185.9 1202.8 1186.1 1206.3 1179.2 1204.5 C 1170.2 1202.2 1157.2 1196.1 1154.9 1186.1 C 1155.8 1182.7 1154.9 1184.2 1158 1181.8 C 1172.4 1180.6 1206.2 1226 1238 1185.7 C 1256.4 1162.3 1270.1 1135 1269.3 1103.2 C 1269 1091.8 1258.6 1082.5 1250.9 1075.3 L 1247.2 1071.5 C 1238.2 1064.2 1233.5 1060.6 1223 1055.6 C 1223.4 1052 1223.8 1048.2 1224.4 1044.6 z M 807.5 818.1 C 822.5 816.8 825.8 821.2 834.8 832.3 C 860.5 834.6 845.2 849.5 865.6 846.8 C 875.6 845.4 888.9 852.1 893.1 861.4 C 892.6 864.7 892 864.8 889.8 867.2 C 888.9 867.6 888.1 867.9 887.3 868.2 C 881.6 865 875.8 861.8 869.9 858.9 C 864.2 856 858.3 853.6 852.3 851.3 C 846.8 849.2 841.2 847.8 835.6 846.4 C 804.9 856.8 787.6 900.4 781.1 929.2 C 778.3 942.9 776.5 957.4 786.8 968.5 C 790.2 972.2 793.1 973.8 795.9 978.1 L 795.4 979.9 C 785.5 984.9 777.6 977.3 771.3 971 C 757.6 971.4 743.7 966.1 740.6 951.6 C 729.5 899.6 756 835.8 807.5 818.1 z M 787.7 1072 C 791.5 1072 794.8 1071.5 796.5 1075.2 C 791.3 1087 778 1085.9 779.2 1105 C 781.3 1139.6 794.8 1171.5 819.5 1195.9 C 843.9 1219.9 871.6 1185.9 890.8 1184.7 C 893.6 1187.4 892.7 1185.8 893.6 1189.6 C 891 1200.9 868.1 1211.8 857.3 1203.5 C 851.8 1215.6 847.3 1217.7 834.5 1218.3 C 827.4 1229.1 817.5 1236.8 803.9 1231.3 C 757.6 1212.4 729.1 1147.8 741 1100.3 C 744.7 1085.2 756.9 1082.8 770.1 1082.4 C 769.2 1082.4 785.6 1073 787.7 1072 z M 1250.3 979.9 C 1259.5 972.3 1269.4 965.1 1270.1 952 C 1271.7 922 1256.5 887.4 1237.6 864.8 C 1231.4 857.4 1223 848.9 1213.4 848.2 C 1207.8 847.9 1199.2 851.6 1194.1 851.5 C 1192.3 847.5 1192.6 849.6 1193 845.1 C 1199.4 834 1211.8 834.7 1214.7 831.2 C 1226 815.5 1240.8 814.5 1257.5 824.9 C 1293.1 847.3 1311.4 891 1311.3 932 C 1311.3 958.3 1304.4 970.9 1277.2 971.3 C 1268.8 979.9 1265.6 983.1 1252.8 981.7 L 1250.3 979.9 z M 971 1222.3 C 1011.2 1233.4 1041.6 1231.1 1081.3 1222.7 C 1083.8 1243.7 1083 1266.5 1071.5 1284.8 C 1056 1301.4 1031.1 1301.7 1010 1299.1 C 970.4 1294.3 964.8 1255 971 1222.3 z M 1022.8 745.4 C 1040.1 744.7 1063.9 749.3 1073.4 765 C 1082.5 780.1 1084.1 804.8 1080.7 821.6 C 1061.9 816.5 1047.9 815.2 1028.9 814.4 C 1006.6 814.4 991.8 816.3 970.3 821.7 C 967.1 803.5 968.1 775.8 980.3 760.9 C 990.2 748.9 1008.3 746.7 1022.8 745.4 z M 827.2 1067.8 C 829.3 1068.5 832.4 1085.1 833.6 1089 C 843.2 1120.6 862.4 1149.3 883.1 1174.6 C 869.4 1183.9 860.6 1187.4 844.5 1191 C 811.4 1193.4 799.4 1163.3 790.6 1137.2 C 779.5 1104.1 800.8 1083.2 827.2 1067.8 z M 1220.6 1066.9 C 1237 1075.3 1259.9 1094.8 1261.1 1114.6 C 1262.3 1134.2 1252.2 1158.5 1239.9 1173.6 C 1231.2 1184.3 1222.3 1188.9 1208.8 1190.1 C 1192.7 1187.5 1179 1183.1 1167 1171.5 C 1171.5 1163.9 1182.7 1149.9 1188.4 1141.7 C 1205.9 1116.7 1212.9 1095.7 1220.6 1066.9 z M 830.1 861.2 C 851 858.3 864.2 867.1 880.3 878.1 C 850.4 914.4 838 934.3 828.7 980.9 L 827.6 985.1 C 821.3 987.5 810 975.6 805.3 971.6 C 783.5 952.9 782.9 929.8 793.3 904.9 C 801.4 885.7 810.2 869.9 830.1 861.2 z M 1208.7 861.3 C 1222.6 861.1 1235.5 869.9 1242.4 881.4 C 1273.4 933.5 1268.8 955.1 1222.1 986.9 C 1219.5 979.9 1218.2 967.8 1215.6 960.1 C 1204.2 925.8 1190.3 904.2 1167.9 877.2 C 1181.7 867.5 1192.2 863.5 1208.7 861.3 z M 951.9 1219.9 C 952.5 1219.9 953.1 1219.9 953.7 1220 C 954.8 1220 955.9 1219.9 957 1220.2 C 957.6 1220.3 958.5 1220.7 958.7 1221.3 C 959.2 1223.4 958.9 1264.4 958.7 1264.6 C 958 1265.4 956 1265.7 955.2 1265.8 C 944.7 1253.8 943.3 1233.1 951.9 1219.9 z M 1183.3 845.2 C 1189.7 845.6 1189.3 847.2 1192 853 C 1178.2 858.9 1176.3 860.2 1163.5 867.4 C 1159.1 867.9 1153.1 861.8 1155.7 858.8 C 1163.6 850 1172.2 847 1183.3 845.2 z M 798 980.8 C 800.6 982.1 822.3 996.9 825.3 999.2 C 825.1 1004 825.1 1006.3 824.2 1011 C 811 1006.6 792.8 997.6 798 980.8 z M 822.5 1045 C 826 1045.9 825.7 1050.7 826.1 1053.9 L 826.4 1055.8 C 814.7 1062.3 811.3 1065.3 800.5 1073.2 C 792.3 1073.6 799.3 1050.7 822.5 1045 z M 1249.3 981.4 C 1250.6 982.5 1251.8 983.5 1253.1 984.6 C 1251.8 1001.7 1219.6 1019.8 1224.1 999 C 1224.1 999 1245.6 984.6 1249.3 981.4 z' },
    film: { at: 'translate(100 100) scale(.0560) translate(-1048 -990)', d: 'M 894.6 302.4 C 1050.2 296.9 1201.2 348 1325.9 439.8 C 1468.9 546.2 1564.8 704.2 1593.1 880.2 C 1617.8 1041.5 1585.9 1206.5 1502.8 1347 C 1488.8 1370.6 1473.6 1391.7 1457.4 1413.7 C 1497.2 1414 1539.3 1412.7 1579.1 1412 L 1696.4 1410.6 L 1759.3 1409.8 C 1770.8 1409.7 1786 1408.7 1797.3 1410.2 C 1845.7 1416.7 1862.2 1458.5 1862.7 1500.7 L 1862.9 1560.8 C 1862.9 1578 1864.1 1606.9 1860.3 1622.2 C 1857 1635.7 1850.1 1648 1840.3 1657.8 C 1815.6 1682.7 1788 1678.4 1755.6 1678.6 L 1666.2 1679 L 1349.2 1679.6 L 1051.4 1679.7 C 999.7 1679.6 931.6 1682 881.4 1678.5 C 826 1674.7 771.2 1664.5 718.2 1647.9 C 615.1 1616.6 538.9 1574.8 459 1502.4 C 322.5 1379.3 240.7 1207 231.6 1023.5 C 224.4 841.1 289.2 663.3 412 528.3 C 535.9 391.1 709.9 309.7 894.6 302.4 z M 896.8 430.2 C 983.8 420.6 1062.2 483.3 1072 570.3 C 1081.8 657.3 1019.3 735.8 932.3 745.7 C 845.1 755.7 766.3 693 756.5 605.7 C 746.7 518.5 809.6 439.8 896.8 430.2 z M 664.3 1159.4 C 751.5 1152.7 827.8 1217.8 834.8 1305.1 C 841.7 1392.3 776.7 1468.7 689.5 1475.9 C 602 1483 525.3 1417.8 518.3 1330.3 C 511.3 1242.8 576.7 1166.2 664.3 1159.4 z M 1278 708.8 C 1365 702.6 1440.7 768.1 1446.9 855.2 C 1453.1 942.3 1387.5 1017.9 1300.5 1024.1 C 1213.4 1030.3 1137.8 964.7 1131.6 877.7 C 1125.3 790.6 1190.9 715 1278 708.8 z M 529.2 710.2 C 616.3 705.3 691 771.8 696 858.9 C 701 945.9 634.6 1020.6 547.5 1025.7 C 460.3 1030.8 385.5 964.3 380.5 877.1 C 375.5 789.9 442.1 715.2 529.2 710.2 z M 1144.6 1160.7 C 1231.6 1155.2 1306.4 1221.4 1311.7 1308.4 C 1316.9 1395.4 1250.5 1470 1163.5 1475 C 1076.8 1480 1002.5 1413.9 997.3 1327.2 C 992.1 1240.6 1058 1166.1 1144.6 1160.7 z M 898.3 874.9 C 960.7 867.8 1017 912.8 1024 975.2 C 1030.9 1037.6 985.9 1093.8 923.4 1100.7 C 861.2 1107.5 805.1 1062.6 798.2 1000.4 C 791.3 938.1 836 882 898.3 874.9 z M 1405.9 1468 C 1439 1468.1 1480.5 1466.6 1513 1468.6 L 1513.6 1615.7 L 1502.2 1615.9 L 1393.2 1616.6 C 1392.9 1610 1392.9 1602.7 1393 1596.1 C 1393.8 1557.5 1392 1517.8 1393.8 1479.3 C 1397.6 1475 1401.5 1471.8 1405.9 1468 z M 1699 1466.2 C 1714.5 1465.9 1799.9 1464.5 1808.8 1468.2 C 1815 1477.6 1813.6 1512.5 1813.7 1524.6 C 1814.1 1554.7 1814.1 1584.7 1813.8 1614.7 C 1778.3 1615.9 1734.8 1615 1699 1615 L 1699 1466.2 z M 1549.2 1466.4 C 1580.3 1465 1630.4 1465.6 1661.8 1466.5 L 1662 1561.8 C 1662 1578.7 1662.5 1598.8 1661.7 1615.4 C 1626 1616.8 1585.8 1616 1549.9 1616.1 C 1548.9 1568.2 1549 1514.4 1549.2 1466.4 z M 359 983.6 C 366.6 989.8 383.2 1024.5 390.3 1034.6 C 449.1 1117.7 466.1 1213.7 461.7 1314.5 C 392.2 1209.4 352.6 1111.7 359 983.6 z M 1088.1 456.5 C 1105.1 461.1 1122.4 469.5 1138.7 476.5 C 1238 519 1305.7 583.8 1369.5 668.5 C 1360.8 666.2 1351.5 660.4 1343 657.3 C 1237.4 618.8 1152.8 548.1 1088.1 456.5 z M 747.2 456.1 L 747.6 457.7 C 740 469.8 718.3 493.2 707.9 504.8 C 659.1 559.6 600.3 604.7 534.7 637.6 C 512.5 648.8 488.3 658.6 465.3 670 L 464.5 668.9 C 468.5 661.6 485.2 640.1 491 633 C 538.5 573.5 598.1 524.9 666 490.4 C 695.4 475.4 718.4 468.9 747.2 456.1 z M 1468.6 986.9 L 1469.4 988.1 C 1473.3 1108.2 1435.8 1208 1372.5 1307.3 C 1372.4 1307 1372.3 1306.7 1372.2 1306.3 C 1364 1233.6 1375.6 1165.4 1405.9 1098.9 C 1424.1 1059 1446.6 1024.6 1468.6 986.9 z M 887.6 1494.4 C 894.8 1493.6 909.5 1493.8 917 1493.7 C 972.7 1493.6 1021.3 1503.9 1073 1523.3 C 1041.2 1536.7 974.7 1545.2 940.2 1547 C 871.9 1549.2 816.5 1542 750.9 1523.3 C 791.8 1507.6 844 1497.4 887.6 1494.4 z M 1354 1514.9 C 1356.3 1518.6 1355.8 1603.1 1355.8 1616.1 L 1245.1 1616.7 L 1244.5 1616.5 C 1241.8 1613.2 1243 1594.6 1243.1 1589 C 1282.9 1568.9 1320.9 1544.9 1354 1514.9 z M 1205.7 1608 C 1207 1609.3 1206.8 1609.2 1207 1611 C 1207.9 1619 1203.8 1616.9 1195.2 1616.7 C 1189.6 1613.2 1204 1608.7 1205.7 1608 z' },
    photos: { at: 'translate(100 100) scale(.0635) translate(-1034 -952)', d: 'M 1009.3 670.4 C 1253.6 658.2 1461.6 846.1 1474.1 1090.4 C 1486.6 1334.7 1298.8 1542.9 1054.5 1555.6 C 810 1568.3 601.5 1380.2 589 1135.7 C 576.5 891.1 764.7 682.7 1009.3 670.4 z M 1008 868.9 C 1140.1 856.2 1257.4 952.9 1270.3 1085 C 1283.1 1217 1186.6 1334.5 1054.5 1347.5 C 922.2 1360.5 804.5 1263.8 791.6 1131.5 C 778.8 999.2 875.7 881.6 1008 868.9 z M 868 345.4 C 886.1 344.4 911.9 345.1 930.6 345.1 L 1048.5 345.1 L 1149.6 345.2 C 1176.5 345.2 1213.7 342.3 1237.7 353.4 C 1255.4 361.6 1270.5 374.5 1281.3 390.7 C 1291.3 405.9 1309.6 458.2 1316.6 476.8 L 1361.7 597 L 1430.7 597 C 1433.5 574.6 1437.7 558.3 1452 540.8 C 1479 507.4 1510.3 506.4 1549.7 507 C 1582.6 507.5 1607.2 505.4 1634.3 528.9 C 1655.7 547.3 1663.6 567.9 1665.7 595.2 C 1743.1 611.6 1806.1 672.8 1817.8 752.8 C 1819.9 767 1819 783.8 1818.8 798.2 L 1423.1 798 C 1370.5 735.3 1315.3 692.7 1242.2 657.5 C 1166.7 621.7 1083.2 605.9 999.8 611.4 C 892 618.9 789.5 660.7 707.2 730.7 C 681.2 752.9 663.3 772.5 640.8 798 L 249.4 798 C 249.3 796.2 249.3 794.5 249.3 792.8 C 249.4 737.7 266 693.5 304.2 653.6 C 368.1 586.7 436.1 597.1 519 597.1 L 705.3 596.9 C 721.7 555.8 737.1 513.6 753.1 472.4 C 761 452.1 769.7 424.2 778.9 405.3 C 783.5 395.7 789.4 386.8 796.5 378.7 C 816.6 356.1 838.6 347.3 868 345.4 z M 910.6 415.4 C 935.6 413.9 972.1 415 998 415 L 1159.4 415.1 C 1159.8 456.9 1159.4 500.2 1159.3 542.1 L 911.2 541.7 C 911 534.4 911 526.5 911.1 519.2 C 911.5 484.7 909.8 449.8 910.6 415.4 z M 1483.8 861.5 L 1818.7 861.7 L 1818.8 1234.4 L 1818.9 1317 C 1819.3 1391.4 1819 1440.9 1762.2 1499.3 C 1696.3 1567 1631.5 1558.6 1545.5 1558.8 L 1365.7 1558.5 C 1335 1558.3 1301.5 1559.1 1271.1 1558 C 1396 1487.9 1479.7 1379.2 1520.7 1242.3 C 1560.6 1109.1 1534 981.8 1470 861.8 L 1483.8 861.5 z M 249.3 861.5 L 593 861.7 C 533.4 962.6 512.4 1092.9 533.9 1207.7 C 559.4 1343.5 637.2 1455.2 750.5 1532.7 C 762.8 1541.5 778.8 1551 791.8 1558.6 L 455.1 1558.8 C 396.5 1558.5 347.1 1541.6 305.2 1499 C 278.4 1472.1 260.2 1437.9 252.8 1400.7 C 248.1 1377.7 249.1 1342 249.1 1317.4 L 249.1 1213.9 L 249.3 861.5 z M 413.6 488.7 L 634.2 489 C 634.1 508.9 635.5 530.5 634.5 550.2 C 561.5 551.6 486.9 550.3 413.7 550.1 C 412.9 532.1 413 506.8 413.6 488.7 z' }
  };
  const sealFor = (key, prefix) => {
    const e = EMBLEMS[key];
    if (!e) return WAX;
    const id = (prefix || 'fh-emb-') + key;
    return '<svg class="fh-wax" viewBox="-20 -20 240 240" aria-hidden="true" focusable="false"><defs><path id="' + id +
      '" fill-rule="evenodd" transform="' + e.at + '" d="' + e.d + '"/></defs><use href="#fm-seal-wax"/>' +
      '<use href="#' + id + '" x="1.6" y="1.8" fill="#2a0604" fill-opacity=".75"/><use href="#' + id + '" fill="url(#fm-gild)"/></svg>';
  };

  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics */ } };
  const nameSize = text => (text.length > 28 ? 'longer' : text.length > 16 ? 'long' : '');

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

  let current = null, listening = false;

  // The minute's own sound button sits over every screen; the home screen has its own in its place.
  function minuteSound(host, hide) {
    const b = host && host.querySelector('.fm .fm-sound');
    if (b) b.hidden = hide;
  }

  // Takes the home screen away: any open card closes, its clock and toast stop, and the minute's sound button comes back.
  function clear() {
    const cards = root.sjFirst && root.sjFirst.cards;
    if (cards && typeof cards.close === 'function') cards.close({ quiet: true });
    const r = current;
    current = null;
    if (!r) return;
    if (r.soundIcon) document.removeEventListener('sj-music-change', r.soundIcon);
    root.clearInterval(r.clock);
    root.clearTimeout(r.toastTimer);
    root.clearTimeout(r.panelTimer);
    r.anims.forEach(a => { try { a.cancel(); } catch (e) { /* already gone */ } });
    if (r.box.parentNode) r.box.parentNode.removeChild(r.box);
    minuteSound(r.host, false);
  }

  function show(opts) {
    const o = opts || {}, first = root.sjFirst || {}, w = first.words, S = first.sound;
    const ctx = o.ctx || {};
    if (typeof ctx.now !== 'function') ctx.now = Date.now;
    clear();
    if (first.reply && typeof first.reply.clear === 'function') first.reply.clear();
    const host = o.root;
    const box = el('div', 'fh');
    host.appendChild(box);
    host.hidden = false;
    minuteSound(host, true);
    const r = { box, host, ctx, clock: 0, toastTimer: 0, panelTimer: 0, toastGen: 0, anims: [], counting: false, seq: 0, lockKey: undefined };
    current = r;
    const live = () => current === r;
    const REDUCE = reduced();

    function anim(e, frames, a) {
      if (!e || !e.animate) return null;
      const made = e.animate(frames, Object.assign({ duration: 700, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }, a));
      r.anims.push(made);
      made.addEventListener('finish', () => { const i = r.anims.indexOf(made); if (i >= 0) r.anims.splice(i, 1); });
      return made;
    }
    const rise = (e, delay, d) => anim(e, REDUCE ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: d || 700, delay: delay || 0 });

    const preview = previewEnvelopes();
    const s = el('section', 'fm-screen fh-trip' + (preview ? '' : ' fh-launch'));
    s.setAttribute('aria-labelledby', 'fh-h');
    box.appendChild(s);
    const inner = el('div', 'fh-inner');
    s.appendChild(inner);

    // Hello: the kicker and the household's name.
    const hello = el('header', 'fh-hello');
    const name = first.coverLine ? first.coverLine(ctx.invite) : '';
    const kicker = el('p', 'fm-kicker', w.home.kicker);
    const h = el('h2', 'fh-name', name || w.home.kicker);
    h.id = 'fh-h';
    h.tabIndex = -1;
    const size = nameSize(h.textContent);
    if (size) h.setAttribute('data-size', size);
    kicker.hidden = !name;
    hello.appendChild(kicker);
    hello.appendChild(h);
    inner.appendChild(hello);

    // The big countdown and the small one.
    const count = el('div', 'fh-count');
    const days = el('span', 'fh-count-n', '0');
    const side = el('span', 'fh-count-side');
    const daysLabel = el('span', 'fh-count-l');
    const clockEl = el('span', 'fh-clock');
    side.appendChild(daysLabel);
    side.appendChild(clockEl);
    const todayEl = el('span', 'fh-today', w.home.today);
    todayEl.hidden = true;
    count.appendChild(days);
    count.appendChild(side);
    count.appendChild(todayEl);
    inner.appendChild(count);
    const next = preview ? el('p', 'fh-next') : el('div', 'fh-launch-row');
    const grid = el('div', preview ? 'fh-envs' : 'fh-ready-list');
    const envButtons = [];
    let nextText, remind, roomButton;
    if (preview) {
      const nextIcon = el('span', 'fh-next-i');
      nextIcon.innerHTML = ICON.lock;
      nextText = el('span', 'fh-next-t');
      next.appendChild(nextIcon);
      next.appendChild(nextText);
      remind = el('a', 'fh-remind', w.home.remind);
      remind.setAttribute('aria-describedby', 'fh-remind-d');
      const remindWhat = el('span', null, w.home.remindLabel);
      remindWhat.id = 'fh-remind-d';
      remindWhat.hidden = true;
      next.appendChild(remind);
      next.appendChild(remindWhat);
      envelopes(ctx.now(), w, ctx.household).forEach(env => {
        const b = button('fh-env fh-' + env.state, null, () => tapEnvelope(b, env));
        b.setAttribute('aria-label', env.label);
        b.innerHTML = FLAP + sealFor(env.key) + '<span class="fh-env-i" aria-hidden="true">' + ICON.info + '</span>';
        b.appendChild(el('span', 'fh-env-t', env.name));
        b.appendChild(el('span', 'fh-env-d', env.stamp));
        grid.appendChild(b);
        envButtons.push(b);
      });
    } else {
      const labels = w.home.launch;
      const calendar = el('a', 'fh-add-weekend', labels.calendar);
      calendar.setAttribute('href', 'tuscany-2027.ics');
      next.appendChild(calendar);
      roomButton = button('fh-my-room', w.home.envelopes.room.name, () => {
        if (roomReady(ctx.now(), ctx.household)) openCard('myroom', roomButton);
      });
      roomButton.hidden = !roomReady(ctx.now(), ctx.household);
      next.appendChild(roomButton);
      function shortcut(id, title, note, key, data) {
        const b = button('fh-shortcut fh-' + id, null, () => openCard(key, b, data));
        b.appendChild(el('span', 'fh-action-title', title));
        b.appendChild(el('span', 'fh-action-note', note));
        grid.appendChild(b);
      }
      shortcut('weekend', labels.weekend, labels.dates, 'weekend');
      shortcut('wear', labels.wear, labels.pack, 'weekend', 'guide');
      shortcut('travel', labels.travel, labels.arrival, 'travel', 'arrival');
    }
    inner.appendChild(next);
    inner.appendChild(grid);

    // The dock.
    const dock = el('nav', 'fh-dock');
    dock.setAttribute('aria-label', w.dock.label);
    // The next step: one line across the top of the dock naming the one thing left to do; hidden when nothing is.
    // It opens the same card as that dock button, and focus goes back to the dock button, which is always there.
    const step = button('fh-step', null, () => { if (r.step) openCard(r.step.card, dockButtons[DOCK_KEYS.indexOf(r.step.card)]); });
    step.appendChild(el('span', 'fh-step-k', w.home.step.kicker));
    const stepText = el('span', 'fh-step-t');
    step.appendChild(stepText);
    const stepGo = el('span', 'fh-step-go');
    stepGo.setAttribute('aria-hidden', 'true');
    stepGo.innerHTML = ICON.go;
    step.appendChild(stepGo);
    step.hidden = true;
    dock.appendChild(step);
    const dockButtons = DOCK_KEYS.map((key, i) => {
      const b = button('fh-dk', null, () => openCard(key, b));
      const ico = el('span', 'fh-ico');
      ico.innerHTML = ICON[DOCK_ICONS[i]];
      b.appendChild(ico);
      b.appendChild(el('span', 'fh-dk-t'));
      dock.appendChild(b);
      return b;
    });
    inner.appendChild(dock);

    // The foot: Questions and watch again.
    const foot = el('div', 'fh-foot');
    const questions = button('fh-link', w.home.questions, () => openCard('questions', questions));
    foot.appendChild(questions);
    foot.appendChild(button('fh-link', w.home.watch, watchAgain));
    inner.appendChild(foot);

    const soundBtn = button('fm-round fh-sound', null, () => { if (!S) return; S.unlock(); S.toggle(); soundIcon(); });
    box.appendChild(soundBtn);
    function soundIcon() {
      const on = !!(S && S.on());
      soundBtn.innerHTML = on ? ICON.soundOn : ICON.soundOff;
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      soundBtn.setAttribute('aria-label', on ? w.minute.soundOn : w.minute.soundOff);
    }
    soundIcon();
    r.soundIcon = soundIcon;
    document.addEventListener('sj-music-change', soundIcon);

    const toastEl = el('p', 'fh-toast');
    toastEl.setAttribute('role', 'status');
    toastEl.hidden = true;
    box.appendChild(toastEl);

    // from: the control that opened the card, so focus goes back to it when the card closes.
    // data: what the card needs to know (the envelope panel: which envelope).
    function openCard(key, from, data) {
      const cards = first.cards;
      root.clearTimeout(r.panelTimer);
      if (cards && typeof cards.open === 'function') cards.open(key, ctx, { root: host, from, data });
    }
    function tapEnvelope(b, env) {
      // A ready envelope opens its own card at once (asked fresh: its date may have passed since the screen was drawn).
      const ready = READY_CARD[env.key] && envelopes(ctx.now(), w, ctx.household).some(e => e.key === env.key && e.state === 'ready');
      if (ready) { if (S) S.pop(0.4); haptic([8]); openCard(READY_CARD[env.key], b); return; }
      if (!REDUCE) anim(b, [{ transform: 'none' }, { transform: 'translateX(-6px) rotate(-1deg)' }, { transform: 'translateX(5px) rotate(1deg)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }], { duration: 500, easing: 'ease', fill: 'none' });
      if (S) S.pop(0.4);
      haptic([8, 40, 8]);
      // The shake shows first, then the panel of what is inside rises; with reduced motion it opens at once.
      // A card opened during the shake (or one already open) is never replaced.
      const cards = first.cards, cardOpen = () => !!(cards && typeof cards.openKey === 'function' && cards.openKey());
      const openPanel = () => { if (live()) { if (!cardOpen()) openCard('envelope', b, env.key); } };
      root.clearTimeout(r.panelTimer);
      if (REDUCE) openPanel(); else r.panelTimer = root.setTimeout(openPanel, PANEL_AFTER_MS);
    }
    function toast(text, ms) {
      const gen = ++r.toastGen;
      toastEl.textContent = text;
      toastEl.hidden = false;
      anim(toastEl, [{ opacity: 0, transform: 'translate(-50%, 10px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 300 });
      root.clearTimeout(r.toastTimer);
      r.toastTimer = root.setTimeout(() => {
        if (!live() || gen !== r.toastGen) return;
        const a = anim(toastEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
        if (a) a.onfinish = () => { if (gen === r.toastGen) toastEl.hidden = true; }; else toastEl.hidden = true;
      }, ms || TOAST_MS);
    }
    function watchAgain() {
      if (!first.minute) return;
      clear();
      first.minute.play({ root: host, invite: ctx.invite, onDone: () => land(host, ctx) });
    }

    function paintDock() {
      dockItems(ctx.household, w, travelStamped(ctx), ctx.now()).forEach((item, i) => {
        const b = dockButtons[i];
        b.className = 'fh-dk fh-' + item.state;
        b.setAttribute('aria-label', item.aria);
        b.lastChild.textContent = item.label;
      });
      paintStep();
    }
    // Painted with the dock, every time: the step comes from the same household and the same moment.
    function paintStep() {
      const people = ctx.invite && Array.isArray(ctx.invite.people) ? ctx.invite.people : [];
      r.step = nextStep(ctx.household, people, ctx.now(), w);
      step.hidden = !r.step;
      inner.className = r.step ? 'fh-inner fh-has-step' : 'fh-inner';   // the envelopes are shorter with a step showing (see first.css)
      stepText.textContent = r.step ? r.step.label : '';
    }
    // The tiles' words and state, again: run when the next envelope changes (one has passed its opening time).
    function paintTiles(now) {
      if (!preview) {
        roomButton.hidden = !roomReady(now, ctx.household);
        return;
      }
      envelopes(now, w, ctx.household).forEach((env, i) => {
        envButtons[i].className = 'fh-env fh-' + env.state;
        envButtons[i].setAttribute('aria-label', env.label);
        envButtons[i].lastChild.textContent = env.stamp;
      });
    }
    function tick() {
      const now = ctx.now(), c = bigCount(now, w, ctx.weddingMs);
      const lock = core.nextLock(now), lockKey = lock ? lock.key : null;
      if (lockKey !== r.lockKey) { r.lockKey = lockKey; paintTiles(now); }
      // On the wedding day the countdown says so; after it, the countdown goes.
      const day = core.weddingDay(now, ctx.weddingMs);
      count.hidden = day === 'after';
      days.hidden = side.hidden = day !== 'before';
      todayEl.hidden = day !== 'today';
      if (!r.counting) days.textContent = String(c.days);
      daysLabel.textContent = c.label;
      clockEl.textContent = c.clock;
      if (!preview) return c.days;
      const line = nextLine(now, w);
      next.hidden = line === null;
      if (line !== null) nextText.textContent = line;
      const href = remindHref(now, root.navigator && root.navigator.userAgent, w);
      remind.hidden = !href;
      if (href && remind.getAttribute('href') !== href) {
        remind.setAttribute('href', href);
        if (href === DATES_FILE) { remind.removeAttribute('target'); remind.removeAttribute('rel'); }
        else { remind.target = '_blank'; remind.rel = 'noopener'; }
      }
      return c.days;
    }
    function countUp(to) {
      if (REDUCE || !root.requestAnimationFrame || !to) return;
      r.counting = true;
      const t0 = root.performance.now();
      const step = t => {
        if (!live()) return;
        const k = Math.min(1, Math.max(0, (t - t0) / COUNT_UP_MS));
        days.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) root.requestAnimationFrame(step); else r.counting = false;
      };
      days.textContent = '0';
      root.requestAnimationFrame(step);
    }

    r.paint = () => {
      paintDock();
      paintTiles(ctx.now());
      ctx.onHomeUpdate?.(ctx.household);
    };
    r.toast = toast;
    paintDock();
    countUp(tick());
    r.clock = root.setInterval(() => { if (live()) tick(); }, 1000);
    [hello, count, next].forEach((e, i) => rise(e, 80 + i * 90));
    Array.from(grid.children).forEach((e, i) => rise(e, 300 + i * 70, 650));
    [dock, foot].forEach((e, i) => rise(e, 380 + i * 90));
    root.setTimeout(() => {
      if (!live() || host.contains(document.activeElement)) return;
      try { h.focus({ preventScroll: true }); } catch (e) { /* not focusable yet */ }
    }, 350);
    // A card asked for by the screen before (only 'reply'): opened after the rise, only if home is still the screen
    // and no card is open (one the guest opened meanwhile is never replaced).
    if (o.open) {
      root.setTimeout(() => {
        const cards = first.cards;
        if (live() && cards && typeof cards.open === 'function' && !(typeof cards.openKey === 'function' && cards.openKey())) cards.open(o.open, ctx, { root: host, from: dockButtons[DOCK_KEYS.indexOf(o.open)] });
      }, OPEN_AFTER_MS);
    }
    listen();
  }

  // Reads the household, then lands: home with the fresh answer, the can't-come screen for a no.
  // A save that lands while the read is out wins: the read is dropped and the household as it is now decides.
  function land(host, ctx) {
    const first = root.sjFirst || {}, token = ctx.invite && ctx.invite.token;
    const done = household => {
      const next = afterRefresh(household, ctx.now());
      if (next !== 'keep') ctx.household = household;
      else forgetRooms(ctx);
      if (next === 'render' || next === 'keep') show({ root: host, ctx });
      else first.reply.show({ root: host, ctx, mode: next });
    };
    if (!token || !first.store) { done(undefined); return; }
    readFresh({ seq: 0, ctx }, first.store.load, done, () => done(ctx.household));
  }

  // Applies a read only if it is the newest one and the household was not replaced meanwhile; otherwise stale() if given.
  function readFresh(r, load, apply, stale) {
    const seq = ++r.seq, householdAtStart = r.ctx.household;
    return load(r.ctx.invite.token).then(function (household) {
      if (seq !== r.seq || r.ctx.household !== householdAtStart) { if (typeof stale === 'function') stale(); return; }
      return apply(household);
    });
  }

  // A short message on the home screen (a card's save that failed after the card was closed).
  function toastHome(text, ms) {
    if (current && typeof current.toast === 'function') current.toast(text, ms);
  }

  // Paints the dock again from ctx.household, without a read (after a card has saved).
  function repaint() {
    if (current && typeof current.paint === 'function') current.paint();
  }

  // An inconclusive refresh keeps the reply, but an earlier allocation cannot be shown as current.
  function forgetRooms(ctx) {
    if (!ctx.household || !ctx.household.rooms) return;
    const copy = Object.assign({}, ctx.household);
    delete copy.rooms;
    ctx.household = copy;
  }

  function refresh() {
    const r = current, first = root.sjFirst || {};
    const token = r && r.ctx.invite && r.ctx.invite.token;
    if (!token || !first.store) return Promise.resolve();
    return readFresh(r, first.store.load, function (household) {
      if (current !== r) return;
      const next = afterRefresh(household, r.ctx.now());
      const cards = first.cards;
      const roomOpen = cards && typeof cards.openKey === 'function' && cards.openKey() === 'myroom';
      if (next === 'keep') {
        if (roomOpen) { cards.close(); r.toast(first.words.errors.load); }
        forgetRooms(r.ctx);
        r.paint();
        return;
      }
      const before = r.ctx.household;
      const changed = stayChanged(r.ctx.household, household);
      r.ctx.household = household;
      // cantcome, ask or closed: the home screen (and any card) goes.
      if (next !== 'render') { clear(); first.reply.show({ root: r.host, ctx: r.ctx, mode: next }); return; }
      // A partner's different stay choice: an open Stay card would overwrite it, so it closes.
      if (changed && cards && typeof cards.openKey === 'function' && cards.openKey() === 'stay') cards.close();
      if (roomOpen && (!roomReady(r.ctx.now(), household) ||
          JSON.stringify(core.roomsOf(before)) !== JSON.stringify(core.roomsOf(household)))) cards.close();
      r.paint();
      return true;
    });
  }

  // Registered once, however many times the home screen is shown.
  function listen() {
    if (listening) return;
    listening = true;
    document.addEventListener('visibilitychange', () => {
      if (!current) return;
      if (document.visibilityState === 'visible') refresh();
      else {
        const cards = root.sjFirst.cards;
        if (cards && cards.openKey && cards.openKey() === 'myroom') cards.close({ quiet: true });
      }
    });
  }

  // The info panel for one envelope, opened as the 'envelope' card (js/first/cards.js) with data: its key. Its seal
  // uses its own ids, since the tile's seal is still on the page behind it. A tap on the dimmed space around the panel
  // closes it, as the close control and Escape do.
  const envelopeCard = {
    build(card) {
      const w = card.w, info = envelopeInfo(card.data, card.ctx.now(), root.navigator && root.navigator.userAgent, w);
      if (!info) return;
      card.heading(info.name);
      const seal = card.rise(card.el('div', 'fe-seal'));
      seal.innerHTML = sealFor(info.key, 'fe-emb-');
      card.body.appendChild(seal);
      if (info.what) card.body.appendChild(card.rise(card.el('p', 'fe-what', info.what)));
      card.body.appendChild(card.rise(card.el('p', 'fe-when', info.when)));
      if (info.remind) {
        const a = card.rise(card.el('a', 'fh-remind fe-remind', w.home.remind));
        a.setAttribute('href', info.remind);
        a.setAttribute('aria-describedby', 'fe-remind-d');
        if (info.remind !== DATES_FILE) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); }
        card.body.appendChild(a);
        const what = card.el('span', 'fe-remind-d', w.home.remindLabel);
        what.id = 'fe-remind-d';
        what.hidden = true;
        card.body.appendChild(what);
      }
      const frame = card.body.closest ? card.body.closest('.fc-card') : null;
      if (frame) frame.addEventListener('click', e => { if (e.target === frame) card.close(); });
    }
  };

  const api = { EMBLEMS, envelopes, envelopeInfo, envelopeCard, dockItems, nextStep, bigCount, nextLine, remindHref, afterRefresh, stayChanged, readFresh,
    home: { show, refresh, repaint, toast: toastHome, clear, previewEnvelopes, roomReady } };
  root.sjFirst = Object.assign(root.sjFirst || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
(function (root) {
  'use strict';
  // The Getting there card's rules, with no screen in them: what a guest can choose, which step comes next, which
  // direct routes are in play, and the shape of a stamped ticket (the same checks as the database rules).
  // A plan is what the guest is building. A ticket is a finished plan, as it is saved.
  //   plan   { froms, from, to, toText, via, last, arrive, leave }
  //          froms: the UK airports being compared. from: the chosen UK airport, or one of KINDS.
  //          to: one of the six airports, 'OTHER' (then toText says where) or 'NONE' (already in Italy, not flying).
  //   ticket { from, to?, toText?, via?, last, arrive, leave, who? }   who: people by position, never by name.
  const LAST = ['hire', 'lift', 'taxi', 'public', 'own'];
  const ARRIVE = ['early', 'thu', 'fri', 'sat'];
  const LEAVE = ['sun', 'mon', 'later'];
  const KINDS = ['ABROAD', 'ITALY', 'ROAD', 'TRAIN'];   // ways of setting off that are not a UK airport
  const GROUPS = [
    { key: 'london', codes: ['LHR', 'LGW', 'LCY', 'LTN', 'STN', 'SEN'] }, { key: 'northwest', codes: ['MAN', 'LPL'] },
    { key: 'yorkshire', codes: ['LBA', 'NCL'] }, { key: 'midlands', codes: ['BHX', 'EMA'] },
    { key: 'scotland', codes: ['EDI', 'GLA', 'PIK'] }, { key: 'southwest', codes: ['BRS', 'CWL'] }, { key: 'ni', codes: ['BFS'] }
  ];
  const PRICE_MAX_AGE_MS = 14 * 24 * 3600 * 1000;
  const ARRIVE_DATE = { thu: '2027-05-27', fri: '2027-05-28', sat: '2027-05-29' };
  const LEAVE_DATE = { sun: '2027-05-30', mon: '2027-05-31' };
  const MAX_TEXT = 60, MAX_PEOPLE = 8, MAX_FROMS = 18;
  // Room on the ticket at 375 px: a code with its name in one box, and two lines of summary under the boxes.
  const BOX_MAX = 18, SUMMARY_MAX = 52, PLACE_MAX = 30;
  const CODE = /^[A-Z]{3}$/;

  // core.js loads first on the page; under Node tests it is required here.
  const core = root.sjFirst && root.sjFirst.fill ? root.sjFirst
    : typeof require === 'function' ? require('./core.js') : {};
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isCode = v => typeof v === 'string' && CODE.test(v);
  const isKind = v => KINDS.indexOf(v) >= 0;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const newPlan = () => ({ froms: [], from: null, to: null, toText: '', via: null, last: null, arrive: null, leave: null });
  const copy = p => Object.assign({}, p, { froms: p.froms.slice() });

  // Own car makes sense only for someone driving all the way (nothing else does) or already in Italy.
  function lastOptions(plan) {
    if (plan.from === 'ROAD') return ['own'];
    return plan.from === 'ITALY' ? LAST.slice() : LAST.filter(k => k !== 'own');
  }
  // A new way of setting off: the route goes, and a last stretch that no longer fits goes with it.
  function setOff(plan, froms, from) {
    const p = Object.assign(copy(plan), { froms, from, to: null, toText: '', via: null });
    if (from === 'ROAD') p.last = 'own';
    else if (plan.from === 'ROAD' || lastOptions(p).indexOf(p.last) < 0) p.last = null;
    return p;
  }
  function withRoute(plan, r) {
    if (!isObject(r)) return null;
    const uk = plan.froms.length > 0;
    if (uk ? plan.froms.indexOf(r.from) < 0 : (plan.from !== 'ABROAD' && plan.from !== 'ITALY')) return null;
    const flying = isCode(r.to) || r.to === 'OTHER';
    if (!flying && !(r.to === 'NONE' && plan.from === 'ITALY')) return null;
    if (uk && r.via != null && r.via !== 'direct' && r.via !== 'change') return null;
    return Object.assign(copy(plan), {
      from: uk ? r.from : plan.from, to: r.to, via: uk && r.via ? r.via : null,
      toText: r.to === 'OTHER' && plan.to === 'OTHER' ? plan.toText : ''
    });
  }

  // Always a new plan. A change it does not understand gives back an untouched copy.
  function choose(plan, change) {
    const c = isObject(change) ? change : {};
    if (Array.isArray(c.froms)) {
      const froms = c.froms.filter((code, i) => isCode(code) && c.froms.indexOf(code) === i).slice(0, MAX_FROMS);
      return setOff(plan, froms, null);
    }
    if (isKind(c.kind)) return setOff(plan, [], c.kind);
    if (has(c, 'route')) return withRoute(plan, c.route) || copy(plan);
    const p = copy(plan);
    if (typeof c.toText === 'string' && p.to === 'OTHER') p.toText = c.toText.slice(0, MAX_TEXT);
    else if (lastOptions(p).indexOf(c.last) >= 0) p.last = c.last;
    else if (ARRIVE.indexOf(c.arrive) >= 0) p.arrive = c.arrive;
    else if (LEAVE.indexOf(c.leave) >= 0) p.leave = c.leave;
    return p;
  }

  function nextStep(plan) {
    if (!plan.froms.length && !plan.from) return 'from';
    const noRoute = plan.from === 'ROAD' || plan.from === 'TRAIN';
    if (!noRoute && (!plan.to || (plan.to === 'OTHER' && !plan.toText.trim()))) return 'route';
    if (!plan.last) return 'last';
    return plan.arrive && plan.leave ? 'done' : 'days';
  }

  // Each place is a person, so gaps become false and nothing shifts (the same idea as the reply's coming list).
  function cleanWho(raw) {
    let list = raw;
    if (isObject(raw)) {
      const keys = Object.keys(raw);
      if (!keys.length || !keys.every(k => /^[0-7]$/.test(k))) return null;
      list = [];
      for (let i = 0; i <= Math.max.apply(null, keys.map(Number)); i++) list.push(raw[i] == null ? false : raw[i]);
    }
    if (!Array.isArray(list) || !list.length || list.length > MAX_PEOPLE) return null;
    list = Array.from(list, v => (v == null ? false : v));
    return list.every(v => typeof v === 'boolean') && list.some(Boolean) ? list : null;
  }

  const TICKET_KEYS = ['from', 'to', 'toText', 'via', 'last', 'arrive', 'leave', 'who', 'at'];
  // A ticket in the saved shape, or null. `at` (when it was stamped) is kept when the database sends it back.
  function cleanTicket(raw) {
    if (!isObject(raw) || !Object.keys(raw).every(k => TICKET_KEYS.indexOf(k) >= 0)) return null;
    const uk = isCode(raw.from);
    if (!uk && !isKind(raw.from)) return null;
    if (LAST.indexOf(raw.last) < 0 || ARRIVE.indexOf(raw.arrive) < 0 || LEAVE.indexOf(raw.leave) < 0) return null;
    const out = { from: raw.from };
    if (has(raw, 'to')) {
      if (raw.from === 'ROAD' || raw.from === 'TRAIN' || !(isCode(raw.to) || raw.to === 'OTHER')) return null;
      out.to = raw.to;
    } else if (uk || raw.from === 'ABROAD') return null;
    if (out.to === 'OTHER') {
      if (typeof raw.toText !== 'string' || !raw.toText.trim() || raw.toText.length > MAX_TEXT) return null;
      out.toText = raw.toText;
    } else if (has(raw, 'toText')) return null;
    if (has(raw, 'via')) {
      if (!uk || (raw.via !== 'direct' && raw.via !== 'change')) return null;
      out.via = raw.via;
    }
    out.last = raw.last; out.arrive = raw.arrive; out.leave = raw.leave;
    if (has(raw, 'who')) {
      const who = cleanWho(raw.who);
      if (!who) return null;
      out.who = who;
    }
    if (has(raw, 'at')) {
      if (typeof raw.at !== 'number') return null;
      out.at = raw.at;
    }
    return out;
  }

  // The ticket a finished plan saves as, or null while a box is still empty. who: booleans by position, or left out.
  function ticketOf(plan, who) {
    if (nextStep(plan) !== 'done') return null;
    const t = { from: plan.from };
    if (plan.to && plan.to !== 'NONE') t.to = plan.to;
    if (plan.to === 'OTHER') t.toText = plan.toText.trim();
    if (plan.via) t.via = plan.via;
    t.last = plan.last; t.arrive = plan.arrive; t.leave = plan.leave;
    if (who !== undefined) t.who = who;
    return cleanTicket(t);
  }

  const PLAN_KEYS = Object.keys(newPlan());
  // A plan as kept on the phone, or null when it is not one choose could have made.
  function cleanPlan(raw) {
    if (!isObject(raw) || Object.keys(raw).length !== PLAN_KEYS.length || !PLAN_KEYS.every(k => has(raw, k))) return null;
    if (!Array.isArray(raw.froms) || typeof raw.toText !== 'string') return null;
    let p = choose(newPlan(), { froms: raw.froms });
    if (p.froms.length !== raw.froms.length) return null;
    if (raw.from !== null && !p.froms.length) p = choose(p, { kind: raw.from });
    if (raw.to !== null) p = choose(p, { route: { from: raw.from, to: raw.to, via: raw.via } });
    p = choose(p, { toText: raw.toText });
    ['last', 'arrive', 'leave'].forEach(k => { if (raw[k] !== null) p = choose(p, { [k]: raw[k] }); });
    return PLAN_KEYS.every(k => JSON.stringify(p[k]) === JSON.stringify(raw[k])) ? p : null;
  }

  // The plan a stamped ticket came from, so it can be opened again and changed; null for anything that is not a ticket.
  function planOf(ticket) {
    const tk = cleanTicket(ticket);
    if (!tk) return null;
    let p = choose(newPlan(), isCode(tk.from) ? { froms: [tk.from] } : { kind: tk.from });
    const to = tk.to || (tk.from === 'ITALY' ? 'NONE' : null);
    if (to) p = choose(p, { route: { from: tk.from, to, via: tk.via } });
    if (tk.toText) p = choose(p, { toText: tk.toText });
    return ['last', 'arrive', 'leave'].reduce((plan, k) => choose(plan, { [k]: tk[k] }), p);
  }

  // { gbp, at } for a route with a usable, recent price; otherwise null.
  function priceFor(prices, from, to, nowMs) {
    const e = isObject(prices) && isObject(prices.routes) ? prices.routes[from + '-' + to] : null;
    if (!isObject(e) || typeof e.gbp !== 'number' || !isFinite(e.gbp) || e.gbp <= 0 || typeof e.at !== 'number') return null;
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    return now - e.at > PRICE_MAX_AGE_MS ? null : { gbp: e.gbp, at: e.at };
  }

  // The six airports, nearest the villa first.
  function airportsByDrive(data) {
    const list = isObject(data) && Array.isArray(data.airports) ? data.airports.filter(a => isObject(a) && isCode(a.code)) : [];
    return list.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  // One row per direct route from the airports being compared. sort: 'drive' | 'airport' | 'price'.
  function routes(data, froms, sort, prices, nowMs) {
    const ranks = {};
    airportsByDrive(data).forEach((a, i) => { ranks[a.code] = i; });
    const uk = isObject(data) && isObject(data.ukAirports) ? data.ukAirports : {};
    const picked = Array.isArray(froms) ? froms.filter((c, i) => froms.indexOf(c) === i) : [];
    const rows = [];
    picked.forEach(function (from, fromRank) {
      const flies = isObject(uk[from]) && Array.isArray(uk[from].flies) ? uk[from].flies : [];
      const byTo = {};
      flies.forEach(function (f) {
        if (!isObject(f) || !has(ranks, f.to)) return;
        if (!byTo[f.to]) rows.push(byTo[f.to] = { from, to: f.to, airlines: [], notes: [], driveRank: ranks[f.to], fromRank, price: priceFor(prices, from, f.to, nowMs) });
        if (typeof f.airline === 'string' && byTo[f.to].airlines.indexOf(f.airline) < 0) byTo[f.to].airlines.push(f.airline);
        if (typeof f.days === 'string' && f.days && byTo[f.to].notes.indexOf(f.days) < 0) byTo[f.to].notes.push(f.days);
      });
    });
    const byDrive = (a, b) => a.driveRank - b.driveRank || a.fromRank - b.fromRank;
    const byAirport = (a, b) => a.fromRank - b.fromRank || a.driveRank - b.driveRank;
    const byPrice = (a, b) => (a.price && b.price ? a.price.gbp - b.price.gbp : a.price ? -1 : b.price ? 1 : 0) || byDrive(a, b);
    // A route with a note about its days misses the weekend, so it never comes before one that fits.
    const misses = r => (r.notes.length ? 1 : 0), order = sort === 'airport' ? byAirport : sort === 'price' ? byPrice : byDrive;
    rows.sort((a, b) => misses(a) - misses(b) || order(a, b));
    return rows.map(r => ({ from: r.from, to: r.to, airlines: r.airlines, notes: r.notes, driveRank: r.driveRank, price: r.price }));
  }

  // ---------- what the ticket shows ----------
  const text = v => (typeof v === 'string' ? v : '');
  const airportOf = (data, code) => airportsByDrive(data).find(a => a.code === code) || null;
  function ukName(data, code) {
    const a = isObject(data) && isObject(data.ukAirports) ? data.ukAirports[code] : null;
    return isObject(a) ? text(a.name) : '';
  }
  const driveOf = a => (a && isObject(a.drive) ? a.drive : {});
  // The guest's own words for an airport, shortened to what the ticket has room for.
  function placeText(plan) {
    const s = plan.toText.trim();
    return s.length > PLACE_MAX ? s.slice(0, PLACE_MAX - 1).trim() + '\u2026' : s;
  }

  // The four boxes: { from, to, last, days }, each { v, s } (the value and a small note) or null while empty.
  function fields(plan, data, w) {
    const T = w.travel, box = (v, s) => ({ v, s: s && v.length + s.length <= BOX_MAX ? s : '' });
    let from = null, to = null;
    if (isKind(plan.from)) from = box(T.from.kinds[plan.from]);
    else if (plan.from) from = box(plan.from, ukName(data, plan.from));
    else if (plan.froms.length === 1) from = box(plan.froms[0], ukName(data, plan.froms[0]));
    else if (plan.froms.length) from = box(plan.froms[0] + ' +' + (plan.froms.length - 1));
    if (plan.from === 'ROAD' || plan.from === 'TRAIN') to = box(w.minute.estate);
    else if (plan.to === 'NONE') to = box(T.route.notFlying);
    else if (plan.to === 'OTHER') to = placeText(plan) ? box(placeText(plan)) : null;
    else if (plan.to) to = box(plan.to, text((airportOf(data, plan.to) || {}).shortName));
    const a = plan.arrive ? T.days.arrive[plan.arrive] : '', l = plan.leave ? T.days.leave[plan.leave] : '';
    return {
      from, to,
      last: plan.last ? box(T.last.options[plan.last]) : null,
      days: a && l ? box(core.fill(plan.leave === 'later' ? T.days.stay : T.days.span, { from: a, to: l })) : a || l ? box(a || l) : null
    };
  }

  // One line under the boxes for where the plan has got to.
  function summary(plan, data, w) {
    const T = w.travel, S = T.summary;
    if (plan.from === 'ROAD') return S.road;
    if (plan.from === 'TRAIN') return S.train;
    if (plan.to === 'NONE') return S.italy;
    const airport = plan.to && plan.to !== 'OTHER' ? airportOf(data, plan.to) : null;
    const place = plan.to === 'OTHER' ? placeText(plan) : plan.to ? text((airport || {}).shortName) || plan.to : '';
    const drive = text(driveOf(airport).label);
    const tail = drive ? ', ' + core.fill(T.route.drive, { drive }) : '';
    const withDrive = line => (line.length + tail.length <= SUMMARY_MAX ? line + tail : line);
    if (isKind(plan.from)) return place ? withDrive(core.fill(S.landing, { to: place })) : T.from.kinds[plan.from];
    if (plan.from && place) return withDrive(core.fill(S.trip, { from: ukName(data, plan.from) || plan.from, to: place }));
    if (plan.froms.length === 1) return core.fill(S.comparingOne, { from: ukName(data, plan.froms[0]) || plan.froms[0] });
    return plan.froms.length ? core.fill(S.comparing, { n: plan.froms.length }) : S.empty;
  }

  // What is sourced about each way of doing the last stretch from the landing airport: the drive for a taxi, the drive
  // and its tolls for a driver, the trains and buses. Empty when the plan lands nowhere the data knows.
  function lastFacts(plan, data, w) {
    const airport = plan.to ? airportOf(data, plan.to) : null, facts = {};
    if (!airport) return facts;
    const d = driveOf(airport), known = text(d.label) && typeof d.km === 'number';
    const road = known ? core.fill(w.travel.last.fact, { drive: d.label.charAt(0).toUpperCase() + d.label.slice(1), km: Math.round(d.km) }) : '';
    const driving = [road, isObject(d.tolls) ? text(d.tolls.summary) : ''].filter(Boolean).join('. ');
    const trains = isObject(airport.publicTransport) ? text(airport.publicTransport.summary) : '';
    if (driving) facts.hire = facts.own = driving;
    if (road) facts.taxi = road;
    if (trains) facts.public = trains;
    return facts;
  }

  // The people coming, by their place on the invitation: [{ i, name }].
  function comingPeople(invite, household) {
    const people = isObject(invite) && Array.isArray(invite.people) ? invite.people : [];
    const reply = isObject(household) && isObject(household.reply) ? household.reply : null;
    if (!reply || reply.answer !== 'yes' || !Array.isArray(reply.coming)) return [];
    return people.map((name, i) => ({ i, name })).filter(p => typeof p.name === 'string' && reply.coming[p.i] === true);
  }
  // who for a ticket: one boolean per person on the invitation, true for the places picked.
  function whoList(count, picked) {
    const n = Math.max(0, Math.min(MAX_PEOPLE, Math.floor(Number(count)) || 0));
    return Array.from({ length: n }, (_, i) => picked.indexOf(i) >= 0);
  }

  // Google Flights for this route on the guest's days, or Fri 28 to Mon 31 May 2027 until they have chosen.
  function flightsLink(from, to, arrive, leave) {
    if (!isCode(from) || !isCode(to)) return null;
    const out = ARRIVE_DATE[arrive] || ARRIVE_DATE.fri, back = LEAVE_DATE[leave] || LEAVE_DATE.mon;
    return 'https://www.google.com/travel/flights?q=' + encodeURIComponent('Flights from ' + from + ' to ' + to + ' on ' + out + ' through ' + back);
  }

  // 'yes': may stamp. 'reply': has not replied yet. 'no': said they can't come.
  function canStamp(household) {
    const answer = isObject(household) && isObject(household.reply) ? household.reply.answer : null;
    return answer === 'yes' ? 'yes' : answer === 'no' ? 'no' : 'reply';
  }

  const api = { LAST, ARRIVE, LEAVE, KINDS, GROUPS, PRICE_MAX_AGE_MS, SUMMARY_MAX, newPlan, choose, nextStep, lastOptions, routes, airportsByDrive,
    ticketOf, cleanTicket, cleanPlan, planOf, priceFor, flightsLink, canStamp, fields, summary, lastFacts, comingPeople, whoList };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.travel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
(function (root) {
  'use strict';
  // The Getting there card's map: the UK down to Tuscany as one SVG, drawn in the welcome film's projection
  // (Lambert conformal conic, standard parallels 42 and 45 N, centred on 11.6 E), with the maths written out here.
  // create() builds it in a host element and show(view) redraws it for what the guest has chosen so far:
  //   a fan of arcs for airports being compared, one arc with a plane and then the drive for a chosen route,
  //   a single line for a trip overland. Every position comes from data/getting-there.json.
  // Lines and markers keep the same size on screen at every zoom. Nothing here is the only way to choose anything.
  const RAD = Math.PI / 180, PAR0 = 42 * RAD, PAR1 = 45 * RAD, MID_LON = 11.6, SCALE = 3000;
  const MIN_SPAN = 56;   // map units: the camera never frames less than this (about 120 km)
  const NS = 'http://www.w3.org/2000/svg';
  const tany = phi => Math.tan((Math.PI / 2 + phi) / 2);
  const CN = Math.log(Math.cos(PAR0) / Math.cos(PAR1)) / Math.log(tany(PAR1) / tany(PAR0));
  const CF = Math.cos(PAR0) * Math.pow(tany(PAR0), CN) / CN;
  const isNum = v => typeof v === 'number' && isFinite(v);
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

  // [x, y] in map units; y grows southwards, as on screen.
  function project(lon, lat) {
    const lam = (lon - MID_LON) * RAD, r = CF / Math.pow(tany(lat * RAD), CN);
    return [SCALE * r * Math.sin(CN * lam), SCALE * (r * Math.cos(CN * lam) - CF)];
  }

  // The box that holds every point with `pad` (a fraction) of room on each side, widened or heightened to `aspect`.
  function fitBox(points, pad, aspect) {
    const pts = Array.isArray(points) && points.length ? points : [[0, 0]];
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    let w = Math.max(x1 - x0, MIN_SPAN) * (1 + pad * 2), h = Math.max(y1 - y0, MIN_SPAN) * (1 + pad * 2);
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  }

  // A gentle curve from a to b; bend is how far it bows, as a fraction of its length (the sign picks the side).
  function arcPath(a, b, bend) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const cx = (a[0] + b[0]) / 2 + dy * bend, cy = (a[1] + b[1]) / 2 - dx * bend;
    return 'M' + a[0] + ',' + a[1] + ' Q' + cx + ',' + cy + ' ' + b[0] + ',' + b[1];
  }

  const fixed = p => p[0].toFixed(2) + ',' + p[1].toFixed(2);
  // The outline file's rings for one role ('land' or 'italy') as one path; '' when there is nothing usable.
  function outlinePath(outline, role) {
    const features = isObject(outline) && Array.isArray(outline.features) ? outline.features : [];
    let d = '';
    features.forEach(function (f) {
      if (!isObject(f) || !isObject(f.properties) || f.properties.role !== role || !isObject(f.geometry)) return;
      const polys = Array.isArray(f.geometry.coordinates) ? f.geometry.coordinates : [];
      polys.forEach(poly => (Array.isArray(poly) ? poly : []).forEach(function (ring) {
        const pts = (Array.isArray(ring) ? ring : []).filter(c => Array.isArray(c) && isNum(c[0]) && isNum(c[1]));
        if (pts.length >= 3) d += 'M' + pts.map(c => fixed(project(c[0], c[1]))).join('L') + 'Z';
      }));
    });
    return d;
  }
  // A drive from the data ([lat, lon] pairs) as a path; '' unless every point is usable.
  function linePath(polyline) {
    const pts = Array.isArray(polyline) ? polyline : [];
    if (pts.length < 2 || !pts.every(c => Array.isArray(c) && isNum(c[0]) && isNum(c[1]))) return '';
    return 'M' + pts.map(c => fixed(project(c[1], c[0]))).join('L');
  }

  // What to draw for a view. known: { uk: {code: ...}, it: {code: ...} }, the airports the data can place.
  function sceneOf(view, known) {
    const v = isObject(view) ? view : {};
    if (v.from === 'ROAD' || v.from === 'TRAIN') return 'overland';
    const kind = v.from === 'ABROAD' || v.from === 'ITALY', uk = !!known.uk[v.from];
    if (v.to && known.it[v.to] && (kind || uk)) return 'trip';
    if (kind) return 'italy';
    if (v.to && uk) return 'origin';
    return (Array.isArray(v.froms) ? v.froms : []).some(c => known.uk[c]) ? 'fan' : 'all';
  }

  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  // Room kept clear on screen: the card's heading above the map, the ticket's overlap below.
  const INSET = { top: 46, bottom: 26 };
  const FADE = { lon: 1.3, lat: 49.9, r: 525 };   // where the land is gone, in map units from this point

  function create(opts) {
    const o = opts || {}, host = o.host, data = isObject(o.data) ? o.data : {}, reduced = !!o.reduced;
    const doc = host.ownerDocument;
    function sv(tag, attrs, parent) {
      const e = doc.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k]));
      if (parent) parent.appendChild(e);
      return e;
    }

    // ---- where things are ----
    const P = { uk: {}, it: {}, villa: [0, 0], road: [0, 0] }, flies = {}, drives = {}, names = {};
    (Array.isArray(data.airports) ? data.airports : []).forEach(function (a) {
      const t = isObject(a) ? a.terminal : null;
      if (!isObject(t) || !isNum(t.lat) || !isNum(t.lon) || typeof a.code !== 'string') return;
      P.it[a.code] = project(t.lon, t.lat);
      names[a.code] = typeof a.shortName === 'string' ? a.shortName : a.code;
      drives[a.code] = isObject(a.drive) ? linePath(a.drive.polyline) : '';
    });
    const ukData = isObject(data.ukAirports) ? data.ukAirports : {};
    Object.keys(ukData).forEach(function (code) {
      const a = ukData[code], p = isObject(a) ? a.pos : null;
      if (!isObject(p) || !isNum(p.lat) || !isNum(p.lon)) return;
      P.uk[code] = project(p.lon, p.lat);
      flies[code] = {};
      (Array.isArray(a.flies) ? a.flies : []).forEach(f => { if (isObject(f) && P.it[f.to]) flies[code][f.to] = true; });
    });
    const sat = isObject(data.venue) && isObject(data.venue.satnav) ? data.venue.satnav : null;
    if (sat && isNum(sat.lat) && isNum(sat.lon)) P.villa = project(sat.lon, sat.lat);
    // A trip overland has no known start, so its line comes in from the north-west of the map.
    const bb = isObject(o.outline) && Array.isArray(o.outline.bbox) && o.outline.bbox.length === 4 && o.outline.bbox.every(isNum)
      ? o.outline.bbox : [-11, 39.5, 19, 59.5];
    P.road = project(bb[0] + (bb[2] - bb[0]) * 0.4, bb[1] + (bb[3] - bb[1]) * 0.58);
    const itCodes = Object.keys(P.it), ukCodes = Object.keys(P.uk);
    const itPts = () => itCodes.map(c => P.it[c]);
    const allPts = () => ukCodes.map(c => P.uk[c]).concat(itPts(), [P.villa]);

    // ---- the drawing ----
    const svg = sv('svg', { 'class': 'tm-svg', role: 'img', 'aria-label': o.label || '', preserveAspectRatio: 'xMidYMid meet' });
    const defs = sv('defs', null, svg), grad = sv('radialGradient', { id: 'tm-glow' }, defs);
    sv('stop', { offset: '0', 'class': 'tm-glow-in' }, grad);
    sv('stop', { offset: '1', 'class': 'tm-glow-out' }, grad);
    // The outline is cut off in a box (its bbox), so the land and its coast fade into the sea before they reach the cut.
    const mid = project(FADE.lon, FADE.lat);
    ['land', 'coast'].forEach(function (part) {
      const fade = sv('radialGradient', { id: 'tm-' + part + '-fade', gradientUnits: 'userSpaceOnUse', cx: mid[0], cy: mid[1], r: FADE.r }, defs);
      [[0.66, 1], [0.84, 0.45], [1, 0]].forEach(s => sv('stop', { offset: s[0], 'stop-opacity': s[1], 'class': 'tm-' + part + '-stop' }, fade));
    });
    sv('path', { 'class': 'tm-land', d: outlinePath(o.outline, 'land'), fill: 'url(#tm-land-fade)', stroke: 'url(#tm-coast-fade)' }, svg);
    const italy = sv('path', { 'class': 'tm-italy', d: outlinePath(o.outline, 'italy') }, svg);
    sv('circle', { 'class': 'tm-glow', r: 52, cx: P.villa[0], cy: P.villa[1], fill: 'url(#tm-glow)' }, svg);
    const drive = sv('path', { 'class': 'tm-route tm-drive' }, svg);
    const fan = sv('g', { 'class': 'tm-fan' }, svg);
    const arc = sv('path', { 'class': 'tm-route tm-arc' }, svg);
    const dots = sv('g', null, svg);
    const plane = sv('path', { 'class': 'tm-plane', d: 'M-6,-4 L7,0 L-6,4 L-3,0Z', opacity: 0 }, svg);

    let pick = null;
    const markers = [];
    function marker(kind, code, p, label, r) {
      const g = sv('g', { 'class': 'tm-dot tm-' + kind }, dots);
      sv('circle', { 'class': 'tm-hit', r: 14 }, g);
      sv('circle', { 'class': 'tm-ring', r: 9 }, g);
      if (kind === 'villa') sv('path', { 'class': 'tm-pt', d: 'M0,-7 L5,0 L0,7 L-5,0Z' }, g);
      else sv('circle', { 'class': 'tm-pt', r }, g);
      sv('text', { x: 10, y: 4 }, g).textContent = label;
      if (kind !== 'villa') g.addEventListener('click', () => { if (pick) pick(kind === 'uk' ? { uk: code } : { airport: code }); });
      const m = { el: g, x: p[0], y: p[1], kind, code };
      markers.push(m);
      return m;
    }
    ukCodes.forEach(c => marker('uk', c, P.uk[c], c, 2.6));
    itCodes.forEach(c => marker('it', c, P.it[c], names[c], 3.6));
    const villa = marker('villa', 'villa', P.villa, o.villaLabel || '', 0);
    host.appendChild(svg);

    // ---- the camera ----
    const EMPTY = { froms: [], from: null, to: null, wide: false };
    let px = { w: 1, h: 1 }, V = { x: 0, y: 0, w: 1, h: 1 }, run = 0, cur = EMPTY, curKey = '', lastTrip = '';
    let pose = { x: 0, y: 0, a: 0 };

    function frame(points, pad) {
      const top = Math.min(INSET.top, px.h * 0.22), bottom = Math.min(INSET.bottom, px.h * 0.12);
      const b = fitBox(points, pad, px.w / Math.max(40, px.h - top - bottom)), s = b.w / px.w;
      return { x: b.x, y: b.y - top * s, w: b.w, h: b.h + (top + bottom) * s };
    }
    function apply(v) {
      V = v;
      svg.setAttribute('viewBox', v.x + ' ' + v.y + ' ' + v.w + ' ' + v.h);
      const k = v.w / px.w;   // map units per pixel: everything of fixed size on screen is scaled by it
      svg.classList.toggle('tm-close', k < 0.62);
      arc.style.strokeWidth = 1.6 * k;
      drive.style.strokeWidth = 2.6 * k;
      fan.style.strokeWidth = k;
      italy.style.strokeWidth = 0.8 * k;
      markers.forEach(m => m.el.setAttribute('transform', 'translate(' + m.x + ' ' + m.y + ') scale(' + k + ')'));
      plane.setAttribute('transform', 'translate(' + pose.x + ' ' + pose.y + ') rotate(' + pose.a + ') scale(' + k + ')');
    }
    // Runs step(0..1) over ms; resolves early, without finishing, when a newer show() has started.
    function tween(ms, step) {
      const my = run;
      return new Promise(function (resolve) {
        if (reduced || ms <= 0) { step(1); resolve(); return; }
        const t0 = root.performance.now();
        root.requestAnimationFrame(function tick(now) {
          if (my !== run) { resolve(); return; }
          const t = Math.min(1, Math.max(0, (now - t0) / ms));
          step(t);
          if (t < 1) root.requestAnimationFrame(tick); else resolve();
        });
      });
    }
    function moveTo(points, pad, ms) {
      const a = V, b = frame(points, pad);
      return tween(ms, function (t) {
        const e = ease(t);
        apply({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e });
      });
    }
    function setLine(path, shown) {
      if (!path.getAttribute('d')) return 0;
      const len = path.getTotalLength();
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = shown ? 0 : len;
      return len;
    }
    function draw(path, ms, withPlane) {
      const len = setLine(path, false);
      if (!len) return Promise.resolve();
      if (withPlane) plane.setAttribute('opacity', 1);
      return tween(ms, function (t) {
        const e = ease(t);
        path.style.strokeDashoffset = len * (1 - e);
        if (!withPlane) return;
        const a = path.getPointAtLength(len * e), b = path.getPointAtLength(Math.min(len, len * e + 1));
        pose = { x: a.x, y: a.y, a: (b.x === a.x && b.y === a.y) ? pose.a : Math.atan2(b.y - a.y, b.x - a.x) / RAD };
        apply(V);
      }).then(() => { if (withPlane) plane.setAttribute('opacity', 0); });
    }

    function paint(v, scene) {
      const froms = v.froms.filter(c => P.uk[c]);
      const served = code => froms.some(f => flies[f][code]);
      const trip = scene === 'trip';
      markers.forEach(function (m) {
        const c = m.el.classList;
        if (m.kind === 'uk') {
          const sel = trip || scene === 'origin' ? v.from === m.code : scene === 'fan' && froms.indexOf(m.code) >= 0;
          c.toggle('tm-sel', sel);
          c.toggle('tm-dim', scene !== 'all' && !sel);
          c.toggle('tm-named', sel && (scene !== 'fan' || froms.length <= 3));
        } else if (m.kind === 'it') {
          const sel = trip && v.to === m.code;
          const open = (scene === 'italy' && !v.to) || (scene === 'fan' && served(m.code));
          c.toggle('tm-sel', sel);
          c.toggle('tm-served', open);
          c.toggle('tm-dim', !sel && !open && scene !== 'all');
        }
      });
    }
    function clearLines() {
      fan.textContent = '';
      arc.removeAttribute('d');
      drive.removeAttribute('d');
      plane.setAttribute('opacity', 0);
      villa.el.classList.remove('tm-arrived');
    }

    // Each scene checks after every wait that it is still the newest; a newer show() takes over where it left off.
    // tm-still is on the drawing whenever nothing is moving: a newer scene takes it off until that one has finished.
    function play(v, scene, fast) {
      const my = ++run;
      svg.classList.remove('tm-still');
      return draw2(v, scene, fast, my).then(function () { if (my === run) svg.classList.add('tm-still'); });
    }
    async function draw2(v, scene, fast, my) {
      const ms = n => (fast ? 0 : n), stale = () => my !== run;
      const fresh = scene === 'trip' && lastTrip !== v.from + '>' + v.to;
      lastTrip = scene === 'trip' ? v.from + '>' + v.to : '';
      paint(v, scene);
      if (scene !== 'trip') clearLines();

      if (scene === 'all') return moveTo(allPts(), 0.07, ms(700));
      if (scene === 'italy') return moveTo(itPts().concat([P.villa]), 0.16, ms(800));
      if (scene === 'origin') return moveTo([P.uk[v.from], P.villa], 0.2, ms(800));
      if (scene === 'overland') {
        arc.setAttribute('d', arcPath(P.road, P.villa, -0.12));
        setLine(arc, false);
        await moveTo([P.road, P.villa], 0.2, ms(800)); if (stale()) return;
        await draw(arc, ms(1500), false); if (stale()) return;
        villa.el.classList.add('tm-arrived');
        return;
      }
      if (scene === 'fan') {
        const froms = v.froms.filter(c => P.uk[c]), lines = [];
        froms.forEach(from => Object.keys(flies[from]).forEach(function (to) {
          const p = sv('path', { 'class': 'tm-route tm-fanline', d: arcPath(P.uk[from], P.it[to], 0.14) }, fan);
          const len = p.getTotalLength();
          p.style.strokeDasharray = len;
          p.style.strokeDashoffset = len;
          lines.push({ p, len });
        }));
        await moveTo(froms.map(c => P.uk[c]).concat(itPts(), [P.villa]), 0.16, ms(550)); if (stale()) return;
        const n = lines.length, gap = n > 1 ? 0.5 / (n - 1) : 0;
        return tween(ms(600 + Math.min(900, n * 60)), function (t) {
          lines.forEach((l, i) => { l.p.style.strokeDashoffset = l.len * (1 - ease(Math.min(1, Math.max(0, (t - i * gap) / 0.5)))); });
        });
      }
      // A chosen route: the flight (from a UK airport), then down into Tuscany for the drive to the villa.
      const from = P.uk[v.from], to = P.it[v.to], full = fresh && !fast && !v.wide;
      fan.textContent = '';
      villa.el.classList.remove('tm-arrived');
      plane.setAttribute('opacity', 0);
      if (drives[v.to]) drive.setAttribute('d', drives[v.to]); else drive.removeAttribute('d');
      if (from) arc.setAttribute('d', arcPath(from, to, 0.14)); else arc.removeAttribute('d');
      const whole = (from ? [from] : itPts()).concat([to, P.villa]);
      if (full && from) {
        setLine(arc, false); setLine(drive, false);
        await moveTo(whole, 0.2, ms(700)); if (stale()) return;
        await draw(arc, ms(1200), true); if (stale()) return;
        await tween(ms(160), function () {}); if (stale()) return;
      } else setLine(arc, true);
      if (v.wide) {
        setLine(drive, true);
        await moveTo(whole, 0.2, ms(800)); if (stale()) return;
      } else {
        if (full) setLine(drive, false);
        await moveTo([to, P.villa], 0.34, ms(full ? 1300 : 750)); if (stale()) return;
        if (full) { await draw(drive, ms(1100), false); if (stale()) return; } else setLine(drive, true);
      }
      villa.el.classList.add('tm-arrived');
    }

    function show(view) {
      const v = isObject(view) ? view : {};
      const next = { froms: Array.isArray(v.froms) ? v.froms.slice() : [], from: v.from || null, to: v.to || null, wide: !!v.wide };
      const key = JSON.stringify(next);
      if (key === curKey) return;
      cur = next; curKey = key;
      play(cur, sceneOf(cur, P), false);
    }
    // The map's box changed size: jump straight to where the current view ends up.
    function resize() {
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height || (Math.abs(r.width - px.w) < 1 && Math.abs(r.height - px.h) < 1)) return;
      px = { w: r.width, h: r.height };
      play(cur, sceneOf(cur, P), true);
    }
    const watcher = typeof root.ResizeObserver === 'function' ? new root.ResizeObserver(resize) : null;
    if (watcher) watcher.observe(host); else root.addEventListener('resize', resize);
    resize();

    return {
      show, resize,
      onPick(fn) { pick = typeof fn === 'function' ? fn : null; },
      destroy() {
        run++;
        if (watcher) watcher.disconnect(); else root.removeEventListener('resize', resize);
        if (svg.parentNode) svg.parentNode.removeChild(svg);
      }
    };
  }

  const api = { project, fitBox, arcPath, outlinePath, linePath, sceneOf, create, MIN_SPAN, FADE };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.travelMap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The Getting there card: one screen in three parts. The map (top) redraws for every choice; the ticket (middle) has
// four boxes, From, To, Last stretch and Days, that fill in and reopen their choice when tapped; the tray (bottom) holds
// the choices for the box in hand. When every box is filled the guest stamps the ticket: that saves it where only Joe
// and Sophie can read it, and this phone keeps its own copy so the ticket shows again here.
// The rules live in travel-core.js and the drawing in travel-map.js; this file is the screen. Every word is set with
// textContent. Nothing can be reached only through the map. cards.js hands the card frame's `card` to build().
(function (root) {
  'use strict';
  const FILES = { data: 'data/getting-there.json', outline: 'data/getting-there-wide.json', prices: 'data/flight-prices.json' };
  const WAIT_MS = 15000, MAX_TICKETS = 8;
  const STEPS = ['from', 'route', 'last', 'days', 'done'];

  // The files before this one on the page set these; under Node tests they are required here.
  const lib = (name, file) => (root.sjFirst && root.sjFirst[name]) || (typeof require === 'function' ? require(file) : null);
  const travel = lib('travel', './travel-core.js');
  const core = root.sjFirst && root.sjFirst.fill ? root.sjFirst : typeof require === 'function' ? require('./core.js') : {};
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isNum = v => typeof v === 'number' && isFinite(v);

  // ---------- the data ----------
  // One JSON file, or undefined when it is missing, unreadable or too slow.
  function getJson(fetchImpl, url) {
    return new Promise(function (resolve) {
      let ctl = null;
      try { ctl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) { /* no abort */ }
      const timer = setTimeout(function () { resolve(undefined); if (ctl) ctl.abort(); }, WAIT_MS);
      const done = v => { clearTimeout(timer); resolve(v); };
      try {
        Promise.resolve(fetchImpl(url, { credentials: 'omit', signal: ctl ? ctl.signal : undefined }))
          .then(r => (r && r.ok ? r.json() : undefined)).then(done, () => done(undefined));
      } catch (e) { done(undefined); }
    });
  }
  const okData = d => isObject(d) && Array.isArray(d.airports) && d.airports.length > 0 && isObject(d.ukAirports)
    && isObject(d.venue) && isObject(d.venue.satnav) && isNum(d.venue.satnav.lat) && isNum(d.venue.satnav.lon);
  const okOutline = o => isObject(o) && Array.isArray(o.features);
  const okPrices = p => isObject(p) && isObject(p.routes);

  // Fetched once and kept: { data, outline, prices }. prices is null when its file is missing or unreadable (the card
  // then shows no prices). Resolves null when the data or the outline could not be read; the next call tries again.
  let loading = null;
  function loadData(fetchImpl) {
    if (loading) return loading;
    if (typeof fetchImpl !== 'function') return Promise.resolve(null);
    const mine = Promise.all([FILES.data, FILES.outline, FILES.prices].map(url => getJson(fetchImpl, url))).then(function (got) {
      if (okData(got[0]) && okOutline(got[1])) return { data: got[0], outline: got[1], prices: okPrices(got[2]) ? got[2] : null };
      if (loading === mine) loading = null;
      return null;
    });
    loading = mine;
    return mine;
  }
  function forgetData() { loading = null; }

  // ---------- stamping ----------
  // The step the tray shows after a choice. Picking airports stays put (several can be picked) until Compare is pressed.
  function stepAfter(plan, change) {
    return isObject(change) && Array.isArray(change.froms) ? 'from' : travel.nextStep(plan);
  }

  // Saves ticket n; on success the phone's copy gets the ticket and loses its draft. Resolves true or false.
  function stamp(ctx, n, ticket, deps) {
    const store = deps.store, token = (ctx.invite && ctx.invite.token) || '';
    if (!ticket || travel.canStamp(ctx.household) !== 'yes') return Promise.resolve(false);
    return Promise.resolve().then(() => store.saveTicket(token, n, ticket)).then(function (ok) {
      if (!ok) return false;
      const tickets = store.travelCopy.read(token).tickets.slice();
      while (tickets.length <= n) tickets.push(null);
      tickets[n] = ticket;
      store.travelCopy.write(token, { draft: null, tickets });
      return true;
    }, () => false);
  }
  // Removes a separate ticket (never the household's own, ticket 0). Resolves true or false.
  function unstamp(ctx, n, deps) {
    const store = deps.store, token = (ctx.invite && ctx.invite.token) || '';
    if (!(n >= 1)) return Promise.resolve(false);
    return Promise.resolve().then(() => store.removeTicket(token, n)).then(function (ok) {
      if (!ok) return false;
      const copy = store.travelCopy.read(token), tickets = copy.tickets.slice();
      if (n < tickets.length) tickets[n] = null;
      store.travelCopy.write(token, { draft: copy.draft, tickets });
      return true;
    }, () => false);
  }

  // Which stamped ticket Back returns to while one is being changed or a new one built: its index, or -1 for none.
  function backTo(step, n, tickets) {
    const list = Array.isArray(tickets) ? tickets : [];
    if (step === 'stamped') return -1;
    return list[n] ? n : list.findIndex(Boolean);
  }
  // The step before this one on a first plan, or null when Back has nowhere to go. It follows nextStep: driving has no
  // landing or last stretch, the train no landing.
  function stepBefore(step, plan) {
    if (step === 'route') return 'from';
    if (step === 'last') return plan.from === 'TRAIN' ? 'from' : 'route';
    if (step === 'days') return plan.from === 'ROAD' ? 'from' : 'last';
    return null;
  }

  // ---------- the screen ----------
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics */ } };
  function focus(e) { try { e.focus({ preventScroll: true }); } catch (err) { /* not focusable */ } }

  function build(card) {
    const ctx = card.ctx, w = card.w, first = card.first, T = w.travel, S = first.sound, store = first.store;
    const el = card.el, button = card.button;
    const token = (ctx.invite && ctx.invite.token) || '';
    card.heading(T.title);
    if (card.data === 'arrival') {
      const a = T.arrival, view = el('div', 'tc-arrival');
      card.body.classList.add('tc-intro');
      view.appendChild(el('p', 'tc-destination', w.weekend.guide.place));
      view.appendChild(el('p', 'tc-dates', w.minute.dates));
      for (const pair of [[a.in, a.when], [a.out, a.leave], [a.heading, a.travel]]) {
        view.appendChild(el('h3', '', pair[0]));
        view.appendChild(el('p', '', pair[1]));
      }
      view.appendChild(el('p', '', a.access));
      view.appendChild(button('tc-cta tc-plan', a.plan, () => {
        card.body.classList.remove('tc-intro');
        card.body.removeChild(view);
        build(Object.assign({}, card, { data: null }));
        focus(card.body.querySelector('.tc-cta') || card.body.closest('.fc-card').querySelector('.fc-t'));
      }));
      view.appendChild(el('p', 'tc-disclaimer', a.note));
      card.body.appendChild(view);
      return;
    }

    // The three parts. They never change size, so the map is not redrawn by what the ticket or tray say.
    const mapBox = el('div', 'tc-map');
    const viewBtn = button('tc-view', T.view.whole, toggleView);
    viewBtn.hidden = true;
    mapBox.appendChild(viewBtn);
    const ticket = el('div', 'tc-ticket');
    const top = el('div', 'tc-top');
    top.appendChild(el('span', 'tc-script', w.cover.kicker));
    const meta = el('span', 'tc-meta', w.cover.foot);
    top.appendChild(meta);
    const grid = el('div', 'tc-grid');
    const boxes = ['from', 'to', 'last', 'days'].map(function (key) {
      const b = button('tc-f tc-empty', null, () => openBox(key));
      b.appendChild(el('span', 'tc-f-l', T.fields[key]));
      const row = el('span', 'tc-f-row'), v = el('span', 'tc-f-v', T.fields.choose), s = el('span', 'tc-f-s');
      row.appendChild(v);
      row.appendChild(s);
      b.appendChild(row);
      if (card.art) b.appendChild(card.art('edit'));   // shown while the ticket is being checked
      b.disabled = true;
      grid.appendChild(b);
      return { key, b, v, s };
    });
    const sum = el('span', 'tc-sum', T.summary.empty);
    const foot = el('div', 'tc-foot');
    foot.appendChild(sum);
    const mark = el('div', 'tc-stamp', T.stampMark);
    mark.setAttribute('aria-hidden', 'true');
    [top, grid, el('div', 'tc-perf'), foot, mark].forEach(e => ticket.appendChild(e));
    const ticketWrap = el('div', 'tc-ticket-wrap');
    ticketWrap.appendChild(ticket);
    const tray = el('section', 'tc-tray');
    [mapBox, ticketWrap, tray].forEach(e => card.body.appendChild(e));

    let map = null, gone = false, data = null, prices = null;
    card.onClose(function () { gone = true; if (map) map.destroy(); });

    // What the guest is building: ticket n (0 is the household's; later ones name who they are for).
    let tickets = [], n = 0, who = null, plan = travel.newPlan(), step = 'from';
    let sort = 'drive', mode = 'list', leaving = null, otherText = '', whoPick = [], wide = false;
    let busy = false, failed = false, slam = false, shown = '';

    // ---- loading ----
    function note(text, role) {
      const p = el('p', 'tc-note', text);
      if (role) p.setAttribute('role', role);
      return p;
    }
    function loadFailed() {
      tray.textContent = '';
      tray.appendChild(note(T.load.failed, 'alert'));
      tray.appendChild(el('div', 'tc-opts'));
      const again = button('tc-cta', T.load.retry, load);
      tray.appendChild(again);
      focus(again);
    }
    function load() {
      tray.textContent = '';
      tray.appendChild(note(T.load.wait, 'status'));
      tray.appendChild(el('div', 'tc-opts'));
      loadData(typeof root.fetch === 'function' ? root.fetch.bind(root) : null).then(function (res) {
        if (gone) return;
        if (!res) { loadFailed(); return; }
        // Anything that stops the card starting (the map's script not arriving, say) is a failed load too.
        try { start(res); } catch (e) { if (map) { map.destroy(); map = null; } loadFailed(); }
      });
    }
    function start(res) {
      data = res.data; prices = res.prices;
      const copy = store.travelCopy.read(token);
      tickets = copy.tickets.slice();
      const stamped = tickets.findIndex(Boolean);
      if (stamped >= 0) view(stamped);
      else if (copy.draft) { plan = copy.draft; step = travel.nextStep(plan); }
      let reduced = false;
      try { reduced = root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* no media queries */ }
      map = first.travelMap.create({ host: mapBox, data, outline: res.outline, reduced, label: T.mapLabel, villaLabel: w.minute.estate });
      map.onPick(onMapPick);
      render();
    }

    // ---- choices ----
    function pop(level) { if (S) S.pop(level || 0.4); haptic(8); }
    function keepDraft() {
      // Only the household ticket's half-built plan is kept; a stamped ticket stays as stamped until stamped again.
      if (n === 0 && !tickets[0]) store.travelCopy.write(token, { draft: plan, tickets });
    }
    function set(change) {
      if (busy) return;
      plan = travel.choose(plan, change);
      step = stepAfter(plan, change);
      mode = card.pickDeparture && Array.isArray(change.froms) ? 'airports' : 'list';
      failed = false; wide = false;
      keepDraft();
      pop();
      render();
    }
    function go(next, nextMode) {
      if (busy) return;
      step = next; mode = nextMode || 'list'; failed = false;
      pop(0.3);
      render();
    }
    // A box on the ticket reopens its choice, but never one further on than the next empty box.
    function openBox(key) {
      const overland = plan.from === 'ROAD' || plan.from === 'TRAIN';
      const asked = key === 'to' ? (overland ? 'from' : 'route') : key === 'last' && plan.from === 'ROAD' ? 'from' : key;
      const next = travel.nextStep(plan);
      go(STEPS.indexOf(asked) <= STEPS.indexOf(next) ? asked : next);
    }
    const ukCodes = () => Object.keys(data.ukAirports).filter(c => isObject(data.ukAirports[c]));
    const ukName = code => (isObject(data.ukAirports[code]) && typeof data.ukAirports[code].name === 'string' ? data.ukAirports[code].name : code);
    function toggleFrom(code) {
      set({ froms: plan.froms.indexOf(code) >= 0 ? plan.froms.filter(c => c !== code) : plan.froms.concat([code]) });
    }
    function toggleGroup(codes) {
      const all = codes.every(c => plan.froms.indexOf(c) >= 0);
      set({ froms: all ? plan.froms.filter(c => codes.indexOf(c) < 0) : plan.froms.concat(codes.filter(c => plan.froms.indexOf(c) < 0)) });
    }
    // The UK airport a change or a somewhere-else landing leaves from.
    function leavingFrom() {
      if (plan.froms.indexOf(leaving) >= 0) return leaving;
      return plan.froms.indexOf(plan.from) >= 0 ? plan.from : plan.froms[0];
    }
    function landOther() {
      const text = otherText.trim();
      if (!text || busy) return;
      const routed = travel.choose(plan, { route: plan.froms.length ? { from: leavingFrom(), to: 'OTHER' } : { to: 'OTHER' } });
      plan = travel.choose(routed, { toText: text });
      step = travel.nextStep(plan);
      mode = 'list'; wide = false;
      keepDraft();
      pop();
      render();
    }
    // Taps on the map do what the tray's own buttons do, and only for the step in hand.
    function onMapPick(hit) {
      if (busy || !hit) return;
      if (hit.uk && step === 'from') { toggleFrom(hit.uk); return; }
      if (!hit.airport || (step !== 'route' && !(step === 'from' && plan.froms.length))) return;
      if (!plan.froms.length) { if (plan.from === 'ABROAD' || plan.from === 'ITALY') set({ route: { to: hit.airport } }); return; }
      const direct = travel.routes(data, plan.froms, 'drive').filter(r => r.to === hit.airport);
      const pick = direct.find(r => r.from === plan.from) || direct[0];
      if (pick) set({ route: { from: pick.from, to: pick.to, via: 'direct' } });
    }
    function toggleView() {
      wide = !wide;
      render();
    }

    // ---- tickets ----
    function view(i) {
      n = i;
      plan = travel.planOf(tickets[i]) || travel.newPlan();
      who = tickets[i].who || null;
      step = 'stamped';
      otherText = ''; leaving = null;
    }
    const coming = () => travel.comingPeople(ctx.invite, ctx.household);
    // The people coming who are not yet on a separate ticket: the first ticket covers them.
    const onSeparate = p => tickets.some((tk, i) => i > 0 && tk && Array.isArray(tk.who) && tk.who[p.i] === true);
    const uncovered = () => coming().filter(p => !onSeparate(p));
    function ticketCopy(i) {
      if (!card.ticketCopy) return {};
      const chosen = i === n ? who : tickets[i] && tickets[i].who;
      const party = i === 0 ? uncovered() : coming().filter(p => chosen && chosen[p.i]);
      return card.ticketCopy(party.map(p => p.name), i, tickets[0], i === n ? plan : tickets[i]);
    }
    const freeSlot = () => { for (let i = 1; i < MAX_TICKETS; i++) if (!tickets[i]) return i; return -1; };
    function canAddAnother() {
      return !!tickets[0] && uncovered().length > 1 && freeSlot() > 0;
    }
    function beginAnother() {
      const people = ctx.invite && Array.isArray(ctx.invite.people) ? ctx.invite.people.length : 0;
      n = freeSlot();
      who = travel.whoList(people, whoPick);
      plan = travel.newPlan();
      whoPick = [];
      otherText = ''; leaving = null;
      go('from');
    }
    function backToStamped() {
      const i = backTo('', n, tickets);
      if (i < 0) return;
      view(i);
      go('stamped');
    }
    function doStamp() {
      const made = travel.ticketOf(plan, n > 0 && who ? who : undefined);
      if (busy || !made) return;
      busy = true; failed = false;
      render();
      stamp(ctx, n, made, { store }).then(function (ok) {
        busy = false;
        if (ok) { while (tickets.length <= n) tickets.push(null); tickets[n] = made; }
        const home = first.home || {};
        if (gone) {
          if (ok && typeof home.repaint === 'function') home.repaint();
          if (!ok && typeof home.toast === 'function') home.toast(T.done.failed);
          return;
        }
        if (!ok) {
          failed = true;
          render();
          // Someone in the household may have said no meanwhile: a fresh read then leaves for the can't-come screen.
          if (typeof home.refresh === 'function') home.refresh();
          return;
        }
        step = 'stamped'; slam = true;
        if (S) S.pop();
        haptic(14);
        render();
        if (typeof home.repaint === 'function') home.repaint();
      });
    }
    function doRemove() {
      if (busy || n < 1) return;
      busy = true; failed = false;
      render();
      unstamp(ctx, n, { store }).then(function (ok) {
        busy = false;
        if (ok) tickets[n] = null;
        if (gone) return;
        if (!ok) { failed = true; render(); return; }
        backToStamped();
      });
    }
    // No reply yet: leave the card for the reply's own screen, as the Reply card's change does.
    function goReply() {
      const host = card.host;
      card.close({ quiet: true });
      if (first.home && typeof first.home.clear === 'function') first.home.clear();
      if (first.reply && typeof first.reply.show === 'function') first.reply.show({ root: host, ctx, mode: 'change' });
    }

    // ---- drawing the ticket ----
    function paintTicket() {
      const f = travel.fields(plan, data, w), inHand = step === 'route' ? 'to' : step;
      boxes.forEach(function (bx) {
        const val = f[bx.key];
        bx.v.textContent = val ? val.v : T.fields.choose;
        bx.s.textContent = val ? val.s : '';
        bx.b.className = 'tc-f' + (val ? '' : ' tc-empty') + (bx.key === inHand ? ' tc-on' : '') + (val && (val.v.length > 6 || bx.key === 'last' || bx.key === 'days') ? ' tc-long' : '');
        bx.b.setAttribute('aria-label', T.fields[bx.key] + ', ' + (val ? val.v + (val.s ? ', ' + val.s : '') : T.fields.choose));
        bx.b.disabled = busy;
      });
      sum.textContent = travel.summary(plan, data, w);
      meta.textContent = n > 0 ? core.fill(T.stamped.ticket, { n: n + 1 }) : w.cover.foot;
      ticket.className = 'tc-ticket' + (step === 'done' ? ' tc-review' : '') + (step === 'stamped' ? ' tc-stamped' : '') + (step === 'stamped' && slam ? ' tc-slam' : '');
      slam = false;
    }

    // ---- drawing the tray ----
    // Every control carries a key, so focus and the list's scroll survive a redraw of the same step.
    function keyed(e, key) { e.dataset.k = key; return e; }
    function chip(key, label, small, on, fn, cls) {
      const b = keyed(button((cls || 'tc-chip') + (on ? ' tc-on' : ''), label, fn), key);
      if (small) b.appendChild(el('small', null, small));
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return b;
    }
    function chips(list) {
      const box = el('div', 'tc-chips');
      list.forEach(c => box.appendChild(c));
      return box;
    }
    const label = text => el('p', 'tc-lab', text);
    // One choice to a line: its drawing (where the card has them), its name and what is worth knowing about it.
    // on is null for a line that leads somewhere instead of being picked.
    function pick(key, art, name, under, on, fn) {
      const b = keyed(button('tc-pick' + (on ? ' tc-on' : ''), null, fn), key), say = el('span', 'tc-say');
      if (on !== null) b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (card.art) b.appendChild(card.art(art));
      say.appendChild(el('b', null, name));
      if (under) say.appendChild(el('small', null, under));
      b.appendChild(say);
      return b;
    }
    // A row of the route list: a title, the drive on the right, a quieter line under it and, when known, a price.
    function tripRow(key, title, right, under, price, on, fn) {
      const b = keyed(button('tc-row' + (on ? ' tc-on' : ''), null, fn), key);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.appendChild(el('b', null, title));
      b.appendChild(el('i', null, right || ''));
      if (under) b.appendChild(el('span', null, under));
      if (price) b.appendChild(el('em', null, price));
      return b;
    }
    const textButton = (key, text, fn) => keyed(button('tc-text', text, fn), key);
    function liveLink() {
      const href = travel.flightsLink(plan.from, plan.to, plan.arrive, plan.leave);
      if (!href) return null;
      const a = keyed(el('a', 'tc-live', T.price.live), 'live');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }
    const airports = () => travel.airportsByDrive(data);
    const planLine = p => JSON.stringify(travel.ticketOf(p));
    const unchanged = () => !!tickets[n] && planLine(plan) === planLine(travel.planOf(tickets[n]));
    const shortName = a => (typeof a.shortName === 'string' ? a.shortName : a.code);
    const driveLabel = a => (isObject(a.drive) && typeof a.drive.label === 'string' ? a.drive.label : '');
    function priceText(p) {
      return p ? core.fill(T.price.from, { price: '£' + Math.round(p.gbp) }) + ', ' + core.fill(T.price.checked, { date: core.ukDate(p.at) }) : '';
    }
    function leavingChips(opts) {
      if (plan.froms.length < 2) return;
      opts.appendChild(label(T.route.changeFrom));
      opts.appendChild(chips(plan.froms.map(c => chip('lv-' + c, ukName(c), c, c === leavingFrom(), function () { leaving = c; pop(0.3); render(); }))));
    }

    const TRAYS = {
      from(t) {
        t.title = T.from.title;
        const have = ukCodes();
        if (card.pickDeparture) {
          return card.pickDeparture(t, {
            plan, mode, go, choose: set, airports: have, ukName,
            routes: plan.froms.length ? travel.routes(data, plan.froms, 'drive').length : 0
          });
        }
        t.opts.appendChild(label(T.from.airports));
        t.opts.appendChild(el('p', 'tc-note', T.from.hint));
        t.opts.appendChild(chips(travel.GROUPS.map(g => ({ key: g.key, codes: g.codes.filter(c => have.indexOf(c) >= 0) })).filter(g => g.codes.length)
          .map(g => chip('g-' + g.key, T.from.groups[g.key], g.codes.length > 1 ? String(g.codes.length) : '', g.codes.every(c => plan.froms.indexOf(c) >= 0), () => toggleGroup(g.codes)))));
        // The other ways of setting off sit above the long list of single airports, so nobody has to hunt for them.
        t.opts.appendChild(label(T.from.or));
        t.opts.appendChild(chips(travel.KINDS.map(k => chip('k-' + k, T.from.kinds[k], '', plan.from === k, () => set({ kind: k })))));
        t.opts.appendChild(label(T.from.each));
        t.opts.appendChild(chips(have.slice().sort((a, b) => (ukName(a) < ukName(b) ? -1 : 1))
          .map(c => chip('a-' + c, ukName(c), c, plan.froms.indexOf(c) >= 0, () => toggleFrom(c)))));
        if (plan.froms.length) {
          t.quiet = true;   // the compare button takes the heading's room; the heading stays for screen readers
          const count = travel.routes(data, plan.froms, 'drive').length;
          t.cta = { key: 'compare', text: count === 1 ? T.from.compareOne : count ? core.fill(T.from.compare, { n: count }) : T.route.title, fn: () => go('route') };
        }
      },
      route(t) {
        if (mode === 'other') { TRAYS.other(t); return; }
        if (!plan.froms.length) { TRAYS.landing(t); return; }
        if (mode === 'change') { TRAYS.change(t); return; }
        t.title = T.route.title;
        const rows = travel.routes(data, plan.froms, sort, prices, ctx.now());
        const sorts = ['drive', 'airport'].concat(rows.some(r => r.price) ? ['price'] : []);
        if (sorts.indexOf(sort) < 0) sort = 'drive';
        if (rows.length > 1) t.opts.appendChild(chips(sorts.map(k => chip('s-' + k, T.route.sorts[k], '', sort === k, function () { sort = k; pop(0.3); render(); }))));
        rows.forEach(function (r) {
          const a = airports().find(x => x.code === r.to);
          const on = plan.from === r.from && plan.to === r.to && plan.via !== 'change';
          t.opts.appendChild(tripRow('r-' + r.from + r.to, core.fill(T.summary.trip, { from: ukName(r.from), to: shortName(a) }), driveLabel(a) && driveLabel(a) + ' drive',
            (r.airlines.length ? core.fill(T.route.usually, { names: r.airlines.join(', ') }) : '') + (r.notes.length ? ', ' + r.notes.join(', ') : ''), priceText(r.price), on,
            () => set({ route: { from: r.from, to: r.to, via: 'direct' } })));
        });
        t.opts.appendChild(el('p', 'tc-note', rows.length ? T.route.check : T.route.noDirect));
        const live = liveLink();
        if (live) t.opts.appendChild(live);
        t.opts.appendChild(textButton('change', T.route.change, () => go('route', 'change')));
        t.opts.appendChild(textButton('other', T.route.other, () => go('route', 'other')));
      },
      // Flying with a change: any of the six airports, leaving from one of the airports being compared.
      change(t) {
        t.title = T.route.landing;
        t.back = () => go('route');
        leavingChips(t.opts);
        airports().forEach(function (a) {
          const on = plan.to === a.code && plan.via === 'change' && plan.from === leavingFrom();
          t.opts.appendChild(tripRow('c-' + a.code, shortName(a), driveLabel(a), typeof a.englishName === 'string' ? a.englishName : '', '', on,
            () => set({ route: { from: leavingFrom(), to: a.code, via: 'change' } })));
        });
      },
      // Flying in from outside the UK, or already in Italy: the six airports with their drives.
      landing(t) {
        t.title = T.route.landing;
        if (plan.from === 'ITALY') t.opts.appendChild(tripRow('none', T.route.notFlying, '', '', '', plan.to === 'NONE', () => set({ route: { to: 'NONE' } })));
        airports().forEach(function (a) {
          t.opts.appendChild(tripRow('l-' + a.code, shortName(a), driveLabel(a), typeof a.englishName === 'string' ? a.englishName : '', '', plan.to === a.code,
            () => set({ route: { to: a.code } })));
        });
        t.opts.appendChild(textButton('other', T.route.other, () => go('route', 'other')));
      },
      // Landing somewhere else: the guest says where, and nothing is claimed about the drive.
      other(t) {
        t.title = T.route.other;
        t.back = () => go('route');
        leavingChips(t.opts);
        const input = keyed(el('input', 'tc-input'), 'other-text');
        input.type = 'text';
        input.maxLength = 60;
        input.autocomplete = 'off';
        input.setAttribute('autocapitalize', 'words');
        input.setAttribute('enterkeyhint', 'done');
        input.placeholder = T.route.otherHint;
        input.setAttribute('aria-label', T.route.otherHint);
        if (!otherText && plan.to === 'OTHER') otherText = plan.toText;
        input.value = otherText;
        t.opts.appendChild(input);
        t.cta = { key: 'other-done', text: T.route.otherDone, fn: landOther, off: !otherText.trim() };
        input.addEventListener('input', function () {
          otherText = input.value;
          const go2 = tray.querySelector('[data-k="other-done"]');
          if (go2) go2.disabled = !otherText.trim();
        });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); landOther(); } });
      },
      last(t) {
        t.title = T.last.title;
        const facts = travel.lastFacts(plan, data, w);
        travel.lastOptions(plan).forEach(k => t.opts.appendChild(
          pick('last-' + k, k, T.last.options[k], k === 'lift' ? T.last.liftNote : facts[k], plan.last === k, () => set({ last: k }))));
      },
      days(t) {
        t.title = T.days.title;
        // Each day says what is on, so nobody has to look up what they would miss.
        function days(heading, keys, names, picked, prefix, choice) {
          const row = el('div', 'tc-days');
          keys.forEach(k => row.appendChild(chip(prefix + k, names[k], T.days.on[k], picked === k, () => set(choice(k)), 'tc-day')));
          t.opts.appendChild(label(heading));
          t.opts.appendChild(row);
        }
        days(T.days.arriving, travel.ARRIVE, T.days.arrive, plan.arrive, 'arr-', k => ({ arrive: k }));
        days(T.days.leaving, travel.LEAVE, T.days.leave, plan.leave, 'lea-', k => ({ leave: k }));
      },
      done(t) {
        const may = travel.canStamp(ctx.household);
        const direct = card.singleReview && may === 'yes';
        if (direct && unchanged()) { TRAYS.parts(t); return; }
        if (direct || (mode === 'confirm' && !failed)) {
          t.title = T.done.review;
          t.back = direct ? (tickets[n] ? backToStamped : () => go('days')) : () => go('done');
          t.opts.appendChild(el('p', 'tc-note', ticketCopy(n).review || T.done.warning));
          if (failed) t.opts.appendChild(note(T.done.failed, 'alert'));
          if (direct) {
            if (ticketCopy(n).nights) t.opts.appendChild(el('p', 'tc-note', ticketCopy(n).nights));
            t.opts.appendChild(el('p', 'tc-note', T.done.hint));
            const live = liveLink();
            if (live) t.opts.appendChild(live);
          }
          if (busy) t.opts.appendChild(note(T.done.saving, 'status'));
          t.cta = { key: 'stamp', text: T.done.confirm, fn: doStamp, busy };
          return;
        }
        t.title = T.done.title;
        t.opts.appendChild(el('p', 'tc-note', T.done.hint));
        const live = liveLink();
        if (live) t.opts.appendChild(live);
        if (busy) t.opts.appendChild(note(T.done.saving, 'status'));
        if (failed) t.opts.appendChild(note(T.done.failed, 'alert'));
        if (may === 'yes') t.cta = { key: 'review-stamp', text: failed ? T.done.retry : T.done.stamp, fn: () => go('done', 'confirm'), busy };
        else if (may === 'reply') t.cta = { key: 'reply', text: T.done.needReply, fn: goReply };
      },
      // A shared ticket opened to be changed: its parts, to pick from. There is nothing to send until one is different.
      parts(t) {
        const f = travel.fields(plan, data, w), P = T.done.parts;
        const part = (key, art, name, says) => t.opts.appendChild(pick('part-' + key, art, name, says, null, () => openBox(key)));
        t.title = T.done.change;
        t.back = backToStamped;
        part('from', travel.KINDS.indexOf(plan.from) < 0 ? 'UK' : plan.from, P.route, travel.summary(plan, data, w));
        if (plan.from !== 'ROAD') part('last', plan.last, P.last, f.last.v);
        part('days', 'days', P.days, f.days.v);
      },
      stamped(t) {
        const says = ticketCopy(n), link = card.finish ? 'tc-text' : 'tc-ghost';
        t.title = T.stamped.title;
        t.opts.appendChild(el('p', 'tc-note', says.saved || T.stamped.hint));
        if (says.see) t.opts.appendChild(el('p', 'tc-see', says.see));
        const have = tickets.map((tk, i) => (tk ? i : -1)).filter(i => i >= 0);
        if (have.length > 1) {
          t.opts.appendChild(chips(have.map(i => chip('t-' + i, ticketCopy(i).label ||
            core.fill(T.stamped.ticket, { n: i + 1 }), '', i === n, function () { view(i); go('stamped'); }))));
        }
        if (failed) t.opts.appendChild(note(w.errors.save, 'alert'));
        t.opts.appendChild(keyed(button(link, T.stamped.change, () => go('done')), 'change'));
        if (canAddAnother()) t.opts.appendChild(keyed(button(link, T.stamped.another, function () { whoPick = []; go('who'); }), 'another'));
        const live = liveLink();
        if (live) t.opts.appendChild(live);
        if (n > 0) t.opts.appendChild(textButton('remove', T.stamped.remove, card.ticketCopy ? () => go('remove') : doRemove));
        if (card.finish) t.cta = { key: 'finish', text: T.stamped.done, fn: card.finish };
      },
      remove(t) {
        const prompt = ticketCopy(n);
        t.title = prompt.title;
        t.back = backToStamped;
        t.opts.appendChild(el('p', 'tc-note', prompt.remove));
        if (failed) t.opts.appendChild(note(w.errors.save, 'alert'));
        t.cta = { key: 'confirm-remove', text: prompt.confirm, fn: doRemove, busy };
      },
      // A separate ticket: who is it for? Some of the people not yet on one, never all of them (the first ticket covers the rest).
      who(t) {
        t.title = T.stamped.who;
        t.back = backToStamped;
        const people = uncovered();
        t.opts.appendChild(chips(people.map(p => chip('p-' + p.i, p.name, '', whoPick.indexOf(p.i) >= 0, function () {
          whoPick = whoPick.indexOf(p.i) >= 0 ? whoPick.filter(i => i !== p.i) : whoPick.concat([p.i]);
          pop(0.3);
          render();
        }))));
        t.cta = { key: 'who-next', text: T.stamped.next, fn: beginAnother, off: !whoPick.length || whoPick.length >= people.length };
      }
    };

    function paintTray() {
      const now = step + '/' + mode, same = now === shown;
      const active = document.activeElement, inTray = !!active && tray.contains(active);
      const hadKey = inTray && active.dataset ? active.dataset.k : null;
      const oldOpts = tray.querySelector('.tc-opts'), scroll = same && oldOpts ? oldOpts.scrollTop : 0;
      const hadFocus = inTray || (!!active && ticket.contains(active));

      const t = { title: '', back: null, cta: null, quiet: false, opts: el('div', 'tc-opts') };
      (TRAYS[step] || TRAYS.from)(t);
      // Changing a stamped ticket, or building another, can always be given up: Back shows the stamped ticket again.
      if (!t.back && step !== 'who' && backTo(step, n, tickets) >= 0) t.back = backToStamped;
      const before = stepBefore(step, plan);
      if (!t.back && before) t.back = () => go(before);
      tray.textContent = '';
      const head = el('div', 'tc-head' + (t.back ? ' tc-has-back' : '') + (t.quiet && !t.back ? ' tc-sr' : ''));
      if (t.back) head.appendChild(keyed(button('tc-back', T.back, t.back), 'back'));
      const h = el('h3', 'tc-h', t.title);
      h.tabIndex = -1;
      head.appendChild(h);
      tray.appendChild(head);
      tray.appendChild(t.opts);
      if (t.cta) {
        const b = keyed(button('tc-cta' + (t.cta.busy ? ' tc-busy' : ''), t.cta.text, t.cta.fn), t.cta.key);
        b.disabled = !!t.cta.off || !!t.cta.busy;
        if (t.cta.busy) b.setAttribute('aria-busy', 'true');
        tray.appendChild(b);
      }
      Array.from(tray.querySelectorAll('button, input, select')).forEach(function (e) { if (busy) e.disabled = true; });
      t.opts.scrollTop = scroll;
      shown = now;
      if (!hadFocus) return;
      const again = same && hadKey ? tray.querySelector('[data-k="' + hadKey + '"]') : null;
      focus(again && !again.disabled ? again : h);
    }

    function render() {
      paintTicket();
      paintTray();
      const trip = !!plan.to && airports().some(a => a.code === plan.to);
      viewBtn.hidden = !trip;
      viewBtn.textContent = wide ? T.view.close : T.view.whole;
      if (map) map.show({ froms: plan.froms, from: plan.from, to: plan.to, wide: trip && wide });
    }

    load();
  }

  const api = { build, loadData, forgetData, stepAfter, stepBefore, backTo, stamp, unstamp };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.travelCard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The Weekend card: four day tiles, and a day that opens full screen over them with its picture, intro, parts of the
// day and lines (Wear, Food and drink, Where). Swipe, the marks at the foot or the arrow keys move between days; the
// card's close control and Escape step back to the tiles. While a day is open its picture drifts, small lights hang in
// the air and a short silent clip of the picture plays over it; reduced motion turns all of that off, and data saving
// or a slow connection keeps the picture still. Every word comes from weekendView() and is set with textContent.
// Loads after core.js and words.js; cards.js hands the card frame's `card` to build().
(function (root) {
  'use strict';
  const KEYS = ['fri', 'sat', 'sun', 'mon'];
  const ROW_KINDS = ['wear', 'food', 'where'];
  const MAX_PARTS = 3;

  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const text = v => (typeof v === 'string' ? v.trim() : '');
  const textList = v => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);

  // ---------- the rules: what each of the four days shows ----------
  // A day's picture is named by its position (fri, sat, sun, mon). A line that is missing, empty or not text is left
  // out, never shown empty. A part of the day may have no part-of-day tag; it is kept, without one. A part may carry
  // one more line saying what it is like (`more`); a part without one has no such key.
  function partsOf(day) {
    return (Array.isArray(day.parts) ? day.parts : [])
      .filter(isObject)
      .map(p => {
        const part = { when: text(p.when), what: text(p.what) }, more = text(p.more);
        if (more) part.more = more;
        return part;
      })
      .filter(p => p.what)
      .slice(0, MAX_PARTS);
  }

  function rowsOf(day, labels) {
    return ROW_KINDS
      .map(kind => ({ kind, label: text(labels[kind]), text: text(day[kind]), tags: kind === 'wear' ? textList(day.bring) : [] }))
      .filter(r => r.text);
  }

  function weekendView(w) {
    const wk = isObject(w) && isObject(w.weekend) ? w.weekend : {};
    const labels = isObject(wk.labels) ? wk.labels : {};
    const days = Array.isArray(wk.days) ? wk.days : [];
    return {
      title: text(wk.title), vibe: text(wk.vibe), hint: text(wk.hint), swipe: text(wk.swipe), back: text(wk.back), open: text(wk.open),
      see: text(wk.see), unsee: text(wk.unsee), timings: text(wk.timings),
      days: KEYS.map((key, i) => {
        const d = isObject(days[i]) ? days[i] : {};
        return { key, img: key, date: text(d.date), name: text(d.name), intro: text(d.intro), about: textList(d.about), parts: partsOf(d), rows: rowsOf(d, labels) };
      }).filter(d => d.name)
    };
  }

  // A day's spoken label from the parts it has: no stray comma when the date or the name is missing.
  function dayLabel(d, open) {
    return [d.date, d.name, open].filter(Boolean).join(', ');
  }

  // ---------- the pictures ----------
  // A tile uses the 720 picture alone. The open day offers both: its layer is the day's width plus 8% off each side
  // (116%), so on a wide, dense screen the browser picks the 1024 one.
  function pictureFiles(key) {
    const small = 'images/first/' + key + '.webp', large = 'images/first/' + key + '-lg.webp';
    return { src: small, srcset: small + ' 720w, ' + large + ' 1024w', sizes: '116vw' };
  }

  // Where a failed day picture goes next: if it was using srcset, the 720 file, once. Anything else gives up.
  function pictureFallback(key, usedSrcset) {
    return usedSrcset ? pictureFiles(key).src : null;
  }

  // The days whose pictures to fetch with day `idx` in view: that day first, then the ones either side.
  function wanted(idx, count) {
    const at = clamp(idx, 0, count - 1);
    return [at, at - 1, at + 1].filter(i => i >= 0 && i < count);
  }

  // ---------- the moving pictures ----------
  // Each day has a short silent clip of its picture. The still is always there first; the clip is asked for only
  // for the day in view, after a short wait, and shows over the still once it is playing. Saturday's petals are
  // drawn by the page over its clip.
  const CLIP_WAIT_MS = 450;
  const PETALS = { sat: 16 };
  const PETAL_COLOURS = ['#fff1e2', '#f7d9bf', '#f2bfa0', '#eda88f', '#fbe6d6'];
  function clipFile(key) {
    return 'images/first/' + key + '.mp4';
  }
  const petalCount = key => PETALS[key] || 0;

  // Whether this phone gets moving pictures at all: not with reduced motion, data saving or a 2g connection.
  function mayMove(env) {
    const e = isObject(env) ? env : {};
    return !e.still && !e.saveData && e.effectiveType !== '2g' && e.effectiveType !== 'slow-2g';
  }

  // Whether a day's clip should be playing: only the day in view, with the day open and the page showing.
  function clipPlays(s) {
    return isObject(s) && !!(s.moves && s.open && s.live && !s.hidden && s.day === s.idx);
  }

  // A play that was refused (the phone blocks autoplay) or cannot be decoded gives the clip up for good. One that
  // was only interrupted by a pause does not.
  function clipDrops(err) {
    return !!err && (err.name === 'NotAllowedError' || err.name === 'NotSupportedError');
  }

  // The picture can be shown clear of the words only while a day is open.
  const seeNext = (want, open) => want === true && open === true;
  // The words on that control sit in the band under the close control: they show only while the day's first line
  // starts below the control, with a little air. Both are px from the top of the day.
  const SEE_AIR = 8;
  const seeRoom = (firstTop, controlBottom) => Number.isFinite(firstTop) && Number.isFinite(controlBottom) && firstTop >= controlBottom + SEE_AIR;

  // ---------- the swipe ----------
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const FAR = 0.22, FAST = 0.45, PAST_END = 1 / 3;

  // The day a swipe lands on: one step when it went past 22% of the width or faster than 0.45 px per ms.
  function settle(idx, dx, width, msHeld, count) {
    const far = Math.abs(dx) > width * FAR, fast = Math.abs(dx) / Math.max(1, msHeld) > FAST;
    const step = width > 0 && dx && (far || fast) ? (dx < 0 ? 1 : -1) : 0;
    return clamp(idx + step, 0, count - 1);
  }

  // Where the days sit mid-drag (1.5 is halfway from the second day to the third); past either end the pull is weaker.
  function along(idx, dx, width, count) {
    const p = idx - (width > 0 ? dx / width : 0), end = count - 1;
    if (p < 0) return p * PAST_END;
    if (p > end) return end + (p - end) * PAST_END;
    return p;
  }

  // ---------- the screen ----------
  const OPEN_MS = 620, BAND_MS = 1200, SETTLE_MS = 1000;
  const svg = inner => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const ICON = {
    wear: svg('<path d="M8 4l4 3 4-3 4 3-2 4-2-1v10H8V10l-2 1-2-4z"/>'),
    food: svg('<path d="M6 3v8a2 2 0 0 0 4 0V3M8 11v10M16 3c-2 2-2 7 0 9v9"/>'),
    where: svg('<path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>'),
    go: svg('<path d="M9 6l6 6-6 6"/>'),
    see: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')
  };
  const haptic = p => { try { if (root.navigator.vibrate) root.navigator.vibrate(p); } catch (e) { /* no haptics */ } };
  function focus(e) { try { e.focus({ preventScroll: true }); } catch (err) { /* not focusable */ } }
  function prefersStill() {
    try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  // What the phone says about its connection, where it says anything (Safari does not).
  function net() {
    try { return root.navigator.connection || {}; } catch (e) { return {}; }
  }

  // Lights in the air over the picture: warm points at dusk and night, pale specks by day. One small canvas.
  const MAX_LIGHTS = 34;
  const LOOKS = {
    fri: { n: 26, hue: [38, 46], size: [1.2, 3.2], rise: -6, glow: 14 },
    sat: { n: 34, hue: [36, 48], size: [1.2, 3.6], rise: -4, glow: 16 },
    sun: { n: 18, hue: [48, 56], size: [0.8, 2], rise: -10, glow: 8 },
    mon: { n: 16, hue: [44, 52], size: [0.8, 2.2], rise: -8, glow: 9 }
  };
  function makeLights(canvas) {
    const g = canvas.getContext ? canvas.getContext('2d') : null;
    let look = null, pts = [], raf = 0, w = 0, h = 0, last = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    function fit() {
      const r = canvas.getBoundingClientRect(), k = Math.min(2, root.devicePixelRatio || 1);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      g.setTransform(k, 0, 0, k, 0, 0);
    }
    function seed() {
      pts = [];
      for (let i = 0; i < Math.min(MAX_LIGHTS, look.n); i++) {
        pts.push({ x: rnd(0, w), y: rnd(0, h * 0.7), r: rnd(look.size[0], look.size[1]), hue: rnd(look.hue[0], look.hue[1]),
          t: rnd(0, 6.28), s: rnd(0.5, 1.6), dx: rnd(-4, 4), dy: look.rise * rnd(0.3, 1) });
      }
    }
    function frame(now) {
      if (!look) return;
      raf = root.requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      g.clearRect(0, 0, w, h);
      g.shadowBlur = look.glow;
      pts.forEach(p => {
        p.t += dt * p.s; p.x += p.dx * dt; p.y += p.dy * dt;
        if (p.y < -10) { p.y = h * 0.72; p.x = rnd(0, w); }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.t));
        g.shadowColor = 'hsla(' + p.hue + ', 90%, 70%, ' + a + ')';
        g.fillStyle = 'hsla(' + p.hue + ', 90%, 78%, ' + a + ')';
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, 6.283);
        g.fill();
      });
    }
    function stop() {
      look = null;
      if (raf) root.cancelAnimationFrame(raf);
      raf = 0;
      if (g) g.clearRect(0, 0, w, h);
    }
    function start(key) {
      if (!g || !LOOKS[key]) return stop();
      if (look === LOOKS[key] && raf) return;
      stop();
      look = LOOKS[key];
      fit();
      seed();
      last = root.performance.now();
      raf = root.requestAnimationFrame(frame);
    }
    // The screen changed size or turned: size the canvas again, keeping the lights where they are.
    function refit() { if (look && g) fit(); }
    return { start, stop, refit };
  }

  function guideDays(w) {
    return weekendView(w).days.map(day => {
      const wear = day.rows.find(row => row.kind === 'wear');
      const plan = day.parts.map(part => [part.when, part.what].filter(Boolean).join(' – '));
      return {
        key: day.key, date: day.date, name: day.name, plan,
        wear: wear ? wear.text : '',
        extras: day.key === 'mon' ? [w.weekend.guide.breakfast] : wear ? wear.tags : []
      };
    });
  }

  // Draw the same short list the guest is reading. No personal link or household data goes into it.
  function saveGuide(card, days, photos, status) {
    const w = card.w, g = w.weekend.guide;
    const fail = () => { status.textContent = g.failed; };
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200; canvas.height = 1950;
      const c = canvas.getContext('2d');
      const night = '#101725', paper = '#fff5df', gold = '#f4d69a';
      function line(text, x, y, font, ink, width) {
        c.fillStyle = ink; c.font = font; c.fillText(text, x, y, width);
      }
      function wrap(text, x, y, font, colour) {
        c.font = font;
        let row = '';
        for (const word of text.split(' ')) {
          const next = row ? row + ' ' + word : word;
          if (row && c.measureText(next).width > 790) {
            line(row, x, y, font, colour, 790); y += 48; row = word;
          } else row = next;
        }
        line(row, x, y, font, colour, 790);
        return y + 48;
      }
      c.fillStyle = night; c.fillRect(0, 0, 1200, 1950);
      c.strokeStyle = '#9f8554'; c.lineWidth = 2; c.strokeRect(29, 29, 1142, 1892);
      line(w.cover.kicker, 84, 140, '102px Italianno, Georgia, serif', gold, 1020);
      line(g.place, 84, 239, '60px "Bodoni Moda", Georgia, serif', paper, 1040);
      line(w.minute.dates, 84, 307, '38px Jost, sans-serif', gold, 1040);
      days.forEach((day, i) => {
        const top = 362 + i * 382, photo = photos[i];
        c.fillStyle = '#8b7144'; c.fillRect(84, top, 1032, 2);
        if (photo.complete && photo.naturalWidth) {
          const k = Math.min(photo.naturalWidth / 198, photo.naturalHeight / 292);
          c.drawImage(photo, (photo.naturalWidth-198*k)/2, (photo.naturalHeight-292*k)/2,
            198*k, 292*k, 84, top+42, 198, 292);
        }
        line(day.date, 323, top + 67, '36px Jost, sans-serif', gold, 790);
        line(day.name, 323, top + 139, 'italic 60px "Bodoni Moda", Georgia, serif', paper, 790);
        const y = wrap(day.wear || day.plan[0], 323, top + 205, '40px Jost, sans-serif', paper);
        const notes = day.extras.length ? day.extras : day.plan.slice(-1);
        let next = y + 6;
        for (const note of notes) next = wrap(note, 323, next, '34px Jost, sans-serif', gold);
      });
      canvas.toBlob(blob => {
        if (!blob) return fail();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Sophie and Joe - Four days in Tuscany.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        status.textContent = g.saved;
      });
    } catch (e) { fail(); }
  }

  function buildGuide(card, back, leave) {
    const { el, button, w, first } = card, g = w.weekend.guide;
    const guide = el('div', 'wk-guide'), days = guideDays(w), photos = [];
    guide.appendChild(el('p', 'wk-place', g.place));
    guide.appendChild(el('p', 'wk-range', w.minute.dates));
    const stay = el('section', 'wk-lodging');
    stay.appendChild(el('h3', '', g.stay));
    stay.appendChild(el('p', '', first.shareLine(g.cost, 1)));
    stay.appendChild(el('h3', '', g.nearby));
    stay.appendChild(el('p', '', g.alternative));
    guide.appendChild(stay);
    const arrival = w.travel.arrival;
    const practical = el('details', 'wk-arrive');
    practical.appendChild(el('summary', '', w.home.launch.arrival));
    for (const line of [arrival.in + ': ' + arrival.when, arrival.out + ': ' + arrival.leave, arrival.travel, arrival.findingMore, arrival.access])
      practical.appendChild(el('p', '', line));
    guide.appendChild(practical);
    guide.appendChild(el('h3', 'wk-pack-title', g.heading));
    days.forEach(day => {
      const row = el('section', 'wk-look'), copy = el('div');
      const img = el('img');
      img.alt = ''; img.decoding = 'async';
      img.onerror = () => { img.hidden = true; row.classList.add('wk-no-image'); };
      img.src = pictureFiles(day.key).src;
      photos.push(img);
      row.appendChild(img);
      copy.appendChild(el('p', 'wk-when-to', day.date));
      copy.appendChild(el('h4', '', day.name));
      day.plan.forEach(item => copy.appendChild(el('p', 'wk-outline', item)));
      if (day.wear) copy.appendChild(el('p', 'wk-wear', day.wear));
      day.extras.forEach(item => copy.appendChild(el('p', 'wk-extra', item)));
      row.appendChild(copy); guide.appendChild(row);
    });
    const status = el('p', 'wk-save-status');
    status.setAttribute('role', 'status');
    guide.appendChild(button('wk-keep', g.save, () => saveGuide(card, days, photos, status)));
    guide.appendChild(status);
    guide.appendChild(button('fr-link', back, leave));
    return guide;
  }

  function build(card) {
    const el = card.el, button = card.button, S = card.first.sound;
    // The card scrolls when it is taller than the screen; an open day covers it from the top, so it holds still then.
    const frame = card.body.closest('.fc-card');
    const v = weekendView(card.w), count = v.days.length, still = prefersStill();
    const moves = mayMove({ still, saveData: net().saveData === true, effectiveType: net().effectiveType });
    const g = card.w.weekend.guide;
    card.heading(v.title);
    if (g && (card.data === 'before-reply' || card.data === 'guide')) {
      const back = card.data === 'guide' ? card.w.home.back : g.returnReply;
      card.body.appendChild(buildGuide(card, back, () => card.close()));
      card.closeLabel(back);
      return;
    }

    // The four tiles, with the weekend's one line above them and the hint below.
    const dayFiles = new Map();
    const tilesView = el('div', 'wk-tiles');
    if (v.vibe) tilesView.appendChild(card.rise(el('p', 'wk-vibe', v.vibe)));
    let guide, link;
    if (g) {
      link = button('wk-guide-link', g.after, () => {
        if (!guide) {
          guide = buildGuide(card, v.back, closeGuide);
          card.body.appendChild(guide);
        }
        tilesView.hidden = true;
        guide.hidden = false;
        card.closeLabel(v.back);
        frame.scrollTop = 0;
        focus(frame.querySelector('.fc-t'));
      });
      tilesView.appendChild(link);
    }
    function closeGuide() {
      guide.hidden = true;
      tilesView.hidden = false;
      card.closeLabel();
      frame.scrollTop = 0;
      focus(link);
    }
    const grid = el('div', 'fc-days');
    const tiles = v.days.map((d, i) => {
      const t = card.rise(button('fc-day', null, () => openDay(i)));
      t.setAttribute('aria-label', dayLabel(d, v.open));
      t.setAttribute('aria-haspopup', 'dialog');
      t.appendChild(picture('fc-day-img', d.img));
      t.appendChild(icon('wk-go', 'go'));
      const cap = el('span', 'fc-day-cap');
      if (d.date) cap.appendChild(el('span', 'fc-grp-k', d.date));
      cap.appendChild(el('span', 'fc-day-t', d.name));
      t.appendChild(cap);
      grid.appendChild(t);
      return t;
    });
    tilesView.appendChild(grid);
    if (v.hint) tilesView.appendChild(card.rise(el('p', 'wk-hint', v.hint)));

    // One day, full screen: the pictures, the lights, the band of light, the days side by side and the marks.
    const day = el('section', 'wk-day');
    day.hidden = true;
    day.setAttribute('role', 'dialog');
    const pics = v.days.map(d => {
      const p = el('div', 'wk-pic');
      p.appendChild(picture('wk-pic-img', d.img, true));
      day.appendChild(p);
      return p;
    });
    const air = still ? null : el('canvas', 'wk-air');
    if (air) { air.setAttribute('aria-hidden', 'true'); day.appendChild(air); }
    const band = el('div', 'wk-band');
    day.appendChild(band);
    day.appendChild(el('div', 'wk-shade'));
    const swipe = el('p', 'wk-swipe', v.swipe);
    swipe.setAttribute('aria-hidden', 'true');
    day.appendChild(swipe);
    const track = el('div', 'wk-track');
    const pages = v.days.map(d => {
      const page = dayPage(d);
      track.appendChild(page.box);
      return page;
    });
    day.appendChild(track);
    const marks = el('div', 'wk-marks');
    const dots = v.days.map((d, i) => {
      const m = button('wk-mark', null, () => go(i));
      m.setAttribute('aria-label', dayLabel(d));
      m.appendChild(el('i'));
      marks.appendChild(m);
      return m;
    });
    day.appendChild(marks);
    // The control under the close control: it moves the words and the shade aside so the whole picture shows,
    // and brings them back. With no words to name it, there is no control.
    let see = null, seeWords = null;
    if (v.see && v.unsee) {
      see = button('wk-see', null, () => setClear(!clear));
      see.appendChild(icon('wk-see-i', 'see'));
      // The same words on show beside the icon; the label already names the button, so they are not read twice.
      seeWords = el('span', 'wk-see-t', v.see);
      seeWords.setAttribute('aria-hidden', 'true');
      see.appendChild(seeWords);
      see.setAttribute('aria-label', v.see);
      see.setAttribute('aria-pressed', 'false');
      day.appendChild(see);
    }
    [tilesView, day].forEach(e => card.body.appendChild(e));

    const lights = air ? makeLights(air) : null;
    const timers = new Set();
    // Each day's clip once it is made, or null once it has failed (it is not tried again).
    const clips = new Map();
    let idx = 0, open = false, moved = false, drag = null, moving = null, following = null, bandT = null, clipT = null, clear = false;
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
    // One grow or shrink at a time: a new one cancels the end of the last.
    const afterMove = fn => { clearTimeout(moving); timers.delete(moving); moving = later(fn, OPEN_MS); };

    // A tile's picture loads lazily. A day's picture is asked for only by want(): it holds its addresses until then.
    function picture(cls, key, forDay) {
      const img = el('img', cls);
      img.alt = '';
      img.decoding = 'async';
      let retried = false;
      img.addEventListener('error', () => {
        const next = retried || !forDay ? null : pictureFallback(key, !!img.getAttribute('srcset'));
        retried = true;
        if (!next) { img.hidden = true; return; }
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.src = next;
      });
      if (!forDay) {
        img.loading = 'lazy';
        img.src = pictureFiles(key).src;
        return img;
      }
      const set = pictureFiles(key);
      img.sizes = set.sizes;
      dayFiles.set(img, set);
      return img;
    }
    // Ask for day i's picture, once.
    function fetchDay(i) {
      const img = pics[i].firstChild, set = dayFiles.get(img);
      if (!set) return;
      dayFiles.delete(img);
      img.srcset = set.srcset;
      img.src = set.src;
    }
    // The day in view and the days either side, so a swipe or a mark finds the next picture ready.
    function want(i) { wanted(i, count).forEach(fetchDay); }

    // The petals over Saturday's clip: each falls on its own timing and sways as it goes. Decoration only.
    function petals(n) {
      const box = el('div', 'wk-petals');
      box.setAttribute('aria-hidden', 'true');
      for (let k = 0; k < n; k++) {
        const fall = 6 + (k * 7) % 6, size = 7 + (k * 5) % 9;
        const p = el('span', 'wk-petal'), leaf = el('i');
        p.style.left = (4 + (k * 37) % 92) + '%';
        p.style.animationDuration = fall + 's';
        p.style.animationDelay = (-(k * 1.9) % fall) + 's';
        leaf.style.width = size + 'px';
        leaf.style.height = Math.round(size * 1.25) + 'px';
        leaf.style.background = PETAL_COLOURS[k % PETAL_COLOURS.length];
        leaf.style.opacity = k % 3 ? '.92' : '.7';
        leaf.style.animationDuration = (2.2 + (k % 5) * 0.45) + 's';
        p.appendChild(leaf);
        box.appendChild(p);
      }
      return box;
    }
    // A day's clip sits over its picture, unseen until it is playing. If it fails, the picture is what shows.
    function makeClip(i) {
      const c = el('video', 'wk-clip');
      c.muted = true;
      c.loop = true;
      c.playsInline = true;
      c.preload = 'auto';
      c.tabIndex = -1;
      ['muted', 'playsinline', 'disablepictureinpicture'].forEach(a => c.setAttribute(a, ''));
      c.setAttribute('aria-hidden', 'true');
      c.addEventListener('playing', () => pics[i].classList.add('wk-clip-on'));
      c.addEventListener('error', () => dropClip(i));
      c.src = clipFile(v.days[i].key);
      pics[i].appendChild(c);
      const n = petalCount(v.days[i].key);
      if (n) pics[i].appendChild(petals(n));
      return c;
    }
    function dropClip(i) {
      const c = clips.get(i);
      clips.set(i, null);
      pics[i].classList.remove('wk-clip-on');
      if (!c) return;
      try { c.pause(); c.removeAttribute('src'); c.load(); } catch (e) { /* already gone */ }
      [].slice.call(pics[i].children).filter(k => k !== pics[i].firstChild).forEach(k => k.remove());
    }
    // Stop a clip. If its day is no longer the one in view it also goes back to its start, behind the picture.
    function restClip(i, c) {
      try { c.pause(); } catch (e) { /* not started */ }
      if (open && i === idx) return;
      pics[i].classList.remove('wk-clip-on');
      try { c.currentTime = 0; } catch (e) { /* nothing loaded yet */ }
    }
    const clipState = day => ({ moves, open, live: card.live(), hidden: document.hidden, idx, day });
    function playClip(i) {
      if (clips.get(i) === null || !clipPlays(clipState(i))) return;
      const c = clips.get(i) || makeClip(i);
      clips.set(i, c);
      let p = null;
      try { p = c.play(); } catch (e) { dropClip(i); return; }
      if (p && p.catch) p.catch(err => { if (clipDrops(err)) dropClip(i); });
    }
    // Called whenever the day in view, the open state or the page's visibility changes.
    function clipsOn() {
      clearTimeout(clipT);
      timers.delete(clipT);
      clips.forEach((c, i) => { if (c && !clipPlays(clipState(i))) restClip(i, c); });
      if (clipPlays(clipState(idx))) clipT = later(() => playClip(idx), CLIP_WAIT_MS);
    }
    function icon(cls, name) {
      const s = el('span', cls);
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = ICON[name];
      return s;
    }
    function dayPage(d) {
      const box = el('article', 'wk-page');
      const items = [];
      const add = e => { e.classList.add('wk-rise'); e.style.setProperty('--i', String(items.length)); items.push(e); box.appendChild(e); return e; };
      if (d.date) add(el('p', 'wk-date', d.date));
      const head = add(el('h3', 'wk-name', d.name));
      head.id = 'wk-h-' + d.key;
      head.tabIndex = -1;
      if (d.intro) add(el('p', 'wk-intro', d.intro));
      if (d.key === 'mon' && g) add(el('p', 'wk-extra', g.breakfast));
      if (d.parts.length) {
        const list = add(el('ul', 'wk-parts'));
        d.parts.forEach((p, j) => {
          const li = el('li', 'wk-part');
          li.style.setProperty('--j', String(j));
          if (p.when) li.appendChild(el('span', 'wk-when', p.when));
          li.appendChild(el('span', 'wk-what', p.what));
          list.appendChild(li);
        });
      }
      if (d.rows.length) {
        const rows = add(el('div', 'wk-rows'));
        d.rows.forEach(r => {
          const row = el('div', 'wk-row');
          row.appendChild(icon('wk-ico', r.kind));
          const txt = el('div', 'wk-row-t');
          txt.appendChild(el('span', 'wk-k', r.label));
          txt.appendChild(el('span', 'wk-v', r.text));
          if (r.tags.length) {
            const tags = el('span', 'wk-tags');
            r.tags.forEach(tag => tags.appendChild(el('span', 'wk-tag', tag)));
            txt.appendChild(tags);
          }
          row.appendChild(txt);
          rows.appendChild(row);
        });
      }
      return { box, head };
    }

    // p is the day in view as a number: 1.5 is halfway between Saturday and Sunday.
    function place(p) {
      track.style.transform = 'translate3d(' + (-p * 100) + '%, 0, 0)';
      pics.forEach((pic, i) => {
        const off = i - p;
        pic.style.opacity = String(Math.max(0, 1 - Math.abs(off)));
        pic.style.transform = 'translate3d(' + (off * 5) + '%, 0, 0)';
      });
    }
    function mark() {
      pages.forEach((pg, i) => {
        const on = open && i === idx;
        pg.box.classList.toggle('wk-live', on);
        pg.box.setAttribute('aria-hidden', i === idx ? 'false' : 'true');
        pg.box.inert = i !== idx;
      });
      pics.forEach((pic, i) => pic.classList.toggle('wk-on', open && i === idx));
      dots.forEach((m, i) => m.setAttribute('aria-current', i === idx ? 'true' : 'false'));
      day.setAttribute('aria-labelledby', pages[idx].head.id);
      lightsOn();
      clipsOn();
    }
    function lightsOn() {
      if (!lights) return;
      if (open && card.live() && !document.hidden) lights.start(v.days[idx].key); else lights.stop();
    }
    // fromDrag: the words already followed the finger, so they stay shown until the days settle; a mark or key
    // brings back the staggered rise. The old page goes inert, so focus that was on it (or nowhere) moves to the new
    // day's heading.
    function go(i, fromDrag) {
      if (!fromDrag) stopFollow();
      const next = clamp(i, 0, count - 1), a = document.activeElement;
      const refocus = open && next !== idx && (!a || a === document.body || pages[idx].box.contains(a));
      if (next !== idx) {
        moved = true;
        swipe.classList.add('wk-gone');
        if (!still) {
          band.classList.remove('wk-band-on');
          void band.offsetWidth;
          band.classList.add('wk-band-on');
          clearTimeout(bandT);
          timers.delete(bandT);
          bandT = later(() => band.classList.remove('wk-band-on'), BAND_MS);
        }
        if (S) S.pop(0.3);
        haptic(6);
      }
      idx = next;
      day.classList.add('wk-snap');
      place(idx);
      want(idx);
      mark();
      fitSee();
      if (refocus) focus(pages[idx].head);
    }

    // The day grows out of its tile and shrinks back into it: a clip from the tile's box to the whole card.
    function clipTo(tile) {
      const a = day.getBoundingClientRect(), r = tile.getBoundingClientRect();
      const set = (k, n) => day.style.setProperty(k, Math.max(0, n) + 'px');
      set('--wk-t', r.top - a.top);
      set('--wk-r', a.right - r.right);
      set('--wk-b', a.bottom - r.bottom);
      set('--wk-l', r.left - a.left);
      set('--wk-rad', 20);
    }
    function clipFull() { ['--wk-t', '--wk-r', '--wk-b', '--wk-l', '--wk-rad'].forEach(k => day.style.setProperty(k, '0px')); }
    function stopFollow() {
      clearTimeout(following);
      timers.delete(following);
      day.classList.remove('wk-follow');
    }
    function quietTiles(on) {
      tilesView.inert = on;
      if (on) tilesView.setAttribute('aria-hidden', 'true'); else tilesView.removeAttribute('aria-hidden');
      tiles.forEach(t => { t.disabled = on; });
    }

    // quiet: the code is tidying up (a day opening or closing), so no sound and no buzz.
    function setClear(on, quiet) {
      clear = seeNext(on, open);
      day.classList.toggle('wk-clear', clear);
      track.inert = clear;
      if (clear) track.setAttribute('aria-hidden', 'true'); else track.removeAttribute('aria-hidden');
      if (see) {
        see.setAttribute('aria-pressed', clear ? 'true' : 'false');
        see.setAttribute('aria-label', clear ? v.unsee : v.see);
        seeWords.textContent = clear ? v.unsee : v.see;
      }
      if (open) card.closeLabel(clear ? v.unsee : v.back);
      if (!quiet) {
        if (S) S.pop(0.3);
        haptic(6);
      }
    }

    // The words beside the icon fold away while the day in view needs their band (a long day on a short screen);
    // the icon and its spoken name stay. offsetTop is where the line rests, whatever the rise or the page's scroll.
    // With the picture clear the day's words are gone, so the control's words always show then (see the CSS).
    function fitSee() {
      if (!see || !open) return;
      const first = pages[idx].box.querySelector('.wk-rise');
      day.classList.toggle('wk-see-short', !!first && !seeRoom(track.offsetTop + first.offsetTop, see.offsetTop + see.offsetHeight));
    }

    function openDay(i) {
      if (open) return;
      idx = clamp(i, 0, count - 1);
      open = true;
      setClear(false, true);
      day.classList.remove('wk-snap', 'wk-moving');
      stopFollow();
      day.hidden = false;
      frame.scrollTop = 0;
      frame.classList.add('wk-day-open');
      swipe.classList.toggle('wk-gone', moved || idx === count - 1);
      place(idx);
      want(idx);
      if (!still) {
        clipTo(tiles[idx]);
        void day.offsetWidth;
        day.classList.add('wk-moving');
        afterMove(() => day.classList.remove('wk-moving'));
      }
      clipFull();
      quietTiles(true);
      card.closeLabel(v.back);
      mark();
      fitSee();
      if (S) S.pop(0.4);
      haptic(8);
      focus(pages[idx].head);
    }
    function closeDay() {
      if (!open) return;
      open = false;
      drag = null;
      setClear(false, true);
      mark();
      quietTiles(false);
      frame.classList.remove('wk-day-open');
      card.closeLabel();
      const tile = tiles[idx];
      const done = () => { day.hidden = true; day.classList.remove('wk-moving', 'wk-snap'); };
      if (still) done();
      else {
        day.classList.add('wk-moving');
        clipTo(tile);
        afterMove(done);
      }
      focus(tile);
    }

    // The close control and Escape step back to the tiles while a day is open.
    card.beforeClose(() => {
      if (guide && !guide.hidden) { closeGuide(); return true; }
      if (!open) return false;
      if (clear) { setClear(false); return true; }
      closeDay();
      return true;
    });
    function onKey(e) {
      if (!open || !card.live() || e.defaultPrevented) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
    }
    const onVisible = () => { lightsOn(); clipsOn(); };
    let resizeT = null;
    const onResize = () => {
      if (!open) return;
      fitSee();
      if (!lights) return;
      clearTimeout(resizeT);
      timers.delete(resizeT);
      resizeT = later(() => lights.refit(), 120);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisible);
    root.addEventListener('resize', onResize);
    root.addEventListener('orientationchange', onResize);
    card.onClose(() => {
      open = false;
      if (lights) lights.stop();
      clips.forEach((c, i) => dropClip(i));
      timers.forEach(t => clearTimeout(t));
      timers.clear();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisible);
      root.removeEventListener('resize', onResize);
      root.removeEventListener('orientationchange', onResize);
    });

    // Swipe between days: the words and the picture follow the finger. One pointer drives a drag: only the primary
    // one starts it, and another finger or a stray pointer can neither start a second nor take it over. A new primary
    // pointerdown means the old pointer is gone (its pointerup was lost), so it replaces a drag that is still on.
    function endLostDrag() {
      if (!drag) return;
      const wasOn = drag.on;
      drag = null;
      if (wasOn && open) {
        go(idx, true);
        following = later(() => day.classList.remove('wk-follow'), SETTLE_MS);
      }
    }
    day.addEventListener('pointerdown', e => {
      if (!open || !e.isPrimary || (e.target.closest && e.target.closest('button'))) return;
      endLostDrag();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: root.performance.now(), w: day.clientWidth || 1, on: false };
    });
    day.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
        drag.on = true;
        stopFollow();
        day.classList.add('wk-follow');
        day.classList.remove('wk-snap');
        try { day.setPointerCapture(e.pointerId); } catch (err) { /* no capture */ }
      }
      place(along(idx, dx, drag.w, count));
    });
    // A cancel (the browser took the gesture) always ends the drag and puts the day back where it was.
    function drop(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.on || !open) return;
      go(e.type === 'pointercancel' ? idx : settle(idx, e.clientX - d.x, d.w, root.performance.now() - d.t, count), true);
      following = later(() => day.classList.remove('wk-follow'), SETTLE_MS);
    }
    day.addEventListener('pointerup', drop);
    day.addEventListener('pointercancel', drop);
  }

  const api = { weekendView, guideDays, dayLabel, settle, along, pictureFiles, pictureFallback, wanted, clipFile, mayMove, clipPlays, clipDrops, petalCount, seeNext, seeRoom, build };
  root.sjFirst = Object.assign(root.sjFirst || {}, { weekendCard: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The food step inside the Reply card: one screen per person coming, each with ten picks that toggle, a short note and
// Back, Next or Done. Edit mode reads the household again first and again on Done (a partner may have saved theirs
// meanwhile: only what this phone changed is sent over what is saved now), then saves the whole entry at once. A read
// that finds no yes any more leaves the step and the card, and home refreshes. Read mode (after the cut-off) shows
// what was given, with nothing to change. A save that worked shows a big tick, then the step ends by itself and the
// card closes to the home screen. While the step is open the card's close control and Escape step back to
// the Reply card, saving nothing. Every word is set with textContent; the note lives only in the input's value and the save. Loads after food-core.js, words.js and store.js;
// cards.js hands its `card` to show(card, { mode: 'edit' | 'read', onExit: saved => ... }).
(function (root) {
  'use strict';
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
  function focus(e) { try { if (e) e.focus({ preventScroll: true }); } catch (err) { /* not focusable */ } }

  function show(card, opts) {
    const o = opts || {}, first = card.first || root.sjFirst || {}, w = card.w, ctx = card.ctx;
    const food = first.food, store = first.store, S = first.sound;
    const people = ctx.invite && Array.isArray(ctx.invite.people) ? ctx.invite.people : [];
    const token = (ctx.invite && ctx.invite.token) || '';
    const edit = o.mode !== 'read';
    let draft = [], start = [], busy = false, failed = false, exited = false, view = null;
    const live = () => !exited && card.live();
    const copy = list => list.map(d => ({ i: d.i, name: d.name, picks: d.picks.slice(), note: d.note }));
    const saysYes = h => !!(h && h.reply && h.reply.answer === 'yes');
    // The card's inner box is marked while the step is open (a smaller heading), and unmarked when it steps back.
    const inner = card.body.parentNode;
    if (inner) inner.classList.add('ff-open');

    // The close control and Escape step back to the card; a tap while saving is ignored.
    card.beforeClose(() => { if (!busy) exit(false); return true; });
    card.closeLabel(w.food.leave);

    function exit(saved) {
      if (exited) return;
      exited = true;
      if (inner) { inner.classList.remove('ff-open'); inner.classList.remove('ff-is-saved'); }
      card.beforeClose(() => false);
      card.closeLabel();
      if (typeof o.onExit === 'function') o.onExit(saved);
    }
    // A fresh read with no record, or no longer a yes: leave the step and the card; home reads again and decides.
    function leaveForHome() {
      card.close();
      exit(false);
      if (first.home && typeof first.home.refresh === 'function') first.home.refresh();
    }
    function empty() { while (card.body.firstChild) card.body.removeChild(card.body.firstChild); }
    // Saved: a big tick in place of the screens, then the step ends by itself. The close control ends it at once.
    function showSaved() {
      empty();
      if (inner) inner.classList.add('ff-is-saved');
      card.heading(w.food.saved);
      const box = card.rise(el('div', 'ff-saved'));
      const tick = el('span', 'ff-tick');
      tick.setAttribute('aria-hidden', 'true');
      box.appendChild(tick);
      card.body.appendChild(box);
      card.beforeClose(() => { exit(true); return true; });
      card.closeLabel();
      focus(heading());
      root.setTimeout(() => { if (live()) exit(true); }, typeof o.savedMs === 'number' ? o.savedMs : api.savedMs);
    }
    const heading = () => root.document.getElementById('fc-h');

    // Edit mode: one screen per person coming, filled from the food as saved. Read mode: one per entry given.
    function begin() {
      if (edit) {
        const h = ctx.household, reply = h && h.reply;
        const coming = reply && reply.answer === 'yes' && Array.isArray(reply.coming) ? reply.coming : [];
        draft = food.startDraft(h && h.food, food.foodScreens(people, coming));
        start = copy(draft);
      } else {
        draft = food.foodStatus(ctx.household, people).entries.map(e => ({ i: e.i, name: e.name, picks: e.picks.slice(), note: e.note }));
      }
      if (!draft.length) { exit(false); return; }
      paint(0);
      focus(heading());
    }

    function paint(k) {
      const d = draft[k], last = k === draft.length - 1;
      empty();
      if (food.namesShown(people)) card.heading(d.name, w.food.title); else card.heading(w.food.title);
      const box = card.rise(el('div', 'ff'));
      // The hint and the step line share one row.
      const top = el('div', 'ff-top');
      if (edit) top.appendChild(el('p', 'ff-hint', w.food.hint));
      if (draft.length > 1) top.appendChild(el('p', 'ff-step', first.fill(w.food.step, { n: k + 1, total: draft.length })));
      if (top.firstChild) box.appendChild(top);

      const picks = el('div', 'ff-picks');
      picks.setAttribute('role', 'group');
      picks.setAttribute('aria-labelledby', 'fc-h');
      const pickButtons = food.PICKS.map(key => {
        const b = button('fr-btn fr-ghost ff-pick', w.food.picks[key], () => toggle(key));
        b.disabled = !edit;
        picks.appendChild(b);
        return { key, b };
      });
      box.appendChild(picks);
      function mark() {
        pickButtons.forEach(p => {
          const on = d.picks.indexOf(p.key) >= 0;
          p.b.setAttribute('aria-pressed', on ? 'true' : 'false');
          p.b.classList.toggle('ff-on', on);
        });
      }
      function toggle(key) {
        if (busy || !edit) return;
        d.picks = food.togglePick(d.picks, key);
        mark();
        if (S) S.pop(0.4);
        haptic(8);
      }
      mark();

      let input = null;
      if (edit) {
        const note = el('label', 'ff-note');
        note.appendChild(el('span', 'fc-grp-k', w.food.note));
        input = el('input');
        input.type = 'text';
        input.maxLength = food.NOTE_MAX;
        input.autocomplete = 'off';
        input.setAttribute('autocomplete', 'off');
        input.enterKeyHint = 'done';
        input.setAttribute('enterkeyhint', 'done');
        input.placeholder = w.food.notePlaceholder;
        input.value = d.note;
        input.addEventListener('input', () => { d.note = input.value; });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
        note.appendChild(input);
        box.appendChild(note);
      } else if (d.note) {
        const note = el('div', 'ff-note');
        note.appendChild(el('span', 'fc-grp-k', w.food.note));
        note.appendChild(el('p', 'ff-note-t', d.note));
        box.appendChild(note);
      }

      // One line under the screen at a time: closed, saving, or the failed save.
      const closed = el('p', 'fc-note ff-closed', w.food.closed);
      closed.setAttribute('role', 'status');
      closed.hidden = edit || !last;
      const saving = el('p', 'fr-saving ff-saving', w.food.saving);
      saving.setAttribute('role', 'status');
      saving.hidden = true;
      const err = el('p', 'fr-err ff-err', w.errors.save);
      err.setAttribute('role', 'alert');
      err.hidden = !failed;
      [closed, saving, err].forEach(e => box.appendChild(e));

      const nav = el('div', 'ff-nav');
      const controls = [];
      const add = b => { nav.appendChild(b); controls.push(b); return b; };
      if (k > 0) add(button('fr-btn fr-ghost ff-back', w.food.back, () => go(k - 1)));
      let doneBtn = null;
      if (!last) add(button('fr-btn fr-ghost ff-next', w.food.next, () => go(k + 1)));
      else if (edit) doneBtn = add(button('fr-btn fr-gold ff-done', failed ? w.errors.retry : w.food.done, done));
      else add(button('fr-btn fr-ghost ff-leave', w.food.leave, () => exit(false)));
      box.appendChild(nav);
      card.body.appendChild(box);
      view = { box, closed, saving, err, doneBtn, input, controls: controls.concat(edit ? pickButtons.map(p => p.b) : []) };
    }

    function go(k) {
      if (busy || !live()) return;
      failed = false;
      paint(Math.max(0, Math.min(draft.length - 1, k)));
      if (S) S.pop(0.3);
      focus(heading());
    }

    function setBusy(on) {
      busy = on;
      view.controls.forEach(b => { b.disabled = on; });
      if (view.input) view.input.readOnly = on;
      if (view.doneBtn) {
        view.doneBtn.classList.toggle('fr-busy', on);
        if (on) view.doneBtn.setAttribute('aria-busy', 'true'); else view.doneBtn.removeAttribute('aria-busy');
      }
      if (on) view.box.setAttribute('aria-busy', 'true'); else view.box.removeAttribute('aria-busy');
      view.saving.hidden = !on;
    }

    if (!edit) begin();
    else {
      // Read the household again first, so a partner's save is in the draft. An unclear read keeps what we have.
      empty();
      card.heading(w.food.title);
      card.body.appendChild(card.rise(el('p', 'fc-p ff-wait', w.wait.line)));
      focus(heading());
      Promise.resolve(store.load(token)).then(h => h, () => undefined).then(function (household) {
        if (!live()) return;
        if (household === undefined) { begin(); return; }
        if (!saysYes(household)) { leaveForHome(); return; }
        ctx.household = household;
        begin();
      });
    }

    // Done: the cut-off is checked when pressed; one save at a time; the household is read again and merged (an
    // unclear read sends what this phone has); the household changes only after a true. Anything that throws counts
    // as a failed save, and busy is always reset.
    function done() {
      if (busy) return;
      if (!food.canSaveFood(ctx.household, ctx.now())) {
        view.err.hidden = true;
        view.closed.hidden = false;
        return;
      }
      view.err.hidden = true;
      view.closed.hidden = true;
      busy = true;
      let pending;
      try {
        setBusy(true);
        const mine = copy(draft);
        pending = new Promise(resolve => resolve(store.load(token))).then(h => h, () => undefined).then(function (household) {
          if (household !== undefined && !saysYes(household)) return 'gone';
          const saved = household === undefined ? mine : food.mergeDraft(start, mine, household.food);
          return Promise.resolve(store.saveFood(token, saved)).then(ok => ok === true, () => false).then(function (ok) {
            if (!ok) return false;
            const base = household === undefined ? ctx.household : household;
            ctx.household = Object.assign({}, base, { food: food.cleanFood(Object.assign(food.foodToSave(saved), { at: ctx.now() })) });
            return true;
          });
        });
      } catch (e) {
        pending = Promise.resolve(false);
      }
      pending.then(r => r, () => false).then(finish);
    }
    function finish(result) {
      const here = live();
      busy = false;
      if (here) { try { setBusy(false); } catch (e) { busy = false; } }
      if (result === 'gone') { if (here) leaveForHome(); return; }
      if (result !== true) {
        if (!here) return;
        failed = true;
        view.err.hidden = false;
        if (view.doneBtn) view.doneBtn.textContent = w.errors.retry;
        focus(view.doneBtn);
        return;
      }
      if (!here) return;
      if (S) S.pop();
      haptic(14);
      showSaved();
    }
  }

  // savedMs: how long the tick stays before the step ends itself (the fit check sets it longer to look at the tick).
  const api = { show, savedMs: 1600 };
  root.sjFirst = Object.assign(root.sjFirst || {}, { foodCard: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
(function (root) {
  'use strict';
  // Apple's catalogue (the iTunes Search API): search by song or artist, and look songs up by id. Nothing of ours goes
  // with a request: no cookies, no referrer (the page address holds the invitation token), and the URL carries only
  // the search term or the song ids. Answers are kept for the life of the page and a repeated search is answered from
  // memory, because Apple allows about 20 calls a minute.
  //   search(term) resolves Found[] ([] under 2 characters), or undefined when Apple gave no clear answer.
  //   lookup(ids)  resolves { <id>: Found } for the songs Apple returned; a chunk that failed is simply missing.
  const WAIT_MS = 15000;
  const OPTS = { credentials: 'omit', referrerPolicy: 'no-referrer' };
  const searches = {}, known = {};

  // songs-core.js loads first on the page; under Node tests it is required here.
  function rules() {
    return (root.sjFirst && root.sjFirst.songs) || (typeof require === 'function' ? require('./songs-core.js') : null);
  }
  // fetch with a timeout, as store.js does. Resolves the parsed body, or undefined for no clear answer.
  function getJson(url) {
    return new Promise(function (resolve) {
      let ctl = null;
      try { ctl = typeof AbortController === 'function' ? new AbortController() : null; } catch (e) {}
      const timer = setTimeout(function () { resolve(undefined); if (ctl) ctl.abort(); }, WAIT_MS);
      const done = v => { clearTimeout(timer); resolve(v); };
      try {
        fetch(url, Object.assign({ signal: ctl ? ctl.signal : undefined }, OPTS))
          .then(r => (r && r.ok ? r.json() : undefined)).then(done, () => done(undefined));
      } catch (e) { done(undefined); }
    });
  }
  const remember = found => { found.forEach(f => { known[f.id] = f; }); return found; };

  function search(term) {
    const r = rules(), url = r ? r.searchUrl(term) : null;
    if (!url) return Promise.resolve(r ? [] : undefined);
    const key = r.searchKey(term);
    if (!searches[key]) {
      searches[key] = getJson(url).then(body => {
        if (body === undefined) { delete searches[key]; return undefined; }
        return remember(r.fromAppleBody(body));
      });
    }
    return searches[key].then(found => (found ? found.slice() : undefined));
  }

  function lookup(ids) {
    const r = rules(), out = {}, need = [];
    if (!r) return Promise.resolve(out);
    (Array.isArray(ids) ? ids : []).forEach(id => {
      if (typeof id !== 'string' || !r.ID.test(id)) return;
      if (known[id]) out[id] = known[id];
      else if (need.indexOf(id) < 0) need.push(id);
    });
    return Promise.all(r.lookupUrls(need).map(url => getJson(url).then(body => { if (body !== undefined) remember(r.fromAppleBody(body)); })))
      .then(() => { need.forEach(id => { if (known[id]) out[id] = known[id]; }); return out; });
  }

  const api = { search, lookup };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.apple = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
// The Songs card: the household's own songs (up to 3), a search of Apple's catalogue, and everyone's requests with how
// many households want each, most wanted first. The board holds only Apple song ids under random codes: songs-core.js
// has the rules, store.js the saves and apple.js the catalogue, so titles, covers and previews come from Apple by id.
// Every word is set with textContent, Apple's too, and covers, previews and links send no referrer.
// cards.js hands the card frame's `card` to build().
(function (root) {
  'use strict';
  const DEBOUNCE_MS = 400, SEARCH_MAX = 100, QUIET_MS = 250;
  const SVG = 'http://www.w3.org/2000/svg', PLAY = 'M8 5.5v13l10.5-6.5z', STOP = 'M7 7h10v10H7z';
  const BADGE_SRC = 'images/first/apple-music-badge.png', APPLE_MUSIC = 'https://music.apple.com/';

  // The files before this one on the page set these; under Node tests they are required here.
  const lib = (name, file) => (root.sjFirst && root.sjFirst[name]) || (typeof require === 'function' ? require(file) : null);
  const songs = lib('songs', './songs-core.js');
  const core = root.sjFirst && root.sjFirst.fill ? root.sjFirst : typeof require === 'function' ? require('./core.js') : {};
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const saidYes = h => isObject(h) && isObject(h.reply) && h.reply.answer === 'yes';

  // ---------- previews ----------
  // One 30-second preview at a time; starting one stops another. The invitation's music fades out while a preview
  // plays and comes back after (sound.duck). A preview plays even with the invitation's sound off: tapping play is
  // asking to hear it. onChange(id) hears every start and stop (id null when nothing plays).
  function previewer(opts) {
    const o = opts || {};
    let audio = null, id = null;
    const duck = on => { if (o.sound && typeof o.sound.duck === 'function') o.sound.duck(on); };
    const changed = () => { if (typeof o.onChange === 'function') o.onChange(id); };
    function stop() {
      if (!audio) return;
      const a = audio;
      audio = null;
      id = null;
      try { a.pause(); } catch (e) { /* already stopped */ }
      duck(false);
      changed();
    }
    const ended = a => () => { if (a === audio) stop(); };
    function toggle(songId, url) {
      if (songId === id) { stop(); return false; }
      if (!url || typeof o.makeAudio !== 'function') return false;
      const before = audio;
      if (before) { try { before.pause(); } catch (e) { /* already stopped */ } }
      const a = o.makeAudio();
      audio = a;
      id = songId;
      a.addEventListener('ended', ended(a));
      a.addEventListener('error', ended(a));
      a.src = url;
      let p;
      try { p = a.play(); } catch (e) { p = Promise.reject(e); }
      if (!before) duck(true);
      changed();
      if (p && typeof p.catch === 'function') p.catch(ended(a));
      return true;
    }
    return { toggle, stop, playing: () => id };
  }

  // ---------- reading the board and changing the list ----------
  function idsOnBoard(board, mine) {
    const ids = [];
    const add = id => { if (!board.hidden[id] && ids.indexOf(id) < 0) ids.push(id); };
    Object.keys(board.picks).forEach(code => board.picks[code].forEach(add));
    mine.forEach(s => add(s.id));
    return ids;
  }
  // As the card opens: the board, then this household's entry put right when it is out of line with its list (while
  // requests are open; no word on failure, the next open tries again), then Apple's details for every song on it.
  // Resolves { failed, board, known, rows }: failed when the board, or Apple, gave nothing.
  function readBoard(deps, household, token, nowMs) {
    const view = songs.songsView(household, nowMs), code = songs.cleanPub(isObject(household) ? household.pub : null);
    const failed = board => ({ failed: true, board: board || null, known: {}, rows: [] });
    return Promise.resolve().then(() => deps.store.loadBoard(token)).then(function (board) {
      if (!board) return failed();
      const fix = view.state === 'open' ? songs.boardRepair(board, code, view.mine) : null;
      if (fix) Promise.resolve().then(() => deps.store.saveBoard(code, fix.ids)).catch(() => false);
      const ids = idsOnBoard(board, view.mine);
      if (!ids.length) return { failed: false, board, known: {}, rows: [] };
      return Promise.resolve().then(() => deps.apple.lookup(ids)).then(function (got) {
        const known = isObject(got) ? got : {};
        if (!Object.keys(known).length) return failed(board);
        return { failed: false, board, known, rows: songs.boardRows(board, code, view.mine, known) };
      });
    }).catch(() => failed());
  }
  // One change to the list, intent { add: song } or { remove: id }, made on the household as the database has it now
  // (a partner's phone may have changed it): read it, apply the change, then a board code first (with the household's
  // first song), then the whole list, then the board entry, which the rules check against the list already saved (no
  // word on failure: the next open mends it). With no clear answer from the read, the change is made on this page's
  // household. Songs taken down meanwhile leave the list as it is saved, since the rules refuse a list that holds one
  // (the board is read alongside; without it, nothing is left out). Resolves { ok: true, household } with the
  // household as it now is, { ok: false, household } when the change could not be made on it (full meanwhile, or a
  // save refused), { ok: false, left: true } when it no longer says yes, or { ok: false }.
  function applyChange(deps, household, token, intent) {
    const store = deps.store, page = isObject(household) ? household : {}, o = intent || {};
    const read = Promise.resolve().then(() => store.load(token)).catch(() => undefined);
    const hiddenRead = Promise.resolve().then(() => store.loadBoard(token)).then(b => (b ? songs.cleanBoard(b).hidden : {}), () => ({}));
    return Promise.all([read, hiddenRead]).then(function ([fresh, hidden]) {
      const h = fresh === undefined ? page : isObject(fresh) ? fresh : {};
      if (!saidYes(h)) return { ok: false, left: true };
      const list = (songs.cleanSongs(h.songs) || { list: [] }).list;
      const id = o.add ? o.add.id : o.remove, there = list.some(s => s.id === id);
      if (o.add ? there : !there) return { ok: true, household: h };   // a partner made this change already
      const kept = list.filter(s => !hidden[s.id]);
      const next = o.add ? songs.addSong(kept, o.add) : songs.removeSong(kept, id);
      if (!next) return { ok: false, household: h };                     // full meanwhile
      const had = songs.cleanPub(h.pub);
      return Promise.resolve().then(() => (had || !next.length ? had : store.claimPub(token))).then(function (pub) {
        const code = songs.cleanPub(pub);
        if (next.length && !code) return { ok: false, household: h };
        return Promise.resolve(store.saveSongs(token, next)).then(function (saved) {
          if (!saved) return { ok: false, household: h };
          const out = Object.assign({}, h);
          if (code) out.pub = code;
          if (next.length) out.songs = { at: Date.now(), list: next.slice() };
          else delete out.songs;
          if (code) Promise.resolve().then(() => store.saveBoard(code, songs.idsOf(next))).catch(() => false);
          return { ok: true, household: out };
        });
      });
    }).catch(() => ({ ok: false }));
  }
  // A change has finished, perhaps after its card closed. The household and the dock always follow it; a failure the
  // guest can no longer see on the card is said on the home screen; a household that no longer says yes (or a failure
  // on the open card) has the household read again, which leaves for can't come after a no. Returns what the open
  // card shows: 'paint', 'failed', or null when the card is gone.
  function settleChange(res, ctx, first, w, live) {
    const home = (first && first.home) || {}, r = res || {};
    const call = (name, arg) => { if (typeof home[name] === 'function') home[name](arg); };
    if (r.household) { ctx.household = r.household; call('repaint'); }
    if (r.ok) return live ? 'paint' : null;
    if (live || r.left) call('refresh');
    else call('toast', w.errors.save);
    return live ? 'failed' : null;
  }
  // Changes run one after another, even across cards: a second waits until the first has settled (it may outlive its
  // card), so two never race on the household's list.
  let queue = Promise.resolve();
  function queueChange(fn) {
    const run = queue.then(fn);
    queue = run.then(() => null, () => null);
    return run;
  }

  // ---------- Apple's badge ----------
  // Apple's own Listen on Apple Music picture (a PNG, 1200 by 463, unchanged), once at the foot of the board and linked
  // to Apple Music, as Apple's terms ask of a page that plays its previews. el is the card's el(tag, cls, text).
  function badge(el, alt) {
    const a = el('a', 'sg-badge');
    a.href = APPLE_MUSIC;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const img = el('img', 'sg-badge-i');
    img.alt = alt;
    img.width = 1200;
    img.height = 463;
    img.src = BADGE_SRC;
    a.appendChild(img);
    return a;
  }

  // ---------- the card ----------
  function build(card) {
    const ctx = card.ctx, w = card.w, first = card.first, W = w.songs, S = first.sound;
    const el = card.el, button = card.button, token = (ctx.invite && ctx.invite.token) || '';
    const deps = { store: first.store, apple: first.apple };
    const seen = {};                 // Apple's details by id, from the board's lookup and from searches
    let view = songs.songsView(ctx.household, ctx.now());
    let board = null;                // the last read: { failed, board, known, rows }, null while reading
    let results = null, term = '', timer = null, busy = false, gone = false, loadSeq = 0, searchSeq = 0, looking = false;
    let mineHead = null, titleSeq = 0, quietTimer = null;
    const preview = previewer({ makeAudio: () => new Audio(), sound: S, onChange: paintPlays });

    card.heading(W.title);
    // A preview stops when the guest leaves the page; the music then stays paused until they come back.
    const onHidden = () => { if (document.hidden) preview.stop(); };
    document.addEventListener('visibilitychange', onHidden);
    card.onClose(function () { gone = true; clearTimeout(timer); clearTimeout(quietTimer); preview.stop(); document.removeEventListener('visibilitychange', onHidden); });
    card.body.appendChild(card.rise(el('p', 'fc-p sg-promise', W.promise)));

    if (view.state === 'replyFirst') {
      card.body.classList.add('sg-reply-only');
      card.body.appendChild(card.rise(button('fr-btn fr-gold sg-reply', W.replyFirst, goReply)));
      return;
    }

    const scroll = card.rise(el('div', 'sg-scroll'));
    const mineWrap = el('section', 'sg-part');
    const findWrap = el('div', 'sg-part');
    const boardWrap = el('section', 'sg-part');
    const boardBox = el('div', 'sg-board');
    const boardHead = el('h3', 'fc-grp-k sg-head', W.board);
    boardHead.tabIndex = -1;
    boardWrap.appendChild(boardHead);
    boardWrap.appendChild(boardBox);
    [mineWrap, findWrap, boardWrap, badge(el, W.badge), el('p', 'sg-credit', W.credit)].forEach(e => scroll.appendChild(e));
    card.body.appendChild(scroll);
    const err = el('p', 'fr-err sg-err');
    err.setAttribute('role', 'status');
    err.hidden = true;
    card.body.appendChild(err);

    const input = el('input', 'sg-search');
    input.type = 'search';
    input.maxLength = SEARCH_MAX;
    input.placeholder = W.search;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('enterkeyhint', 'search');
    input.setAttribute('aria-label', W.search);
    input.addEventListener('input', onType);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(); input.blur(); } });
    // A polite live region, so the wait line, Nothing found and new results are read; a repaint after a change is not
    // a new search, so it is not read out again (paintResults).
    const resultsBox = el('div', 'sg-results');
    resultsBox.setAttribute('aria-live', 'polite');
    const fullLine = el('p', 'fc-p sg-full', W.full), closedLine = el('p', 'fc-p sg-closed', W.closed);

    paint();
    loadBoard();

    // No yes any more (a partner's phone changed it): leave for the reply's own screen, as the Getting there card does.
    function goReply() {
      const host = card.host;
      card.close({ quiet: true });
      if (first.home && typeof first.home.clear === 'function') first.home.clear();
      if (first.reply && typeof first.reply.show === 'function') first.reply.show({ root: host, ctx, mode: 'change' });
    }
    function say(text) { err.textContent = text || ''; err.hidden = !text; }
    const code = () => songs.cleanPub(isObject(ctx.household) ? ctx.household.pub : null);

    // ---- painting ----
    function paint() {
      view = songs.songsView(ctx.household, ctx.now());
      paintMine();
      paintFind();
      paintBoard();
      paintPlays();
    }
    function paintMine() {
      mineWrap.textContent = '';
      mineWrap.hidden = !view.mine.length;
      if (!view.mine.length) return;
      mineHead = el('h3', 'fc-grp-k sg-head', W.yours);
      mineHead.tabIndex = -1;
      mineWrap.appendChild(mineHead);
      const list = el('div', 'sg-mine');
      view.mine.forEach(function (s) {
        let action = null;
        if (view.state === 'open') {
          const b = button('sg-btn sg-remove', W.remove, () => change({ remove: s.id }, b));
          action = b;
        }
        list.appendChild(row(seen[s.id] || s, action, 0));
      });
      mineWrap.appendChild(list);
    }
    // The search stays the same element while it shows, so typing never loses its place.
    function paintFind() {
      const searching = view.state === 'open' && !view.full;
      const want = searching ? [input, resultsBox] : [view.state === 'closed' ? closedLine : fullLine];
      const have = Array.from(findWrap.children);
      if (want.length !== have.length || want.some((e, i) => have[i] !== e)) {
        findWrap.textContent = '';
        want.forEach(e => findWrap.appendChild(e));
      }
      if (searching) paintResults();
    }
    // fresh: a search's own outcome, read out. Otherwise (a repaint after a change or a board read) results already
    // shown are rebuilt quietly: the region is off for the rebuild and live again a moment later, so it is already
    // live when the next search changes it (a region switched on in the same moment as a change is often not read).
    // The wait line needs no rebuild, so a change while a search is out leaves it, and the region, alone.
    function paintResults(fresh) {
      clearTimeout(quietTimer);
      if (!fresh && looking && resultsBox.childNodes.length) return;
      if (!fresh && resultsBox.childNodes.length) {
        resultsBox.setAttribute('aria-live', 'off');
        quietTimer = setTimeout(() => resultsBox.setAttribute('aria-live', 'polite'), QUIET_MS);
      } else resultsBox.setAttribute('aria-live', 'polite');
      resultsBox.textContent = '';
      if (looking) { resultsBox.appendChild(el('p', 'fc-p sg-loading', w.wait.line)); return; }
      if (!results) return;
      const hidden = board && board.board ? board.board.hidden : {};
      const shown = songs.uniqueSongs(results.filter(f => !hidden[f.id]));
      if (!shown.length) { resultsBox.appendChild(el('p', 'fc-p sg-none', W.none)); return; }
      // A song already on the board, perhaps under another of Apple's ids, is backed with Me too under the board's id.
      const onBoardRows = board && !board.failed ? songs.boardRows(board.board, code(), view.mine, seen) : [];
      const keyOf = s => songs.songKey(s.title, s.artist);
      shown.forEach(function (f) {
        const k = keyOf(f), mine = view.mine.some(s => s.id === f.id || keyOf(s) === k);
        const onBoard = mine ? null : onBoardRows.find(r => keyOf(r) === k) || null;
        const b = onBoard ? button('sg-btn sg-metoo', W.metoo, () => change({ add: onBoard }, b))
          : button('sg-btn sg-add', mine ? W.mine : W.add, () => change({ add: f }, b));
        b.disabled = mine;
        resultsBox.appendChild(row(f, b, 0));
      });
    }
    function paintBoard() {
      boardBox.textContent = '';
      if (!board) { boardBox.appendChild(el('p', 'fc-p sg-loading', w.wait.line)); return; }
      if (board.failed) {
        boardBox.appendChild(el('p', 'fc-p sg-failed', W.failed));
        boardBox.appendChild(button('fr-btn fr-ghost sg-retry', w.errors.retry, loadBoard));
        return;
      }
      const rows = songs.boardRows(board.board, code(), view.mine, seen);
      if (!rows.length) { boardBox.appendChild(el('p', 'fc-p sg-empty', W.empty)); return; }
      rows.forEach(function (r) {
        let action = null;
        if (r.mine) action = el('span', 'sg-yours', W.mine);
        else if (view.state === 'open' && !view.full) {
          const b = button('sg-btn sg-metoo', W.metoo, () => change({ add: r }, b));
          action = b;
        }
        boardBox.appendChild(row(r, action, r.n));
      });
    }
    function paintPlays() {
      const id = preview.playing();
      Array.from(card.body.querySelectorAll('.sg-play')).forEach(b => setPlay(b, b.dataset.id === id));
    }

    // ---- one song ----
    // A grid row: the cover (the play control when Apple has a preview), the title and artist with the count and the
    // Apple Music link, and the action on the right. n is the board's count (0: none shown).
    // Each action and the Apple Music link are described by the row's title, and an action carries its song's id so
    // focus can find it again after a repaint.
    function row(f, action, n) {
      const r = el('div', 'sg-row');
      r.appendChild(cover(f));
      const text = el('div', 'sg-text');
      const title = el('p', 'sg-title', f.title);
      title.id = 'sg-t' + (++titleSeq);
      text.appendChild(title);
      text.appendChild(el('p', 'sg-artist', f.artist));
      const meta = el('p', 'sg-meta');
      if (n) meta.appendChild(el('span', 'sg-n', n === 1 ? W.countOne : core.fill(W.count, { n })));
      if (f.link) {
        const a = el('a', 'sg-apple', W.apple);
        a.rel = 'noopener noreferrer';
        a.target = '_blank';
        a.href = f.link;
        a.setAttribute('aria-describedby', title.id);
        meta.appendChild(a);
      }
      if (meta.childNodes.length) text.appendChild(meta);
      r.appendChild(text);
      const end = el('div', 'sg-end');
      if (action && action.classList.contains('sg-btn')) {
        action.dataset.song = f.id;
        action.setAttribute('aria-describedby', title.id);
      }
      if (action) end.appendChild(action);
      r.appendChild(end);
      return r;
    }
    function cover(f) {
      const art = f.art ? artImg(f.art) : el('span', 'sg-art sg-art-none');
      if (!f.preview) {
        const box = el('span', 'sg-cover');
        box.setAttribute('aria-hidden', 'true');
        box.appendChild(art);
        return box;
      }
      const b = button('sg-cover sg-play', null, () => preview.toggle(f.id, f.preview));
      b.dataset.id = f.id;
      b.setAttribute('aria-label', core.fill(W.play, { title: f.title }));
      b.appendChild(art);
      const mark = el('span', 'sg-play-i');
      mark.appendChild(playIcon());
      b.appendChild(mark);
      setPlay(b, preview.playing() === f.id);
      return b;
    }
    function artImg(src) {
      const img = el('img', 'sg-art');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => { img.removeAttribute('src'); img.classList.add('sg-art-none'); }, { once: true });
      img.src = src;
      return img;
    }
    function playIcon() {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('fill', 'currentColor');
      svg.appendChild(p);
      return svg;
    }
    // The control keeps its name; pressed means the preview is playing, and the icon swaps play for stop.
    function setPlay(b, on) {
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('sg-on', on);
      const p = b.querySelector('path');
      if (p) p.setAttribute('d', on ? STOP : PLAY);
    }

    // ---- the board ----
    function loadBoard() {
      const seq = ++loadSeq;
      board = null;
      paintBoard();
      readBoard(deps, ctx.household, token, ctx.now()).then(function (got) {
        if (gone || seq !== loadSeq) return;
        board = got;
        Object.keys(got.known).forEach(id => { seen[id] = got.known[id]; });
        paint();
      });
    }

    // ---- search ----
    function onType() {
      clearTimeout(timer);
      say('');
      const key = songs.searchKey(input.value);
      if (Array.from(key).length < songs.SEARCH_MIN) {
        searchSeq++;
        term = '';
        results = null;
        looking = false;
        paintResults(true);
        return;
      }
      timer = setTimeout(runSearch, DEBOUNCE_MS);
    }
    function runSearch() {
      clearTimeout(timer);
      const key = songs.searchKey(input.value);
      if (Array.from(key).length < songs.SEARCH_MIN || (key === term && results)) return;
      const seq = ++searchSeq;
      term = key;
      say('');
      results = null;
      looking = true;
      paintResults(true);
      Promise.resolve().then(() => deps.apple.search(key)).catch(() => undefined).then(function (found) {
        if (gone || seq !== searchSeq) return;
        looking = false;
        results = Array.isArray(found) ? found : null;
        if (!results) say(W.searchFailed);
        (results || []).forEach(f => { seen[f.id] = f; });
        paintResults(true);
        paintPlays();
      });
    }

    // ---- Add, Me too and Remove: one at a time, queued behind any change still out ----
    function change(intent, btn) {
      if (busy || gone || !intent) return;
      busy = true;
      say('');
      if (btn) { btn.disabled = true; btn.classList.add('sg-wait'); }
      queueChange(() => applyChange(deps, ctx.household, token, intent)).then(function (res) {
        busy = false;
        const next = settleChange(res, ctx, first, w, !gone && card.live());
        if (next === 'paint') {
          if (S) S.pop(0.5);
          paint();
          refocus(intent.add ? intent.add.id : intent.remove);
          return;
        }
        if (next !== 'failed') return;
        // The choice stays on screen; a song taken down meanwhile leaves the board and the search when the board is
        // read again.
        if (btn) { btn.disabled = false; btn.classList.remove('sg-wait'); }
        say(w.errors.save);
        loadBoard();
      });
    }
    // The pressed control went with the repaint: put focus on a control for the same song, else on the Your songs
    // heading, else on the board's first control (the card's Tab trap counts a tabindex -1 heading as outside, so Tab
    // from the board's heading would jump back to the top), else on the board's heading. Focus the guest has moved
    // elsewhere in the card stays where it is.
    function refocus(id) {
      const now = document.activeElement;
      if (now && now !== document.body && card.host.contains(now)) return;
      const same = Array.from(card.body.querySelectorAll('.sg-btn')).find(b => b.dataset.song === id && !b.disabled);
      const onBoard = () => Array.from(boardBox.querySelectorAll('.sg-play, .sg-apple, .sg-btn')).find(b => !b.disabled);
      const to = same || (mineHead && card.body.contains(mineHead) && !mineWrap.hidden ? mineHead : onBoard() || boardHead);
      try { to.focus({ preventScroll: true }); } catch (e) { /* not focusable */ }
    }
  }

  const api = { build, previewer, readBoard, applyChange, settleChange, queueChange, badge };
  root.sjFirst = root.sjFirst || {};
  root.sjFirst.songsCard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

;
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

;
// Optional, static diary entries. The release calendar determines which dates are still ahead.
(() => {
  'use strict';
  const calendar = window.sjCalendar;
  const rehearsal = false;
  const iso = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const day = ms => iso(ms).slice(0, 8);

  function diary(time, resident) {
    const topics = [
      ['estate', 'Explore La Conca', 'Take a look around the estate.'],
      ['songs', 'The playlist', 'Add a song for each day from Friday to Sunday.'],
      resident ? ['room', 'Room update', 'Look for your room once it has been confirmed.'] :
        ['room', 'Getting there', 'Check your plans for getting to La Conca.'],
      ['menu', 'Food and drinks', 'Look for the menu once it has been confirmed.'],
      ['film', 'Weekend trailer', 'Look out for the premiere.'],
      ['closing', 'Last day for songs', 'Add or edit your songs by the end of today UK time.'],
      ['pass', 'Travel pass', 'Save your travel pass before leaving for Italy.']
    ];
    return topics.filter(([key]) => calendar.dates[key] > time);
  }

  function file(items, time) {
    // Short ASCII lines, local all-day events with an exclusive end. No links, alerts or identities.
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tuscany 2027//Guest dates//EN', 'CALSCALE:GREGORIAN'];
    const prefix = rehearsal ? 'Test - ' : '';
    for (const [key, title, detail] of items) {
      const ms = calendar.dates[key] - (key === 'closing' ? 1 : 0);
      lines.push('BEGIN:VEVENT', 'UID:' + (rehearsal ? 'test-' : '') + 'tuscany-2027-' + key + '@guest-calendar.invalid',
        'DTSTAMP:' + iso(time), 'DTSTART;VALUE=DATE:' + day(ms), 'DTEND;VALUE=DATE:' + day(ms + 86400000),
        'SUMMARY:' + prefix + 'Sophie & Joe - ' + title, 'DESCRIPTION:' + detail,
        'STATUS:TENTATIVE', 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    return new Blob([...lines, 'END:VCALENDAR'].map(line => line + '\r\n'), {type:'text/calendar;charset=utf-8'});
  }

  calendar.offerDates = (list, time, resident) => {
    const dialog = list.parentElement;
    const items = diary(time, resident);
    let footer = dialog.querySelector('.srj-export');
    if (!items.length) {
      if (footer?.contains(document.activeElement)) dialog.querySelector('.srj-close').focus({preventScroll:true});
      footer?.remove();
      return;
    }
    if (!footer) {
      footer = document.createElement('footer');
      footer.className = 'srj-export';
      const button = document.createElement('button');
      button.type = 'button';
      const note = document.createElement('p');
      note.setAttribute('role','status');
      footer.append(button, note);
      dialog.append(footer);
    }
    const [button, note] = footer.children;
    button.textContent = items.length === 1 ? 'Save the last date to my calendar' :
      'Save ' + items.length + ' dates to my calendar';
    button.onclick = () => {
      try {
        const url = URL.createObjectURL(file(items, time));
        const link = document.createElement('a');
        link.href = url;
        link.download = (rehearsal ? 'Test - ' : '') + 'Tuscany - planned reveals.ics';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        note.textContent = 'Open the downloaded file to add the dates to your calendar. Dates may change, so check back here';
      } catch {
        note.textContent = 'Couldn’t save the calendar. You can still see all the dates here';
      }
    };
  };
})();

;
// Song requests belong to one invitation. The shared board receives IDs only.
(function(root){
  'use strict';
  const lib=root.sjFirst.songs;
  const days=[
    {id:'fri',name:'Friday',label:'Pizza & drinks',prompt:'What would you put on as the sun sets over the pool?'},
    {id:'sat',name:'Saturday',label:'Dancing',prompt:'Which song would get you straight onto the dance floor?'},
    {id:'sun',name:'Sunday',label:'By the pool',prompt:'What should we play by the pool while the BBQ gets going?'}
  ];
  const key=s=>lib.songKey(s.title,s.artist);
  async function manual(title,artist){
    const clean=s=>String(s).replace(/[\u0000-\u001f\u007f\u200b]/g,' ').replace(/\s+/g,' ').trim();
    const track={title:clean(title),artist:clean(artist)};
    if(!track.title || !track.artist || track.title.length>200 || track.artist.length>200)return null;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key(track)));
    const id='m_'+Array.from(new Uint8Array(hash).slice(0,12),a=>a.toString(16).padStart(2,'0')).join('');
    return {id,...track};
  }
  // Applied again to the latest list on a competing phone's write.
  function revise(list,{day,expected,song,assign,removeLegacy}){
    if(removeLegacy){
      if(!list.some(s=>s.id===removeLegacy && !s.day))return {error:'changed'};
      return {list:list.filter(s=>s.id!==removeLegacy)};
    }
    if(!days.some(item=>item.id===day))return {error:'day'};
    const old=list.find(s=>s.day===day);
    if((old?.id||null)!==(expected||null))return {error:'changed'};
    const keep=list.filter(s=>s.day!==day);
    if(assign){
      const found=keep.find(s=>!s.day && s.id===assign);
      if(!found || old)return {error:'changed'};
      return {list:keep.map(s=>s===found?{...s,day}:s)};
    }
    if(!song)return {list:keep};
    const chosen=lib.cleanSong({...song,day});
    if(!chosen?.day)return {error:'invalid'};
    if(keep.some(s=>s.id===chosen.id || key(s)===key(chosen)))return {error:'repeat'};
    if(keep.length>=3)return {error:'full'};
    return {list:keep.concat(chosen)};
  }
  root.sjPicks={days,manual,revise};
})(typeof window==='undefined'?globalThis:window);

;
// A private print of the selected titles and artists, drawn entirely in this browser.
(() => {
  const cream='#fff5dc', gold='#efc37b', green='#b8dfd0';
  const paper='#0d202d', edge='#a08859';
  const ui='500 34px Jost, sans-serif', display='500 53px "Bodoni Moda", Georgia, serif';
  const heading='italic 500 85px "Bodoni Moda", Georgia, serif', signature='100px Italianno, Georgia, serif';

  async function print(tracks){
    if(!tracks.length || tracks.length>3)return null;
    const canvas=document.createElement('canvas');
    const c=canvas.getContext('2d');
    if(!c)return null;
    if(document.fonts)await Promise.race([
      Promise.allSettled([ui,display,heading,signature].map(font=>document.fonts.load(font))),
      new Promise(resolve=>setTimeout(resolve,1500))
    ]);
    const commands=[];
    let y=411;
    // Break only as needed, including a long unspaced artist name.
    function wrap(text,font,colour,leading){
      const slices=typeof Intl.Segmenter==='function'?
        Array.from(new Intl.Segmenter('en',{granularity:'grapheme'}).segment(text),part=>part.segment):[...text];
      c.font=font;
      let line='';
      function finish(){
        commands.push({text:line.trim(),font,colour,y});
        y+=leading;
      }
      for(const ch of slices){
        if(line && c.measureText(line+ch).width>892){
          const i=line.lastIndexOf(' ');
          if(i>line.length/3){
            const rest=line.slice(i+1);
            line=line.slice(0,i);finish();line=rest;
          }else{finish();line='';}
        }
        line+=ch;
      }
      if(line.trim())finish();
    }
    tracks.forEach(({day,title,artist},i)=>{
      commands.push({rule:true,y:y-61});
      commands.push({text:'0'+(i+1)+'     '+day.toUpperCase(),font:ui,colour:gold,y});
      y+=76;
      wrap(title,display,cream,70);
      y-=12;
      wrap(artist,ui,green,46);
      y+=69;
    });
    canvas.width=1080;
    canvas.height=Math.max(675+225*tracks.length,y+150);
    const h=canvas.height;
    const fill=c.createLinearGradient(0,0,750,h);
    fill.addColorStop(0,'#214f4b');fill.addColorStop(.46,paper);fill.addColorStop(1,'#091923');
    c.fillStyle=fill;c.fillRect(0,0,1080,h);
    function circle(x,top,r,colour,filled=false){
      c.beginPath();c.arc(x,top,r,0,Math.PI*2);
      if(filled){c.fillStyle=colour;c.fill();}else{c.strokeStyle=colour;c.stroke();}
    }
    function rule(top){
      c.beginPath();c.moveTo(90,top);c.lineTo(990,top);c.strokeStyle=edge;c.lineWidth=1.5;c.stroke();
    }
    function text(value,x,top,font,colour,width){
      c.fillStyle=colour;c.font=font;
      c.fillText(value,x,top,width);
    }
    c.strokeStyle=edge;c.lineWidth=2;c.strokeRect(33,33,1014,h-66);
    c.save();
    c.beginPath();c.rect(35,35,1010,307);c.clip();
    circle(927,123,192,'#081a22',true);
    c.lineWidth=1.1;
    for(let r=84;r<191;r+=6)circle(927,123,r,r%4?'#45554e':'#243940');
    circle(927,123,79,'#a34836',true);
    circle(927,123,68,gold);
    circle(927,123,13,cream,true);
    circle(927,123,6,paper,true);
    c.restore();
    text('LA CONCA     /     28 – 31 MAY 2027',90,121,ui,gold,615);
    text('The wedding',84,211,heading,cream,610);
    text('playlist',84,300,heading,cream,610);
    for(const cmd of commands){
      if(cmd.rule)rule(cmd.y);
      else text(cmd.text,90,cmd.y,cmd.font,cmd.colour,900);
    }
    rule(h-170);
    text('Sophie & Joe',84,h-76,signature,gold,548);
    c.textAlign='right';
    text(['','OUR PICK','OUR TWO PICKS','OUR THREE PICKS'][tracks.length],990,h-92,ui,green,328);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }
  window.sjPicks.print=print;
})();

;
// The private invitation uses day-specific requests with the established catalogue and board.
(function(root){
  'use strict';
  const first=root.sjFirst, api=first.songsCard, lib=first.songs, {days,manual}=root.sjPicks;
  const messages={
    changed:'That choice changed on another phone. Check the latest picks before trying again',
    repeat:'You’ve already picked that song. Choose a different track for this day',
    invalid:'Enter both a song title and an artist',
    full:'Give your earlier songs a day or remove one before adding another',
    closed:'Song requests closed on 1 May',
    failed:'We couldn’t save your choice. Check your connection and try again'
  };
  function build(card){
    const {ctx,el,button}=card, token=ctx.invite.token;
    const catalog=!root.sjLocalInbox;
    const view=()=>lib.songsView(ctx.household,ctx.now());
    const canEdit=()=>view().state==='open';
    const tracks=()=>view().mine;
    const picked=day=>tracks().find(s=>s.day===day);
    const prompt=()=>days.find(d=>!picked(d.id))||days[0];
    const complete=()=>days.every(d=>picked(d.id));
    let overview=complete(), closed=false, pictureURL, displayed;
    let active=prompt(), busy=false, sequence=0, timer, cutoff, hidden={}, known={}, board;
    const wires={store:first.store,apple:catalog?first.apple:{lookup:async()=>({})}};
    card.heading('The playlist');
    card.body.classList.add('mix');
    if(card.host.querySelector('.fh-inner[data-still]'))card.body.setAttribute('data-still','');
    const intro=el('p','mix-intro');
    intro.setAttribute('aria-live','polite');
    const scroll=el('div','sg-scroll mix-scroll'), tabs=el('div','mix-days');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Choose a day');
    const panel=el('section','mix-panel'), earlier=el('section','mix-legacy'), shared=el('section','sg-part');
    const status=el('p','mix-status');
    status.setAttribute('role','status');status.tabIndex=-1;
    const drafts=new Map();
    const stop=()=>{if(!document.hidden)checkTime();};
    function release(){
      const url=pictureURL;
      pictureURL=null;
      if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    document.addEventListener('visibilitychange',stop);
    card.onClose(()=>{sequence++;clearTimeout(timer);clearTimeout(cutoff);release();document.removeEventListener('visibilitychange',stop);});
    card.beforeClose(()=>busy);
    card.body.append(intro,scroll,status);scroll.append(tabs,panel,earlier,shared);
    if(catalog)scroll.append(api.badge(el,card.w.songs.badge));
    function tell(text,isError=false){
      status.textContent=text;
      status.classList.toggle('mix-problem',isError);
      status.hidden=!text;
    }
    function checkTime(){
      clearTimeout(cutoff);
      const remaining=first.SONGS_CLOSE_MS-ctx.now();
      if(remaining<=0){
        if(!busy&&!closed){
          const editing=card.body.contains(document.activeElement);
          render();tell('');
          if(editing)focusDay();
        }
        return;
      }
      cutoff=setTimeout(checkTime,Math.min(remaining+10,2147483647));
    }
    function paintDays(){
      tabs.replaceChildren();
      days.forEach(d=>{
        const song=picked(d.id);
        const b=button('mix-day','',()=>{if(busy||active===d)return;active=d;render();tell('');focusDay();});
        b.dataset.day=d.id;b.setAttribute('aria-pressed',String(d===active));
        b.append(el('strong','',d.name),el('span','',d.label),el('small','',song?'✓ Chosen':'Add a song'));
        tabs.append(b);
      });
    }
    function focusDay(){
      scroll.scrollTop=0;
      (overview ? panel.querySelector('.mix-album-title') : tabs.querySelector('[aria-pressed=true]'))?.focus({preventScroll:true});
    }
    function controlsLocked(value){
      busy=value;
      card.body.setAttribute('aria-busy',String(value));
      scroll.inert=value;
    }
    async function save(intent){
      if(busy || !card.live())return;
      if(!canEdit()){render();tell(messages.closed);return;}
      const selected=active, previous=intent.day&&picked(intent.day);
      let moveFocus=false;
      controlsLocked(true);tell('Saving…');
      try{
        const result=await api.queueChange(()=>root.sjAccess.changeSong(token,intent));
        if(!result.ok){
          if(result.error==='changed'){
            const fresh=await first.store.load(token);
            if(fresh)ctx.household=fresh;
            if(card.live())render();
          }
          if(card.live())tell(messages[result.error]||messages.failed,true);
          return;
        }
        ctx.household=result.household;
        if(!card.live())return;
        first.home.repaint();
        if(intent.day)drafts.delete(intent.day);
        const removed=!!intent.removeLegacy || (!intent.song && !intent.assign);
        if(!removed && !intent.expected)active=days.find(d=>!picked(d.id))||selected;
        overview=complete();
        render();moveFocus=true;
        tell(removed?'Song removed':selected.name+' saved. '+tracks().filter(s=>s.day).length+' of 3 days chosen');
        if(!result.synced)tell('Saved for Sophie and Joe. Everyone’s requests will refresh when you reopen the playlist');
        if(removed && previous && canEdit()){
          const undo=button('mix-text mix-undo','Undo',()=>save({day:previous.day,song:previous}));
          undo.setAttribute('aria-label','Undo removing '+previous.title);
          status.append(undo);
        }
        refreshBoard();
      }catch{if(card.live())tell(canEdit()?messages.failed:messages.closed,true);}
      finally{
        controlsLocked(false);
        if(card.live()&&!canEdit())render();
        if(card.live()&&moveFocus)focusDay();
      }
    }
    function listen(text,track){
      const url=track?.link;
      if(!url || !/^https:\/\/(?:music|itunes)\.apple\.com\//i.test(url) || text.querySelector('a'))return;
      const link=el('a','mix-text mix-listen','Apple Music ↗');
      link.setAttribute('aria-label','Listen to '+track.title+' on Apple Music, opens a new tab');
      link.target='_blank';link.rel='noopener noreferrer';link.href=url;
      text.append(link);
    }
    function songLine(track,action,info){
      const row=el('div','mix-track'), text=el('div','mix-desc');
      text.append(el('strong','',track.title),el('span','',track.artist));
      if(info)text.append(el('small','',info));
      if(catalog && lib.APPLE_ID.test(track.id)){
        text.dataset.track=track.id;
        listen(text,known[track.id]||track);
      }
      row.append(text);if(action)row.append(action);return row;
    }
    function album(open){
      const header=el('header','mix-album');
      const record=el('div','mix-disc');
      record.setAttribute('aria-hidden','true');
      const saved=tracks();
      const entries=days.flatMap(day=>saved.filter(song=>song.day===day.id).map(song=>({day,song})));
      for(const song of saved)if(!song.day)entries.push({song});
      const empty=ctx.now()>=root.sjCalendar.end?'Our weekend in music':'Save us a dance';
      const title=el('h3','mix-album-title',[empty,'Your song','Your two songs','Your three songs'][entries.length]);
      title.tabIndex=-1;
      const copy=el('div','mix-album-copy');
      copy.append(el('p','','La Conca, May 2027'),title);
      header.append(record,copy);
      const setlist=el('ol','mix-tracklist');
      const print=[];
      panel.append(header);
      if(!entries.length)return;
      entries.forEach(({day:d,song},i)=>{
        const name=d?.name||'Earlier request';
        print.push({day:name,title:song.title,artist:song.artist});
        const item=el('li','mix-cut');
        if(d)item.dataset.day=d.id;
        const label=el('p','mix-label','0'+(i+1)+'  /  '+name+(d?': '+d.label:''));
        const edit=open?button('mix-text mix-edit','Edit',()=>{
          overview=false;active=d;render();tell('');focusDay();
        }):null;
        if(edit)edit.setAttribute('aria-label','Change '+d.name+'’s song');
        item.append(label,songLine(song,edit));
        setlist.append(item);
      });
      const help=el('p','mix-note');
      help.setAttribute('role','status');
      const backup=el('details','mix-print');
      const image=el('img');
      image.alt=entries.length===1?'A picture of the song listed above':'A picture of the songs listed above';
      backup.append(el('summary','','View the picture here'),image);
      backup.hidden=true;
      const download=button('mix-print-button','Save your songs as a picture',async()=>{
        if(download.disabled)return;
        download.disabled=true;
        download.setAttribute('aria-busy','true');
        backup.hidden=true;backup.open=false;release();
        help.textContent='Preparing your picture…';
        try{
          const picture=await root.sjPicks.print(print);
          if(!card.live()||!download.isConnected)return;
          if(!picture)throw new Error();
          pictureURL=URL.createObjectURL(picture);
          image.src=pictureURL;backup.hidden=false;
          help.textContent='Picture ready. On a phone, you can also open the picture below and press and hold to save it';
          const link=el('a');
          if('download' in link){
            link.href=pictureURL;
            link.download='Sophie and Joe - Wedding playlist.png';
            backup.append(link);link.click();link.remove();
          }else backup.open=true;
        }catch{help.textContent='Your requests are saved. We couldn’t make the picture just now';}
        finally{download.disabled=false;download.removeAttribute('aria-busy');}
      });
      panel.append(setlist,download,help,backup);
    }
    function choice(track,fromBoard=false){
      const mine=tracks().some(s=>s.id===track.id || lib.songKey(s.title,s.artist)===lib.songKey(track.title,track.artist));
      if(mine)return el('span','mix-yours','Chosen');
      if(!canEdit())return null;
      // A phone can refresh the household while a search is open. Replace only what was shown.
      const {day,expected}=displayed;
      const add=button('sg-btn mix-pick',expected?'Replace':fromBoard?'Me too':'Add',()=>save({day,expected,song:track}));
      add.setAttribute('aria-label',(expected?'Replace with ':'Add ')+track.title+' for '+active.name);
      return add;
    }
    function paintBoard(){
      const expanded=!!shared.querySelector('details[open]');
      shared.replaceChildren();shared.hidden=true;
      if(!catalog || !board)return;
      const rows=lib.boardRows(board,ctx.household.pub,tracks(),known).filter(s=>lib.APPLE_ID.test(s.id));
      if(!rows.length)return;
      const drawer=el('details','mix-board');
      drawer.open=expanded;
      drawer.append(el('summary','','Everyone’s requests ('+rows.length+')'));
      rows.forEach(s=>drawer.append(songLine(s,overview?null:choice(s,true),s.n===1?'1 request':s.n+' requests')));
      shared.append(drawer);
      shared.hidden=false;
    }
    async function refreshBoard(){
      const read=await api.readBoard(wires,ctx.household,token,ctx.now());
      if(!card.live())return;
      board=read.board;hidden=board?.hidden||{};known={...known,...read.known};paintBoard();
      panel.querySelectorAll('[data-track]').forEach(text=>listen(text,known[text.dataset.track]));
    }
    function search(draft){
      const input=el('input','sg-search'), results=el('div','sg-results');
      input.type='search';input.placeholder='Search by song or artist';input.maxLength=100;
      input.setAttribute('aria-label','Search for '+active.name);input.autocomplete='off';
      results.setAttribute('aria-live','polite');
      input.addEventListener('input',()=>{
        clearTimeout(timer);const id=++sequence;
        results.replaceChildren();draft.term=input.value;
        if(input.value.trim().length<2)return;
        timer=setTimeout(async()=>{
          results.textContent='Looking for songs…';
          const found=await first.apple.search(input.value).catch(()=>undefined);
          if(id!==sequence || !card.live())return;
          results.replaceChildren();
          const matches=lib.uniqueSongs(found).filter(s=>!hidden[s.id]);
          if(!matches.length)results.textContent=found?'No matches. You can type the details below':'Search is unavailable. Enter the song below';
          for(const track of matches){
            known[track.id]=track;results.append(songLine(track,choice(track)));
          }
        },360);
      });
      panel.append(input,results);
      if(draft.term){input.value=draft.term;input.dispatchEvent(new Event('input'));}
    }
    function editor(day,old){
      const draft=drafts.get(day.id)||{};drafts.set(day.id,draft);
      if(catalog)search(draft);
      const form=el('form','mix-form');
      function input(name,label){
        const field=el('label','mix-field',label), box=el('input');
        box.name=name;box.autocomplete='off';box.maxLength=200;box.required=true;box.value=draft[name]||'';
        box.oninput=()=>{draft[name]=box.value;};
        field.append(box);form.append(field);return box;
      }
      const title=input('title','Song title'), artist=input('artist','Artist');
      const submit=el('button','mix-save',(old?'Replace':'Save')+' '+day.name+'’s song');
      submit.type='submit';form.append(submit);
      form.onsubmit=async e=>{
        e.preventDefault();if(busy)return;
        const song=await manual(title.value,artist.value);
        if(day!==active||!card.live())return;
        if(!song){tell(messages.invalid,true);return;}
        await save({day:day.id,expected:old?.id,song});
      };
      if(catalog){
        const details=el('details','mix-type');
        details.append(el('summary','','Can’t find it? Type your own'),form);panel.append(details);
      }else panel.append(form);
    }
    function render(){
      release();sequence++;clearTimeout(timer);
      const open=canEdit();
      closed=!open;
      if(closed || !complete())overview=closed;
      const [lead,note]=closed?[messages.closed]:overview?
        ['Thank you, your three songs are in','You can change them until the end of 1 May, UK time']:
        ['Help us make the wedding playlist with a song for each day','One song a day per invitation, by the end of 1 May, UK time'];
      intro.replaceChildren(el('strong','',lead));
      if(note)intro.append(el('span','',note));
      tabs.hidden=overview;
      tabs.replaceChildren();panel.replaceChildren();earlier.replaceChildren();
      if(overview){
        earlier.hidden=true;
        album(open);paintBoard();
        return;
      }
      paintDays();
      if(complete())panel.append(button('mix-text mix-return','Back to your three songs',()=>{
        overview=true;render();tell('');focusDay();
      }));
      const day=active, old=picked(day.id);
      displayed={day:day.id,expected:old?.id};
      const head=el('div','mix-cover');
      head.dataset.day=day.id;
      head.append(el('h3','',day.name+': '+day.label),el('p','',day.prompt));
      panel.append(head);
      if(old){
        const remove=button('sg-btn mix-remove','Remove',()=>save({day:day.id,expected:old.id}));
        panel.append(songLine(old,remove,'Saved for '+day.name));
      }
      const unassigned=tracks().filter(s=>!s.day);
      if(old||tracks().length<3)editor(day,old);
      if(unassigned.length){
        earlier.append(el('h3','mix-sub','Earlier requests'));
        earlier.append(el('p','mix-note','Choose an empty day above, then give an earlier song its place'));
        unassigned.forEach(s=>{
          const actions=el('div','mix-assign');
          if(!old)actions.append(button('sg-btn mix-link-day','Use for '+day.name,()=>save({day:day.id,assign:s.id})));
          actions.append(button('mix-text mix-forget','Remove',()=>save({removeLegacy:s.id})));
          earlier.append(songLine(s,actions));
        });
      }
      earlier.hidden=!unassigned.length;paintBoard();
    }
    tell('');render();checkTime();refreshBoard();
  }
  api.build=build;
})(window);

;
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

;
// A small arrival card for Photos. Accept approved text only, never a guest record.
(() => {
  'use strict';
  const ink = '#143a32', olive = '#455f4c', paper = '#fff6e3', ochre = '#936037', gold = '#efcd8c';
  const head = 'italic 500 84px "Bodoni Moda", Georgia, serif';
  const script = '110px Italianno, Georgia, serif';
  const label = '500 38px Jost, sans-serif', copy = '44px Jost, sans-serif', event = '500 50px Jost, sans-serif';

  async function picture({place, dates, stay, direction, days}) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    if (!c) return null;
    if (document.fonts) await Promise.race([
      Promise.allSettled([head, script, label, copy, event].map(font => document.fonts.load(font))),
      new Promise(resolve => setTimeout(resolve, 1400))
    ]);
    let y = 446;
    const lines = [], rules = [];
    function row(text, font, colour, leading, x = 90, width = 900) {
      c.font = font;
      let line = '';
      for (const word of text.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && c.measureText(next).width > width) {
          lines.push([line, y, font, colour, x, width]);
          y += leading;
          line = word;
        } else line = next;
      }
      if (line) lines.push([line, y, font, colour, x, width]);
      y += leading;
    }
    function section(title) {
      if (lines.length) { rules.push(y - 17); y += 52; }
      row(title.toUpperCase(), label, ochre, 60);
    }

    section(stay.title);
    for (const line of stay.notes) row(line, event, ink, 65);
    section('Before you set off');
    row(direction, copy, ink, 56);
    section('The four days');
    const datesFont = '500 39px Jost, sans-serif';
    for (const {date, parts} of days) {
      lines.push([date, y, datesFont, olive, 90, 263]);
      const detail = parts.map(part => part.what).join('. ');
      row(detail, copy, ink, 53, 386, 608);
      y += 25;
    }
    canvas.width = 1080;
    canvas.height = y + 145;
    const h = canvas.height;
    const fill = (colour, ...rect) => { c.fillStyle = colour; c.fillRect(...rect); };
    function text(value, top, font, colour, x = 90, width = 900) {
      c.font = font; c.fillStyle = colour; c.fillText(value, x, top, width);
    }
    function shape(colour, path) { c.fillStyle = colour; c.fill(new Path2D(path)); }
    fill(ink, 0, 0, 1080, h);
    c.fillStyle = gold; c.beginPath(); c.arc(897, 114, 48, 0, 2 * Math.PI); c.fill();
    shape('#396050', 'M0 289 Q237 225 548 273 Q706 297 857 230 Q974 184 1080 206 V365 H0Z');
    shape('#284e41', 'M0 328 Q302 210 679 304 T1080 254 V365 H0Z');
    for (const [x, top] of [[789, 172], [835, 131], [879, 195]]) {
      c.beginPath();
      c.moveTo(x, top);
      c.bezierCurveTo(x - 10, top + 11, x - 33, 308, x, 310);
      c.bezierCurveTo(x + 33, 308, x + 10, top + 11, x, top);
      c.fillStyle = '#0a2e29'; c.fill(); fill('#0a2e29', x - 3, 306, 6, 44);
    }
    shape('#0a2e29', 'M0 346 Q297 297 587 329 Q767 295 1080 318 V366 H0Z');
    text('TUSCANY    /    TRAVEL PASS', 108, label, gold, 88, 542);
    text(place, 208, head, paper, 83, 660);
    text(dates, 289, copy, paper, 88, 644);
    fill(paper, 0, 362, 1080, h - 362);
    for (const top of rules) fill('#c6b58e', 90, top, 900, 2);
    for (const line of lines) text(...line);
    fill(ink, 0, h - 174, 1080, 174);
    text('Sophie & Joe', h - 64, script, gold, 84, 470);
    c.textAlign = 'right';
    text('LA CONCA', h - 84, label, paper, 990, 365);
    c.strokeStyle = '#bb9b63'; c.lineWidth = 2; c.strokeRect(32, 32, 1016, h - 64);
    return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  }
  window.sjVisit.picture = picture;
})();

;
// The day a reveal opens. The wax breaks as it does on the invitation, the flap lifts and the page comes out of the envelope.
(function(root){
  'use strict';
  const sj=root.sjFirst;
  const COVER_SEAL=184;              // The width of the invitation's own seal.
  const LIFT=680, PAGE=1520;         // Milliseconds after the tap.
  const RISE=940, UNFOLD=860;        // Out of the envelope, then up to its full size.
  const HUSH=650;                    // With reduced motion the wax fades and the page fades in.
  const SVG='viewBox="0 0 360 128" preserveAspectRatio="none" focusable="false"';
  const box=el=>el.getBoundingClientRect();
  const span=(cls,markup)=>{
    const el=document.createElement('span');
    el.className='srj-'+cls;
    el.innerHTML=markup;
    return el;
  };

  // The flap is one shape with two sides, its paper then its lining. The lining also shows inside the envelope.
  function lined(flap){
    const shape=flap.querySelector('.srj-fold').getAttribute('d');
    const side=(fill,defs='')=>'<svg '+SVG+'>'+defs+'<path d="'+shape+'" fill="url(#srj-'+fill+')" stroke="#f3da9c" stroke-opacity=".62" vector-effect="non-scaling-stroke"/></svg>';
    const inside=span('inside',side('deep','<defs>'+
      '<linearGradient id="srj-deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9ae67"/><stop offset="1" stop-color="#6d4a22"/></linearGradient>'+
      '<linearGradient id="srj-lining" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a87a3a"/><stop offset=".5" stop-color="#dcb26c"/><stop offset="1" stop-color="#f6dfaa"/></linearGradient></defs>'));
    const lift=span('lift',side('paper')+side('lining'));
    flap.prepend(inside);
    flap.append(lift);
    return [inside,lift];
  }

  // The flap turns over in one sweep. Its sides change places at HALF, when it stands edge on, because Safari would draw both.
  function turn(lift,anim){
    const HALF=0.437,timing={duration:880,delay:LIFT,easing:'linear'};
    const at=deg=>'perspective(560px) rotateX('+deg+'deg)';
    const side=(before,after)=>[{opacity:before},{opacity:before,offset:HALF},{opacity:after,offset:HALF},{opacity:after}];
    anim(lift,[
      {transform:at(0),easing:'cubic-bezier(0.614,0.049,0.793,0.525)'},
      {transform:at(90),offset:HALF,easing:'cubic-bezier(0.169,0.5,0.363,1)'},
      {transform:at(180)}
    ],timing);
    anim(lift.firstChild,side(1,0),timing);
    anim(lift.lastChild,side(0,1),timing);
  }

  // The page starts inside the pocket. Cut along the edge the flap has left, it slides out, then opens to its full size.
  // EDGE follows the flap's own path, as parts of the envelope: across from its left side, then down from its top.
  const PAPER=.9, EDGE=[[.95,.044],[.55,.523],[.5,.551],[.45,.523],[.05,.044]];
  function rise(page,letter,anim){
    const from=box(letter),to=box(page);
    const scale=Math.min(1,from.width*PAPER/to.width);
    const x=from.left+from.width/2-to.left-to.width/2;
    const start=from.top+from.height*.551,out=from.top-Math.min(from.top-12,to.height*scale*.36);
    const place=(top,size,across)=>'translate('+across+'px, '+(top-to.top)+'px) scale('+size+')';
    const cut=points=>'polygon('+[[0,0],[to.width,0],...points].map(([a,b])=>a+'px '+b+'px').join(', ')+')';
    const pocket=top=>cut(EDGE.map(([a,b])=>[(a-.05)/PAPER*to.width,(from.top+b*from.height-top)/scale]));
    const whole=cut(EDGE.map(([a])=>[(a-.05)/PAPER*to.width,to.height]));
    page.style.transformOrigin='50% 0';
    anim(page,[
      {transform:place(start,scale,x),clipPath:pocket(start),easing:'cubic-bezier(.3,.05,.35,1)'},
      {transform:place(out,scale,x),clipPath:pocket(out),offset:RISE/(RISE+UNFOLD),easing:'cubic-bezier(.5,0,.2,1)'},
      {transform:place(to.top,1,0),clipPath:whole}
    ],{duration:RISE+UNFOLD,easing:'linear'});
  }

  // A page that closes is taken out of the document. This runs before the next frame is drawn.
  function whenGone(page,then){
    const watch=new MutationObserver(()=>{
      if(page.isConnected)return;
      watch.disconnect();
      then();
    });
    watch.observe(page.parentNode,{childList:true});
    return watch;
  }

  // page() opens the reveal and returns false if it could not. moveOn() then puts the next reveal in the envelope.
  function openLetter(letter,{page,moveOn}){
    const first=document.getElementById('first'),home=letter.closest('.fh-inner');
    const seal=letter.querySelector('.srj-seal'),flap=letter.querySelector('.srj-flap');
    const still=root.matchMedia('(prefers-reduced-motion: reduce)').matches || !!home?.hasAttribute('data-still');
    const timers=[],motions=[],extras=[];
    const at=(ms,fn)=>timers.push(setTimeout(fn,ms));
    const anim=(el,frames,timing)=>{
      if(el?.animate)motions.push(el.animate(frames,{duration:600,easing:'ease',fill:'both',...timing}));
    };
    let sheet,watch,finished=false;
    // A guest may tap again before the page is out. That must not open something else, or close the page as it rises.
    // The site's own clicks go through, because some reveals open by pressing another button on the home screen.
    const hold=event=>{
      if(!event.isTrusted || (sheet?event.target!==sheet:!home?.contains(event.target)))return;
      event.stopPropagation();
      event.preventDefault();
    };
    first.addEventListener('click',hold,true);
    function clear(){
      first.removeEventListener('click',hold,true);
      timers.forEach(clearTimeout);
      motions.forEach(motion=>motion.cancel());
      extras.forEach(el=>el.remove());
      letter.removeAttribute('data-opening');
      const cover=first.querySelector('.fm-fx');
      if(!still && cover)sj.fx?.attach(cover);
    }
    function finish(){
      if(finished)return;
      finished=true;
      clear();
      moveOn();
    }

    letter.setAttribute('data-opening',still?'':'lift');
    const broken=span('broken',sj.sealHalves('<use href="#srj-art"/>','viewBox="0 0 200 200" focusable="false"'));
    seal.append(broken);
    extras.push(broken);
    sj.sound?.crack();
    try{navigator.vibrate?.(18);}catch{}
    const wax=box(seal);
    sj.crackSeal(broken,anim,still,wax.width/COVER_SEAL);

    if(!still){
      const [inside,lift]=lined(flap);
      extras.push(inside,lift);
      const dust=document.createElement('canvas');
      dust.className='srj-dust';
      dust.setAttribute('aria-hidden','true');
      first.append(dust);
      extras.push(dust);
      sj.fx?.attach(dust);
      at(140,()=>sj.fx?.dust(wax.left+wax.width/2,wax.top+wax.height/2));
      anim(letter.querySelector('.srj-more'),[{opacity:1},{opacity:0}],{duration:360,delay:120});
      // The rest of the screen goes quiet while the envelope opens.
      const quiet=home?[...home.children].filter(el=>!el.contains(letter)).concat(letter.previousElementSibling||[]):[];
      quiet.forEach(el=>anim(el,[{opacity:1},{opacity:.22}],{duration:900,delay:260}));
      anim(flap.querySelector('.srj-shade'),[{opacity:1},{opacity:0}],{duration:420,delay:LIFT});
      turn(lift,anim);
    }

    at(still?HUSH:PAGE,()=>{
      if(page()===false){finish();return;}
      sheet=first.querySelector(':scope > dialog[open]');
      if(sheet){
        sheet.setAttribute('data-from-letter','');
        if(still)anim(sheet,[{opacity:0},{opacity:1}],{duration:420});
        else rise(sheet,letter,anim);
        watch=whenGone(sheet,()=>{
          finish();
          arrive(letter,still);
        });
      }
      at(sheet&&!still?RISE+UNFOLD+40:460,()=>{
        sheet?.removeAttribute('data-from-letter');
        sheet?.style.removeProperty('transform-origin');
        finish();
      });
    });
    return ()=>{
      if(finished)return;
      finished=true;
      watch?.disconnect();
      clear();
    };
  }

  // Back on the home screen: the opened letter comes up behind the next one.
  function arrive(letter,still){
    const opened=letter.previousElementSibling;
    if(still || !letter.isConnected || !opened?.animate || opened.hidden)return;
    opened.animate([{transform:'translateY(100%)'},{transform:'none'}],{duration:760,delay:180,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});
    for(const part of letter.querySelectorAll('.srj-more,.srj-info,.srj-left')){
      part.animate([{opacity:0},{opacity:1}],{duration:700,fill:'backwards',easing:'ease'});
    }
  }
  sj.openLetter=openLetter;
})(window);

;
// Private household dashboard. No invitation fields or guest details are copied into this view.
(function (root) {
  'use strict';

  const topics = [
    ['weekend', 'Weekend'], ['stay', 'Your stay'], ['travel', 'Travel'], ['reply', 'Your reply']
  ];

  // Which phone is asking, and on Android which browser: the steps to save the site differ.
  const notChrome = /; wv\)|EdgA|OPR|OPX|Firefox|DuckDuckGo|Vivaldi|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|VivoBrowser|FB_IAB|Instagram/;
  function phone(agent = root.navigator?.userAgent || '', touches = root.navigator?.maxTouchPoints || 0) {
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) return 'iphone';
    if (!/Android/.test(agent)) return '';
    if (/SamsungBrowser/.test(agent)) return 'samsung';
    return /Chrome\/\d/.test(agent) && !notChrome.test(agent) ? 'android' : 'other';
  }
  // Put the site on a home screen. The icon opens the browser, where the guest is already signed in.
  // The guide on the main screen (save.js) draws the same steps large, so the words are written once, here.
  function saving(kind) {
    const phones = {
      iphone: [
        { title: 'Tap Share', hints: ['It’s the square with the arrow', 'Can’t see it? Tap the three dots first'], draw: 'share' },
        { title: 'Tap Add to Home Screen', hints: ['Scroll down the list to find it'], draw: 'plus' },
        { title: 'Switch off Open as Web App', hints: ['Then tap Add', 'No switch? Just tap Add'], draw: 'switch' }
      ],
      android: [
        { title: 'Tap the three dots', hints: ['They’re at the top of Chrome'], draw: 'dots' },
        { title: 'Tap Add to Home screen', hints: ['Yours might say Install and create shortcut, then Create shortcut'], draw: 'plus' },
        { title: 'Tap Add', hints: ['The name is filled in for you'], draw: 'add' }
      ],
      samsung: [
        { title: 'Tap the menu button', hints: ['It’s three lines or three dots, usually at the bottom'], draw: 'lines' },
        { title: 'Tap Add page to', hints: ['Yours might say Add to Home screen'], draw: 'plus' },
        { title: 'Tap Home screen, then Add', hints: ['If your phone asks again, tap Add once more'], draw: 'add' }
      ],
      other: [
        { title: 'Open your browser’s menu', hints: ['It’s usually three dots or three lines'], draw: 'dots' },
        { title: 'Tap Add to Home screen', hints: ['Yours might say Add to phone, or Install'], draw: 'plus' },
        { title: 'Tap Add', hints: ['Not there? Open the link in our message in Chrome and save it from there'], draw: 'add' }
      ]
    };
    const filmed = ['iphone', 'android'];
    const seal = 'Look for the red seal on your home screen';
    const done = seal + '. One tap and you’re back here, still signed in.';
    const guide = phones[kind];
    if (guide) return {
      body: ['Yes, and it takes ten seconds.'],
      steps: guide.map(({ title, hints }, i) => [String(i + 1), [title, ...hints].join('. ') + '.']),
      after: [done], guide, seal, clip: filmed.includes(kind) ? 'save-' + kind : undefined, action: ['onGuide', 'Show me step by step']
    };
    return {
      body: ['Yes. Open this page on your phone, signed in, then:'],
      steps: [['iPhone', 'Tap Share, then Add to Home Screen. If there’s a switch called Open as Web App, switch it off. Tap Add.'],
        ['Android', 'In Chrome, tap the three dots, then Add to Home screen, then Add.']],
      after: [done]
    };
  }

  function questions({ resident, nothingToPay, now=Date.now, journey, multiple, roomReady, device=phone() }) {
    const site = root.sjFirst;
    const { weekend, travel, questions: advice } = site.words;
    const { guide, days } = weekend;
    const villa = root.sjCalendar.villaCost(now(), !!resident, !!nothingToPay) + '.';
    const assigned = resident && !!roomReady?.();
    const away = guide.alternative + '.';
    const deadline = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/London' })
      .format(site.REPLIES_CLOSE_MS - 1);
    const calendar=root.sjCalendar;
    const plan=key=>calendar.label(key);
    const filmDate=calendar.dates.film;
    const filmPlanned = Number.isFinite(filmDate) && now() < filmDate;
    const ask = 'Please message Sophie or Joe directly, the way you normally would.';
    const edit = site.repliesOpen(now()) ? ['onEdit', 'Change my reply'] : null;
    const canPlan = now() < calendar.dates.today;
    const during = calendar.today(now());
    const over = now() >= calendar.end;
    const beforePayment = now() < calendar.afterPayment;
    const menu = now() < calendar.dates.menu ?
      'We’re aiming to share the food and drinks on '+plan('menu')+'.' :
      'We’ll share the menu here as soon as it’s confirmed.';
    const journeyAction = canPlan ? ['onConfirm', journey?.button || 'Open my travel plan'] : ['onTravel','See travel details'];
    const journeyTip = journey?.state==='changing' ? 'We’ve got your earlier plan. The changes on this phone are still a draft.' :
      journey?.sent ? journey.help + '.' : journey?.state==='draft' ? 'Your plan is on this phone. We’ll get it once you share it.' :
      'Once you know your route and dates, tap Confirm your travel. Check the ticket and choose Share my travel plan. Knowing how everyone will get here gives us peace of mind.';
    const packing = days.slice(0, 3).map(({ date, wear, bring }) => [
      date, wear + '.' + (bring?.length ? ' Bring ' + bring.join(' and ').toLowerCase() + '.' : '')
    ]);
    return [
      {
        id: 'dates', topic: 'weekend', title: 'When should I arrive and leave?',
        body: [
          'Join us at ' + guide.place + ', from ' + site.words.minute.dates + '.',
          resident ? travel.arrival.in + ': ' + travel.arrival.when + '. ' + travel.arrival.out + ': ' + travel.arrival.leave + '.' :
            'Settle into your accommodation on Friday. Join us for pizza and drinks that evening. Please plan your return journey each night.',
          canPlan?'We’ll share exact times before you travel.':'Please check any changes with Sophie or Joe.'
        ],
        action: ['onWeekend', 'See all four days'], keywords: 'dates time check-in check-out checkin checkout departure pizza schedule when starts'
      },
      {
        id: 'ceremony', topic: 'weekend', title: 'When is the wedding?',
        body: ['We’re getting married outdoors on Saturday 29 May in the afternoon. Stay for dinner and dancing that evening. Sunday is for the pool and a BBQ.'],
        action: ['onWeekend', 'See the weekend'], keywords: 'ceremony reception schedule itinerary barbecue time wedding day'
      },
      {
        id: 'wear', topic: 'weekend', title: 'What should I wear each day?',
        body: [], packing, action: ['onWear', 'See what to wear'],
        keywords: 'dress code dresscode clothes outfits themes attire shoes weather grass heels tie sunshine pack bring pool party Friday Saturday Sunday'
      },
      {
        id: 'reveals', topic: 'weekend', title: 'When will we hear more?',
        body: [
          // Songs are open from the moment a household says yes, so a date would be wrong.
          ...calendar.rows(resident).map(([key,title])=>[key==='songs'?calendar.status(key,now()):plan(key),title])
        ],
        action: ['onReveals', 'See all reveals'], keywords: 'unlock dates release calendar album itinerary'
      },
      {
        id: 'trailer', topic: 'weekend', title: 'When can we watch the weekend trailer?',
        body: [
          filmPlanned ? 'We’re planning to premiere the trailer here on ' + plan('film') + '. It’s a little taste of our four days in Tuscany.'
            : 'We’ll share the weekend trailer here as soon as it’s ready.',
          'The film you saw on your first visit is your invitation. To see it again, choose “' + site.words.home.watch + '”.'
        ],
        action: ['onReveals', 'Find the trailer date', 'film'], keywords: 'cinema premiere video movie film ticket popcorn'
      },
      {
        id: 'photos', topic: 'weekend', title: 'When can we see the photos?',
        body: ['We’ll share the album here after the weekend, once the photographs are ready.'],
        action: ['onReveals','See the photo update','photos'], keywords: 'pictures photos gallery photographer photographs album'
      },
      {
        id: 'music', topic: 'weekend', title: site.songsOpen(now())?'Can we add songs to the playlist?':'Where can I see our song requests?',
        body: site.songsOpen(now())?['Yes please. Everyone on your invitation shares three picks: one track for Friday drinks, one for Saturday dancing and one for Sunday by the pool.',
          'Open Playlist to add yours. You can change them until the end of 1 May, UK time.',
          'We’ll put the playlists together, so we can’t promise every request will be played.']:
          ['Requests closed on 1 May. Open Playlist to see any requests you sent and save a picture of your list.'],
        action:['onSongs',site.songsOpen(now())?'Add songs':'View songs'],keywords:'playlist DJ music requests soundtrack dance artist'
      },
      {
        id: 'pass', topic: 'travel', title: 'Can I save my travel details offline?',
        body:[canPlan?'From 21 May you can save your travel pass from Arrival or from What’s to come. Download it before you set off and save it again if your plans change.':
          'Open your travel pass to save a picture, a web page or a text copy on this phone.'],
        action:now()>=calendar.dates.pass?['onPass','Open travel pass']:['onReveals','Find the travel pass','pass'],
        keywords:'offline phone pass directions download internet signal wifi'
      },
      {
        id: 'cost', topic: 'stay', title: resident ? (nothingToPay?'Is there anything to pay for the villa?':beforePayment?'How much is the villa and how do I pay?':'What does the villa contribution cover?') : 'Do I pay you anything if I stay nearby?',
        body: resident ? [villa, 'That’s for Friday, Saturday and Sunday nights, with breakfast on Monday.']
          : ['You don’t owe us anything. ' + away],
        action:['onStay','View your stay'], keywords: 'bed share payment due accommodation money cost price bank transfer pay villa deposit per room each pounds 150'
      },
      {
        id: 'meals', topic: 'stay', title: resident ? 'What if I book my own place?' : 'What does a stay at La Conca include?',
        body: resident ? [away, 'There’s nothing to pay us if you stay nearby.'] : [villa, 'Breakfast at La Conca is for guests staying at the villa.'],
        keywords: 'bedrooms breakfast included accommodation off-site offsite three nights villa cost price'
      },
      {
        id: 'gifts', topic: 'stay', title: 'Is there a gift list?',
        body: ['No gifts expected, honestly. If you’d like to contribute to our honeymoon, we’d really appreciate it.'],
        keywords: 'presents registry gifts'
      },
      {
        id: 'confirm', topic: 'travel', title: canPlan ? (journey?.sent?'Have you received our travel plan?':'How do I confirm my travel?'):'Where are the arrival details?',
        body: canPlan ? [journeyTip, 'Look for Travel shared on the home screen. Choosing a travel preference alone doesn’t send your route or dates.'] :
          ['Open Arrival for the latest details and your travel pass. If your plans change during the weekend, message Sophie or Joe directly.'],
        action: journeyAction,
        keywords: 'confirm send share journey planner trip travelling separately driving train flight flights dates arrival ticket booking booked phone receipt'
      },
      ...(canPlan ? [{
        id: 'later', topic:'travel', title:'What if I haven’t booked yet?',
        body:['Come back once you know how and when you’re getting here. You can still explore the rest of the weekend.',
          'Please arrange your own journey. Sharing a plan here doesn’t book anything.'],
        action:['onTravel','See travel details'],keywords:'wait later not booked yet transport dates route unknown tickets'
      }] : []),
      ...(canPlan && multiple ? [{
        id:'separate',topic:'travel',title:'Can we travel separately?',
        body:journey?.state==='separate'?[journey.help + '.']:['Yes. Share the first plan, then choose “Someone travelling separately?” on that ticket. Pick who’s taking a different route and share their plan too.',
          'Use the phone you shared the first ticket from. Everyone else stays on that first plan.'],
        action:journeyAction,keywords:'two flights airports separately separate arrival different days partner another ticket'
      }] : []),
      {
        id:'rooms',topic:'stay',title:resident?(assigned?'Where is our room?':'When will we know our room?'):'Can we join everyone at the villa?',
        body:resident ? [calendar.roomNote(now(),assigned) + '.','Choose Your invitation, then Your stay to check the details.'] :
        ['Yes, please join us for pizza, the wedding and the BBQ. We’re covering food and drinks at all three. Please arrange your own accommodation, breakfasts, other lunches and travel back each evening.'],
        action:assigned?['onRoom','See your room']:resident?['onStay','View your stay']:['onWeekend','See all four days'],keywords:'villa room find who allocation beds assigned stay onsite offsite hotel nearby'
      },
      {
        id: 'travel', topic: 'travel', title: 'Is transport arranged?',
        body: [travel.arrival.travel + '.', canPlan?'Please let us know once you’ve made your plans. Sharing a journey here doesn’t book transport.':ask],
        action: ['onTravel', 'See travel details'], keywords: 'transfer minibus shuttle flights train lift taxi bus airport hire car'
      },
      {
        id: 'entrance', topic: 'travel', title: 'Which entrance should I use?',
        body: [travel.arrival.findingLead + ':', ...travel.arrival.pins.map(pin => pin.name + ': ///' + pin.words),
          travel.arrival.findingMore + '.', 'If you get stuck, message Sophie or Joe.'],
        action: ['onTravel', 'See travel details'], keywords: 'what3words w3w three words map venue postcode pin directions address villa parking driving route gate am lost find location'
      },
      {
        id: 'access', topic: 'travel', title: 'Can we talk about access?',
        body: [travel.arrival.access + '.', 'We can talk through what you’ll need before you make plans.'],
        action: edit ? ['onAccess', 'Ask us to get in touch'] : null, keywords: 'mobility wheelchair accessibility step free paths facilities stairs support'
      },
      {
        id: 'reply', topic: 'reply', title: 'Can I change my reply?',
        body: [edit ? 'Please reply for everyone on your invitation by ' + deadline + '. You can update your reply here until then. After that, message us directly.' :
          'The reply deadline was ' + deadline + '. ' + ask],
        action: edit, keywords: 'rsvp deadline attendance name edit change accommodation'
      },
      {
        id: 'menu', topic: 'weekend', title: 'What will we be eating?',
        body: ['Pizza and drinks on Friday evening, the wedding meal on Saturday and a BBQ by the pool on Sunday.',menu,
          edit?'Please add any allergies to your reply now, even if you’re waiting for the menu.':
            'Please message us directly if anyone’s food needs have changed.'],
        action:['onReveals','Find the menu date','menu'], keywords:'menu food drinks meals wine out vegetarian vegan barbecue bbq pizza catering'
      },
      {
        id: 'food', topic: 'reply', title: 'How do I tell you about an allergy?',
        body: [edit ? 'Add allergies and food needs to the reply for each person coming. If someone has none, please say so for them too.' :
          'If anyone’s food needs have changed, please message us directly so we can check the details with you.'],
        action: edit ? ['onFood','Edit food & allergies'] : ['onSaved','Check saved food needs'], keywords: 'change food meals diet dietary requirements allergies vegetarian vegan gluten free dairy free nuts intolerances coeliac celiac sesame shellfish halal kosher wheat peanut allergy'
      },
      {
        id: 'plus-one', topic: 'reply', title: 'Can I bring someone else?',
        body: [advice.bring.a[0] + '. Please ask us directly before making arrangements.'],
        keywords: 'extra guest plus one partner plus-one'
      },
      {
        id: 'login', topic: 'reply', title: 'How do we come back on a different phone?',
        body: ['Tap the link in our message to you. Once one of you has signed in, it opens your invitation on any phone, with nothing to type.',
          'If it asks for an email, use the one you signed in with, and look in your junk folder first.',
          'Anyone with that link can see and change your reply, so please keep it to yourselves. If you’ve lost it, message Sophie or Joe.'],
        keywords: 'forgotten forgot login log in email invite household partner phone device account link lost access sign in again password change address return'
      },
      {
        id: 'save', topic: 'reply', title: 'Can I keep this on my phone like an app?',
        ...saving(device),
        keywords: 'app home screen homescreen icon install shortcut bookmark save add make turn into phone iphone android download seal quick'
      },
      {
        id: 'saved', topic: 'reply', title: 'Where can I check what we’ve sent?',
        body: ['Open Your invitation and choose View saved reply. You can check attendance, food and where you’re staying without changing anything.',
          edit ? 'To make a change, choose Change my reply and save your answers on the last page.' : 'If something has changed, please message us directly.'],
        action:['onSaved','View saved reply'],keywords:'confirmation receipt confirmed submitted saved answers food allergy change update edit rsvp'
      },
      {
        id: 'contact', topic: 'reply', title: during?'What if I’m running late?':'How do I get in touch?',
        body: during?[root.sjVisit.delay + '.']:over?[ask]:[ask,root.sjVisit.delay + '.'],
        keywords: 'contact phone email help ask questions flight delay delayed missed train cancelled late running im tell let know'
      }
    ];
  }

  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = 'faq-' + cls;
    if (tag === 'button') el.type = 'button';
    if (text) el.textContent = text;
    return el;
  };
  // The short film of the steps. It loads only when a guest plays it.
  function film(name) {
    const clip = document.createElement('video');
    clip.controls = clip.muted = clip.playsInline = true;
    clip.preload = 'none';
    clip.poster = '/images/first/' + name + '.jpg';
    clip.src = '/images/first/' + name + '.mp4';
    clip.setAttribute('aria-label', 'A short clip of these steps');
    return clip;
  }
  const normalise = value => value.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '').replace(/£\s*(?=\d)/g, '')
    .replace(/\+\s*1\b|\bplus\s*1\b/g,'plus one').replace(/\br[. ]*s[. ]*v[. ]*p\b/g,'rsvp').replace(/\bwi[- ]fi\b/g,'wifi')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  // Words that say nothing about which answer somebody wants.
  const small = /^(a|an|the|i|im|we|were|our|do|does|did|can|could|is|are|am|my|me|to|for|it|its|will|would|should|in|of|on|with|at|us|and|or|if|have|has|be|you|your|there|much|how|what|whats|when|where|wheres|who|which|get|need|please|tell|about|any|some|this|that|go|time)$/;
  // The other ways people say the same thing.
  const same = { money:'pay', much:'cost', married:'wedding', marry:'wedding', wed:'wedding', allergic:'allergies', allergy:'allergies', eat:'food', eating:'menu', start:'when', begin:'when', cab:'taxi', uber:'taxi', coach:'bus', car:'hire', where:'location', gift:'gifts', partner:'partner' };
  const stem = word => word.length>4 ? word.replace(/ies$/,'y').replace(/(ing|ed|es|s)$/,'') : word.replace(/^(.{3})s$/,'$1');
  const list = text => normalise(text).split(' ').filter(Boolean);
  const said = item => [...(item.packing||item.body||[]),...(item.steps||[]),...(item.after||[])].flat().join(' ');
  // Best answer first. A word in the question counts most, then the words we have listed for it, then the answer itself, and a
  // rare word counts for more than a common one. Anything well short of the best is left out.
  function search(items, text) {
    const typed = list(text), phrase = ' '+typed.join(' ')+' ';
    const asked = typed.filter(word => !small.test(word));
    if(/ (how much|what does it cost) /.test(phrase))asked.push('cost');
    if(!asked.length){
      if(/ where /.test(phrase))asked.push('location');
      else if(/ (time|when) /.test(phrase))asked.push('when');
    }
    const words = [...new Set(asked.map(word => stem(same[word]||word)))];
    if(!words.length)return [];
    const pages = items.map(item => ({ id:item.id, title:list(item.title).map(stem), keywords:list(item.keywords||'').map(stem), body:list(said(item)).map(stem) }));
    const hit = (words, word) => words.includes(word) ? 1 : word.length>2 && words.some(one => one.startsWith(word)) ? .6 : 0;
    const worth = words.map(word => Math.log(1+pages.length/Math.max(1,pages.filter(page => hit(page.title,word)||hit(page.keywords,word)).length)));
    const scored = pages.map((page,at) => {
      const each = words.map((word,i) => worth[i]*Math.max(6*hit(page.title,word),4*hit(page.keywords,word),hit(page.body,word)));
      return { id:page.id, at, score:each.reduce((sum,one) => sum+one,0)*(1+each.filter(Boolean).length)/2 };
    }).filter(one => one.score>0).sort((a,b) => b.score-a.score||a.at-b.at);
    return scored.filter(one => one.score>=scored[0].score*.4).slice(0,8).map(one => one.id);
  }
  let current;

  function close() {
    if (current) current();
  }

  function open(options = {}) {
    if (current) close();
    const first = document.getElementById('first');
    const trigger = options.trigger || document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'sj-faq';
    dialog.setAttribute('aria-labelledby', 'sj-faq-heading');
    const header = make('header', 'header');
    const heading = make('h2', 'heading', 'Your questions');
    heading.id = 'sj-faq-heading';
    const back = make('button', 'close', 'Close');
    header.append(heading, back);

    const filters = make('div', 'filters');
    const field = make('div', 'field');
    const search = make('input', 'search');
    search.type = 'search';
    search.placeholder = 'Search all questions';
    search.setAttribute('aria-label', 'Search questions and answers');
    search.autocomplete = 'off';
    const clear = make('button','clear','Clear');
    clear.type='button';
    clear.setAttribute('aria-label','Clear search');
    clear.hidden=true;
    clear.addEventListener('click',()=>{search.value='';filter();search.focus();});
    field.append(search,clear);
    filters.append(field);
    const count = make('p', 'status');
    count.setAttribute('role', 'status');
    const content = make('div', 'body');
    const choices = make('div','choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','Browse by topic');
    const quick = ['cost','confirm','saved','dates'];
    const names = {weekend:'Weekend',stay:'Stay',travel:'Travel',reply:'Reply'};
    let selected = 'quick';
    function select(value) {
      selected=value;
      search.value='';
      filter();
    }
    for (const [key] of topics) {
      const choose = make('button','topic');
      choose.dataset.filter=key;
      choose.append(options.ink(key),make('span','label',names[key]));
      choose.addEventListener('click',()=>select(selected===key?'quick':key));
      choices.append(choose);
    }
    if(trigger?.closest('[data-still]'))dialog.setAttribute('data-still','');
    const bar=make('div','bar');
    const headingText=make('p','caption');
    const all=make('button','all');
    all.addEventListener('click',()=>select(selected==='all'?'quick':'all'));
    bar.append(headingText,all);
    content.append(choices,bar);
    const groups = new Map();
    for (const [value, title] of topics) {
      const group = make('section', 'group');
      group.dataset.topic = value;
      group.append(make('h3', 'category', title));
      groups.set(value, group);
      content.append(group);
    }
    const reset = make('button', 'reset', 'Show all questions');
    const noMatch = make('div', 'empty');
    noMatch.append(make('p', 'none', 'We couldn’t find that one. Try a shorter search or choose another topic'), reset);
    const footer = make('div', 'footer');
    if (typeof options.onAsk === 'function') footer.append(...question());
    else footer.append(make('p', 'footer-line', 'Something else on your mind? Message Sophie or Joe directly'));
    const results = make('section', 'group');
    results.hidden = true;
    content.prepend(results);
    content.append(noMatch, footer);
    dialog.append(header, filters, count, content);

    // The question box. A question is sent once and the reply comes by email.
    function question() {
      const line = make('p', 'footer-line', 'Something else on your mind?');
      const start = make('button', 'ask-open', 'Ask Sophie and Joe');
      const form = make('form', 'ask');
      form.hidden = true;
      form.noValidate = true;
      const label = make('label', 'ask-label', 'Your question');
      const box = make('textarea', 'ask-text');
      box.id = 'faq-ask-text';
      box.name = 'question';
      box.rows = 4;
      box.maxLength = 600;
      label.htmlFor = box.id;
      const email = options.email;
      const where = make('p', 'ask-where', email ? 'We’ll reply by email to ' + email : 'We’ll reply by email');
      const send = make('button', 'ask-send', 'Send question');
      send.type = 'submit';
      const cancel = make('button', 'ask-cancel', 'Cancel');
      const said = make('p', 'ask-said');
      said.setAttribute('role', 'status');
      const buttons = make('div', 'ask-buttons');
      buttons.append(send, cancel);
      form.append(label, box, where, buttons);
      const show = open => {
        form.hidden = !open;
        start.hidden = open;
        if (open) { said.textContent = ''; box.focus({ preventScroll: true }); form.scrollIntoView({ block: 'nearest' }); }
      };
      start.addEventListener('click', () => show(true));
      cancel.addEventListener('click', () => { show(false); start.focus({ preventScroll: true }); });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (send.disabled) return;
        if (!box.value.trim()) { said.textContent = 'Please write your question first'; box.focus(); return; }
        send.disabled = true;
        said.textContent = 'Sending';
        try {
          await options.onAsk(box.value);
          if (current !== dismiss) return;
          box.value = '';
          show(false);
          start.textContent = 'Ask another question';
          said.textContent = email ? 'Sent. We’ll reply by email to ' + email : 'Sent. We’ll reply by email';
        } catch {
          if (current !== dismiss) return;
          said.textContent = 'That didn’t send. Please try again, or message Sophie or Joe directly';
        }
        send.disabled = false;
      });
      return [line, start, form, said];
    }

    function dismiss() {
      if (current !== dismiss) return;
      current = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }

    function entry(item) {
      const row = make('details', 'row');
      row.dataset.faq = item.id;
      const title = make('summary', 'question', item.title);
      const answer = make('div', 'answer');
      const say = line => {
        const p = make('p', 'line');
        if (Array.isArray(line)) p.append(make('strong', 'date', line[0]), document.createTextNode(' ' + line[1]));
        else p.textContent = line;
        answer.append(p);
      };
      (item.packing || item.body).forEach(say);
      if (item.steps) {
        // Numbered steps sit beside their number, not under it.
        const from = answer.children.length;
        item.steps.forEach(say);
        for (const p of Array.from(answer.children).slice(from)) p.classList.add('faq-step');
      }
      (item.after || []).forEach(say);
      if (item.action && typeof options[item.action[0]] === 'function') {
        const [name, label, target] = item.action;
        const button = make('button', 'action', label);
        button.dataset.faqAction = name;
        button.addEventListener('click', () => {
          dismiss();
          options[name](target);
        });
        answer.append(button);
      }
      if (item.clip) {
        const clip = film(item.clip);
        clip.className = 'faq-clip';
        answer.append(clip);
      }
      row.append(title, answer);
      groups.get(item.topic).append(row);
      row.addEventListener('toggle', () => {
        if (!row.open || !dialog.open || row.hidden) return;
        const viewport = content.getBoundingClientRect();
        const box = row.getBoundingClientRect();
        if (box.bottom > viewport.bottom || box.top < viewport.top) {
          content.scrollTop += box.top - viewport.top - 4;
        }
      });
      return { row, id:item.id, topic: item.topic };
    }

    let data = questions(options), entries = data.map(entry);
    dismiss.refresh = () => {
      const updated = questions(options);
      if (JSON.stringify(updated) === JSON.stringify(data)) return;
      const focused = document.activeElement?.closest('[data-faq]')?.dataset.faq;
      const open = new Set(entries.filter(({row}) => row.open).map(({id}) => id));
      const top = content.scrollTop;
      for (const item of entries) item.row.remove();
      data = updated;
      entries = data.map(entry);
      filter();
      for (const item of entries) {
        if (!item.row.hidden && open.has(item.id)) item.row.open = true;
      }
      if (focused) {
        const item = entries.find(({id,row}) => id === focused && !row.hidden);
        (item?.row.querySelector('summary') || back).focus({ preventScroll:true });
      }
      content.scrollTop = top;
    };
    function filter() {
      const time=options.now();
      const {today,end,dates}=root.sjCalendar;
      if(time>=end)quick.splice(0,4,'music','reveals','saved','contact');
      else if(today(time))quick.splice(0,4,'pass','wear',options.resident?'rooms':'entrance','contact');
      else if(time>=dates.pass)quick.splice(0,4,'pass','confirm',options.resident?'rooms':'entrance','wear');
      else if(time>=dates.room)quick.splice(0,4,options.resident?'rooms':'entrance','confirm','menu','wear');
      else quick.splice(0,4,'cost','confirm','saved','dates');
      clear.hidden=!search.value;
      const found=find(data,search.value), searching=!!normalise(search.value);
      choices.hidden=searching;
      all.hidden=searching;
      for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.filter===selected));
      content.toggleAttribute('data-grouped',!searching && selected==='all');
      let matches = 0;
      for (const item of entries) {
        const included = searching ? found.includes(item.id) :
          selected==='quick' ? quick.includes(item.id) : (selected==='all' || selected===item.topic);
        item.row.hidden = !included;
        if (!included) item.row.open = false;
        if (included) matches++;
      }
      // While somebody searches, the best answer sits at the top. Otherwise every question is back in its own place.
      if(searching)found.forEach(id => results.append(entries.find(item => item.id===id).row));
      else for(const item of entries)if(item.row.parentElement!==groups.get(item.topic)){for(const one of entries)groups.get(one.topic).append(one.row);break;}
      results.hidden=!searching;
      for (const group of groups.values()) group.hidden = !group.querySelector('details:not([hidden])');
      noMatch.hidden = matches > 0;
      count.textContent = matches + (matches === 1 ? ' question' : ' questions');
      headingText.textContent=searching||selected==='all'?count.textContent:selected==='quick'?'At a glance':names[selected];
      all.textContent=selected==='all'?'Back to highlights':'All '+entries.length+' questions';
      content.scrollTop = 0;
    }

    search.addEventListener('input', filter);
    reset.addEventListener('click', () => {
      search.value = '';
      selected='all';
      filter();
      search.focus();
    });
    back.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('close', dismiss);
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        dismiss();
      }
    });
    filter();
    first.append(dialog);
    current = dismiss;
    dialog.showModal();
    back.focus({ preventScroll: true });
    return dismiss;
  }
  const find = search;
  root.sjFAQ = { open, close, search, refresh: () => current?.refresh(), phone, saving, film, questions };
})(window);

;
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

;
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

;
// Your stay is a record of the household's reply. A change always goes back through RSVP review.
(() => {
  const calendar=window.sjCalendar;
  const first=window.sjFirst;

  function build(card,{showRooms,note}){
    const {ctx,el,button,body}=card;
    const frame=body.closest('.fc-card');
    frame.classList.add('stay-card');
    const resident=ctx.household.stay?.choice==='villa';
    const ours=!!first.nothingToPay?.(ctx.invite?.people,ctx.invite?.free);
    const told=resident||ctx.household.stay?.choice==='own';
    card.heading(resident?'Staying at La Conca':told?'Staying nearby':'Where you’ll stay',told?'Your saved stay':'Not saved yet');
    const heading=frame.querySelector('#fc-h');
    body.tabIndex=0;
    body.setAttribute('role','region');
    body.setAttribute('aria-labelledby','fc-h');
    const panel=el('section','stay-book');
    panel.dataset.stay=resident?'villa':'own';
    const cover=el('div','stay-landscape');
    const photo=el('img','stay-photo');
    photo.alt='';
    first.postcard(photo,resident?'hero-drone':'valley','(min-width: 600px) 530px, 100vw');
    cover.append(photo,el('p','stay-date','28–31 May 2027'));
    const badge=el('span','stay-badge');
    badge.setAttribute('aria-hidden','true');
    const key='M30 32a13 13 0 1 1 5-6l18 18-6 6-5-5-4 4-5-5 4-4-7-8ZM24 21a4 4 0 1 1-8 0 4 4 0 1 1 8 0M44 10v11m-5-5h10M13 41v9m-4-4h8';
    const caseMark='M12 19h38a4 4 0 0 1 4 4v22a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V23a4 4 0 0 1 4-4M23 18v-5h16v5M17 19v29m28 0V19M14 48v3m33-3v3M24 29l9-2 2 7-9 2zM33 41l6-1';
    badge.innerHTML='<svg viewBox="0 0 62 62" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="'+(resident?key:caseMark)+'"/></svg>';
    cover.append(badge);
    const details=el('div','stay-details');
    const nights=el('p','stay-nights');
    const price=el('h3','stay-amount');
    const includes=el('p','stay-includes');
    const payment=el('p','stay-payment');
    const bank=el('div','stay-bank');
    bank.hidden=true;
    function showBank(saved,failed){
      if(!card.live())return;
      bank.replaceChildren(el('h3','','Paying your share'));
      bank.hidden=false;
      if(saved?.byEmail){
        // This phone opened from the link alone, which anybody could pass on.
        bank.append(el('p','stay-bank-wait','To keep our bank details private, they only show once you’ve signed in with your email'),
          button('stay-bank-copy stay-bank-email','Sign in with my email',()=>window.sjAccess.byEmail()));
        return;
      }
      if(failed){
        const again=button('stay-bank-again','Try again',()=>{
          again.disabled=true;
          again.textContent='Trying again';
          loadBank().then(()=>{if(card.live())(bank.querySelector('button')||heading).focus({preventScroll:true});});
        });
        const why=el('p','stay-bank-wait','We couldn’t load our bank details. Check your connection and try again, or message Sophie or Joe');
        why.setAttribute('role','status');
        bank.append(why,again);
        return;
      }
      if(!saved){bank.append(el('p','stay-bank-wait','Our bank details will show here shortly'));return;}
      const rows=el('dl','stay-bank-rows');
      const said=el('p','stay-bank-said');
      said.setAttribute('role','status');
      for(const [label,value,copies] of [['Name on the account',saved.accountName],['Sort code',saved.sortCode,true],
        ['Account number',saved.accountNumber,true],['Reference','Your surname']]){
        if(!value)continue;
        const row=el('div','stay-bank-row');
        row.append(el('dt','',label),el('dd','',value));
        if(copies&&navigator.clipboard)row.append(button('stay-bank-copy','Copy',async()=>{
          try{await navigator.clipboard.writeText(value);said.textContent=label+' copied';}
          catch{said.textContent='Press and hold the number to copy it';}
        }));
        rows.append(row);
      }
      bank.append(rows,said);
    }
    function loadBank(){
      return Promise.resolve(window.sjAccess?.bank?.()).then(saved=>showBank(saved),()=>showBank(null,true));
    }
    const room=el('div','stay-room');
    const roomNote=el('p','stay-room-note');
    const assigned=button('stay-assigned','See your room',()=>{
      const opener=card.host.querySelector('.fh-my-room:not([hidden])');
      if(!opener || !first.home.roomReady(ctx.now(),ctx.household)){refresh();return;}
      card.close({quiet:true});
      opener.click();
    });
    const tour=button('stay-tour','Tour the rooms',showRooms);
    room.append(el('h3','','Your room'),roomNote,assigned,tour);
    const plan=button('stay-arrival','See travel details',()=>{
      const travel=card.host.querySelector('[data-link=travel]');
      card.close({quiet:true});
      travel?.click();
    });
    if(resident)details.append(nights,price,includes,payment,bank,room);
    else details.append(nights,price,includes,plan);
    panel.append(cover,details);
    const amend=button('stay-change','Change where you’ll stay',()=>{
      if(!first.repliesOpen(ctx.now())||!ctx.editStay){refresh();return;}
      card.close();
      ctx.editStay();
    });
    const closed=el('p','stay-closed','For a change of plans, please message Sophie or Joe');
    body.append(panel,note,amend,closed);

    function refresh(){
      const count=first.comingCount(ctx.household);
      const now=ctx.now();
      const canEdit=first.repliesOpen(now)&&!!ctx.editStay;
      const hasRoom=resident && first.home.roomReady(now,ctx.household);
      const restore=(!canEdit && document.activeElement===amend) || (!hasRoom && document.activeElement===assigned);
      nights.textContent=resident?'Three nights, '+(count===1?'one guest':count+' guests'):told?'Your own accommodation':'Three nights';
      if(resident){
        const came=ctx.household?.reply?.coming, bill=first.stayCost(came?.length?came:[true],ctx.invite?.people,ctx.invite?.free), children=first.freeLine(bill.free);
        price.textContent=ours?'Nothing to pay us':bill.total+(count===1?' for the weekend':' in total');
        includes.textContent=(ours?'':children?(bill.shares>1?first.shareLine('{share} per adult, and ',1):'')+children+'. ':count>1?first.shareLine('{share} each. ',1):'')+'Your bed, meals and drinks are included, right through to Monday breakfast';
        payment.textContent=ours?'':calendar.paymentDue(now);
        payment.hidden=ours;
        roomNote.textContent=calendar.roomNote(now,hasRoom);
        assigned.hidden=!hasRoom;
      }else if(!told){
        price.textContent='We don’t have your choice yet';
        includes.textContent='Please message Sophie or Joe and we’ll add it here';
      }else{
        price.textContent='Nothing to pay us';
        includes.textContent='Pizza night, the wedding and Sunday’s BBQ are on us. Please arrange your own accommodation, breakfasts, other lunches and a way back each evening';
      }
      // The rooms are part of the 1 February reveal, so their tour opens with it.
      tour.hidden=now<calendar.dates.estate;
      amend.hidden=!canEdit;
      closed.hidden=canEdit;
      if(restore)heading.focus({preventScroll:true});
    }
    refresh();
    if(resident&&!ours)loadBank();
    ctx.refreshStay=refresh;
    card.onClose(()=>{if(ctx.refreshStay===refresh)delete ctx.refreshStay;});
    return tour;
  }
  first.stayCard={build};
})();

;
// The directions and the interactive journey planner use the same guest and close controls.
(() => {
  const sj=window.sjFirst, calendar=window.sjCalendar;
  const planner=sj.travelCard;
  const words=sj.words.travel;
  Object.assign(words.done,{
    title:'Does this look right?',stamp:'Review travel plan',review:'Share with Sophie & Joe?',
    warning:'This sends us your route and dates. It may replace a plan saved on another phone. Nothing is booked',
    confirm:'Share my travel plan',saving:'Sharing your plan…'
  });
  // Only a phone that lost its connection is told to check it.
  Object.defineProperty(words.done,'failed',{configurable:true,enumerable:true,get:()=>window.sjAccess?.ticketRefused?.()?
    'Sorry, that didn’t save. Your plan is still on this phone. Please try again, or message Sophie or Joe':
    'We couldn’t confirm that. Check your connection and try again'});
  Object.assign(words.stamped,{
    title:'Travel shared',hint:'Thank you! We’ve got your plan. You can change it here if you need to',
    change:'Change my travel plan'
  });
  words.stampMark='Shared';
  function progress(ctx){
    const {tickets,draft}=sj.store.travelCopy.read(ctx.invite.token);
    const local=!!tickets[0];
    if(ctx.invite.separateElsewhere)return {
      state:'separate',sent:true,remote:true,
      title:'Travel shared',button:'See travel details',
      note:'We’ve got your separate journeys. Check arrival details here',
      help:'We’ve got more than one journey for your invitation. To change a ticket, use the original phone or message Sophie or Joe'
    };
    if(!local && draft && ctx.invite.travelReceived)return {
      state:'changing',remote:true,
      title:'Finish your changes',button:'Continue my changes',
      note:'We’ve got your earlier plan. Your changes haven’t been sent',
      help:'We’ve still got the plan you sent before. Your changes are only on this phone until you share them'
    };
    if(ctx.invite.newerJourney)return {
      state:'updated',sent:true,remote:true,
      title:'Travel updated',button:'Share a change',
      note:'We’ve got a newer plan from another phone',
      help:'Someone on your invitation has sent a newer plan. Their ticket stays on their phone. Only send another if something has changed'
    };
    const trips=tickets.filter(Boolean), trip=trips.length>1?'We’ve got your separate journeys. View your tickets':local?sj.ticketLine(tickets[0],true):'';
    if(local || ctx.invite.travelReceived)return {
      state:local?'shared':'received',sent:true,remote:!local,
      title:'Travel shared',button:local?'View or change this ticket':'Update our travel plan',
      note:trip || 'We’ve got the plan sent from your other phone',
      help:local?'This is the ticket saved on this phone. If your plans change, please share the new details with us':
        'We’ve got a plan for your invitation. Your ticket stays on the phone you sent it from. You only need to share again if your plans change'
    };
    if(draft)return {
      state:'draft',title:'Finish your travel plan',button:'Finish your travel plan',
      note:'Saved on this phone. Review your plan and share it with us',
      help:'Your draft is on this phone. Choose Share my travel plan at the end so that we get your route and dates'
    };
    return {
      state:'new',title:'Confirm your travel',button:'Confirm your travel',
      note:'Please send us your route and dates. It’ll give us peace of mind',
      help:'Once you know your route and dates, please share them with us. We’d love to know how everyone’s getting to La Conca'
    };
  }
  const ways=[
    ['UK','Flying from the UK','M21 3c-1-1-3 0-4 1l-4.5 4.5L4 7 2 9l7 3-3.5 4-2.5-.5L2 17l3.5 1.5L7 22l1.5-1-.5-2.5L12 15l3 7 2-2-1.5-8.5L20 7c1-1 2-3 1-4Z'],
    ['ROAD','Driving','M3 11h18l-3-7H6z M3 11v8h18v-8M5 19v2m14-2v2M6 15h2m8 0h2'],
    ['TRAIN','By train','M5 16V6q0-4 7-4t7 4v10q0 2-2 2H7q-2 0-2-2ZM5 10h14M8 18l-3 4m11-4 3 4M8 14h.5m7 0h.5M12 3v7'],
    ['ITALY','Already in Italy','M19 10c0 4-7 12-7 12S5 14 5 10a7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
    ['ABROAD','Flying from elsewhere','M2 12h20M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 0c-6 5-6 15 0 20 6-5 6-15 0-20Z']
  ];
  // A hire car and their own are the car above, public transport is the train.
  const line=key=>ways.find(([k])=>k===key)[2];
  const art={
    ...Object.fromEntries(ways.map(([key,,d])=>[key,d])),
    days:'M4 6h16v15H4zM4 11h16M8 3v5m8-5v5',edit:'M4 20l1-4.5 11-11 3.5 3.5-11 11L4 20Zm9.5-13 3.5 3.5',
    hire:line('ROAD'),own:line('ROAD'),public:line('TRAIN'),taxi:'M9 4V2h6v2 '+line('ROAD'),
    lift:'M7 11v10H3V11h4Zm0 0 4-8q3 0 2.6 3.4L13 10h6q2.4 0 2 2.4l-1.4 6.6q-.5 2-2.6 2H7'
  };
  function symbol(d){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('gp-line');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);
    svg.append(path);
    return svg;
  }
  function departure({el,button}){
    return (tray,{plan,mode,go,choose,airports,ukName,routes})=>{
      const picked=plan.froms;
      if(mode==='ways'||(!picked.length && mode!=='airports')){
        tray.title='How are you getting there?';
        const options=el('div','tc-ways');
        for(const [key,name,line] of ways){
          const on=key==='UK'?picked.length>0:plan.from===key;
          const btn=button('tc-way'+(on?' tc-on':''),'',()=>key==='UK'?go('from','airports'):choose({kind:key}));
          btn.dataset.k='k-'+key;
          btn.setAttribute('aria-pressed',on);
          btn.append(symbol(line),el('span','',name));
          options.append(btn);
        }
        tray.opts.append(options);
        return;
      }
      tray.title='Flying from the UK';
      tray.back=()=>go('from','ways');
      const menu=el('select','tc-airports');
      menu.dataset.k='uk-origin';
      menu.setAttribute('aria-label','Choose a UK airport or region');
      const placeholder=new Option(picked.length?'Add another airport or region':'Choose an airport or region','');
      placeholder.disabled=true;
      placeholder.selected=true;
      menu.add(placeholder);
      const add=(label,list)=>{
        const group=el('optgroup');
        group.label=label;
        for(const [title,codes] of list){
          if(!codes.length)continue;
          const opt=new Option(title,codes.join(','));
          opt.disabled=codes.every(c=>picked.includes(c));
          group.append(opt);
        }
        menu.append(group);
      };
      const ordered=airports.slice().sort((a,b)=>ukName(a).localeCompare(ukName(b)));
      add('Airports',ordered.map(code=>[ukName(code)+' ('+code+')',[code]]));
      add('Compare a region',sj.travel.GROUPS.map(g=>[words.from.groups[g.key],g.codes.filter(c=>airports.includes(c))]));
      menu.addEventListener('change',()=>{
        if(menu.value)choose({froms:[...picked,...menu.value.split(',')]});
      });
      tray.opts.append(menu);
      if(!picked.length){
        tray.opts.append(el('p','tc-note','Choose one airport, or compare a few. You can also tap the map'));
        return;
      }
      const selected=el('div','tc-origin-chips');
      for(const code of picked){
        const remove=button('tc-chip tc-on',code+' ×',()=>choose({froms:picked.filter(c=>c!==code)}));
        remove.dataset.k='remove-'+code;
        remove.setAttribute('aria-label','Remove '+ukName(code));
        selected.append(remove);
      }
      tray.opts.append(selected);
      tray.cta={key:'compare',text:routes===1?'See 1 route':routes?'Compare '+routes+' routes':'Choose where you land',fn:()=>go('route')};
    };
  }
  function partyCopy(ctx,names,index,main,plan){
    const list=names.length>1?names.slice(0,-1).join(', ')+' and '+names[names.length-1]:names[0];
    if(!list)return {
      saved:'Nobody currently coming is on this ticket. Please check your reply',
      title:'Remove this ticket?',remove:'This separate journey will be removed from the plans we’ve received',
      confirm:'Remove separate journey'
    };
    const label=list.length<=24?list:names.length===1?names[0]:names[0]+' + '+(names.length-1);
    const who=list.length<=30?list:names.length===1?list:names.length+' guests';
    const otherPhone=!main && ctx.invite.travelReceived;
    const several=sj.store.travelCopy.read(ctx.invite.token).tickets.filter(Boolean).length>1;
    const effect=index?'Everyone else keeps their plan':otherPhone?'This replaces the route and dates from another phone':
      main?(several?'This updates the main journey':'This updates the plan we’ve already got'):'We’ll get your route and dates';
    const longer=['early','thu'].includes(plan.arrive) || plan.leave==='later';
    return {
      nights:longer && ctx.household?.stay?.choice==='villa'?
        'We have La Conca from Friday 28 to Monday 31 May, so any other nights are yours to arrange':'',
      label,review:'For '+who+'. '+effect+'. Nothing is booked',
      saved:'We’ve got this travel plan for '+list+(calendar.today(ctx.now())?'. '+window.sjVisit.delay:''),
      see:!index && main && ctx.now()<calendar.dates.today?'See you on '+(main.arrive==='sat'?'Saturday 29 May':'Friday 28 May'):'',
      title:'Use the main journey?',
      remove:index && main?'Remove this separate ticket and include '+list+' on the main journey? '+sj.ticketLine(main):'',
      confirm:'Use the main journey'
    };
  }
  function build(card){
    card.pickDeparture=departure(card);
    card.art=key=>symbol(art[key]);
    card.singleReview=true;
    card.ticketCopy=(...args)=>partyCopy(card.ctx,...args);
    card.onClose(()=>card.ctx.updateTravel?.());
    card.finish=()=>card.close();
    if(card.data==='planner'){
      const back=card.finish=()=>{
        sj.cards.open('travel',card.ctx,{
          root:card.host,from:card.host.querySelector('.fh-travel'),data:'arrival'
        });
        return true;
      };
      planner.build(card);
      card.closeLabel('Back to arrival details');
      card.beforeClose(back);
      return;
    }
    if(card.data!=='arrival')return planner.build(card);
    const {el,button,ctx,body,w,host}=card;
    const view=el('div','tc-arrival');
    const frame=body.closest('.fc-card');
    const resident=ctx.household?.stay?.choice==='villa';
    const from=host.querySelector('.fh-travel');
    const arrival=window.sjVisit.arrivalFor(w,resident), place=w.weekend.guide.place;
    const friday=arrival.when, monday=arrival.leave;
    const advice=arrival.travel;
    const details=[place+', Tuscany',w.minute.dates,arrival.in+': '+friday,arrival.out+': '+monday,advice,
      arrival.findingLead+':\n'+arrival.pins.map(pin=>pin.name+': ///'+pin.words).join('\n'),arrival.findingMore,arrival.access,window.sjVisit.delay];
    frame.classList.add('arrival-card');
    body.classList.add('tc-intro');
    card.heading(w.travel.title);
    view.tabIndex=0;
    view.setAttribute('role','region');
    view.setAttribute('aria-label','Arrival and departure');
    const header=el('header','arrival-header');
    const photo=el('img','arrival-photo');
    photo.alt='';
    sj.postcard(photo,'valley','(min-width: 730px) 730px, 100vw');
    header.append(photo,el('p','tc-destination',place),el('p','tc-dates',w.minute.dates));
    const content=el('div','arrival-body');
    const list=el('dl','arrival-dates');
    for(const [title,text] of [[arrival.in,friday],[arrival.out,monday]]){
      const group=el('div');
      group.append(el('dt','',title.replace(/(\d) /,'$1\u00a0')),el('dd','',text));
      list.append(group);
    }
    const showPass=()=>{
      if(!calendar.action('pass',ctx.now(),resident))return;
      card.close({quiet:true});
      ctx.openPlan('pass',from);
    };
    const pass=button('arrival-pass','Open travel pass',showPass);
    const prompt=el('p','arrival-save');
    const share=el('div','arrival-share');
    let timer;
    function schedule(){
      clearTimeout(timer);
      const time=ctx.now(),left=calendar.dates.pass-time,untilArrival=calendar.dates.today-time;
      pass.hidden=left>0 || typeof ctx.openPlan!=='function';
      const wasPlanning=share.contains(document.activeElement);
      share.hidden=untilArrival<=0;
      if(wasPlanning && share.hidden)(pass.hidden?view:pass).focus();
      prompt.hidden=time>=calendar.end;
      prompt.textContent=left>0?'From 21 May you can save a travel pass to use offline':
        untilArrival>0?'Save a copy of your pass on your phone before you set off':window.sjVisit.delay;
      const next=left>0?left:untilArrival>0?untilArrival:calendar.end-time;
      if(next>0)timer=setTimeout(schedule,Math.min(next+80,2000000000));
    }
    schedule();
    document.addEventListener('visibilitychange',schedule);
    card.onClose(()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);});
    const buttons=el('div','arrival-actions');
    const journey=progress(ctx);
    share.dataset.state=journey.state;
    const plan=button('tc-cta tc-plan',journey.button,()=>{
      sj.cards.open('travel',ctx,{root:host,from,data:'planner'});
    });
    const copy=button('arrival-copy','Copy arrival details',async()=>{
      const text=details.join('\n\n');
      try{
        await navigator.clipboard.writeText(text);
        if(!card.live())return;
        manual.hidden=true;
        report.textContent='Arrival details copied';
      }catch{
        if(!card.live())return;
        manual.hidden=false;
        manual.value=text;
        manual.focus();
        manual.select();
        report.textContent='Select and copy the details below';
      }
    });
    const report=el('p','arrival-status');
    report.setAttribute('role','status');
    const manual=el('textarea','arrival-manual');
    manual.readOnly=true;
    manual.hidden=true;
    manual.setAttribute('aria-label','Your arrival details');
    if(journey.sent)share.append(el('h3','',journey.title));
    share.append(el('p','arrival-why',journey.help));
    if(journey.state!=='separate')share.append(plan);
    if(journey.state==='changing'){
      const keep=button('arrival-keep','Keep the plan I sent',()=>{
        const explain=el('p','arrival-why','Discard the changes on this phone? The plan you sent us will stay as it is');
        const discard=button('arrival-copy','Discard unsent changes',()=>{
          const store=sj.store.travelCopy;
          const {draft,tickets}=store.read(ctx.invite.token);
          if(draft && !tickets[0])store.write(ctx.invite.token,{draft:null,tickets});
          if(store.read(ctx.invite.token).draft){
            explain.textContent='Couldn’t clear this draft. The plan you sent us is safe';
            return;
          }
          sj.cards.open('travel',ctx,{root:host,from,data:'arrival'});
        });
        const cancel=button('arrival-keep','Go back',()=>{
          share.replaceChildren(why,plan,keep);
          keep.focus();
        });
        share.replaceChildren(explain,discard,cancel);
        cancel.focus();
      });
      const why=share.querySelector('.arrival-why');
      share.append(keep);
    }
    buttons.append(copy);
    const pins=el('div','arrival-pins');
    for(const pin of arrival.pins){
      const go=el('a','arrival-pin');
      go.href='https://what3words.com/'+pin.words;
      go.target='_blank';
      go.rel='noopener noreferrer';
      go.append(el('span','arrival-pin-name',pin.name),el('span','arrival-pin-words','///'+pin.words));
      pins.append(go);
    }
    content.append(share,list,pass,prompt,buttons,report,manual,el('p','tc-disclaimer',arrival.note),
      el('h3','',arrival.finding),el('p','',arrival.findingLead),pins,el('p','',arrival.findingMore),
      el('h3','',arrival.heading),el('p','',advice),el('p','',arrival.access));
    if(!resident)content.append(el('p','','Please plan how you’ll get back to your accommodation each evening'));
    view.append(header,content);
    body.append(view);
  }
  sj.travelCard={...planner,build,progress};
})();
