# Batch reading, LGS score and reports: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Read a whole class's answer sheets in one pick with automatic sheet finding. Keep several exams. Show an estimated LGS score and class reports.

**Architecture:** Pure logic lives in small browser and node scripts under `www/` (no build step): `sinav.js` (exams, scoring), `optik.js` (finding the sheet and reading the bubbles on a grayscale array) and `rapor.js` (report HTML). `index.html` only wires the UI. Node tests cover the pure files; headless Chrome checks the UI flow.

**Tech Stack:** vanilla JS, Capacitor 9 (Android), node for tests, headless Chrome for UI checks.

**Spec:** `docs/superpowers/specs/2026-12-16-toplu-okuma-ve-rapor-design.md`

## Global Constraints
- Offline only. No new libraries, and no CDN.
- Subject order everywhere: `C=['Türkçe','Sosyal','Din','İngilizce','Matematik','Fen']` ("Sosyal" is İnkılap).
- Form geometry (reference px): bubble centre `x = X0[c] + o*29`, `y = 1483 + q*29.6`, `X0=[602,748,894,1041,1222,1368]`, `o` = 0..3 (A–D), `q` = 0..19.
- LGS weights `W=[4,1,1,1,4,4]`, difficulty `P=[.42,.49,.59,.44,.28,.44]`. Mean net = `P·n − (1−P)·n·0.7/3`, SD = `0.22·n`, where `n` = number of key questions in that subject. Everything is labelled "tahmini".
- Net = D − Y/3 when "3 yanlış 1 doğruyu götürür" is on, otherwise D.
- UI copy is Turkish. Sheet images are never stored.
- The repo is public: no personal data in tests or fixtures.

## Review Focus
- A photo with a table edge or background around the sheet: the lattice fit must ignore stray round blobs. Tested in Task 2 (`clutter`).
- A sheet photographed upside down: it must still read correctly. Tested in Task 2 (`rot180`).
- A sheet cut off at one side (one block missing): it must be flagged ⚠, not read with shifted answers. Tested in Task 2 (`cropped`).
- The same student name in two exams: the progress view matches by trimmed, case-folded name, and duplicates within one exam get a suffix. Tested in Task 4.
- Many exams filling localStorage: saving must catch the quota error and show a message. Tested in Task 1 (`save quota`).

---

### Task 1: Exams store and scoring — `www/sinav.js`

**Files:** Create `www/sinav.js`, `test/test.js`; modify `package.json` (`"test": "node test/test.js"`).

**Interfaces (produces, as globals and in `module.exports`):**
- `Sinav.load(storage) -> {exams:[{id,name,date,key:string[6][20],rows:[{name,a:string[6][20]}]}], cur:id}`. Migrates the old `k`/`r` keys into "Sınav 1".
- `Sinav.save(storage, db) -> true|false` (false on a quota error).
- `Sinav.score(key, a, negative:boolean) -> {out:[{d,y,b,k,net}], T:number}`. Same shape as today's `score()`.
- `Sinav.lgs(key, a, negative, nat?) -> number` (100–500, one decimal; `nat` overrides the defaults).
- `Sinav.national(key, over?) -> [{mean, sd}]` per subject; `over` = `db.lgs` (`[{mean,sd}|null]`, user edits).

- [ ] Step 1: Write tests in `test/test.js`:
  - migration turns `k`/`r` into one exam, keeps the rows, and removes nothing else;
  - `lgs` gives 500 when everything is correct and 100 when everything is blank;
  - `lgs` rises with one more correct Matematik answer and with one more correct Din answer (the Matematik step is bigger);
  - a student exactly at the national mean nets scores between 180 and 280;
  - `save quota`: a storage stub whose `setItem` throws makes it return false.
- [ ] Step 2: Run `npm test` and expect failures.
- [ ] Step 3: Implement. LGS: `SP=50+10(net−mean)/sd`, `TASP=Σ W·SP`; min and max TASP are taken with every net at 0 and every net at full key count; `100+400(TASP−min)/(max−min)`, clamped. Subjects with an empty key are left out.
- [ ] Step 4: `npm test` passes.
- [ ] Step 5: Commit.

### Task 2: Finding the sheet and reading it — `www/optik.js`

**Files:** Create `www/optik.js`, `test/sentetik.js` (synthetic sheet generator), and extend `test/test.js`.

**Interfaces:**
- `Optik.read(g:{w,h,d:Uint8Array gray}) -> {ok:boolean, why:string, ans:string[6][20] ('A'-'D' | '' | '*'), warn:string[], H:number[9] (ref→image), fit:number}`
- `Optik.readWithCorners(g, pts[4]) -> same`: today's manual corners, used for review.
- `Optik.toGray(imageOrCanvas, maxSide=1600) -> g` (browser only).
- `sentetik(opts) -> g`. Options: `{ans, angle, persp, shade, noise, clutter, rot180, cropped, faint:[[c,q]], double:[[c,q]]}`. It draws ring bubbles (r = 9 ref px, with letters as small blobs inside) and filled answers onto a white page with grey background.

Detection algorithm (my design; follow it):
1. Local-mean threshold (`Y < mean·0.75`, window ≈ max side/150).
2. Connected components. Keep round candidates (aspect 0.6–1.6, size near the mode of the candidate sizes).
3. Dominant angle from nearest-neighbour vectors (mod 90°). Rotate the centres. Pitch = median nearest-neighbour distance.
4. Cluster y into rows and x into columns.
5. Fit a 1-D scale and offset of the observed columns against the 24 reference x values, and of the rows against the 20 reference y values. Try the normal and the reversed order (180°). Keep the most inliers.
6. Use the matched pairs for a least-squares homography (DLT). `fit` = median residual ÷ pitch.

