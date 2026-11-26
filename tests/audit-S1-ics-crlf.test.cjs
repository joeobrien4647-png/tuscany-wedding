const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const FILES = ['tuscany-2027-dates.ics', 'tuscany-2027.ics'];
const DESCRIPTION = 'DESCRIPTION:Friday 28 to Monday 31 May. The wedding is Saturday 29 May. Details at https://sophieandjoe2027.com';

// The bytes GitHub Pages serves are the committed blob, not the Windows checkout (core.autocrlf rewrites that).
const blob = name => {
  try {
    return execFileSync('git', ['show', `:${name}`], { cwd: root, maxBuffer: 1 << 20 });
  } catch {
    return fs.readFileSync(path.join(root, name));
  }
};

test('.gitattributes keeps calendar files byte for byte', () => {
  const attrs = fs.readFileSync(path.join(root, '.gitattributes'), 'utf8');
  assert.match(attrs, /^\*\.ics -text$/m);
});

for (const name of FILES) {
  test(`${name}: every line ends in CRLF and no line is over 75 octets (RFC 5545)`, () => {
    const bytes = blob(name);
    const text = bytes.toString('latin1');
    assert.ok(text.endsWith('\r\n'), 'file ends with CRLF');
    const lines = text.slice(0, -2).split('\r\n');
    lines.forEach((line, i) => {
      assert.ok(!line.includes('\n') && !line.includes('\r'), `line ${i + 1} has a bare line break`);
      assert.ok(Buffer.byteLength(line, 'latin1') <= 75, `line ${i + 1} is ${line.length} octets`);
    });
  });

  test(`${name}: unfolded, the weekend description is unchanged`, () => {
    const unfolded = blob(name).toString('utf8').replace(/\r\n[ \t]/g, '');
    assert.ok(unfolded.split('\r\n').includes(DESCRIPTION));
  });
}
