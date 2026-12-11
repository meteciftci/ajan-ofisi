# Ajan Ofisi

Bu bilgisayarda çalışan yönetim arayüzü: proje seç, lead başlat, alt ajanları izle.

## Kurulum (başka bir bilgisayarda)

Gerekenler: Node.js 20+ ve Claude Code (abonelikle `claude auth login`). İsteğe bağlı: git, Codex, Antigravity (`agy`) ve sidekicks eklentisi. Kurulum hangilerinin kurulu ve giriş yapılmış olduğunu listeler, eksikler için komutu yazar; kendisi kurmaz ve giriş yapmaz. Aynı listeyi sonradan `ofisi-baslat kontrol` verir. Bu klasörü bilgisayara kopyala ya da klonla, sonra:

- macOS / Linux: `./kur.sh`
- Windows: `kur.cmd` (çift tıklanabilir)

Kurulum bağımlılıkları indirir ve `ofisi-baslat` komutunu ekler. Komut sunucuyu açar ve varsayılan tarayıcıda ofisi gösterir; zaten çalışıyorsa yalnız tarayıcıyı açar. Terminali kapatınca ya da Ctrl+C ile durur.

Projeler varsayılan olarak ev dizinindeki `Projects` klasöründen listelenir (`OFIS_ROOT` ile değişir); başka klasörler arayüzden eklenir.

## Çalıştırma

    npm start

Terminalde yazılan `?t=` bağlantısını tarayıcıda aç. Ön koşul: `claude auth login`.
`~/Projects` altındakiler hazır listelenir; ev klasöründen başka klasör "+ Klasör ekle" ile eklenir (`OFIS_ROOT`, `OFIS_PORT` ile varsayılanlar değişir).
Eski bir oturuma tıklamak yalnız konuşmayı gösterir; sürdürmek için "Devam et".

## Bilinmesi gerekenler

- Lead, projenin ve kullanıcının Claude ayarlarıyla çalışır; izin isteyen araçlar ekrana düşer.
- Kullanım limitleri 5 dakikada bir her aracın kendisinden okunur (Claude: Agent SDK'nın deneysel kullanım sorgusu, Codex: `codex app-server`, Gemini: `agy -p /usage`); model çağrılmaz, eklenti gerekmez. Kurulu olmayan araç görünmez.
- Konuşma kaydı `data/` altında tutulur (Git dışı). Sunucu kapanırsa çalışan ajanlar durur.
- Ofis 3D'dir (Three.js): ajanlar kedi olarak görünür; sürükle her yöne döndürür, tekerlek yakınlaştırır. Kediye tıklayınca yüz yüze görünüme geçilir ve kartı açılır (onay ver/reddet, raporu oku); Esc ofise döndürür. İşi biten kedi molaya çıkar: kahve, telefon, kitap, konsol oyunu, uyku, tırmalama ya da sadece sıkılma. Bazen molayı kendi masasında yapar; müdür de seni beklerken masasında oyalanır. Arayüzde lead'e "Müdür" denir: "Müdür işe al" oturum açar, "Müdürü kov" kapatır. Sahnede 6 alt ajan masası vardır; fazlası Açık ajanlar listesinde görünür.
- Panolar tıklanır: beyaz tahta lead'in yapılacaklar listesi, mantar pano ajan görevleri, sunucu dolabı Git durumu (sağ üstteki düğmeler de açar).
- Zor bir iş bitince (10+ araç ya da 2 dakikadan uzun) ve yapılacaklar tamamlanınca konfeti; 3 dakikayı aşan işte kedi terler, hata alan başını masaya koyar; yan yana gelen kediler sohbet eder.
- Hoparlör düğmesi sesleri açar (miyav, klavye, kutlama); varsayılan kapalıdır.
- Zil düğmesiyle tarayıcı bildirimi açılır: sekme arkadayken onay isteği ve biten iş haber verilir.

## Meowdesk (masaüstü, geliştirme aşamasında)

Planı [docs/grill/meowdesk-masaustu.md](docs/grill/meowdesk-masaustu.md). İki mod var: 3D ofis ve terminal. Proje ekle, Claude / Codex / agy / düz terminal aç, onayları karttan ver. Projede ilk açılan ajan ofiste Müdür olur. İlk açılışta kurulum ekranı araçları ve girişleri denetler; ayarlardan model, izin modu, kendi ajanın, bildirim ve tema seçilir. macOS'ta denendi.

Müdür ana klasörde, işçiler kendi git worktree'sinde (`~/.meowdesk/worktrees`) çalışır; kapatılabilir. Değişiklikleri inceleyip satırlara yorum yazar, ana dala alır ya da atarsın. Ana dala alınan ya da içinde alınmamış iş kalmayan worktree kendiliğinden silinir.

**Müdürü işe al** düğmesiyle Claude, Codex ya da Antigravity'yi, modelini ve eforunu seçersin. Müdür işçi ajan açar, bekler, raporunu ve farkını okur, ek talimat gönderir ve ofisteki yapılacaklar tahtasını yazar. Yeni ajan açarken onayını ister (Ayarlar'dan proje bazında kapatılabilir) ve ayarlardaki eş zamanlı ajan sınırını aşamaz; ana dala almayı yalnız sen yaparsın.

Claude, OpenAI ve Gemini adları ve işaretleri sahiplerine aittir; yalnız ilgili aracı tanıtmak için kullanılır. İşaret çizimleri [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT) paketindendir.

    cd app && npm install && npm start

Pencereyi kapatmak ajanları durdurmaz; menü çubuğundaki 🐱 üzerinden çıkılır. Codex ilk açılışta uygulamanın kancaları için güven ister.
