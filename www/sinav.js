// Sınavlar (her biri kendi anahtarı ve öğrencileriyle), net ve tahmini LGS puanı. Tarayıcıda ve node'da çalışır.
(function (root) {
'use strict';
const C = ['Türkçe', 'Sosyal', 'Din', 'İngilizce', 'Matematik', 'Fen'];
// LGS: katsayılar ve MEB 2025 Merkezî Sınav Raporu'ndaki ortalama güçlük (doğru oranı)
const W = [4, 1, 1, 1, 4, 4], P = [0.42, 0.49, 0.59, 0.44, 0.28, 0.44];
const empty = () => C.map(() => Array(20).fill(''));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toISOString().slice(0, 10);
const newExam = name => ({ id: uid(), name, date: today(), key: empty(), rows: [] });

function load(st) {
  let db = null;
  try { db = JSON.parse(st.getItem('db')) } catch (e) { db = null }
  if (db && Array.isArray(db.exams) && db.exams.length) { if (!db.exams.some(e => e.id === db.cur)) db.cur = db.exams[0].id; return db }
  const ex = newExam('Sınav 1');
  try { // eski sürüm: tek anahtar 'k' ve tek liste 'r'
    const k = JSON.parse(st.getItem('k')), r = JSON.parse(st.getItem('r'));
    if (Array.isArray(k)) ex.key = k;
    if (Array.isArray(r)) ex.rows = r.map(x => ({ name: x.n ?? x.name ?? '', a: x.a }));
  } catch (e) { }
  return { exams: [ex], cur: ex.id, lgs: null };
}
function save(st, db) { try { st.setItem('db', JSON.stringify(db)); return true } catch (e) { return false } }

function score(key, a, neg) {
  let T = 0; const out = C.map((_, c) => {
    let d = 0, y = 0, b = 0, k = 0;
    for (let q = 0; q < 20; q++) { if (!key[c][q]) continue; k++; const v = a[c][q]; if (!v || v === '*') b++; else if (v === key[c][q]) d++; else y++ }
    const net = neg ? d - y / 3 : d; T += net; return { d, y, b, k, net };
  });
  return { out, T };
}
// Türkiye ortalaması ve standart sapma (net) — tahmini; over: kullanıcının girdiği değerler
function national(key, over) {
  return C.map((_, c) => {
    const n = key[c].filter(x => x).length, p = P[c];
    const def = { mean: p * n - (1 - p) * n * 0.7 / 3, sd: 0.22 * n };
    const o = over && over[c];
    return o && o.sd > 0 ? { mean: +o.mean, sd: +o.sd } : def;
  });
}
// MEB yöntemi: SP = 50 + 10·(net − ort)/ss; TASP = Σ katsayı·SP; 100 + 400·(TASP − en küçük)/(en büyük − en küçük)
function lgsFromNets(key, nets, nat) {
  nat = nat || national(key);
  let t = 0, mn = 0, mx = 0;
  C.forEach((_, c) => {
    const n = key[c].filter(x => x).length; if (!n || !(nat[c].sd > 0)) return;
    const sp = v => 50 + 10 * (v - nat[c].mean) / nat[c].sd;
    t += W[c] * sp(nets[c]); mn += W[c] * sp(0); mx += W[c] * sp(n);
  });
  if (mx <= mn) return 100;
  return Math.round(Math.max(100, Math.min(500, 100 + 400 * (t - mn) / (mx - mn))) * 10) / 10;
}
const lgs = (key, a, neg, nat) => lgsFromNets(key, score(key, a, neg).out.map(o => o.net), nat);
const nameKey = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');

const Sinav = { C, W, P, load, save, newExam, score, national, lgs, lgsFromNets, nameKey, empty };
root.Sinav = Sinav;
if (typeof module !== 'undefined') module.exports = { Sinav };
})(typeof window !== 'undefined' ? window : globalThis);
