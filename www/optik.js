// Optik okuyucu çekirdeği: kağıdı bulur ve kabarcıkları okur. Tarayıcıda ve node'da çalışır.
// Form: OPTİK-7108 "Ortaokul Grubu Cevap Kâğıdı" (ölçüler, taranmış bir kağıttan; birim: kağıt pikseli).
// Optik.read(g) — g = {w, h, d: Uint8Array gri}  →  {ok, why, ans[6][20], no, name, kitapcik, warn[], H, fit}
(function (root) {
'use strict';
const FORM = {
  name: 'OPTİK-7108', size: [2228, 3090],
  subjects: ['Türkçe', 'Sosyal', 'Din', 'İngilizce', 'Matematik', 'Fen'],
  X0: [708.9, 951.1, 1192.5, 1435.4, 1774.6, 2015.4], DX: 48.4, Y0: 1940.4, DY: 48.3,
  NO: { x0: 1341.9, dx: 48.5, y0: 634, dy: 48.4, digits: 5 },
  kitapcik: [[275, 1836], [421, 1840]],
  // AD (sütun 0-9) + SOYAD (10-19), satırlar Türk alfabesi; alt köşeleri 7 ve 8 numaralı karelerin üstünde
  NAME: { x0: 178, dx: 48.3, y0: 345, dy: 48.4, cols: 20, alfa: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ' },
  R: 19, SQ: 40,
  // siyah kare işaretler: 0 sınıf, 1-2 öğrenci no, 3-6 TC/okul kodu, 7-8 ad/soyad, 9-12 cevap alanı köşeleri
  squares: [[1149, 342], [1294, 633], [1292, 1070], [1291, 1264], [1874, 1264], [1289, 1697], [1875, 1700],
    [178, 1741], [1096, 1744], [614, 1935], [1680, 1942], [611, 2858], [1675, 2859]],
  corners: [9, 10, 12, 11], // sözel 1, sayısal 1, sayısal 20, sözel 20 (elle düzeltme noktaları)
};
FORM.bubble = (c, q, o) => [FORM.X0[c] + o * FORM.DX, FORM.Y0 + q * FORM.DY];
FORM.noBubble = (i, dg) => [FORM.NO.x0 + i * FORM.NO.dx, FORM.NO.y0 + dg * FORM.NO.dy];
FORM.nameBubble = (col, k) => [FORM.NAME.x0 + col * FORM.NAME.dx, FORM.NAME.y0 + k * FORM.NAME.dy];

// ---------- küçük matematik ----------
const project = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w] };
function solve(A, b) { // Gauss, kısmi pivot
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]];[b[i], b[m]] = [b[m], b[i]];
    if (Math.abs(A[i][i]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i] }
  }
  return b.map((v, i) => v / A[i][i]);
}
// en küçük kareler homografi (src → dst), noktalar normalize edilir
function homography(src, dst) {
  const norm = P => { const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length;
    const sc = Math.SQRT2 / (P.reduce((s, p) => s + Math.hypot(p[0] - mx, p[1] - my), 0) / P.length || 1); return [sc, 0, -sc * mx, 0, sc, -sc * my, 0, 0, 1] };
  const Ts = norm(src), Td = norm(dst), s = src.map(p => project(Ts, ...p)), d = dst.map(p => project(Td, ...p));
  const A = Array.from({ length: 8 }, () => Array(8).fill(0)), b = Array(8).fill(0);
  const add = (row, v) => { for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) A[i][j] += row[i] * row[j]; b[i] += row[i] * v } };
  s.forEach(([x, y], i) => { const [u, v] = d[i]; add([x, y, 1, 0, 0, 0, -u * x, -u * y], u); add([0, 0, 0, x, y, 1, -v * x, -v * y], v) });
  const h = solve(A, b); if (!h) return null;
  const Hn = [...h, 1], Tdi = inv3(Td);
  const H = mul3(Tdi, mul3(Hn, Ts)); return H.map(v => v / H[8]);
}
function mul3(A, B) { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let v = 0; for (let k = 0; k < 3; k++) v += A[i * 3 + k] * B[k * 3 + j]; C.push(v) } return C }
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(v => v / det);
}

