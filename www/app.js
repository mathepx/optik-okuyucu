// Sınav çubuğu, toplu optik okuma, sınıf listesi, sonuçlar. index.html'deki C, $, db, exam, key, sv, kgrid, pdfLib, pdfLines'ı kullanır.
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const neg = () => db.neg !== false;
const saveDb = () => { const ok = Sinav.save(localStorage, db); if (!ok) alert('Depolama dolu — eski sınavları sil.'); return ok };

/* ---------- sınav çubuğu ---------- */
function exbar() {
  $('exs').innerHTML = db.exams.map(e => `<option value="${e.id}"${e.id === db.cur ? ' selected' : ''}>${esc(e.name)} · ${e.rows.length} öğr.</option>`).join('');
}
function switchExam(id) { db.cur = id; key = exam().key; saveDb(); kgrid(); exbar(); res(); if (window.rapor && !$('s3').classList.contains('hide')) rapor() }
$('exs').onchange = e => switchExam(e.target.value);
$('exn').onclick = () => { const n = prompt('Yeni sınavın adı:', `Sınav ${db.exams.length + 1}`); if (!n) return; const e = Sinav.newExam(n.trim()); db.exams.push(e); switchExam(e.id) };
$('exr').onclick = () => { const n = prompt('Sınavın adı:', exam().name); if (!n) return; exam().name = n.trim(); saveDb(); exbar() };
$('exd').onclick = () => {
  if (!confirm(`“${exam().name}” sınavı, anahtarı ve ${exam().rows.length} öğrencinin sonucu silinsin mi?`)) return;
  db.exams = db.exams.filter(e => e.id !== db.cur); if (!db.exams.length) db.exams.push(Sinav.newExam('Sınav 1'));
  switchExam(db.exams[0].id);
};

