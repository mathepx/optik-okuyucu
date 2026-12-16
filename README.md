# Optik Okuyucu

Optik cevap kağıdı okuyucu (4–8. sınıflar, 6 ders × 20 soru). Tek HTML sayfası, Android için Capacitor ile paketlenir.

- **Anahtar:** cevap anahtarını elle gir, PDF/metinden yükle ya da doldurulmuş bir kağıttan oku.
- **Oku:** cevap alanının fotoğrafını çek, dört köşeyi eşleştir, işaretleri okut.
- **Sonuçlar:** doğru/yanlış/boş ve net (isteğe bağlı 3 yanlış 1 doğruyu götürür), CSV olarak dışa aktar.

Veriler yalnızca cihazda (localStorage) saklanır.

## APK derleme

```sh
npm install
JAVA_HOME=/path/to/jdk21 npm run apk
# çıktı: android/app/build/outputs/apk/debug/app-debug.apk
```
