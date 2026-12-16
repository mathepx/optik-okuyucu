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
test('barely visible mark is left blank and does not hold the sheet with a warning', () => {
  const ans = randomAns(23, 0); const r = Optik.read(sentetik({ ans, faint: [[5, 2, 185]] }));
  assert.strictEqual(r.ans[5][2], '');
  assert.deepStrictEqual(r.warn, []);
});
test('erased answer next to a dark answer: the dark one counts, no warning (real photos: erasures ≤0.49 of typical mark)', () => {
  const ans = randomAns(25, 0); const r = Optik.read(sentetik({ ans, erased: [[4, 2, 140], [0, 19, 135]] }));
  assert.strictEqual(r.ans[4][2], ans[4][2]);
  assert.strictEqual(r.ans[0][19], ans[0][19]);
  assert.deepStrictEqual(r.warn, []);
  assert.strictEqual(same(r.ans, ans), 120);
});
test('light marks next to dark marks on the same sheet all count', () => {
  const ans = randomAns(24, 0), faint = []; for (let q = 0; q < 10; q++) faint.push([2, q, 170]);
  const r = Optik.read(sentetik({ ans, faint }));
  assert.strictEqual(same(r.ans, ans), 120);
});
test('bubbled name is read with Turkish letters (form has a 10+10 column AD/SOYAD grid)', () => {
  const r = Optik.read(sentetik({ ad: 'ADA NUR', soyad: 'ŞİMŞEK', angle: 4, seed: 31 }));
  assert.strictEqual(r.name, 'ADA NUR ŞİMŞEK');
  const r2 = Optik.read(sentetik({ ad: 'ÇAĞRI', soyad: 'GÜLÖZ', angle: 180, seed: 32 }));
  assert.strictEqual(r2.name, 'ÇAĞRI GÜLÖZ');
});
test('light name letters count (real photos: 0.05–0.09 with a clean column)', () => {
  const r = Optik.read(sentetik({ ad: 'EVRİM', soyad: 'YILDIRIM', nameGrey: { 1: [100, 0.45], 17: [100, 0.47] }, seed: 34 }));
  assert.strictEqual(r.name, 'EVRİM YILDIRIM');
});
test('no bubbled name gives an empty name', () => {
  assert.strictEqual(Optik.read(sentetik({ seed: 33 })).name, '');
});
test('rough manual corners (half a square off, as a finger places them) snap to the squares and read exactly', () => {
  const ans = randomAns(41), g = sentetik({ ans, no: '00038', angle: 6, seed: 41 }), r = Optik.read(g), F = Optik.FORM;
  const pts = F.corners.map(k => Optik.project(r.H, ...F.squares[k]));
  const off = [[9, -7], [-8, 9], [10, 8], [-9, -9]]; // kare ~20 px
  const r2 = Optik.readWithCorners(g, pts.map((p, i) => [p[0] + off[i][0], p[1] + off[i][1]]));
  assert.ok(r2.ok, r2.why);
  assert.strictEqual(r2.no, '00038');
  assert.strictEqual(same(r2.ans, ans), 120);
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

// ---------------- sinav: exams and scoring ----------------
const { Sinav } = require('../www/sinav.js');
const mem = (init = {}) => { const m = { ...init }; return { getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v) }, removeItem: k => { delete m[k] }, _m: m } };
const fullKey = () => [20, 10, 10, 10, 20, 20].map(n => Array.from({ length: 20 }, (_, q) => q < n ? 'ABCD'[q % 4] : ''));
const blankAns = () => Array.from({ length: 6 }, () => Array(20).fill(''));

