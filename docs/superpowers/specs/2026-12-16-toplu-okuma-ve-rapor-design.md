# Batch sheet reading, LGS score and reports: design

Date: 2026-12-16. The user's requests: "add my students' answer sheets in bulk, read them really stable and efficient", "results in LGS exam style", "compare averages with the results' averages". The user handed the "how" to me ("improve the APK with your knowledge").

## Why
The teacher runs LGS practice exams (denemeler) for a class. Today every sheet is read one by one, with four corners dragged by hand, and the only output is one results table. The teacher wants to read a whole class's sheets in one go and get LGS-style scores and reports: how each student compares with the class and with Türkiye, and which questions the class struggled with.

## Goals
- Several exams, each with its own key and students. Existing data becomes the first exam.
- Pick many photos and/or PDF pages at once. Each sheet is found and read automatically, with no corner dragging. Only doubtful sheets need a look.
- Stable reading: each sheet is judged against its own empty bubbles (lighting, pencil and pen independent). Double or faint marks are flagged, never guessed silently.
- Efficient: about 1 s per sheet on the phone, a progress display, and the UI stays usable.
- LGS-style estimated score (100–500) plus reports: class summary, ranking, question analysis, printable student report cards, comparison across exams, CSV.

## Non-goals
- Reading handwritten names (names come from editable fields).
- Cloud sync or storing sheet images.
- The exact official LGS score. That needs MEB's national standard deviations, which are not published.

## Anti-goals
- A wrong answer recorded silently. Uncertainty must be flagged.
- A slow or frozen UI during batch reading.

## Approaches considered (LGS score)
- **A. Estimated LGS score (chosen):** the MEB method. SP = 50 + 10·(net − national mean) / SD. Weights: Türkçe, Matematik, Fen ×4; İnkılap, Din, İngilizce ×1. Scaled to 100–500 between the TASP at all nets 0 and the TASP at all nets full. National means come from the MEB 2025 LGS report (average difficulty p: Türkçe .42, İnkılap .49, Din .59, İngilizce .44, Matematik .28, Fen .44). Mean net ≈ p·n − ((1−p)·n·0.7)/3. SD ≈ 0.22·n (my estimate). The means and SDs are editable in "LGS ayarları". Everything is labelled "tahmini".
- B. Weighted-net score 100 + 400·(weighted net / 270): simple, but ignores subject difficulty.
- C. Class-based standardization: unstable for 25–30 students. Rejected.

## Approaches considered (finding the sheet)
- **Bubble-lattice fit (chosen):** binarize, find bubble-sized round components, then fit the known form lattice (6 blocks × 4 options × 20 rows, geometry from the existing X0/DX/Y0/DY constants) with a homography. This works without a printed border and tolerates rotation, perspective and partial shading.
- Border/corner-mark detection: depends on form features I haven't seen. Kept only as a fallback idea.
- Manual corners for every sheet (today): too slow. Kept as the review/fix tool.

## Design
- **Data:** `exams[{id,name,date,key[6][20],rows[{name,a[6][20]}]}]` plus the current exam id, in localStorage. Old `k`/`r` are migrated to "Sınav 1".
- **Exam bar** on top: select, new, rename, delete.
- **Tabs:** Anahtar, Oku, Sonuçlar, Rapor.
- **Oku (batch):**
  - Multi-select images/PDF. A queue runs sequentially, yielding between sheets.
  - Per sheet: decode a downscaled copy → find the lattice → measure the darkness of each bubble's inner disk.
  - The per-sheet threshold comes from the score distribution (Otsu over all 480 bubbles).
  - Per question: one clearly dark bubble = answer, none = blank, two or more = `*` (double).
  - Flags: lattice not found or poor fit, double marks, marks near the threshold.
  - Result list: name field (default "Öğrenci N" / file name), ✓ or ⚠ with reason, tap to review on the canvas with the existing corner tool and green/orange marks, then re-read.
  - "Kaydet" adds the ✓ and reviewed sheets to the current exam.
  - The single-photo flow stays as the review screen. The "Cevap anahtarı" mode stays.
- **Sonuçlar:** the existing table plus a total net and an LGS score column.
- **Rapor:**
  1. Summary: n, average net per subject vs Türkiye mean (paired bars), average/highest/lowest net and score.
  2. Ranking.
  3. Question analysis: % correct per question, most chosen wrong option, <40% highlighted.
  4. Student report card: subject nets vs class and Türkiye, D/Y/B, wrong questions with the correct answer, score. Printable on A4, one or all students, through the Android print service (YazdirPlugin pattern from Ders Planlayıcım).
  5. Progress across exams (matched by student name) when there are ≥2 exams.
  6. CSV export.
- **Charts:** plain HTML/CSS/SVG, no library.
- **Testing:** a synthetic sheet generator from the form geometry (fills, rotation, perspective, shading, noise), with lattice fit and reading tested in headless Chrome; scoring tested in node. Final tuning needs a real filled sheet from the user.

## Left to the builder
File split, exact thresholds, the visual layout of the report pages.
