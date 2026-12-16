# Optik Okuyucu

Optik cevap kağıdı okuyucu: **OPTİK-7108 "Ortaokul Grubu Cevap Kâğıdı"** (6 ders × 20 soru, LGS biçimi). Android için Capacitor ile paketlenir; her şey cihazda çalışır, internet gerekmez.

- **Anahtar:** elle gir; bir ya da birden çok PDF, PNG, JPG dosyasından yükle (taranmış dosyalar cihazda OCR ile okunur) ya da doldurulmuş bir kağıttan oku.
- **Toplu okuma:** bir sınıfın tüm fotoğraflarını ya da tarayıcı PDF'ini birlikte seç. Kağıt, üzerindeki siyah karelerden bulunur (eğik, yan, ters, küçük çekilmiş fotoğraflar da olur). Her kağıt için ✓ / ⚠ / ✗.
  - Açık kurşun kalem işaretleri sayılır; silinmiş eski cevap ile gerçek çift işaret, öğrencinin olağan işaret koyuluğuna göre ayrılır.
  - Öğrenci no, kitapçık ve **ad soyad** (kağıttaki harf kabarcıkları) okunur. e-Okul sınıf listesi PDF'i yüklenirse ad, öğrenci numarasından gelir.
  - İnceleme: uyarılı soru fotoğraftan büyütülüp gösterilir, A/B/C/D/Boş ile seçilir; bölümler (Türkçe…Fen, Öğrenci No, Ad Soyad) çerçeveyle gösterilir; köşeler elle sürüklenirse en yakın karelere oturur.
- **Sınavlar:** birden çok sınav; her birinin kendi anahtarı, sonuçları ve LGS ayarları.
- **Sonuçlar:** ders ders doğru/yanlış/boş, net, **tahmini LGS puanı**, CSV.
- **Raporlar:** sınıf özeti (sınıf ve Türkiye ortalaması), sıralama, soru analizi, öğrenci karnesi (yazdır / PDF), sınavlar arası gelişim.

**Tahmini LGS puanı:** MEB yöntemi: standart puan 50 + 10·(net − ort.)/ss, katsayılar Türkçe/Matematik/Fen 4, diğerleri 1, sonra 100–500 aralığına ölçekleme. Ortalamalar MEB 2025 LGS doğru oranlarından tahmin edilir ve uygulamada değiştirilebilir. MEB'de 100, Türkiye'deki en düşük adayındır; 3 yanlış 1 doğruyu götürdüğü için net eksiye iner. Bu yüzden tahminde 100 = tüm cevaplar yanlış, 500 = tümü doğru; boş kağıt ≈ 200. Gerçek puan, sınavdan sonra MEB'in açıkladığı en düşük ve en yüksek değerlere bağlıdır.

Veriler (öğrenci adları dahil) yalnızca cihazda saklanır, hiçbir yere gönderilmez.

## Test

```sh
npm test   # okuyucu (sentetik kağıtlar), puan hesabı, raporlar
```

## APK derleme

```sh
npm install
JAVA_HOME=/path/to/jdk21 npm run apk
# çıktı: android/app/build/outputs/apk/debug/app-debug.apk
```

## Üçüncü taraf

- [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174 — Apache-2.0
- [Tesseract.js](https://github.com/naptha/tesseract.js) 5 ve tesseract.js-core — Apache-2.0; Türkçe dil verisi [tessdata](https://github.com/tesseract-ocr/tessdata_best) — Apache-2.0
