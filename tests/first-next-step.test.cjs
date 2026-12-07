const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../js/first/core.js');
const { words } = require('../js/first/words.js');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

const home = () => require('../js/first/home.js');
const DEC = Date.UTC(2026, 11, 12, 12);
const PEOPLE = ['Alex Stone', 'Sam Stone'];
const YES = { reply: { answer: 'yes', coming: [true, true], at: 1 } };
const NO = { reply: { answer: 'no', coming: [false, false], at: 1 } };
const STAYED = { ...YES, stay: { choice: 'villa', at: 2 } };
const FED = { ...STAYED, food: { people: PEOPLE.map((name, i) => ({ i, name, picks: ['none'] })), at: 3 } };
const SUNG = { ...FED, songs: { list: [{ id: 1 }] } };
const step = (household, now) => home().nextStep(household, PEOPLE, now === undefined ? DEC : now, words);

test('nextStep: reply, then where to stay, then food needs, then a song, then nothing', () => {
  assert.deepEqual(step(null), { key: 'reply', card: 'reply', label: words.home.step.reply });
  assert.deepEqual(step(YES), { key: 'stay', card: 'stay', label: words.home.step.stay });
  assert.deepEqual(step(STAYED), { key: 'food', card: 'reply', label: words.home.step.food }, 'food needs live in the Reply card');
  assert.deepEqual(step(FED), { key: 'songs', card: 'songs', label: words.home.step.songs });
  assert.equal(step(SUNG), null);
});

test('nextStep: nothing for a household that cannot come, or once replies have closed with no reply', () => {
  assert.equal(step(NO), null);
  assert.equal(step(null, core.REPLIES_CLOSE_MS), null);
  assert.equal(step(null, core.REPLIES_CLOSE_MS - 1).key, 'reply');
});

test('nextStep: food needs are asked for only while replies are open, and a song only while requests are', () => {
  assert.equal(step(STAYED, core.REPLIES_CLOSE_MS).key, 'songs', 'food is past its cut-off, so the song is next');
  assert.equal(step(FED, core.SONGS_CLOSE_MS), null);
});

test('nextStep never names a dock button that is not glowing', () => {
  for (const household of [null, YES, NO, STAYED, FED, SUNG, { ...YES, stay: { choice: 'own', at: 2 } }]) {
    for (const now of [DEC, core.REPLIES_CLOSE_MS, core.SONGS_CLOSE_MS]) {
      const s = step(household, now);
      if (!s || s.key === 'food') continue;
      assert.equal(core.dockStates(household, false, now)[s.key], 'glow', s.key + ' is the step but its button does not glow');
    }
  }
});

test('the step line has a kicker and one line for each step, all short', () => {
  const s = words.home.step;
  assert.deepEqual(Object.keys(s).sort(), ['food', 'kicker', 'reply', 'songs', 'stay']);
  for (const key of Object.keys(s)) assert.ok(s[key].length > 0 && s[key].length <= 26, key + ' fits one line on a small phone');
});

test('the home screen builds the step into the dock, paints it with the dock and hides it when nothing is left', () => {
  const js = read('js/first/home.js');
  assert.match(js, /const step = button\('fh-step', null, \(\) => \{ if \(r\.step\) openCard\(r\.step\.card, dockButtons\[DOCK_KEYS\.indexOf\(r\.step\.card\)\]\); \}\);/,
    'a tap opens the step\'s card, and focus goes back to that dock button');
  assert.match(js, /dock\.appendChild\(step\);/);
  const paintDock = js.match(/function paintDock\(\) \{([\s\S]*?)\n {4}\}/);
  assert.match(paintDock[1], /paintStep\(\);/, 'the step is painted whenever the dock is');
  const paintStep = js.match(/function paintStep\(\) \{([\s\S]*?)\n {4}\}/);
  assert.match(paintStep[1], /r\.step = nextStep\(ctx\.household, people, ctx\.now\(\), w\);/);
  assert.match(paintStep[1], /step\.hidden = !r\.step;/);
  assert.match(paintStep[1], /inner\.className = r\.step \? 'fh-inner fh-has-step' : 'fh-inner';/);
  const short = read('css/first.css').match(/@media \(max-height: 700px\) \{\s*#first \.fh-has-step \.fh-wax \{[^}]*\}\s*#first \.fh-has-step \.fh-env-t \{[^}]*\}/);
  assert.ok(short, 'on a short phone the seal and the envelope name shrink while a step shows');
  assert.match(paintStep[1], /stepText\.textContent = /, 'words go in through textContent');
});

test('the step spans the dock, is a full-size touch target and leaves the dock buttons their five columns', () => {
  const css = read('css/first.css');
  const rule = css.match(/#first \.fh-step \{([^}]*)\}/);
  assert.ok(rule, 'the step has a rule inside #first');
  assert.match(rule[1], /grid-column: 1 \/ -1;/);
  assert.match(rule[1], /min-height: 44px;/);
  assert.match(css, /#first \.fh-dock \{[^}]*grid-template-columns: repeat\(5,/);
});

test('shareParts: the same words as shareLine, with the amount and the day marked', () => {
  for (const count of [1, 2]) {
    for (const template of [words.stay.share, words.stay.due]) {
      const parts = core.shareParts(template, count);
      assert.equal(parts.map(p => p.text).join(''), core.shareLine(template, count));
      assert.equal(parts.filter(p => p.fig).length, 1);
    }
  }
  const share = core.shareParts(words.stay.share, 2).find(p => p.fig).text;
  assert.equal(share, '£' + core.SHARE_GBP + ' per person');
  assert.equal(core.shareParts(words.stay.due, 1).find(p => p.fig).text, core.longDate(core.SHARE_DUE_MS));
  assert.deepEqual(core.shareParts('Nothing to pay us', 2), [{ text: 'Nothing to pay us', fig: false }]);
  assert.deepEqual(core.shareParts(null, 2), []);
});

test('the Stay card draws the villa\'s share and due lines from shareParts, the figures in strong', () => {
  const js = read('js/first/cards.js');
  assert.match(js, /core\.shareParts\(template, count\)\.forEach\(p => e\.appendChild\(p\.fig \? card\.el\('strong', 'fc-fig', p\.text\) : document\.createTextNode\(p\.text\)\)\);/,
    'only the figures are elements: the words around them stay plain text, so the line wraps as one');
  assert.match(js, /if \(o\.share\) get\.appendChild\(figured\('p', 'fc-share', w\.stay\.share\)\);/);
  assert.match(js, /if \(o\.share\) li\.appendChild\(figured\('span', null, w\.stay\[o\.key\]\.need\[n\]\)\);/);
  assert.match(read('css/first.css'), /#first \.fc-fig \{ font-weight: 600; color: var\(--gold-hi\); white-space: nowrap; \}/);
});