/* ---------- toplu okuma ---------- */
let mode = 0, items = [], open = -1, rvG = null, rvImg = null, pts = [], drag = -1, rvR = null;
const setMode = i => { mode = i; $('m0').classList.toggle('on', !i); $('m1').classList.toggle('on', !!i) };
[0, 1].forEach(i => $('m' + i).onclick = () => setMode(i));
const camName = n => /^(img|dsc|pxl|photo|scan|screenshot|whatsapp|iog|\d{6,})/i.test(n);
function defaultName(it, i) {
  const byNo = Sinav.nameFor(db.sinif, it.r && it.r.no);
  if (byNo) return byNo;
  if (it.r && it.r.name) return Sinav.title(it.r.name); // kağıttaki AD/SOYAD kabarcıkları
  const base = it.label.replace(/\.[a-z0-9]+$/i, '').replace(/ · s\.\d+$/, '');
  return camName(base) ? `Öğrenci ${exam().rows.length + i + 1}` : base;
}
// bir kaynağı (resim dosyası ya da PDF sayfası) görüntüye çevir
async function sourceImage(it) {
  if (it.page) {
    await pdfLib();
    const d = it.pdf || (it.pdf = await pdfjsLib.getDocument({ data: await it.file.arrayBuffer() }).promise);
    const pg = await d.getPage(it.page), v1 = pg.getViewport({ scale: 1 }), sc = 2200 / Math.max(v1.width, v1.height);
    const vp = pg.getViewport({ scale: sc }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c;
  }
  const u = URL.createObjectURL(it.file);
  try { const im = new Image(); im.src = u; await im.decode(); return im } finally { setTimeout(() => URL.revokeObjectURL(u), 1000) }
}
// kağıt fotoğrafın küçük bir kısmını kaplıyorsa kareler 1600 pikselde seçilemeyebilir: bir kez daha büyük oku
function readImg(img) {
  let side = 1600, r = Optik.read(Optik.toGray(img, side));
  if (!r.ok && !/dışında/.test(r.why)) { const r2 = Optik.read(Optik.toGray(img, 2400)); if (r2.ok) { r = r2; side = 2400 } }
  return { r, side };
}
function status(it) {
  if (!it.r) return '<span class="mu">bekliyor…</span>';
  if (!it.r.ok) return `<span class="er">✗ ${esc(it.r.why)}</span>`;
  if (it.saved) return '<span class="ok">✓ kaydedildi</span>';
  if (it.r.warn.length && !it.reviewed) return `<span class="uy">⚠ ${esc(it.r.warn.slice(0, 2).join(', '))}${it.r.warn.length > 2 ? ` +${it.r.warn.length - 2}` : ''}</span>`;
  return `<span class="ok">✓ ${it.r.ans.flat().filter(x => x && x !== '*').length} işaret${it.reviewed && it.r.warn.length ? ' (onaylandı)' : ''}</span>`;
}
function list() {
  $('lst').innerHTML = items.length ? '<tr><th>#</th><th>Ad</th><th>No</th><th>Durum</th><th></th></tr>' + items.map((it, i) =>
    `<tr><td>${i + 1}</td><td><input data-i="${i}" value="${esc(it.name)}"${it.saved ? ' disabled' : ''}></td><td>${esc(it.r && it.r.no || '')}</td><td style="white-space:normal;text-align:left">${status(it)}</td><td>${it.r && !it.saved ? `<button data-v="${i}">İncele</button>` : ''}</td></tr>`).join('') : '';
  $('lst').querySelectorAll('input').forEach(e => e.oninput = () => { items[+e.dataset.i].name = e.value });
  $('lst').querySelectorAll('button[data-v]').forEach(b => b.onclick = () => review(+b.dataset.v));
  const n = items.filter(ready).length;
  $('lbt').classList.toggle('hide', !items.length);
  $('sall').textContent = n ? `${n} kağıdı kaydet` : 'Kaydet';
}
const ready = it => it.r && it.r.ok && !it.saved && (!it.r.warn.length || it.reviewed);
$('ph').onchange = async e => {
  const fs = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true })); e.target.value = ''; if (!fs.length) return;
  const add = [];
  for (const f of fs) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      try { await pdfLib(); const d = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise; for (let p = 1; p <= d.numPages; p++) add.push({ file: f, pdf: d, page: p, label: d.numPages > 1 ? `${f.name} · s.${p}` : f.name }) }
      catch (err) { add.push({ file: f, label: f.name, r: { ok: false, why: 'PDF açılamadı.', warn: [] } }) }
    } else add.push({ file: f, label: f.name });
    if (mode === 1) break;
  }
  if (mode === 1) {
    if (key.flat().some(x => x) && !confirm('Bu sınavın cevap anahtarı dolu. Seçilen kağıt yeni anahtar olsun mu?')) { $('rm').textContent = 'Anahtar değiştirilmedi.'; return }
    return readKey(add[0]);
  }
  const start = items.length; items.push(...add); list(); $('ph').disabled = true;
  const t0 = performance.now();
  try {
  for (let i = start; i < items.length; i++) {
    const it = items[i]; if (it.r) continue;
    $('rm').textContent = `${i - start + 1}/${items.length - start} okunuyor…`;
    await new Promise(r => setTimeout(r, 0));
    try { const x = readImg(await sourceImage(it)); it.r = x.r; it.side = x.side; if (it.r.ok && it.r.kitapcik && it.r.kitapcik !== 'A') it.r.warn.push(`Kitapçık ${it.r.kitapcik}: tek anahtarla puanlanır`) } catch (err) { it.r = { ok: false, why: 'Görsel açılamadı.', warn: [] } }
    it.name = defaultName(it, i - start); list();
  }
  } finally { $('ph').disabled = false }
  const done = items.slice(start), bad = done.filter(it => !it.r.ok).length, wn = done.filter(it => it.r.ok && it.r.warn.length).length;
  $('rm').textContent = `${done.length} kağıt ${((performance.now() - t0) / 1000).toFixed(1)} sn'de okundu: ${done.length - bad - wn} ✓` + (wn ? `, ${wn} ⚠ (incele)` : '') + (bad ? `, ${bad} ✗` : '') + '.';
};
async function readKey(it) {
  $('rm').textContent = 'Anahtar kağıdı okunuyor…';
  try {
    const r = readImg(await sourceImage(it)).r;
    if (!r.ok) { $('rm').textContent = 'Anahtar okunamadı: ' + r.why; return }
    key = r.ans.map(c => c.map(x => x === '*' ? '' : x)); sv(); kgrid(); setMode(0);
    $('rm').textContent = `${key.flat().filter(x => x).length} cevap anahtara aktarıldı` + (r.warn.length ? ` (${r.warn.length} uyarı: ${r.warn.slice(0, 3).join(', ')})` : '') + ' — 1. sekmede kontrol et.';
  } catch (err) { $('rm').textContent = 'Görsel açılamadı.' }
}
$('sall').onclick = () => {
  const ex = exam(); let n = 0;
  const before = ex.rows.length, took = [];
  items.forEach(it => { if (!ready(it)) return; took.push(it); const name = Sinav.uniqueName(ex.rows, (it.name || '').trim() || `Öğrenci ${ex.rows.length + 1}`); ex.rows.push({ name, no: it.r.no || '', a: it.r.ans, k: it.r.kitapcik || '' }); n++ });
  if (!saveDb()) { ex.rows.length = before; $('rm').textContent = 'Kaydedilemedi: depolama dolu. Eski sınavları silip tekrar dene.'; return }
  took.forEach(it => it.saved = true); exbar(); list();
  const left = items.filter(it => it.r && it.r.ok && !it.saved).length;
  $('rm').textContent = `${n} kağıt “${ex.name}” sınavına kaydedildi.` + (left ? ` ${left} kağıt incelenmeyi bekliyor (⚠).` : '');
};
$('lclr').onclick = () => { items = []; $('rm').textContent = ''; closeReview(); list() };

