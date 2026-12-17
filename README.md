# Masaüstü Bitki

Sen çalıştıkça büyüyen, dikkatin dağılınca solan pixel art bir saksı bitkisi. Windows'ta görev çubuğunun, macOS'ta Dock'un hemen üstünde yaşar.

<p align="center">
  <img src="docs/menu.png" width="200" alt="Menü">
  <img src="docs/soldu-an.png" width="200" alt="Bitki solduğunda">
  <img src="docs/menu-hikaye-bahce.png" width="200" alt="Hikâye sayfası">
  <img src="docs/menu-saksi-onay.png" width="200" alt="Yeni saksı">
</p>

<p align="center"><img src="docs/turler.png" width="600" alt="Türler: kaktüs, ayçiçeği, niwaki; sağlıklı ve solgun"></p>

- Öndeki uygulama "çalışma" listesindeyse her dakika bitki büyür ve sağlığı artar.
- Pencere başlığında Instagram, YouTube, TikTok gibi bir kelime geçerse büyüme durur, sağlık düşer. Sağlık 40'ın altına inince bitki solar, 60'ın üstüne çıkınca canlanır.
- Bitki asla ölmez. Ceza yalnızca solmak; işine dönünce toparlanır.
- Klavye ve fare 3 dakikadan uzun kullanılmazsa sayaç durur. Uygulamayı açık bırakmak bitkiyi büyütmez.
- Dört tür var: pembe çiçek, kaktüs, ayçiçeği ve niwaki. Tam çiçek açan bitki bahçene taşınır, yeni bir saksıyla devam edersin.

## Gizlilik

**Hiçbir veri bilgisayarından çıkmaz.** Uygulama internete bağlanmaz.