If fewer than 70% of the lattice points are matched, or `fit` > 0.25, return `ok:false`.

Reading:
1. Mean darkness in a disk of radius 0.35·pitch around each of the 480 points.
2. Otsu threshold over the 480 scores. If the gap between the two classes is below 25 (out of 255), there are no marks.
3. Mark = score > T. Two or more marks in a question = `*`.
4. A score within ±12% of T adds a warning such as `"Fen 7 soluk"`.

- [ ] Step 1: Tests with `sentetik` and random answers. Expect 120/120 for each of: clean, angle 7°, persp 0.08, shade (gradient 60%), noise 15, clutter, rot180. `double` gives `*` and a warning; `faint` (40% grey) gives a warning; a blank sheet gives all `''` and `ok:true`; `cropped` (Fen block cut off) gives `ok:false`; a random noise image gives `ok:false`. Each read takes < 400 ms in node.
- [ ] Step 2: Run, expect failures.
- [ ] Step 3: Implement.
- [ ] Step 4: `npm test` passes.
- [ ] Step 5: Commit.

### Task 3: Batch reading UI (Oku tab)

**Files:** Modify `www/index.html` (and load `optik.js` and `sinav.js`).

**Interfaces:** consumes `Optik.*`, `Sinav.*`.

- [ ] Step 1: In Oku, add a multi-select input (images and PDF; each PDF page is rendered at scale 2 and counts as one sheet).
  - Process the queue one sheet at a time, `await new Promise(r=>setTimeout(r))` between sheets, with a progress line `"12/28 okunuyor…"`.
  - List rows: `#`, name input (default from the file name without extension; for camera-style names like `IMG_…`, "Öğrenci N"), status ✓ / ⚠ with the reason, and a button "İncele".
  - "İncele" opens the existing canvas. Its corners come from `H`, the marks are drawn, and "Oku" re-reads with `readWithCorners`.
  - "Hepsini kaydet" stores the ✓ and reviewed rows in the current exam (⚠ rows that were not reviewed are skipped, with a count message).
  - The "Cevap anahtarı" mode reads the first sheet into the key.
- [ ] Step 2: Check in headless Chrome: 10 synthetic PNGs (made in the browser with `sentetik` + canvas) plus 1 noise image give 10 ✓ and 1 ⚠, and save 10 rows with the correct answers. Time per sheet is logged.
- [ ] Step 3: Commit.

### Task 4: Exam bar and Sonuçlar

**Files:** Modify `www/index.html`. Extend `test/test.js` (name matching helper `Sinav.nameKey(s)` = trim, collapse spaces, `toLocaleLowerCase('tr')`).

- [ ] Step 1: Test: `nameKey(' Ali  YILMAZ ')===nameKey('ali yılmaz')`. A duplicate name in one exam is saved as "Ali Yılmaz (2)". `lgs` with an override mean higher than the default gives a lower score.
- [ ] Step 2: Implement:
  - The exam bar sits above the tabs: select, "Yeni", "Adını değiştir", "Sil" (with a confirm).
  - The key, the rows and the results follow the selected exam.
  - Sonuçlar gets "Toplam net" and "LGS (tahmini)" columns. The CSV gets the same columns.
  - A quota failure shows "Depolama dolu — eski sınavları sil".
  - A collapsible "LGS ayarları (tahmini)" section in Sonuçlar: per subject inputs for the Türkiye mean net and SD (prefilled from `Sinav.national`), saved to `db.lgs`, plus "Varsayılana dön" and one line explaining the formula.
- [ ] Step 3: `npm test` passes, plus a Chrome check that switching exams swaps the key and the list.
- [ ] Step 4: Commit.

### Task 5: Reports (Rapor tab) and printing

**Files:** Create `www/rapor.js`. Modify `www/index.html` and `www/yerel.js`. Copy `YazdirPlugin.java` and its registration from `~/Documents/ders-planlayicim/android/...`, with the package changed to `com.mathepx.optikokuyucu`. Extend `test/test.js`.

**Interfaces:**
- `Rapor.ozet(exam, neg) -> html`: n; per subject class average net vs Türkiye mean as paired bars; average, highest and lowest total net and LGS score.
- `Rapor.siralama(exam, neg) -> html`
- `Rapor.sorular(exam) -> html`: per subject and question: % correct, most chosen wrong option, `<40%` rows class `zor`.
- `Rapor.karne(exam, i, neg) -> html`: one A4 page: subject D/Y/B/net vs class and Türkiye, wrong questions "Fen 7: B (doğru C)", LGS score.
- `Rapor.gelisim(db, neg) -> html|''`: shown only with ≥2 exams; class average LGS per exam and a per-student row across exams, matched by `nameKey`.

- [ ] Step 1: Tests on a fixture with 3 students:
  - the averages are exact;
  - `sorular` gives the expected % and the most chosen wrong option;
  - `karne` lists exactly the wrong questions;
  - `gelisim` is `''` with one exam.
- [ ] Step 2: Implement.
  - Rapor tab sections: Özet | Sıralama | Sorular | Karneler | Gelişim.
  - "Yazdır / PDF" prints the current section. "Tüm karneleri yazdır" prints one student per page.
  - Print CSS: `@media print` hides the nav and controls; `.sayfa{break-after:page}`.
  - Android: `window.print` → `Yazdir` plugin.
- [ ] Step 3: `npm test` passes. A Chrome check renders every section without errors.
- [ ] Step 4: Commit.

### Task 6: Ship

- [ ] Step 1: `npm test`, `npm run apk`, install with adb, then CDP check on the phone: a batch of 10 synthetic sheets with the time per sheet logged, the Rapor sections, and the print dialog opens.
- [ ] Step 2: Update the README (features and how the LGS score is estimated). Push.
