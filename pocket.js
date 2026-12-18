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