/* ---------- inceleme: köşe düzeltme ---------- */
const cv = $('cv'), ctx = cv.getContext('2d');
async function review(i) {
  open = i; const it = items[i]; $('rv').classList.remove('hide'); $('rvt').textContent = `${i + 1}. ${it.name || it.label}`; $('rvm').textContent = 'Yükleniyor…';
  rvImg = await sourceImage(it); rvG = Optik.toGray(rvImg, it.side || 1600); rvR = it.r;
  const F = Optik.FORM;
  pts = it.r && it.r.H ? F.corners.map(k => Optik.project(it.r.H, ...F.squares[k])) : [[.27, .62], [.76, .62], [.76, .93], [.27, .93]].map(([a, b]) => [a * rvG.w, b * rvG.h]);
  cv.width = Math.min(rvG.w, 1000); cv.height = rvG.h * cv.width / rvG.w;
  $('rvm').textContent = it.r && it.r.warn.length ? 'Uyarılı soruların cevabını aşağıdan seç ya da kağıt yanlış bulunduysa noktaları köşelere sürükleyip “Yeniden oku”.' : '';
  fixList(); draw(); $('rv').scrollIntoView({ behavior: 'smooth' });
}
// uyarılı sorular: fotoğraftan büyütülmüş satır + A/B/C/D/Boş ile öğretmen seçer
function fixList() {
  const F = Optik.FORM, box = $('rvq'); box.innerHTML = '';
  if (!rvR || !rvR.ok) return;
  const k = (rvImg.naturalWidth || rvImg.width) / rvG.w;
  rvR.warn.forEach(w => {
    const m = w.match(/^(\S+) (\d+):/), c = m ? F.subjects.indexOf(m[1]) : -1; if (c < 0) return; const q = +m[2] - 1;
    const ps = [0, 1, 2, 3].map(o => Optik.project(rvR.H, ...F.bubble(c, q, o))), pit = Math.hypot(ps[1][0] - ps[0][0], ps[1][1] - ps[0][1]);
    const x0 = Math.min(...ps.map(p => p[0])) - pit, y0 = Math.min(...ps.map(p => p[1])) - pit, x1 = Math.max(...ps.map(p => p[0])) + pit, y1 = Math.max(...ps.map(p => p[1])) + pit;
    const row = document.createElement('div'); row.className = 'fx'; row.dataset.q = c + ',' + q;
    row.innerHTML = `<b>${esc(m[1])} ${q + 1}</b><canvas></canvas><span>${['A', 'B', 'C', 'D', 'Boş'].map(x => `<button data-a="${x}">${x}</button>`).join(' ')}</span>`;
    const z = row.querySelector('canvas'); z.width = 300; z.height = Math.max(40, 300 * (y1 - y0) / (x1 - x0));
    z.getContext('2d').drawImage(rvImg, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, z.width, z.height);
    row.querySelectorAll('button').forEach(b => b.onclick = () => {
      rvR.ans[c][q] = b.dataset.a === 'Boş' ? '' : b.dataset.a;
      row.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw();
    });
    box.appendChild(row);
  });
}
function draw() {
  if (!rvImg) return; const f = cv.width / rvG.w, F = Optik.FORM;
  ctx.drawImage(rvImg, 0, 0, cv.width, cv.height);
  if (rvR && rvR.ok && rvR.H) {
    for (let c = 0; c < 6; c++) for (let q = 0; q < 20; q++) { const v = rvR.ans[c][q]; if (!v) continue;
      for (let o = 0; o < 4; o++) { if (v !== '*' && v !== L[o]) continue; const p = Optik.project(rvR.H, ...F.bubble(c, q, o)); ctx.strokeStyle = v === '*' ? '#ff9800' : '#00c853'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0] * f, p[1] * f, 6, 0, 7); ctx.stroke() } }
  }
  if (rvR && rvR.H) { // her bölüm kendi renginde çerçeve + adı: hangisi hangisi, kağıt doğru oturmuş mu
    const px = cv.width / (cv.clientWidth || cv.width), h = F.DX / 2 + 4, cols = ['#1e88e5', '#8e24aa', '#00897b', '#f4511e', '#3949ab', '#43a047'];
    const box = (a, b, label, col) => {
      const c4 = [[a[0] - h, a[1] - h], [b[0] + h, a[1] - h], [b[0] + h, b[1] + h], [a[0] - h, b[1] + h]].map(p => Optik.project(rvR.H, ...p));
      ctx.strokeStyle = col; ctx.lineWidth = 2 * px; ctx.beginPath(); c4.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0] * f, p[1] * f)); ctx.closePath(); ctx.stroke();
      ctx.font = `bold ${9 * px}px sans-serif`; const t = c4[0], w = ctx.measureText(label).width + 4 * px;
      ctx.globalAlpha = .8; ctx.fillStyle = col; ctx.fillRect(t[0] * f, t[1] * f, w, 12 * px); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.fillText(label, t[0] * f + 2 * px, t[1] * f + 9 * px);
    };
    F.subjects.forEach((nm, c) => box(F.bubble(c, 0, 0), F.bubble(c, 19, 3), nm, cols[c]));
    box(F.noBubble(0, 0), F.noBubble(F.NO.digits - 1, 9), 'Öğrenci No', '#6d4c41');
    box(F.nameBubble(0, 0), F.nameBubble(F.NAME.cols - 1, F.NAME.alfa.length - 1), 'Ad Soyad', '#546e7a');
  }
  ctx.strokeStyle = '#e91e63'; ctx.lineWidth = 2; ctx.beginPath(); [0, 1, 2, 3].forEach(i => ctx[i ? 'lineTo' : 'moveTo'](pts[i][0] * f, pts[i][1] * f)); ctx.closePath(); ctx.stroke();
  const px = cv.width / (cv.clientWidth || cv.width); // ekran pikseli → tuval pikseli
  pts.forEach(p => { ctx.fillStyle = 'rgba(233,30,99,.45)'; ctx.beginPath(); ctx.arc(p[0] * f, p[1] * f, 22 * px, 0, 7); ctx.fill(); ctx.fillStyle = '#e91e63'; ctx.beginPath(); ctx.arc(p[0] * f, p[1] * f, 4 * px, 0, 7); ctx.fill() });
}
const cp = e => { const r = cv.getBoundingClientRect(), f = cv.width / rvG.w; return [(e.clientX - r.left) * cv.width / r.width / f, (e.clientY - r.top) * cv.height / r.height / f] };
cv.onpointerdown = e => { if (!rvG) return; const p = cp(e), f = cv.width / rvG.w; let b = -1, bd = 1e9; pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = i } }); if (bd * f < 44 * cv.width / (cv.clientWidth || cv.width)) { drag = b; cv.setPointerCapture(e.pointerId) } };
cv.onpointermove = e => { if (drag >= 0) { pts[drag] = cp(e); draw() } };
cv.onpointerup = () => drag = -1;
$('rr').onclick = () => { if (!rvG) return; rvR = Optik.readWithCorners(rvG, pts); if (rvR.ok && rvR.H) pts = Optik.FORM.corners.map(k => Optik.project(rvR.H, ...Optik.FORM.squares[k])); // oturduğu kareleri göster
  $('rvm').textContent = rvR.ok ? (rvR.warn.length ? 'Uyarılı soruların cevabını aşağıdan seç.' : 'Okundu.') : rvR.why; fixList(); draw() };