- **Ekran görüntüsü alınmaz.**
- Birkaç saniyede bir yalnızca **öndeki pencerenin başlığı** ve **uygulamasının adı** (Windows'ta dosya adı, ör. `Code.exe`; macOS'ta ör. `Code`) okunur. Bu bilgi anında listelerle karşılaştırılır ve **hiçbir yere kaydedilmez**.
- Diske yazılan tek şey bitkinin durumudur (`durum.json`): türü, toplam odak süresi, sağlık, solgun olup olmadığı, ekrandaki yeri, son sulama zamanı ve Hikâye sayfası için birkaç toplam (dikkat dağıtıcıda geçen toplam süre, kaç kez solduğu ve sulandığı, aşamalara ulaştığı günler, tamamlanan bitkiler). Hangi uygulamayı ya da siteyi açtığın kaydedilmez.
- Menüdeki "Ekle: …" düğmesi, menüyü açmadan önceki öndeki uygulamanın yalnızca adını, sen bastığında ayar dosyasına yazar.
- **Windows:** Pencere bilgisini okumak için arka planda gizli bir PowerShell süreci çalışır. Bu süreç yalnızca Windows'un `GetForegroundWindow`, `GetWindowText` ve `QueryFullProcessImageName` işlevlerini çağırır.
- **macOS:** Birkaç saniyede bir sistemin `osascript` aracı çalışır ve yalnızca öndeki uygulamanın adını (`NSWorkspace`) ve pencere başlığını (`CGWindowListCopyWindowInfo`) okur. macOS, başka uygulamaların pencere başlıklarını okumak için **Ekran Kaydı** iznini ister. İznin adı böyle olsa da uygulama ekranı kaydetmez ve görüntü almaz; yalnızca başlık metnini okur. İzin vermezsen bitki yalnızca uygulama adlarıyla çalışır (bkz. [macOS](#macos)).
- Kodun tamamı açık: okuma işi [src/foreground.js](src/foreground.js) dosyasında.

## Kurulum ve çalıştırma

[Node.js](https://nodejs.org) (18 ya da üstü) gerekir. Windows ve macOS'ta aynı komutlar:

```sh
npm install
npm start
```

| Komut | Ne yapar |
| --- | --- |
| `npm start` | Uygulamayı açar |
| `npm run dev` | Geliştirici modunda açar (ayar dosyasına yazmadan) |
| `npm test` | Otomatik testi çalıştırır; gerçek bitkine dokunmaz, ekran görüntülerini `test-out/ekran/` klasörüne kaydeder |
| `npm run dist:win` | Windows kurulum dosyası ve taşınabilir sürüm üretir (`dist/`) |
| `npm run dist:mac` | macOS için Apple Silicon ve Intel `.dmg` üretir (`dist/`). Mac üzerinde çalıştırılmalı |
| `npm run ikon` | `build/icon.png` uygulama ikonunu sprite'tan yeniden üretir |
| `npm run sprite` | Kaktüs, ayçiçeği ve niwaki sprite'larını yeniden üretir |

## Kullanım

- **Menü:** Bitkiye tıkla (ya da Windows'ta sistem tepsisindeki, macOS'ta menü çubuğundaki simgeye). Bitkinin hemen üstünde pixel art bir menü açılır; dışına tıklayınca ya da Esc ile kapanır. Üst kısımda bitkinin portresi, türü ve aşaması; altında:
  - **Can:** 10 kalp, her biri 10 can
  - **Odak:** toplam odak süresi, sonraki aşamaya bölmeli doluluk çubuğu ve kalan süre
  - O anki durum: çalışıyorsun, dikkat dağıtıcı, sayılmıyor, boştasın ya da duraklatıldı, yanında öndeki uygulamanın adı
- **Ana sayfa:**
  - **Sula:** Cana +10 ekler, 30 dakikada bir kullanılabilir.
  - **Duraklat / Devam et:** Sayacı durdurur.
  - **Hikâye:** Bu saksının kaçıncı günü, toplam odak ve dikkat süresi, kaç kez solduğu ve sulandığı, her aşamaya kaçıncı günde ulaştığı ve bahçendeki tamamlanmış bitkiler.
  - **Yeni saksı:** Pembe çiçek, kaktüs, ayçiçeği ya da niwaki seç. Bitki tam çiçekteyse bahçeye taşınır ve yeni saksı hemen başlar; henüz büyüyorsa önce onay ister, çünkü ilerleme sıfırlanır.
  - **Ayarlar:** Listeler, Ses, Boyut, ayar dosyası ve klasörü, Çıkış. Kurulu sürümde "Açılışta başlat" da burada. macOS'ta başlık izni yoksa "Başlık izni" düğmesi de görünür.
  - **Geliştirici:** Modu açıp kapatır ve test kısayollarını gösterir (bkz. aşağısı).
- **Listeler (Ayarlar > Listeler):** Çalışma uygulamalarını ve dikkat dağıtıcı kelimeleri dosyayı açmadan düzenle. "Ekle: Photoshop" gibi düğme, menüyü açmadan önce öndeki uygulamayı tek tıkla çalışma listesine ekler. Dikkat dağıtıcı kelimeyi kutuya yazıp Ekle'ye bas. Her öğenin yanındaki x listeden çıkarır.
- **Sürükle:** Bitkiyi fareyle tutup istediğin yere taşı. Bıraktığın yerden görev çubuğuna (macOS'ta Dock'un üstüne) düşer ve orada kalır.
- **Tepkiler:** Fareyi üstüne getirince saksı gülümser ve kalpler çıkar. Dikkat dağıtıcı açılınca saksının yüzü endişelenir, üstünde yanıp sönen bir "!" balonu belirir ve kısa bir uyarı sesi çalar. Bitki solduğunda kırmızı parlar, sarsılır, yaprakları dökülür, kırık kalp balonu çıkar ve saksı ağlar. Aşama atlarken, canlanınca ve sulayınca da kısa sesler çalar; sesi Ayarlar > Ses ile kapatabilirsin.

## Ayar dosyası

Konum: Windows'ta `%APPDATA%\masaustu-bitki\ayarlar.json`, macOS'ta `~/Library/Application Support/masaustu-bitki/ayarlar.json` (menüden Ayarlar > Dosyayı aç). Bir metin düzenleyiciyle değiştirip kaydetmen yeterli; uygulamayı yeniden başlatmak gerekmez. Dosyada yazım hatası olursa uygulama eski ayarlarla devam eder ve bildirim gösterir.

```json
{
  "calismaUygulamalari": ["Code.exe", "Photoshop.exe", "Adobe Premiere Pro.exe", "Figma.exe"],
  "calismaBasliklari": [],
  "dikkatDagiticilar": ["instagram", "youtube", "tiktok", "twitter", "x.com"],
  "asamaDakikalari": [0, 30, 120, 360, 720],
  "bostaSiniriDakika": 3,
  "boyut": 3,
  "gelistiriciModu": false,
  "gelistiriciHizi": 60,
  "ses": true
}
```

| Alan | Açıklama |
| --- | --- |
| `calismaUygulamalari` | Öndeki uygulama bunlardan biriyse çalışma sayılır. Windows'ta dosya adı (`.exe` yazmak isteğe bağlı; Görev Yöneticisi > Ayrıntılar sekmesinde görünür), macOS'ta menü çubuğundaki ad (macOS'ta varsayılan liste `Code`, `Adobe Photoshop`, `Adobe Premiere Pro`, `Figma`). Büyük/küçük harf fark etmez; `Adobe Photoshop`, `Adobe Photoshop 2025` ile de eşleşir. En kolayı menüdeki "Ekle" düğmesi. |
| `calismaBasliklari` | Pencere başlığında bu kelimelerden biri geçerse çalışma sayılır. Tarayıcıda kullandığın araçlar için, ör. `"Google Docs"`. |
| `dikkatDagiticilar` | Pencere başlığında ya da uygulama adında bunlardan biri geçerse dikkat dağıtıcı sayılır. Bu liste önce kontrol edilir; tarayıcı çalışma listesinde olsa bile YouTube sekmesi dikkat dağıtıcıdır. |
| `asamaDakikalari` | Tohum, filiz, fide, tomurcuk ve çiçek için gereken toplam odak (dakika). 5 sayı, ilki 0, artan sırada. |
| `bostaSiniriDakika` | Klavye ve fare bu kadar dakika kullanılmazsa sayaç durur. |
| `boyut` | Bir sprite pikselinin ekrandaki boyu (2–6). |
| `gelistiriciModu` | Hızlandırılmış mod. |
| `gelistiriciHizi` | Geliştirici modunda zaman çarpanı. 60: gerçek 1 dakika, bitki için 1 saat. |
| `ses` | Solma, uyarı, aşama ve sulama sesleri. |

İki listede de olmayan uygulamalar nötrdür: ne büyütür ne soldurur.

Not: Tarayıcılar sekme başlığında site adresini değil sayfanın adını gösterir. X (Twitter) sekmelerinin başlığı genellikle "Ana sayfa / X" gibidir, yani `x.com` kelimesi her zaman yakalamaz.

## Geliştirici modu (test ve time-lapse için)

Menüden ya da `"gelistiriciModu": true` ile açılır. Açıkken:

- Kontrol her saniye yapılır ve süre `gelistiriciHizi` kadar hızlanır. Varsayılan 60 ile çiçeğe 12 dakikada ulaşılır. Instagram açıldığında tam sağlıklı bitki yaklaşık 30 saniyede solar.
- Solma anını birkaç saniyede çekmek için `gelistiriciHizi` değerini 300 yap: bitki yaklaşık 7 saniyede solar, ama büyüme de 5 kat hızlanır.
- Menüdeki **Geliştirici** sayfasında *Hemen solsun*, *İyileştir*, *Sonraki aşama* ve *Tohuma dön* düğmeleri çalışır.
- Sula'nın 30 dakika bekleme süresi kalkar.

## Dosyalar

| Dosya | İçerik |
| --- | --- |
| `src/main.js` | Pencereler, menü paneli, zamanlayıcı, sürükleme |
| `src/panel.html`, `src/panel.css`, `src/panel.js` | Bitkinin üstündeki pixel art menü |
| `src/plant.js` | Kurallar: sınıflandırma, büyüme, sağlık, solma |
| `src/config.js` | Ayar ve durum dosyaları |
| `src/foreground.js` | Öndeki pencereyi okur (Windows: PowerShell, macOS: osascript) |
| `src/renderer.js`, `src/particles.js` | Çizim ve animasyonlar |
| `src/selftest.js` | `npm test` |
| `assets/sprites/` | 48×48 sprite'lar. Pembe çiçek kökte (`assets/sprite_ciz.py` ile üretilir), diğer türler `kaktus/`, `aycicegi/`, `niwaki/` klasörlerinde (`node assets/tur_ciz.js` ile üretilir, ek paket gerekmez; önizleme `assets/onizleme_turler.png`) |
| `assets/fonts/` | Menü yazı tipi Pixellari ve lisansı |
| `scripts/ikon.js`, `build/icon.png` | Uygulama ikonu |
| `docs/` | README görselleri |

## macOS

- Bitki Dock'un üstünde durur, Dock'ta simgesi görünmez; menü çubuğunda küçük bir simgesi olur.
- **Pencere başlıkları için Ekran Kaydı izni:** Tarayıcıda açık Instagram ya da YouTube'u tanımak için bitkinin pencere başlıklarını okuması gerekir. macOS bunu Ekran Kaydı iznine bağlar. İzin yoksa bir kez bildirim çıkar ve menüde Ayarlar > **Başlık izni** düğmesi görünür; düğme Sistem Ayarları > Gizlilik ve Güvenlik > Ekran ve Sistem Ses Kaydı sayfasını açar. Orada Masaüstü Bitki'yi (`npm start` ile çalıştırıyorsan Terminal'i) aç ve uygulamayı yeniden başlat.
- İzin vermezsen bitki yalnızca uygulama adıyla çalışır: çalışma uygulamaları büyütür, ama tarayıcıdaki siteler ayırt edilemez.
- `npm run dist:mac` imzasız bir `.dmg` üretir. İlk açılışta macOS uyarırsa uygulamaya sağ tıklayıp **Aç** de.

## Lisans

Kod [MIT](LICENSE) lisanslıdır. Menüdeki [Pixellari](https://github.com/zedseven/Pixellari) yazı tipi Zacchary Dempsey-Plante'ye aittir ve [SIL Open Font License 1.1](assets/fonts/OFL.txt) ile dağıtılır.
