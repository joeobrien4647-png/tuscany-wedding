const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, '404.html'), 'utf8');

// GitHub Pages serves 404.html at whatever address was asked for (/rsvp/, /invite/abc),
// so a relative path resolves under the missing folder and fails again.
const refs = [...html.matchAll(/\s(?:href|src)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
const isExternal = ref => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(ref) || /^(?:mailto|tel|data):/i.test(ref) || ref.startsWith('#');

test('404.html has local paths to check', () => {
  assert.ok(refs.filter(ref => !isExternal(ref)).length >= 4);
});

test('every local href and src in 404.html is root-relative', () => {
  for (const ref of refs.filter(ref => !isExternal(ref))) {
    assert.ok(ref.startsWith('/') && !ref.startsWith('//'), `${ref} should start with /`);
  }
});

test('every root-relative path in 404.html points at a file in the site', () => {
  for (const ref of refs.filter(ref => !isExternal(ref))) {
    const file = path.join(root, ref.split(/[?#]/)[0]);
    assert.ok(fs.existsSync(file), `${ref} exists`);
  }
});
