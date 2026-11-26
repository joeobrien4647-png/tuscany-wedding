// F3: a card taller than a small or zoomed phone scrolls inside itself (so Stay's button can always be reached),
// a downward swipe never reloads the page, and links in the layer show the gold focus ring the buttons use.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'first.css'), 'utf8');

// Every declaration block whose selector list contains the given selector exactly.
function blocks(selector) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const sels = m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map(s => s.trim().replace(/\s+/g, ' '));
    if (sels.includes(selector)) out.push(m[2]);
  }
  return out.join(';');
}

test('a card scrolls inside itself when it is taller than the screen, and never hands the pan on', () => {
  const card = blocks('#first .fc-card');
  assert.match(card, /overflow-y:\s*auto/);
  assert.doesNotMatch(card, /(^|[;\s])overflow:\s*hidden/);
  assert.match(card, /overflow-x:\s*hidden/);
  assert.match(card, /overscroll-behavior:\s*contain/);
});

test('a tall card starts at its top, so the overflow is never pushed above where scrolling can reach', () => {
  assert.match(blocks('#first .fc-card > .fc-inner'), /margin-top:\s*auto/);
  // the envelope stays centred when it fits
  assert.match(blocks('#first .fc-card.fc-envelope > .fc-inner'), /margin-bottom:\s*auto/);
});

test('the page never pulls to refresh while the layer is on', () => {
  assert.match(blocks('html.first-on'), /overscroll-behavior:\s*none/);
  assert.match(blocks('html.first-on body'), /overscroll-behavior:\s*none/);
});

test('links in the layer take the gold focus ring', () => {
  assert.match(blocks('#first a:focus-visible'), /outline:\s*2px solid var\(--gold(-hi)?\)/);
});
