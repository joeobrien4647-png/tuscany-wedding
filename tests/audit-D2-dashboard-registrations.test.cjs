const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dashboard = fs.readFileSync(path.join(__dirname, '../dashboard.html'), 'utf8');
const script = dashboard.match(/<script type="text\/babel">([\s\S]*?)<\/script>/)[1];
const siteTab = script.slice(script.indexOf('function SiteTab('), script.indexOf('/* ========== TOTAL COST'));
const chaseList = script.slice(script.indexOf('function ChaseList('), script.indexOf('function SiteTab('));

function csvOf(rows) {
  // downloadCSV with any one-line helpers declared just above it
  const fn = script.match(/(?:const \w+ = [^\n]*\n\s*)*function downloadCSV\(filename, rows\) \{[\s\S]*?\n    \}/);
  assert.ok(fn, 'dashboard has downloadCSV(filename, rows)');
  const out = {};
  const sandbox = {
    Blob: class { constructor(parts) { out.csv = parts.join(''); } },
    URL: { createObjectURL: () => 'blob:x' },
    document: { createElement: () => ({ click() { out.clicked = true; } }) },
  };
  vm.createContext(sandbox);
  vm.runInContext(fn[0] + '\nthis.downloadCSV = downloadCSV;', sandbox);
  sandbox.downloadCSV('x.csv', rows);
  assert.equal(out.clicked, true);
  return out.csv;
}

test('D2: CSV export neutralises cells Excel would run as formulas', () => {
  const csv = csvOf([['=HYPERLINK("http://x/?"&D2,"Open")', '+1', '-2', '@SUM(A1)', '\tx', '\rx']]);
  assert.equal(csv, [
    '"\'=HYPERLINK(""http://x/?""&D2,""Open"")"', '"\'+1"', '"\'-2"', '"\'@SUM(A1)"', '"\'\tx"', '"\'\rx"',
  ].join(','));
});

test('D2: CSV export leaves ordinary text, numbers and empties as they were', () => {
  const csv = csvOf([['Ann Smith', 'a@b.com', 150, -3, 0, null, undefined, '', 'Fri 28 → Sun 30', 'Mr "Ed"']]);
  assert.equal(csv, '"Ann Smith","a@b.com","150","-3","0","","","","Fri 28 → Sun 30","Mr ""Ed"""');
});

test('D2: a non-string value that reads as a formula is neutralised too', () => {
  assert.equal(csvOf([[['=cmd'], { toString: () => '+x' }]]), '"\'=cmd","\'+x"');
});

test('D2: an error boundary class exists and renders nothing when it fails', () => {
  const cls = script.match(/class (\w+) extends React\.Component \{[\s\S]*?\n    \}/);
  assert.ok(cls, 'dashboard declares an error boundary class');
  assert.match(cls[0], /static getDerivedStateFromError\(/);
  assert.match(cls[0], /render\(\) \{ return this\.state\.\w+ \? null : this\.props\.children; \}/);
});

test('D2: the boundary wraps the registrations block only, not the Invitations panel', () => {
  const name = (script.match(/class (\w+) extends React\.Component/) || [])[1];
  assert.ok(name, 'boundary class found');
  const open = siteTab.indexOf('<' + name + '>'), close = siteTab.indexOf('</' + name + '>');
  assert.ok(open > 0 && close > open, 'SiteTab renders <' + name + '>...</' + name + '>');
  const inside = siteTab.slice(open, close);
  for (const part of ['downloadCSV("site-registrations.csv"', '<ChaseList ', '{regs.map(r => {', 'Send password reset']) {
    assert.ok(inside.includes(part), part + ' is inside the boundary');
  }
  assert.ok(siteTab.indexOf('<InvitationsPanel ') < open, 'Invitations panel stays outside the boundary');
  assert.ok(siteTab.indexOf('Full site is') < open, 'reveal switch stays outside the boundary');
});

test('D2: registration fields reach JSX as strings', () => {
  const row = siteTab.slice(siteTab.indexOf('{regs.map(r => {'));
  for (const raw of ['>{r.name}', '>{r.email}', '>{r.address}</div>', '{r.phone || "—"}']) {
    assert.ok(!row.includes(raw), raw + ' is rendered without String()');
  }
  assert.match(row, /\{String\(r\.name\)\}/);
  assert.match(row, /\{String\(r\.email\)\}/);
  assert.match(row, /\{String\(r\.address\)\}/);
  assert.match(row, /\{String\(r\.phone \|\| "—"\)\}/);
  assert.match(row, /\[String\(r\.intent \|\| "—"\), P\.txtL, P\.stoneP\]/);
  assert.match(row, /\{"\+ " \+ p\.name\}/, 'partner name is already a trimmed string from regPartner');
  assert.match(chaseList, /\{String\(x\.name\)\}/, 'ChaseList names reach JSX as strings');
});