$('rok').onclick = () => { const it = items[open]; if (!it || !rvR || !rvR.ok) { $('rvm').textContent = 'Önce kağıdı okut.'; return } it.r = rvR; it.reviewed = true; const nm = Sinav.nameFor(db.sinif, rvR.no) || (rvR.name && Sinav.title(rvR.name)); if (nm) it.name = nm; closeReview(); list() };
$('rx').onclick = () => closeReview();
function closeReview() { open = -1; rvImg = rvG = rvR = null; $('rv').classList.add('hide') }

/* ---------- sınıf listesi (e-Okul PDF) ---------- */
function slInfo() { $('slm').textContent = db.sinif && db.sinif.length ? `— ${db.sinif.length} öğrenci yüklü` : '— yüklenmedi' }
$('sl').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await pdfLib(); const d = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise; let t = '';
    for (let p = 1; p <= d.numPages; p++) t += pdfLines(await (await d.getPage(p)).getTextContent()) + '\n';
    const l = Sinav.parseClassList(t); if (!l.length) { alert('Bu PDF’de öğrenci satırı bulunamadı (e-Okul sınıf listesi olmalı).'); return }
    db.sinif = l; saveDb(); slInfo();
    items.forEach((it, i) => { if (!it.saved && it.r && it.r.no) { const nm = Sinav.nameFor(db.sinif, it.r.no); if (nm) it.name = nm } }); list();
  } catch (err) { alert('PDF okunamadı.') }
};
$('slc').onclick = () => { if (confirm('Sınıf listesi kaldırılsın mı?')) { db.sinif = []; saveDb(); slInfo() } };

