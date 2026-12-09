# Ajan Ofisi

Bu bilgisayarda çalışan yönetim arayüzü: proje seç, lead başlat, alt ajanları izle.

## Çalıştırma

    npm start

Terminalde yazılan `?t=` bağlantısını tarayıcıda aç. Ön koşul: `claude auth login`.
`~/Projects` altındakiler hazır listelenir; ev klasöründen başka klasör "+ Klasör ekle" ile eklenir (`OFIS_ROOT`, `OFIS_PORT` ile varsayılanlar değişir).
Eski bir oturuma tıklamak yalnız konuşmayı gösterir; sürdürmek için "Devam et".

## Bilinmesi gerekenler

- Lead, projenin ve kullanıcının Claude ayarlarıyla çalışır; izin isteyen araçlar ekrana düşer.
- Limitler `ai-limits` eklentisinin kaydından, Codex/agy odaları `.sidekicks-runs` klasöründen okunur.
- Konuşma kaydı `data/` altında tutulur (Git dışı). Sunucu kapanırsa çalışan ajanlar durur.
- Ofis 3D'dir (Three.js): sürükle döndürür, tekerlek yakınlaştırır, isim etiketine tıklayınca ayrıntı açılır. "2D görünüm" kart düzenine döner. Sahnede en çok 12 alt ajan masası vardır; fazlası Ajanlar listesinde görünür.
