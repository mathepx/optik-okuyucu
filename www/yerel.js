// Android (Capacitor) köprüsü. Tarayıcıda hiçbir şey yapmaz.
// CSV: önbelleğe yazılır, Android paylaş menüsü açılır. Geri tuşu: uygulamadan çıkar.
(() => {
const C = window.Capacitor;
if (!C?.isNativePlatform?.()) return;
const P = C.Plugins;
window.yerelKaydet = async (ad, metin) => {
  try {
    const { uri } = await P.Filesystem.writeFile({ path: 'paylas/' + ad, data: metin, encoding: 'utf8', directory: 'CACHE', recursive: true });
    await P.Share.share({ title: ad, files: [uri], dialogTitle: 'Kaydet ya da paylaş' });
  } catch (e) { if (!/cancel/i.test(e?.message || '')) alert('Dosya kaydedilemedi.'); }
};
P.App.addListener('backButton', () => P.App.exitApp());
})();
