// node test/test.js — small test runner, no dependencies
const assert = require('assert');
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------------- optik: finding and reading the sheet ----------------
const { Optik } = require('../www/optik.js');
const { sentetik, randomAns, noiseImage } = require('./sentetik.js');

const same = (a, b) => { let ok = 0; for (let c = 0; c < 6; c++) for (let q = 0; q < 20; q++) if (a[c][q] === b[c][q]) ok++; return ok };
function readCase(opts) {
  const ans = randomAns(opts.seed || 11), g = sentetik({ ...opts, ans });
  const t0 = Date.now(), r = Optik.read(g), ms = Date.now() - t0;
  return { ans, r, ms };
}
for (const [name, opts] of [
  ['clean', {}],
  ['angle 7°', { angle: 7 }],
  ['sideways 90°', { angle: 90, seed: 12 }],
  ['upside down 180°', { angle: 180, seed: 13 }],
  ['perspective', { persp: 0.08, seed: 14 }],
  ['uneven light', { shade: 0.6, seed: 15 }],
  ['noise', { noise: 15, seed: 16 }],
  ['clutter around sheet', { clutter: true, angle: -4, seed: 17 }],
  ['small photo', { scale: 0.33, angle: 3, seed: 18 }],
]) test('reads ' + name + ': 120/120, number, booklet, < 400 ms', () => {
  const { ans, r, ms } = readCase(opts);
  assert.ok(r.ok, 'not ok: ' + r.why);
  assert.strictEqual(same(r.ans, ans), 120);
  assert.strictEqual(r.no, '00042');
  assert.strictEqual(r.kitapcik, 'A');
  assert.ok(ms < 400, ms + ' ms');
});

test('double mark gives * and a warning', () => {
  const ans = randomAns(21, 0); const r = Optik.read(sentetik({ ans, double: [[4, 6]] }));
  assert.strictEqual(r.ans[4][6], '*');
  assert.ok(r.warn.some(w => /Matematik 7/.test(w) && /çift/.test(w)), r.warn.join('|'));
  assert.strictEqual(same(r.ans, ans), 119);
});
test('light pencil mark (grey) counts as the answer', () => {
  const ans = randomAns(22, 0); const r = Optik.read(sentetik({ ans, faint: [[5, 2, 165], [1, 0, 170]] }));
  assert.strictEqual(r.ans[5][2], ans[5][2]);
  assert.strictEqual(r.ans[1][0], ans[1][0]);
  assert.strictEqual(same(r.ans, ans), 120);
});
test('barely visible mark is left blank with a "soluk" warning', () => {
  const ans = randomAns(23, 0); const r = Optik.read(sentetik({ ans, faint: [[5, 2, 185]] }));
  assert.strictEqual(r.ans[5][2], '');
  assert.ok(r.warn.some(w => /Fen 3/.test(w) && /soluk/.test(w)), r.warn.join('|'));
});
test('light marks next to dark marks on the same sheet all count', () => {
  const ans = randomAns(24, 0), faint = []; for (let q = 0; q < 10; q++) faint.push([2, q, 170]);
  const r = Optik.read(sentetik({ ans, faint }));
  assert.strictEqual(same(r.ans, ans), 120);
});
test('tiny photo is never misread: either not ok or fully correct', () => {
  for (const [scale, angle] of [[0.2, 3], [0.15, -5], [0.12, 0]]) {
    const ans = randomAns(41), r = Optik.read(sentetik({ ans, scale, angle, seed: 41 }));
    if (r.ok) assert.strictEqual(same(r.ans, ans), 120, `scale ${scale} read ok but wrong`);
  }
});
test('match needs at least 7 position squares (4 corners alone are not enough)', () => {
  const g = sentetik({ seed: 42 }), F = Optik.FORM;
  // paint over every non-corner square with paper colour
  F.squares.forEach((sq, k) => { if (F.corners.includes(k)) return;
    const [x, y] = Optik.project(g.H, ...sq), r = 14;
    for (let yy = Math.round(y - r); yy <= y + r; yy++) for (let xx = Math.round(x - r); xx <= x + r; xx++) g.d[yy * g.w + xx] = 245 });
  assert.strictEqual(Optik.read(g).ok, false);
});
test('blank sheet reads as all blank and ok', () => {
  const r = Optik.read(sentetik({ blank: true }));
  assert.ok(r.ok, r.why);
  assert.strictEqual(r.ans.flat().filter(x => x).length, 0);
});
test('sheet cut off at the side is not ok', () => {
  const r = Optik.read(sentetik({ cropped: true }));
  assert.strictEqual(r.ok, false);
});
test('noise image is not ok', () => {
  const r = Optik.read(noiseImage());
  assert.strictEqual(r.ok, false);
});
test('readWithCorners reads with the four answer squares given by hand', () => {
  const ans = randomAns(31), g = sentetik({ ans, angle: 5, seed: 31 });
  const pts = Optik.FORM.corners.map(i => { const [x, y] = Optik.FORM.squares[i], H = g.H, w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w + 4, (H[3] * x + H[4] * y + H[5]) / w - 3] });
  const r = Optik.readWithCorners(g, pts);
  assert.ok(r.ok, r.why);
  assert.strictEqual(same(r.ans, ans), 120);
});

// ---------------- run ----------------
(async () => {
  let fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('✓', name) } catch (e) { fail++; console.log('✗', name, '—', e.message.split('\n')[0]) }
  }
  console.log(`${tests.length - fail}/${tests.length} passed`);
  process.exit(fail ? 1 : 0);
})();