// ---------- görüntü ----------
function integral(g) {
  const { w, h, d } = g, S = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += d[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r } }
  return S;
}
function boxMean(S, w, h, x, y, r) {
  const x0 = Math.max(0, Math.round(x - r)), x1 = Math.min(w, Math.round(x + r) + 1), y0 = Math.max(0, Math.round(y - r)), y1 = Math.min(h, Math.round(y + r) + 1);
  if (x1 <= x0 || y1 <= y0) return 0;
  return (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
}
// kare işaret adayları: dolu, kareye yakın lekeler
function squareCandidates(g, S) {
  const { w, h, d } = g, r = Math.max(8, Math.round(Math.max(w, h) / 40)), B = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; B[i] = d[i] < boxMean(S, w, h, x, y, r) * 0.7 && d[i] < 160 ? 1 : 0 }
  const L = new Int32Array(w * h), st = new Int32Array(w * h), out = [], maxS = Math.max(w, h) / 12;
  let id = 0;
  for (let p = 0; p < w * h; p++) {
    if (!B[p] || L[p]) continue;
    id++; let top = 0, n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    st[top++] = p; L[p] = id;
    while (top) {
      const q = st[--top], x = q % w, y = (q - x) / w; n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && B[q - 1] && !L[q - 1]) { L[q - 1] = id; st[top++] = q - 1 }
      if (x < w - 1 && B[q + 1] && !L[q + 1]) { L[q + 1] = id; st[top++] = q + 1 }
      if (y > 0 && B[q - w] && !L[q - w]) { L[q - w] = id; st[top++] = q - w }
      if (y < h - 1 && B[q + w] && !L[q + w]) { L[q + w] = id; st[top++] = q + w }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (n < 25 || bw > maxS || bh > maxS || n / (bw * bh) < 0.45) continue;
    const cx = sx / n, cy = sy / n, vxx = sxx / n - cx * cx, vyy = syy / n - cy * cy, vxy = sxy / n - cx * cy;
    const tr = vxx + vyy, dt = Math.sqrt(Math.max(0, (vxx - vyy) ** 2 / 4 + vxy * vxy)), l1 = tr / 2 + dt, l2 = tr / 2 - dt;
    if (l2 <= 0 || l1 / l2 > 1.5) continue;
    let md = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (L[y * w + x] === id) { const dd = (x - cx) ** 2 + (y - cy) ** 2; if (dd > md) md = dd }
    const ratio = n / md; // kare ≈ 2, daire ≈ 3.14
    if (ratio > 2.45 || ratio < 1.5) continue;
    out.push({ x: cx, y: cy, s: Math.sqrt(n) });
  }
  return out;
}
// kareleri şablonla eşleştir: 2 noktalı benzerlik hipotezleri, sonra homografi ile iyileştir
function matchSquares(cands) {
  const T = FORM.squares, C = FORM.corners;
  if (cands.length < 4) return null;
  let best = null;
  const near = (p, tol, s) => { let bi = -1, bd = tol; cands.forEach((c, i) => { const dd = Math.hypot(c.x - p[0], c.y - p[1]); if (dd < bd && Math.abs(c.s - FORM.SQ * s) < 0.45 * FORM.SQ * s) { bd = dd; bi = i } }); return bi };
  for (let i = 0; i < cands.length; i++) for (let j = 0; j < cands.length; j++) {
    if (i === j) continue;
    const ci = cands[i], cj = cands[j];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      if (a === b) continue;
      const ta = T[C[a]], tb = T[C[b]], tdx = tb[0] - ta[0], tdy = tb[1] - ta[1], odx = cj.x - ci.x, ody = cj.y - ci.y;
      const s = Math.hypot(odx, ody) / Math.hypot(tdx, tdy);
      if (Math.abs(ci.s - FORM.SQ * s) > 0.4 * FORM.SQ * s || Math.abs(cj.s - FORM.SQ * s) > 0.4 * FORM.SQ * s) continue;
      const th = Math.atan2(ody, odx) - Math.atan2(tdy, tdx), co = Math.cos(th) * s, si = Math.sin(th) * s;
      const tx = ci.x - (co * ta[0] - si * ta[1]), ty = ci.y - (si * ta[0] + co * ta[1]);
      const Hs = [co, -si, tx, si, co, ty, 0, 0, 1];
      let score = 0; for (const c of C) if (near(project(Hs, ...T[c]), FORM.SQ * s, s) >= 0) score++;
      if (score < 3) continue;
      let all = 0; T.forEach(t => { if (near(project(Hs, ...t), FORM.SQ * s, s) >= 0) all++ });
      if (!best || score * 100 + all > best.score) best = { score: score * 100 + all, H: Hs, s };
    }
  }
  if (!best) return null;
  const m = refine(cands, best.H, best.s);
  if (!m) return null;
  const got = new Set(m.pairs.map(p => p[0]));
  if (!C.every(c => got.has(c)) || m.pairs.length < 7) return null; // 4 köşe + en az 3 diğer işaret
  return m;
}
// H'yi başlangıç kabul edip kağıttaki karelere oturtur (3 tur): her tur, beklenen yerin yakınındaki kareyle eşleştirip
// tüm eşleşmelerden yeni H çözer. Elle konan kaba köşeler de buradan geçer.
function refine(cands, H, s) {
  const T = FORM.squares;
  const near = (p, tol) => { let bi = -1, bd = tol; cands.forEach((c, i) => { const dd = Math.hypot(c.x - p[0], c.y - p[1]); if (dd < bd && Math.abs(c.s - FORM.SQ * s) < 0.45 * FORM.SQ * s) { bd = dd; bi = i } }); return bi };
  let pairs = [];
  for (let it = 0; it < 3; it++) {
    pairs = [];
    T.forEach((t, k) => { const i = near(project(H, ...t), FORM.SQ * s * (it ? 0.8 : 1.2)); if (i >= 0) pairs.push([k, i]) });
    if (pairs.length < 4) return null;
    const Hn = homography(pairs.map(([k]) => T[k]), pairs.map(([, i]) => [cands[i].x, cands[i].y]));
    if (!Hn) return null; H = Hn;
  }
  const res = pairs.map(([k, i]) => { const p = project(H, ...T[k]); return Math.hypot(p[0] - cands[i].x, p[1] - cands[i].y) }).sort((a, b) => a - b);
  return { H, s, fit: res[res.length >> 1] / (FORM.SQ * s), n: pairs.length, pairs };
}

