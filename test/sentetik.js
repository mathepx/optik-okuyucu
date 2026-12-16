// Draws an OPTİK-7108-like answer sheet as a grayscale image for tests. No real data.
const TR = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ';
// sentetik({ans, no, ad, soyad, kitapcik, angle, persp, scale, shade, noise, clutter, cropped, faint, double, erased, blank, seed})
// returns {w, h, d: Uint8Array, H (sheet→image)}
const { Optik } = require('../www/optik.js');
const F = Optik.FORM;

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 }
function mul(A, B) { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let v = 0; for (let k = 0; k < 3; k++) v += A[i * 3 + k] * B[k * 3 + j]; C.push(v) } return C }
function inv(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), Cc = d * h - e * g, det = a * A + b * B + c * Cc;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), Cc, -(a * h - b * g), a * e - b * d].map(v => v / det);
}
const ap = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w] };

function randomAns(seed, blankRate = 0.1) {
  const r = rng(seed);
  return F.subjects.map(() => Array.from({ length: 20 }, () => r() < blankRate ? '' : 'ABCD'[Math.floor(r() * 4)]));
}

function sentetik(o = {}) {
  const r = rng(o.seed || 7);
  const ans = o.ans || randomAns(o.seed || 7), no = o.no ?? '00042', kit = o.kitapcik ?? 'A';
  const scale = o.scale || 0.5, ang = (o.angle || 0) * Math.PI / 180, persp = o.persp || 0;
  const [SW, SH] = F.size, cx = SW / 2, cy = SH / 2;
  // sheet → image: translate to centre, scale, rotate, perspective
  let H = [1, 0, -cx, 0, 1, -cy, 0, 0, 1];
  H = mul([scale, 0, 0, 0, scale, 0, 0, 0, 1], H);
  H = mul([Math.cos(ang), -Math.sin(ang), 0, Math.sin(ang), Math.cos(ang), 0, 0, 0, 1], H);
  H = mul([1, 0, 0, 0, 1, 0, persp / (SW * scale), persp * 0.6 / (SH * scale), 1], H);
  const cs = [[0, 0], [SW, 0], [SW, SH], [0, SH]].map(([x, y]) => ap(H, x, y));
  const minx = Math.min(...cs.map(p => p[0])), miny = Math.min(...cs.map(p => p[1]));
  const m = 60; H = mul([1, 0, m - minx, 0, 1, m - miny, 0, 0, 1], H);
  let w = Math.ceil(Math.max(...cs.map(p => p[0])) - minx + 2 * m), h = Math.ceil(Math.max(...cs.map(p => p[1])) - miny + 2 * m);
  if (o.cropped) { // cut off the Fen block: crop at the sheet x just right of Matematik
    const xs = []; for (let y = 1900; y <= 2900; y += 100) xs.push(ap(H, F.X0[5] - 40, y)[0]);
    w = Math.floor(Math.min(...xs));
  }
  const Hi = inv(H);
  // marks to draw: key "x,y" sheet centre → darkness
  const fill = new Map();
  const mark = (x, y, v) => fill.set(Math.round(x) + ',' + Math.round(y), v);
  const faint = new Map((o.faint || []).map(a => [a[0] + ',' + a[1], a[2] || 160])), dbl = new Set((o.double || []).map(a => a.join(','))), ers = new Map((o.erased || []).map(a => [a[0] + ',' + a[1], a[2] || 170]));
  if (!o.blank) {
    ans.forEach((col, c) => col.forEach((L, q) => {
      if (!L) return; const p = F.bubble(c, q, 'ABCD'.indexOf(L));
      mark(p[0], p[1], faint.get(c + ',' + q) || 35);
      if (dbl.has(c + ',' + q)) { const p2 = F.bubble(c, q, ('ABCD'.indexOf(L) + 2) % 4); mark(p2[0], p2[1], 35) }
      if (ers.has(c + ',' + q)) { const p3 = F.bubble(c, q, ('ABCD'.indexOf(L) + 1) % 4); mark(p3[0], p3[1], ers.get(c + ',' + q)) } // silinmiş eski cevap
    }));
    [...no].forEach((dg, i) => { const p = F.noBubble(i, +dg); mark(p[0], p[1], 35) });
    // ad / soyad harfleri: ad sütun 0-9, soyad 10-19; boşluk = boş sütun
    [[o.ad || '', 0], [o.soyad || '', 10]].forEach(([s, c0]) => [...s].forEach((ch, i) => { const k = TR.indexOf(ch); if (k >= 0) { const p = F.nameBubble(c0 + i, k); mark(p[0], p[1], (o.nameGrey || {})[c0 + i] || 35) } }));
    if (kit) { const p = F.kitapcik['AB'.indexOf(kit)]; mark(p[0], p[1], 35) }
  }
  // all printed bubble centres (answers, number, booklet, plus a name grid as clutter)
  const lattices = [
    { x0: F.X0, dx: F.DX, n: 4, y0: F.Y0, dy: F.DY, rows: 20 },
    { x0: [F.NO.x0], dx: F.NO.dx, n: F.NO.digits, y0: F.NO.y0, dy: F.NO.dy, rows: 10 },
    { x0: [F.NAME.x0], dx: F.NAME.dx, n: F.NAME.cols, y0: F.NAME.y0, dy: F.NAME.dy, rows: 29 }, // AD/SOYAD
  ];
  const R = F.R;
  const d = new Uint8Array(w * h);
  const clutterBlobs = o.clutter ? Array.from({ length: 25 }, () => [r() * w, r() * h, 8 + r() * 20, r() < 0.5]) : [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = ap(Hi, x + 0.5, y + 0.5);
    let v;
    if (X < 0 || Y < 0 || X > SW || Y > SH) {
      v = o.clutter ? 70 : 120;
      for (const [bx, by, br, sq] of clutterBlobs) if (sq ? Math.abs(x - bx) < br && Math.abs(y - by) < br : (x - bx) ** 2 + (y - by) ** 2 < br * br) v = 15;
    } else {
      v = 245;
      for (const [sx, sy] of F.squares) if (Math.abs(X - sx) < F.SQ / 2 && Math.abs(Y - sy) < F.SQ / 2) v = 15;
      if (X > 20 && X < 60 && ((Y - 100) % 48.3 + 48.3) % 48.3 < 18) v = 20; // timing bars
      for (const L of lattices) for (const x0 of L.x0) {
        const i = Math.round((X - x0) / L.dx), j = Math.round((Y - L.y0) / L.dy);
        if (i < 0 || i >= L.n || j < 0 || j >= L.rows) continue;
        const bx = x0 + i * L.dx, by = L.y0 + j * L.dy, dd = Math.hypot(X - bx, Y - by);
        const fv = fill.get(Math.round(bx) + ',' + Math.round(by));
        if (fv !== undefined) { const [g, fr] = Array.isArray(fv) ? fv : [fv, 1]; if (dd < (R - 1) * fr) v = Math.min(v, g) } // [gri, yarıçap oranı]: küçük karalama
        if (Math.abs(dd - R) < 2) v = Math.min(v, 110);
        else if (Math.abs(X - bx) < 3 && Math.abs(Y - by) < 5) v = Math.min(v, 170); // printed letter (thin)
      }
      for (const [X2, Y2] of [F.kitapcik[0], F.kitapcik[1]]) { const dd = Math.hypot(X - X2, Y - Y2), fv = fill.get(Math.round(X2) + ',' + Math.round(Y2)); if (fv !== undefined && dd < R - 1) v = Math.min(v, fv); if (Math.abs(dd - R) < 2) v = Math.min(v, 110) }
    }
    if (o.shade) v *= 1 - o.shade * x / w;
    if (o.noise) v += (r() * 2 - 1) * o.noise;
    d[y * w + x] = Math.max(0, Math.min(255, Math.round(v)));
  }
  return { w, h, d, H };
}

function noiseImage(w = 900, h = 1200, seed = 3) { const r = rng(seed), d = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) d[i] = 120 + r() * 120; return { w, h, d } }

module.exports = { sentetik, randomAns, noiseImage };