/* ---------- sonuçlar ---------- */
const nat = () => Sinav.national(key, exam().lgs); // her sınavın kendi ayarı
function res() {
  const ex = exam(), n = neg();
  $('nt').checked = n;
  let h = '<tr><th>Ad</th>' + C.map(c => `<th>${c.slice(0, 5)}<br><small>D/Y/B</small></th>`).join('') + '<th>Net</th><th>LGS<br><small>tahmini</small></th><th></th></tr>';
  ex.rows.forEach((r, i) => { const s = Sinav.score(key, r.a, n);
    h += `<tr><td>${esc(r.name)}</td>` + s.out.map(o => o.k ? `<td>${o.d}/${o.y}/${o.b}</td>` : '<td>–</td>').join('') + `<td><b>${s.T.toFixed(2)}</b></td><td><b>${Sinav.lgs(key, r.a, n, nat()).toFixed(1)}</b></td><td><button data-i="${i}">✕</button></td></tr>` });
  $('tb2').innerHTML = ex.rows.length ? h : '<tr><td>Bu sınavda henüz okunan kağıt yok.</td></tr>';
  $('tb2').querySelectorAll('button').forEach(b => b.onclick = () => { if (!confirm('Bu öğrencinin sonucu silinsin mi?')) return; ex.rows.splice(+b.dataset.i, 1); saveDb(); exbar(); res() });
  lgsTable();
}
function lgsTable() {
  const v = nat();
  $('lgt').innerHTML = '<tr><th>Ders</th><th>Soru</th><th>Türkiye ort. (net)</th><th>Std. sapma</th></tr>' + C.map((c, i) => { const k = key[i].filter(x => x).length;
    return `<tr><td>${c}</td><td>${k}</td><td><input type="number" step="0.1" data-c="${i}" data-f="mean" value="${v[i].mean.toFixed(2)}"${k ? '' : ' disabled'}></td><td><input type="number" step="0.1" min="0.1" data-c="${i}" data-f="sd" value="${v[i].sd.toFixed(2)}"${k ? '' : ' disabled'}></td></tr>` }).join('');
  $('lgt').querySelectorAll('input').forEach(e => e.onchange = () => { const cur = nat(); exam().lgs = cur.map(x => ({ ...x })); exam().lgs[+e.dataset.c][e.dataset.f] = +e.value; saveDb(); res() });
}
$('lgr').onclick = () => { exam().lgs = null; saveDb(); res() };
$('nt').onchange = () => { db.neg = $('nt').checked; saveDb(); res() };
$('cl').onclick = () => { if (confirm(`“${exam().name}” sınavındaki tüm sonuçlar silinsin mi?`)) { exam().rows = []; saveDb(); exbar(); res() } };
$('ex').onclick = () => {
  const n = neg(); let t = 'Ad;No;' + C.map(c => c + ' D;' + c + ' Y;' + c + ' B;' + c + ' Net').join(';') + ';Toplam net;LGS (tahmini)\n';
  exam().rows.forEach(r => { const s = Sinav.score(key, r.a, n); t += [r.name, r.no || '', ...s.out.flatMap(o => [o.d, o.y, o.b, o.net.toFixed(2).replace('.', ',')]), s.T.toFixed(2).replace('.', ','), Sinav.lgs(key, r.a, n, nat()).toFixed(1).replace('.', ',')].join(';') + '\n' });
  const name = (exam().name.replace(/[^\wçğıöşüÇĞİÖŞÜ -]/g, '') || 'sonuclar') + '.csv';
  if (window.yerelKaydet) yerelKaydet(name, '﻿' + t); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv' })); a.download = name; a.click() }
};