// ---------- okuma ----------
function otsu(v) {
  const s = [...v].sort((a, b) => a - b), n = s.length; let best = -1, T = 0.5, sum = 0, total = s.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n - 1; i++) {
    sum += s[i]; const w0 = (i + 1) / n, m0 = sum / (i + 1), m1 = (total - sum) / (n - i - 1), bv = w0 * (1 - w0) * (m0 - m1) ** 2;
    if (bv > best) { best = bv; T = (s[i] + s[i + 1]) / 2 }
  }
  const lo = s.filter(x => x <= T), hi = s.filter(x => x > T);
  const med = a => a.length ? a[a.length >> 1] : 0;
  return { T, lo: med(lo), hi: med(hi), mad: med(lo.map(x => Math.abs(x - med(lo))).sort((a, b) => a - b)) };
}
function readWithH(g, H, fit) {
  const { w, h, d } = g, S = integral(g);
  const p0 = project(H, ...FORM.bubble(0, 0, 0)), p1 = project(H, ...FORM.bubble(0, 0, 1));
  const pitch = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), rin = Math.max(1.5, pitch * FORM.R / FORM.DX * 0.8);
  if (pitch < 10) return { ok: false, why: 'Fotoğraf çok küçük ya da uzaktan çekilmiş; kağıdı kadrajı dolduracak şekilde çek.' };
  const inside = ([x, y]) => x > rin && y > rin && x < w - rin && y < h - rin;
  const score = (X, Y) => {
    const [x, y] = project(H, X, Y), r2 = rin * rin;
    let s = 0, n = 0;
    for (let yy = Math.floor(y - rin); yy <= Math.ceil(y + rin); yy++) for (let xx = Math.floor(x - rin); xx <= Math.ceil(x + rin); xx++) {
      if ((xx - x) ** 2 + (yy - y) ** 2 > r2 || xx < 0 || yy < 0 || xx >= w || yy >= h) continue; s += d[yy * w + xx]; n++;
    }
    const paper = boxMean(S, w, h, x, y, pitch * 1.3) || 1;
    return n ? Math.max(0, 1 - s / n / paper) : 0;
  };
  // tüm cevap kabarcıkları görüntünün içinde mi?
  for (let c = 0; c < 6; c++) for (const q of [0, 19]) for (const o of [0, 3]) if (!inside(project(H, ...FORM.bubble(c, q, o)))) return { ok: false, why: 'Kağıdın bir kısmı fotoğrafın dışında kalmış.' };
  const A = FORM.subjects.map((_, c) => Array.from({ length: 20 }, (_, q) => [0, 1, 2, 3].map(o => score(...FORM.bubble(c, q, o)))));
  const N = Array.from({ length: FORM.NO.digits }, (_, i) => Array.from({ length: 10 }, (_, dg) => inside(project(H, ...FORM.noBubble(i, dg))) ? score(...FORM.noBubble(i, dg)) : 0));
  const K = FORM.kitapcik.map(p => inside(project(H, ...p)) ? score(...p) : 0);
  const NM = FORM.NAME, M = Array.from({ length: NM.cols }, (_, i) => Array.from({ length: NM.alfa.length }, (_, k) => inside(project(H, ...FORM.nameBubble(i, k))) ? score(...FORM.nameBubble(i, k)) : 0));
  // harf baskısının koyuluğu harfe göre değişir: her harf satırının 20 sütundaki ortancası taban
  for (let k = 0; k < NM.alfa.length; k++) { const s = M.map(col => col[k]).sort((x, y) => x - y), b = s[s.length >> 1]; M.forEach(col => { col[k] -= b }) }
  // Baskı farkı (harfin koyuluğu) düzeltmesi: her şık için tüm derslerdeki değerlerin %30'luk dilimi taban sayılır;
  // öğrenci no'da her sütunun ortancası (sütunda tek işaret olur).
  const q30 = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * 0.3)] };
  for (let o = 0; o < 4; o++) { const b = q30(A.flatMap(qs => qs.map(v => v[o]))); A.forEach(qs => qs.forEach(v => { v[o] -= b })) }
  N.forEach(col => { const s = [...col].sort((x, y) => x - y), b = s[s.length >> 1]; for (let i = 0; i < col.length; i++) col[i] -= b });
  // boş kabarcıkların oynaklığına göre eşik: koyu da açık da kurşun kalem işareti sayılır
  const flat = A.flat(2), s0 = [...flat].sort((x, y) => x - y), m0 = s0[s0.length >> 1];
  const dev = flat.map(x => Math.abs(x - m0)).sort((x, y) => x - y), sig = 1.4826 * dev[dev.length >> 1] || 0.01;
  const markMin = Math.max(0.1, m0 + 6 * sig);
  const warn = [];
  // öğrencinin olağan işaret koyuluğu (işaretli soruların en koyu şıklarının ortancası). Gerçek fotoğraflarda
  // silinmiş eski cevaplar bunun ≤0.49'u, gerçek çift işaret 0.88'i çıktı: ikinci işaret ancak ≥0.6 ise çift sayılır.
  const tops = A.flat().map(v => Math.max(...v)).filter(x => x >= markMin).sort((x, y) => x - y);
  const typ = tops.length >= 5 ? tops[tops.length >> 1] : 0;
  // bir sorudaki şıklardan seçim: dizin, -1 boş, -2 çift. Eşiğin altı boştur (uyarı yok: silinti ya da baskı izi).
  const pick = (v, label, usetyp) => {
    const o = v.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]), [b1, i1] = o[0], b2 = o[1][0];
    if (b1 < markMin) return -1;
    if (b2 >= markMin && b2 >= 0.5 * b1 && (!usetyp || !typ || b2 >= 0.6 * typ)) { warn.push(label + ': çift işaret'); return -2 }
    return i1;
  };
  const ans = A.map((qs, c) => qs.map((v, q) => { const k = pick(v, `${FORM.subjects[c]} ${q + 1}`, true); return k === -2 ? '*' : k < 0 ? '' : 'ABCD'[k] }));
  let no = N.map((col, i) => { const k = pick(col, `Öğrenci no ${i + 1}. hane`); return k >= 0 ? String(k) : '?' }).join('');
  if (/^\?+$/.test(no)) no = '';
  // ad/soyad: her sütunda tek, belirgin işaret bir harftir; boş sütun boşluk; belirsiz sütun atlanır
  // ad harfleri cevaplardan daha açık işaretlenebiliyor (gerçek fotoğraflarda 0.05–0.09, sütunun geri kalanı ≤0.02):
  // sütunda tek ve belirgin işaret, ≥nameMin ve ikinciden ~3 kat koyuysa harftir
  const nameMin = Math.max(0.045, 4.5 * sig);
  const letter = col => { const o = col.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]), [b1, i1] = o[0], b2 = o[1][0];
    return b1 >= nameMin && b2 <= 0.35 * b1 ? NM.alfa[i1] : b1 >= markMin ? '' : ' ' };
  const part = cs => cs.map(letter).join('').replace(/\s+/g, ' ').trim();
  const name = [part(M.slice(0, 10)), part(M.slice(10))].filter(Boolean).join(' ');
  const kd = K[0] - K[1], kitapcik = Math.abs(kd) > 0.12 && Math.max(...K) > 0.12 ? (kd > 0 ? 'A' : 'B') : '';
  const T = markMin;
  return { ok: true, why: '', ans, no, name, kitapcik, warn: warn.filter(w => !/^Öğrenci no/.test(w) || no), H, fit, T };
}
function read(g) {
  const S = integral(g), cands = squareCandidates(g, S), m = matchSquares(cands);
  if (!m) return { ok: false, why: 'Kağıdın köşe işaretleri bulunamadı.', ans: null, warn: [] };
  if (m.fit > 0.35) return { ok: false, why: 'Kağıt net bulunamadı (köşeler uyuşmuyor).', ans: null, warn: [], H: m.H };
  const r = readWithH(g, m.H, m.fit);
  if (!r.ok) r.H = m.H;
  return r;
}
function readWithCorners(g, pts) {
  const H = homography(FORM.corners.map(i => FORM.squares[i]), pts);
  if (!H) return { ok: false, why: 'Köşeler geçersiz.', warn: [] };
  // kaba yerleştirilmiş köşeleri gerçek karelere oturt: 6+ kare eşleşirse onların çözdüğü H kullanılır
  const T = FORM.squares, C = FORM.corners;
  const s = Math.hypot(...[0, 1].map(j => pts[1][j] - pts[0][j])) / Math.hypot(...[0, 1].map(j => T[C[1]][j] - T[C[0]][j]));
  const cands = squareCandidates(g, integral(g)), sq = FORM.SQ * s;
  // önce her noktayı tek başına en yakın kare biçimli işarete çek (parmakla ~2 kare uzağa kadar)
  const snap = pts.map(p => { let b = null, bd = 2.2 * sq; cands.forEach(c => { const d = Math.hypot(c.x - p[0], c.y - p[1]); if (d < bd && Math.abs(c.s - sq) < 0.45 * sq) { bd = d; b = [c.x, c.y] } }); return b || p });
  const H1 = homography(C.map(i => T[i]), snap) || H;
  const m = [H1, H].map(h => refine(cands, h, s)).filter(x => x && x.pairs.length >= 6 && x.fit < 0.35).sort((a, b) => b.pairs.length - a.pairs.length || a.fit - b.fit)[0];
  return m ? readWithH(g, m.H, m.fit) : readWithH(g, H, 0);
}
// tarayıcı: görüntüyü küçültüp griye çevir
function toGray(src, maxSide = 1600) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, z = Math.min(2, maxSide / Math.max(sw, sh)); // küçükse büyüt
  const w = Math.round(sw * z), h = Math.round(sh * z), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
  const D = x.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11;
  return { w, h, d, z };
}
const Optik = { FORM, read, readWithCorners, toGray, project, homography };
root.Optik = Optik;
if (typeof module !== 'undefined') module.exports = { Optik };
})(typeof window !== 'undefined' ? window : globalThis);
