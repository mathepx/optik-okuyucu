// Raporlar: sınıf özeti, sıralama, soru analizi, öğrenci karnesi, sınavlar arası gelişim. Veri işlevleri + HTML.
(function (root) {
'use strict';
const S = root.Sinav || (typeof require !== 'undefined' && require('./sinav.js').Sinav);
const C = S.C;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const f1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = v => v == null ? '–' : v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const nk = ex => ex.key.map(c => c.filter(x => x).length);

// ---------- veri ----------
function stats(ex, neg, nat) {
  nat = nat || S.national(ex.key);
  const k = nk(ex), sc = ex.rows.map(r => S.score(ex.key, r.a, neg)), lg = ex.rows.map(r => S.lgs(ex.key, r.a, neg, nat));
  const avg = C.map((_, c) => k[c] ? mean(sc.map(s => s.out[c].net)) : null);
  const tot = sc.map(s => s.T);
  return {
    n: ex.rows.length, k, avg, nat: C.map((_, c) => k[c] ? nat[c].mean : null),
    total: { avg: mean(tot), max: tot.length ? Math.max(...tot) : null, min: tot.length ? Math.min(...tot) : null },
    lgs: { avg: mean(lg), max: lg.length ? Math.max(...lg) : null, min: lg.length ? Math.min(...lg) : null },
    each: ex.rows.map((r, i) => ({ i, name: r.name, no: r.no, s: sc[i], lgs: lg[i] })),
  };
}
function items(ex) {
  return C.map((_, c) => {
    const out = [];
    for (let q = 0; q < 20; q++) {
      const kv = ex.key[c][q]; if (!kv) continue;
      let d = 0, b = 0; const w = {};
      ex.rows.forEach(r => { const v = r.a[c][q]; if (!v || v === '*') b++; else if (v === kv) d++; else w[v] = (w[v] || 0) + 1 });
      const top = Object.entries(w).sort((x, y) => y[1] - x[1])[0], n = ex.rows.length || 1;
      out.push({ q, key: kv, pct: 100 * d / n, blankPct: 100 * b / n, wrong: top ? top[0] : '', wrongN: top ? top[1] : 0 });
    }
    return out;
  });
}
function wrongList(ex, i) {
  const a = ex.rows[i].a, out = [];
  C.forEach((_, c) => { for (let q = 0; q < 20; q++) { const kv = ex.key[c][q], v = a[c][q]; if (kv && v && v !== '*' && v !== kv) out.push({ c, q, given: v, correct: kv }) } });
  return out;
}
function progress(db, neg, over) {
  const ex = [...db.exams].filter(e => e.rows.length).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (ex.length < 2) return null;
  const lg = ex.map(e => { const nat = S.national(e.key, over); return e.rows.map(r => ({ k: S.nameKey(r.name), name: r.name, v: S.lgs(e.key, r.a, neg, nat), net: S.score(e.key, r.a, neg).T })) });
  const names = new Map(); lg.flat().forEach(x => { if (!names.has(x.k)) names.set(x.k, x.name) });
  return {
    exams: ex.map((e, j) => ({ name: e.name, date: e.date, n: e.rows.length, lgs: mean(lg[j].map(x => x.v)), net: mean(lg[j].map(x => x.net)) })),
    students: [...names].map(([k, name]) => ({ name, lgs: lg.map(l => { const x = l.find(y => y.k === k); return x ? x.v : null }) })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
  };
}

// ---------- HTML ----------
const bar = (v, max, cls) => `<span class="bar ${cls || ''}" style="width:${Math.max(0, Math.min(100, 100 * (v || 0) / (max || 1))).toFixed(1)}%"></span>`;
const head = ex => `<div class="rbas"><b>${esc(ex.name)}</b> <span class="mu">${esc(ex.date || '')}</span></div>`;
function ozet(ex, neg, nat) {
  const st = stats(ex, neg, nat);
  if (!st.n) return head(ex) + '<p class="mu">Bu sınavda henüz sonuç yok.</p>';
  let h = head(ex) + `<div class="kpi"><div><small>Öğrenci</small><b>${st.n}</b></div><div><small>Ortalama net</small><b>${f2(st.total.avg)}</b></div><div><small>Ortalama LGS</small><b>${f1(st.lgs.avg)}</b></div><div><small>En yüksek / en düşük LGS</small><b>${f1(st.lgs.max)} / ${f1(st.lgs.min)}</b></div></div>`;
  h += '<table class="rt"><tr><th>Ders</th><th>Soru</th><th>Sınıf ort.</th><th>Türkiye ort.*</th><th>Fark</th><th style="width:40%"></th></tr>';
  C.forEach((c, i) => { if (!st.k[i]) return; const d = st.avg[i] - st.nat[i];
    h += `<tr><td>${c}</td><td>${st.k[i]}</td><td><b>${f2(st.avg[i])}</b></td><td>${f2(st.nat[i])}</td><td class="${d >= 0 ? 'ok' : 'er'}">${d >= 0 ? '+' : ''}${f2(d)}</td><td class="bars">${bar(st.avg[i], st.k[i], 'b1')}${bar(st.nat[i], st.k[i], 'b2')}</td></tr>` });
  return h + '</table><p class="mu"><span class="key b1"></span> sınıf · <span class="key b2"></span> Türkiye (*tahmini: MEB 2025 LGS raporundaki doğru oranlarından; LGS puanı ayarlarından değiştirilebilir)</p>';
}
function siralama(ex, neg, nat) {
  const st = stats(ex, neg, nat); if (!st.n) return head(ex) + '<p class="mu">Bu sınavda henüz sonuç yok.</p>';
  const rows = [...st.each].sort((a, b) => b.lgs - a.lgs || b.s.T - a.s.T);
  return head(ex) + '<table class="rt"><tr><th>#</th><th>Ad</th>' + C.map((c, i) => st.k[i] ? `<th>${c.slice(0, 5)}</th>` : '').join('') + '<th>Net</th><th>LGS*</th></tr>' +
    rows.map((r, j) => `<tr><td>${j + 1}</td><td>${esc(r.name)}</td>` + r.s.out.map((o, i) => st.k[i] ? `<td>${f2(o.net)}</td>` : '').join('') + `<td><b>${f2(r.s.T)}</b></td><td><b>${f1(r.lgs)}</b></td></tr>`).join('') +
    '</table><p class="mu">*Tahmini LGS puanı.</p>';
}
function sorular(ex) {
  const it = items(ex); if (!ex.rows.length) return head(ex) + '<p class="mu">Bu sınavda henüz sonuç yok.</p>';
  let h = head(ex) + '<p class="mu">Doğru oranı %40\'ın altındaki sorular kırmızı. “En çok yanlış”: en sık işaretlenen yanlış şık.</p>';
  C.forEach((c, i) => { if (!it[i].length) return;
    h += `<h3>${c}</h3><table class="rt"><tr><th>Soru</th><th>Cevap</th><th>Doğru %</th><th style="width:35%"></th><th>En çok yanlış</th><th>Boş %</th></tr>` +
      it[i].map(x => `<tr class="${x.pct < 40 ? 'zor' : ''}"><td>${x.q + 1}</td><td>${x.key}</td><td><b>${Math.round(x.pct)}</b></td><td class="bars">${bar(x.pct, 100, x.pct < 40 ? 'b3' : 'b1')}</td><td>${x.wrong ? `${x.wrong} (${x.wrongN})` : '–'}</td><td>${Math.round(x.blankPct)}</td></tr>`).join('') + '</table>' });
  return h;
}
function karne(ex, i, neg, nat) {
  const st = stats(ex, neg, nat), r = st.each[i], rank = [...st.each].sort((a, b) => b.lgs - a.lgs).findIndex(x => x.i === i) + 1, wl = wrongList(ex, i);
  let h = `<div class="sayfa karne"><div class="kb"><div><small>${esc(ex.name)} · ${esc(ex.date || '')}</small><h2>${esc(r.name)}</h2>${r.no ? `<small>Öğrenci no: ${esc(String(+r.no))}</small>` : ''}</div><div class="kp"><small>LGS (tahmini)</small><b>${f1(r.lgs)}</b><small>Sınıf sırası ${rank}/${st.n}</small></div></div>`;
  h += '<table class="rt"><tr><th>Ders</th><th>Soru</th><th>D</th><th>Y</th><th>B</th><th>Net</th><th>Sınıf ort.</th><th>Türkiye ort.*</th><th style="width:28%"></th></tr>';
  C.forEach((c, j) => { if (!st.k[j]) return; const o = r.s.out[j];
    h += `<tr><td>${c}</td><td>${st.k[j]}</td><td>${o.d}</td><td>${o.y}</td><td>${o.b}</td><td><b>${f2(o.net)}</b></td><td>${f2(st.avg[j])}</td><td>${f2(st.nat[j])}</td><td class="bars">${bar(o.net, st.k[j], 'b0')}${bar(st.avg[j], st.k[j], 'b1')}${bar(st.nat[j], st.k[j], 'b2')}</td></tr>` });
  h += `<tr class="top"><td>Toplam</td><td>${st.k.reduce((a, b) => a + b, 0)}</td><td>${r.s.out.reduce((a, o) => a + o.d, 0)}</td><td>${r.s.out.reduce((a, o) => a + o.y, 0)}</td><td>${r.s.out.reduce((a, o) => a + o.b, 0)}</td><td><b>${f2(r.s.T)}</b></td><td>${f2(st.total.avg)}</td><td></td><td></td></tr></table>`;
  h += '<p class="mu"><span class="key b0"></span> öğrenci · <span class="key b1"></span> sınıf · <span class="key b2"></span> Türkiye (*tahmini)</p>';
  h += '<h3>Yanlış yapılan sorular</h3>' + (wl.length ? '<p>' + C.map((c, j) => { const l = wl.filter(w => w.c === j); return l.length ? `<b>${c}:</b> ` + l.map(w => `${w.q + 1} (${w.given} → doğrusu ${w.correct})`).join(', ') : '' }).filter(Boolean).join('<br>') + '</p>' : '<p>Yanlış yok. 👏</p>');
  return h + '</div>';
}
const karneler = (ex, neg, nat) => ex.rows.map((_, i) => karne(ex, i, neg, nat)).join('') || '<p class="mu">Bu sınavda henüz sonuç yok.</p>';
function gelisim(db, neg, over) {
  const p = progress(db, neg, over);
  if (!p) return '<p class="mu">Gelişim için en az iki sınavın sonucu gerekir. Üstteki çubuktan yeni sınav ekleyebilirsin.</p>';
  let h = '<h3>Sınıf ortalaması</h3><table class="rt"><tr><th>Sınav</th><th>Tarih</th><th>Öğrenci</th><th>Ort. net</th><th>Ort. LGS*</th><th style="width:35%"></th></tr>' +
    p.exams.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.date)}</td><td>${e.n}</td><td>${f2(e.net)}</td><td><b>${f1(e.lgs)}</b></td><td class="bars">${bar(e.lgs - 100, 400, 'b1')}</td></tr>`).join('') + '</table>';
  h += '<h3>Öğrenciler (LGS*)</h3><table class="rt"><tr><th>Ad</th>' + p.exams.map(e => `<th>${esc(e.name)}</th>`).join('') + '<th>Değişim</th></tr>' +
    p.students.map(s => { const v = s.lgs.filter(x => x != null), d = v.length > 1 ? v[v.length - 1] - v[0] : null;
      return `<tr><td>${esc(s.name)}</td>` + s.lgs.map(x => `<td>${f1(x)}</td>`).join('') + `<td class="${d == null ? '' : d >= 0 ? 'ok' : 'er'}">${d == null ? '–' : (d >= 0 ? '+' : '') + f1(d)}</td></tr>` }).join('') + '</table><p class="mu">*Tahmini LGS puanı. Öğrenciler ada göre eşleştirilir.</p>';
  return h;
}
const Rapor = { stats, items, wrongList, progress, ozet, siralama, sorular, karne, karneler, gelisim };
root.Rapor = Rapor;
if (typeof module !== 'undefined') module.exports = { Rapor };
})(typeof window !== 'undefined' ? window : globalThis);