test('migrates old k/r into one exam "Sınav 1"', () => {
  const key = fullKey(), rows = [{ n: 'Öğrenci 1', a: blankAns() }];
  const st = mem({ k: JSON.stringify(key), r: JSON.stringify(rows), other: 'x' });
  const db = Sinav.load(st);
  assert.strictEqual(db.exams.length, 1);
  assert.strictEqual(db.exams[0].name, 'Sınav 1');
  assert.deepStrictEqual(db.exams[0].key, key);
  assert.strictEqual(db.exams[0].rows[0].name, 'Öğrenci 1');
  assert.strictEqual(db.cur, db.exams[0].id);
  assert.strictEqual(st._m.other, 'x');
});
test('empty storage gives one empty exam', () => {
  const db = Sinav.load(mem());
  assert.strictEqual(db.exams.length, 1);
  assert.strictEqual(db.exams[0].rows.length, 0);
});
test('save round-trips and returns false on quota error', () => {
  const st = mem(), db = Sinav.load(st);
  db.exams[0].name = 'Deneme 2';
  assert.strictEqual(Sinav.save(st, db), true);
  assert.strictEqual(Sinav.load(st).exams[0].name, 'Deneme 2');
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') } };
  assert.strictEqual(Sinav.save(full, db), false);
});
test('score: net = D − Y/3 with the rule on, D without', () => {
  const key = fullKey(), a = blankAns();
  for (let q = 0; q < 6; q++) a[4][q] = key[4][q];      // 6 correct Matematik
  for (let q = 6; q < 9; q++) a[4][q] = 'D' === key[4][q] ? 'A' : 'D'; // 3 wrong
  const s1 = Sinav.score(key, a, true).out[4], s0 = Sinav.score(key, a, false).out[4];
  assert.deepStrictEqual([s1.d, s1.y, s1.b, s1.k, s1.net], [6, 3, 11, 20, 5]);
  assert.strictEqual(s0.net, 6);
});
test('lgs: 100 is the all-wrong floor (nets go negative with 3 wrong = 1 right), so a blank sheet is ~200', () => {
  const key = fullKey(), wrong = key.map(c => c.map(x => x ? 'ABCD'[('ABCD'.indexOf(x) + 1) % 4] : ''));
  assert.strictEqual(Sinav.lgs(key, key, true), 500);
  assert.strictEqual(Sinav.lgs(key, wrong, true), 100);
  const blank = Sinav.lgs(key, blankAns(), true);
  assert.ok(blank > 190 && blank < 210, String(blank));
});
test('lgs: without negative marking nets cannot go below 0, so blank = 100', () => {
  const key = fullKey();
  assert.strictEqual(Sinav.lgs(key, blankAns(), false), 100);
  assert.strictEqual(Sinav.lgs(key, key, false), 500);
});
test('lgs: one more Matematik net adds more than one more Din net', () => {
  const key = fullKey(), base = blankAns(), m = blankAns(), d = blankAns();
  m[4][0] = key[4][0]; d[2][0] = key[2][0];
  const b = Sinav.lgs(key, base, true), lm = Sinav.lgs(key, m, true), ld = Sinav.lgs(key, d, true);
  assert.ok(lm > ld && ld > b, [b, ld, lm].join(' '));
});
test('lgs: a student at the national mean nets scores clearly above a blank sheet (200) and far below 500', () => {
  const key = fullKey(), nat = Sinav.national(key);
  const v = Sinav.lgsFromNets(key, nat.map(x => x.mean));
  assert.ok(v > 250 && v < 320, String(v));
});
test('lgs: a larger Türkçe SD (user setting) lowers a Türkçe-only score; the mean does not change it', () => {
  const key = fullKey(), a = blankAns(); for (let q = 0; q < 10; q++) a[0][q] = key[0][q];
  const def = Sinav.lgs(key, a, true), sd = Sinav.national(key).map(x => ({ ...x })), mean = Sinav.national(key).map(x => ({ ...x }));
  sd[0].sd *= 1.5; mean[0].mean += 3;
  assert.ok(Sinav.lgs(key, a, true, sd) < def);
  assert.strictEqual(Sinav.lgs(key, a, true, mean), def);
});

test('parseClassList reads e-Okul rows: student number → name in title case', () => {
  const txt = ['T.C.', 'S.No Öğrenci No Adı Soyadı Cinsiyeti', '1 6 AYŞE NUR YILDIZ Kız', '2 12 MEHMET ÇELİK Erkek', '3 105 İPEK ŞAHİN Kız', 'Kız Öğrenci Sayısı : 2'].join('\n');
  assert.deepStrictEqual(Sinav.parseClassList(txt), [{ no: '6', name: 'Ayşe Nur Yıldız' }, { no: '12', name: 'Mehmet Çelik' }, { no: '105', name: 'İpek Şahin' }]);
});
test('nameFor finds a name by sheet number with leading zeros', () => {
  const list = [{ no: '6', name: 'Ayşe Nur Yıldız' }, { no: '105', name: 'İpek Şahin' }];
  assert.strictEqual(Sinav.nameFor(list, '00006'), 'Ayşe Nur Yıldız');
  assert.strictEqual(Sinav.nameFor(list, '00105'), 'İpek Şahin');
  assert.strictEqual(Sinav.nameFor(list, '00007'), '');
  assert.strictEqual(Sinav.nameFor(list, ''), '');
});
test('nameKey matches names ignoring case and spaces; uniqueName adds (2)', () => {
  assert.strictEqual(Sinav.nameKey(' Ali  YILMAZ '), Sinav.nameKey('ali yılmaz'));
  const rows = [{ name: 'Ali Yılmaz' }, { name: 'Ali Yılmaz (2)' }];
  assert.strictEqual(Sinav.uniqueName(rows, 'ali yılmaz'), 'ali yılmaz (3)');
  assert.strictEqual(Sinav.uniqueName(rows, 'Veli'), 'Veli');
});