exbar(); slInfo(); list();

/* ---------- rapor ---------- */
let rsec = 'ozet', rstu = 0, rall = false;
function rapor() {
  const ex = exam(), n = neg(), nt = nat();
  const tabs = [['ozet', 'Özet'], ['siralama', 'Sıralama'], ['sorular', 'Sorular'], ['karne', 'Karneler'], ['gelisim', 'Gelişim']];
  let body;
  if (rsec === 'ozet') body = Rapor.ozet(ex, n, nt);
  else if (rsec === 'siralama') body = Rapor.siralama(ex, n, nt);
  else if (rsec === 'sorular') body = Rapor.sorular(ex);
  else if (rsec === 'gelisim') body = Rapor.gelisim(db, n);
  else { rstu = Math.min(rstu, Math.max(0, ex.rows.length - 1));
    body = ex.rows.length ? `<div class="noprint row"><select id="rks">${ex.rows.map((r, i) => `<option value="${i}"${i === rstu ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select><button id="rka">${rall ? 'Tek karneye dön' : 'Tüm karneleri göster / yazdır'}</button></div>` + (rall ? Rapor.karneler(ex, n, nt) : Rapor.karne(ex, rstu, n, nt)) : '<p class="mu">Bu sınavda henüz sonuç yok.</p>' }
  $('rp').innerHTML = `<div class="card noprint"><div class="row rtabs">${tabs.map(([k, t]) => `<button data-r="${k}" class="${k === rsec ? 'on' : ''}">${t}</button>`).join('')}</div><button id="rpp" class="p">Yazdır / PDF</button></div><div class="card rapor">${body}</div>`;
  $('rp').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { rsec = b.dataset.r; rall = false; rapor() });
  $('rpp').onclick = () => yazdir();
  if ($('rks')) $('rks').onchange = e => { rstu = +e.target.value; rall = false; rapor() };
  if ($('rka')) $('rka').onclick = () => { rall = !rall; rapor(); if (rall) yazdir() };
}
function yazdir() { document.title = `${exam().name} – rapor`; window.print() }
window.rapor = rapor;
