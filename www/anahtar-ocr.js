// Basılı cevap anahtarını kelimelerin konumundan okur (OCR kelimeleri + kutuları).
// Örnek: MEB LGS "CEVAP ANAHTARI" sayfası — dersler yan yana sütunlar, her sütunda "1. A", "2. D" …
// layoutKey(words, K, H): K[ders][soru] doldurulur; okunan cevap sayısı döner. H: görsel yüksekliği (kenarda kesik satırlar atlanır).
(function (root) {
const norm = s => s.toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ü/g, 'U').replace(/Ç/g, 'C').replace(/Ş/g, 'S').replace(/Ö/g, 'O').replace(/Ğ/g, 'G').replace(/[^A-Z0-9]/g, '');
const SUBJ = [[0, /^TURKCE/], [1, /^(INKILAP|TARIHI?$|SOSYAL|ATATURK)/], [2, /^(DIN$|AHLAK)/], [3, /^INGILIZ/], [4, /^MATEMATIK/], [5, /^(FEN$|FENBILIM|BILIMLERI)/]];
const subjOf = t => { const n = norm(t); for (const [i, r] of SUBJ) if (r.test(n)) return i; return -1 };
const letterOf = t => { t = t.replace(/[.,:;|()[\]'"`’‘_\-]/g, ''); if (t === '©') return 'C'; const m = t.match(/^([A-D])\1*$/i); return m ? m[1].toUpperCase() : '' };
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0 };

function layoutKey(words, K, H) {
  const W = words.map(w => ({ t: (w.text || '').trim(), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 })).filter(w => w.t);
  W.forEach(w => { w.cy = (w.y0 + w.y1) / 2; w.h = w.y1 - w.y0 });
  // cevap harfleri ve soru numaraları
  const ans = [], nums = [];
  for (const w of W) {
    let m = w.t.match(/^(\d{1,2})[.,:]?([A-Da-d])$/);
    if (m) { ans.push({ ...w, L: m[2].toUpperCase(), q: +m[1] }); continue }
    m = w.t.match(/^(\d{1,2})[.,:]?$/);
    if (m) { nums.push({ ...w, q: +m[1] }); continue }
    const L = letterOf(w.t);
    if (L) ans.push({ ...w, L, q: 0 });
  }
  if (ans.length < 3) return 0;
  const h = med(ans.map(a => a.h)) || 10;
  if (H) for (let i = ans.length - 1; i >= 0; i--) if (ans[i].y0 < h / 3 || ans[i].y1 > H - h / 3) ans.splice(i, 1);
  if (ans.length < 3) return 0;
  // numarayı aynı satırda, hemen solundaki sayıdan al
  for (const a of ans) if (!a.q) {
    let best = null;
    for (const n of nums) { const dx = a.x0 - n.x1; if (dx > -h && dx < 4 * h && Math.abs(n.cy - a.cy) < .7 * h && (!best || dx < a.x0 - best.x1)) best = n }
    if (best) a.q = best.q;
  }
  // dikey bantlar (bir görselde iki sayfa olabilir)
  ans.sort((a, b) => a.cy - b.cy);
  const bands = [[ans[0]]];
  for (let i = 1; i < ans.length; i++) (ans[i].cy - ans[i - 1].cy > 8 * h ? bands[bands.push([]) - 1] : bands[bands.length - 1]).push(ans[i]);
  let n = 0, prevBottom = -1e9;
  for (const band of bands) {
    // sütunlar: harfin sağ kenarına göre
    const xs = [...band].sort((a, b) => a.x1 - b.x1), cols = [[xs[0]]];
    for (let i = 1; i < xs.length; i++) (xs[i].x1 - xs[i - 1].x1 > 3 * h ? cols[cols.push([]) - 1] : cols[cols.length - 1]).push(xs[i]);
    const top = band[0].y0, bottom = band[band.length - 1].y1;
    const good = cols.filter(c => c.length >= 3);
    // başlıklar: bandın üstündeki ders adları
    const heads = W.filter(w => w.y1 <= top + h && w.y0 > Math.max(prevBottom, top - 16 * h)).map(w => ({ ...w, s: subjOf(w.t) })).filter(w => w.s >= 0);
    const above = W.filter(w => w.y1 <= top && w.y0 > Math.max(prevBottom, top - 30 * h)).map(w => norm(w.t)).join(' ');
    const fallback = /SAYISAL/.test(above) ? [4, 5] : /SOZEL/.test(above) ? [0, 1, 2, 3] : good.length == 6 ? [0, 1, 2, 3, 4, 5] : good.length == 4 ? [0, 1, 2, 3] : good.length == 2 ? [4, 5] : [0, 1, 2, 3, 4, 5];
    const used = new Set();
    const subj = good.map((c, ci) => {
      const cx = med(c.map(a => a.x1)) - h;
      let best = null, bd = 1e9;
      for (const w of heads) { const d = Math.abs((w.x0 + w.x1) / 2 - cx); if (d < bd && d < 10 * h) { bd = d; best = w } }
      return best ? best.s : -1;
    });
    // aynı ders iki sütuna düştüyse ya da başlık yoksa sırayla doldur
    subj.forEach((s, i) => { if (s >= 0 && !used.has(s)) used.add(s); else subj[i] = -1 });
    let fi = 0;
    subj.forEach((s, i) => { if (s < 0) { while (fi < fallback.length && used.has(fallback[fi])) fi++; if (fi < fallback.length) { subj[i] = fallback[fi]; used.add(fallback[fi]) } } });
    good.forEach((c, ci) => {
      const s = subj[ci]; if (s < 0 || s > 5) return;
      c.sort((a, b) => a.cy - b.cy);
      const ds = []; for (let i = 1; i < c.length; i++) ds.push(c[i].cy - c[i - 1].cy);
      const mn = Math.min(...ds), pitch = med(ds.filter(d => d < 1.5 * mn)) || mn;
      const k = c.map(a => Math.round((a.cy - c[0].cy) / pitch));
      // sıra → soru no kayması: okunan numaraların çoğunluğu
      const votes = {}; c.forEach((a, i) => { if (a.q >= 1 && a.q <= 20) votes[a.q - k[i]] = (votes[a.q - k[i]] || 0) + 1 });
      const off = +(Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1);
      c.forEach((a, i) => { const q = k[i] + off; if (q >= 1 && q <= 20) { K[s][q - 1] = a.L; n++ } });
    });
    prevBottom = bottom;
  }
  return n;
}
root.layoutKey = layoutKey;
// OCR öncesi: küçük görseli büyüt, gri zeminleri silip siyah-beyaza çevir (yerel eşik)
root.prepCanvas = function (src, sw, sh) {
  const z = Math.min(Math.max(1, 2000 / Math.min(sw, sh * 2)), Math.sqrt(12e6 / (sw * sh)));
  const w = Math.round(sw * z), h = Math.round(sh * z), c = document.createElement('canvas');
  c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const D = g.getImageData(0, 0, w, h), d = D.data, Y = new Float32Array(w * h), S = new Float64Array((w + 1) * (h + 1));
  for (let i = 0, j = 0; i < Y.length; i++, j += 4) Y[i] = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11;
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += Y[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row } }
  const r = Math.max(10, Math.round(Math.max(w, h) / 150));
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const m = (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = Y[y * w + x] < m * .75 ? 0 : 255, j = (y * w + x) * 4; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255 } }
  g.putImageData(D, 0, 0); return c;
};
})(typeof window !== 'undefined' ? window : globalThis);