test('title turns a bubbled upper-case name into Turkish title case', () => {
  assert.strictEqual(Sinav.title('İPEK ÖZTÜRK'), 'İpek Öztürk');
  assert.strictEqual(Sinav.title('IŞIL ÇAĞRI'), 'Işıl Çağrı');
});
// ---------------- rapor ----------------
const { Rapor } = require('../www/rapor.js');
// key: Türkçe 1-4 = A,B,C,D; Matematik 1-2 = A,B; others empty
function fixtureExam() {
  const key = blankAns(); key[0] = ['A', 'B', 'C', 'D', ...Array(16).fill('')]; key[4] = ['A', 'B', ...Array(18).fill('')];
  const row = (tr, mat) => { const a = blankAns(); a[0] = [...tr, ...Array(16).fill('')]; a[4] = [...mat, ...Array(18).fill('')]; return a };
  return { id: 'x', name: 'Deneme', date: '2026-12-16', key, rows: [
    { name: 'Ali', a: row(['A', 'B', 'C', 'D'], ['A', 'B']) },  // T 4/0 → 4, M 2 → 2
    { name: 'Ece', a: row(['A', 'C', 'C', ''], ['B', 'B']) },   // T 2D 1Y → 1.667, M 1D 1Y → 0.667
    { name: 'Can', a: row(['B', 'C', 'C', ''], ['', ''])  },    // T 1D 2Y → 0.333, M 0
  ] };
}
test('stats: class averages per subject and totals are exact', () => {
  const st = Rapor.stats(fixtureExam(), true);
  assert.strictEqual(st.n, 3);
  assert.ok(Math.abs(st.avg[0] - (4 + 5 / 3 + 1 / 3) / 3) < 1e-9);
  assert.ok(Math.abs(st.avg[4] - (2 + 2 / 3 + 0) / 3) < 1e-9);
  assert.strictEqual(st.avg[1], null);              // no key in Sosyal
  assert.ok(Math.abs(st.total.max - 6) < 1e-9);
  assert.ok(Math.abs(st.total.min - 1 / 3) < 1e-9);
  assert.ok(st.lgs.max === 500 && st.lgs.min > 100);
});
test('items: % correct and most chosen wrong option per question', () => {
  const it = Rapor.items(fixtureExam());
  const t2 = it[0][1];                                 // Türkçe 2, key B: Ali B, Ece C, Can C
  assert.strictEqual(t2.key, 'B');
  assert.ok(Math.abs(t2.pct - 100 / 3) < 1e-9);
  assert.deepStrictEqual([t2.wrong, t2.wrongN], ['C', 2]);
  const t4 = it[0][3];                                 // Türkçe 4: Ali D, two blanks
  assert.ok(Math.abs(t4.blankPct - 200 / 3) < 1e-9);
  assert.strictEqual(it[1].length, 0);                 // Sosyal: no key questions
});
test('wrongList lists exactly the wrong answers with the correct one', () => {
  assert.deepStrictEqual(Rapor.wrongList(fixtureExam(), 1), [{ c: 0, q: 1, given: 'C', correct: 'B' }, { c: 4, q: 0, given: 'B', correct: 'A' }]);
  assert.deepStrictEqual(Rapor.wrongList(fixtureExam(), 0), []);
});
test('progress is empty with one exam; matches students by name across exams', () => {
  const e1 = fixtureExam(), e2 = { ...fixtureExam(), id: 'y', name: 'Deneme 2', date: '2026-12-20' };
  e2.rows = [{ name: ' ALİ ', a: e1.rows[1].a }];
  assert.deepStrictEqual(Rapor.progress({ exams: [e1] }, true), null);
  const p = Rapor.progress({ exams: [e1, e2] }, true);
  assert.deepStrictEqual(p.exams.map(e => e.name), ['Deneme', 'Deneme 2']);
  const ali = p.students.find(s => Sinav.nameKey(s.name) === 'ali');
  assert.strictEqual(ali.lgs.length, 2);
  assert.ok(ali.lgs[0] > ali.lgs[1]);
});
test('progress uses each exam\'s own LGS settings (exam.lgs), not one shared setting', () => {
  const e1 = fixtureExam(), e2 = { ...fixtureExam(), id: 'y', name: 'Deneme 2', date: '2026-12-20' };
  e2.lgs = Sinav.national(e2.key).map(x => ({ ...x })); e2.lgs[0].sd *= 3;
  const p = Rapor.progress({ exams: [e1, e2] }, true);
  const ece = p.students.find(s => s.name === 'Ece');
  assert.strictEqual(ece.lgs[1], Sinav.lgs(e2.key, e2.rows[1].a, true, Sinav.national(e2.key, e2.lgs)));
  assert.strictEqual(ece.lgs[0], Sinav.lgs(e1.key, e1.rows[1].a, true));
});
test('report HTML renders every section without throwing and escapes names', () => {
  const ex = fixtureExam(); ex.rows[0].name = '<b>x</b>';
  for (const h of [Rapor.ozet(ex, true), Rapor.siralama(ex, true), Rapor.sorular(ex), Rapor.karne(ex, 0, true), Rapor.karneler(ex, true)]) {
    assert.ok(typeof h === 'string' && h.length > 50);
    assert.ok(!h.includes('<b>x</b>'));
  }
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
