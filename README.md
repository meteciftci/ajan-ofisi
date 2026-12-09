# Ajan Ofisi

Bu bilgisayarda çalışan yönetim arayüzü: proje seç, lead başlat, alt ajanları izle.

## Kurulum (başka bir bilgisayarda)

Gerekenler: Node.js 20+, git, Claude Code (abonelikle `claude auth login`). Bu klasörü bilgisayara kopyala ya da klonla, sonra:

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
- Limitler `ai-limits` eklentisinin kaydından, Codex/agy odaları `.sidekicks-runs` klasöründen okunur.
- Konuşma kaydı `data/` altında tutulur (Git dışı). Sunucu kapanırsa çalışan ajanlar durur.
- Ofis 3D'dir (Three.js): ajanlar kedi olarak görünür; sürükle her yöne döndürür, tekerlek yakınlaştırır. Kediye tıklayınca yüz yüze görünüme geçilir ve kartı açılır (onay ver/reddet, raporu oku); Esc ofise döndürür. İşi biten kedi molaya çıkar: kahve, telefon, kitap, konsol oyunu, uyku, tırmalama ya da sadece sıkılma. Bazen molayı kendi masasında yapar; müdür de seni beklerken masasında oyalanır. Arayüzde lead'e "Müdür" denir: "Müdür işe al" oturum açar, "Müdürü kov" kapatır. Sahnede 6 alt ajan masası vardır; fazlası Açık ajanlar listesinde görünür.
- Panolar tıklanır: beyaz tahta lead'in yapılacaklar listesi, mantar pano ajan görevleri, sunucu dolabı Git durumu (sağ üstteki düğmeler de açar).
- Zor bir iş bitince (10+ araç ya da 2 dakikadan uzun) ve yapılacaklar tamamlanınca konfeti; 3 dakikayı aşan işte kedi terler, hata alan başını masaya koyar; yan yana gelen kediler sohbet eder.
- Hoparlör düğmesi sesleri açar (miyav, klavye, kutlama); varsayılan kapalıdır.
- Zil düğmesiyle tarayıcı bildirimi açılır: sekme arkadayken onay isteği ve biten iş haber verilir.
