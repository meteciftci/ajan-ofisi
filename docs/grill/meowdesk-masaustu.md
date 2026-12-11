# Meowdesk (Ajan Ofisi) masaüstü uygulaması

**Durum:** tamamlandı (2026-12-11). **Derinlik:** derin. **Bakış:** genel.

## Kararlar

| # | Soru | Karar | Gerekçe |
| - | - | - | - |
| 1 | Asıl fark / amaç | Kişisel araç; açık kaynak paylaşım yan ürün | Kullanıcının seçimi |
| 2 | Hangi ajanlar | Her terminal ajanı | Kullanıcının seçimi |
| 3 | Ajanlar nasıl sürülecek | Gerçek CLI gömülü terminalde, durum kancalardan (Agent SDK değil) | Abonelik kullanımı için koşullara en yakın yol |
| 4 | İlk paylaşılan sürüm | Paketleme, ilk açılış, ayarlar ve paralel worktree + diff | Kullanıcının seçimi |
| 5 | Ana ekran | İki mod: tam ofis ve tam terminal | Kullanıcının seçimi |
| 6 | Paralel ajanı kim açar | Kullanıcı ve Müdür | Tek muhatap alışkanlığı korunur |
| 7 | Onaylar | Mümkün olan araçta karttan, diğerlerinde terminalden | Mevcut deneyim korunur |
| 8 | Ayrıntılı durum | Claude, Codex, agy | Kullanılan üç araç |
| 9 | Pencere kapanınca | Tepside devam; tam çıkışta durur, aracın resume özelliğiyle sürer | Az işle günlük ihtiyaç |
| 10 | Kabuk | Electron (node-pty, xterm.js) | Mevcut Node kodu taşınır |
| 11 | Platform | Önce imzalı macOS, Windows sonra; kod iki platforma göre | Her gün macOS'ta sınanır |
| 12 | Diff | Gör, satıra yorum yazıp ajana yolla, ana dala al, worktree'yi temizle | Paralel çalışma döngüsü |
| 13 | Worktree | Müdür ana klasörde, işçiler varsayılan olarak ayrı worktree'de (kapatılabilir) | Dosya çakışmasını önler |
| 14 | Müdür'ün ajan açması | Karttan onay + eş zamanlı sınır; proje bazında onay kapatılabilir | Limit kontrolü |
| 15 | Ofis düzeni | Proje başına ofis; bekleyen diğer projeler üst çubukta işaretli | Mevcut sahne az değişir |
| 16 | sidekicks | Eklenti desteği kalkar | Tek mekanizma |
| 17 | Müdür'ün yetkisi | Ajan aç, bekle, raporunu ve diff'ini oku, ek talimat gönder | sidekicks döngüsünün karşılığı |
| 18 | Görünürlük | Her ajan canlı terminalde izlenir, araya girilebilir; kartta görev, ara mesajlar ve sonuç sırayla görünür | sidekicks'te ara adımlar görünmüyordu |
| 19 | Eksik araç | Resmi kurulum komutu gösterilir, düğmeyle gömülü terminalde çalışır; girişte aracın kendi akışı, uygulama token tutmaz | Kolay ve şeffaf |
| 20 | Ayarlar | Ajan varsayılanları; araçlar ve giriş; bildirim ve ses; görünüm ve roller | Kullanıcının seçimi |
| 21 | Dil | Türkçe + İngilizce, metinler ayrı dosyada | Sonradan eklemek pahalı |
| 22 | Kod yapısı | Aynı depoda TypeScript + React; 3D sahne korunup taşınır | Büyüyen arayüz |
| 23 | Terminal modu | Ajan listesi + 2-4'e bölünebilen panel; diff aynı alanda | |
| 24 | Rakip kodlar | T3 Code, Orca, Herdr kaynaklarından yararlanılır | Kullanıcının önerisi |
| 25 | Lisans | MIT | Sade |
| 26 | Dağıtım | İmzalı ve noter onaylı GitHub Releases + uygulama içi güncelleme; mağaza yok | Apple developer hesabı var |
| 27 | Ad | Meowdesk | Kısa aramada çakışma görülmedi (marka taraması değil) |

## Araştırma notları

- Lisanslar: T3 Code ve Orca MIT, Herdr Apache 2.0. Alınan kodda atıf korunur.
- Orca durum kancaları: `src/main/claude/hooks/`, `src/main/antigravity/`; Müdür döngüsü: `skill-guides/orchestration.md`.
- Herdr kancaları: `src/integration/assets/`; ajan komutları: `skills/herdr/SKILL.md`.
- T3 Code, Claude'u terminalde değil Agent SDK ile sürüyor.
- Anthropic koşulları: <https://code.claude.com/docs/en/legal-and-compliance>

## Deneme sonucu (2026-12-11, `spike/electron/`)

Claude Code 2.1.345, Codex 0.177.0, agy 1.5.28 gömülü terminalde denendi; üçünde de kancalardan durum geldi, karttan izin verme ve reddetme çalıştı. 3, 7 ve 8 numaralı kararlar değişmedi.

- Kancalar genel ayarlara dokunmadan verildi: Claude `--settings`, Codex `.codex/hooks.json`, agy `.agents/hooks.json` (deneme klasöründe). Uygulamada (`app/`) projelere dosya yazılmıyor: Claude `--settings`, Codex `-c hooks.*` (kancalara bir kez güven ister), agy `--add-dir`.
- Codex ve agy ilk mesaja kadar olay göndermiyor; başlangıç durumu uygulamada belirlenmeli.
- node-pty'nin `spawn-helper` dosyasına kurulumda çalıştırma izni verilmeli.

## Açık sorular

- 3D sahnenin içindeki yazılar (kedi sözleri, kart düğmeleri, pano yazıları) henüz yalnız Türkçe (21 numaralı karar).
- Claude Code 2.1.345 denemede yapılacaklar aracı kullanmadı; beyaz tahta için uygulamanın Müdür'e kendi aracını vermesi gerekiyor (Müdür araçları adımında).
- agy kancaları son cevabı göndermiyor; kartın akışında agy cevapları görünmüyor.

- agy'de izin isteği olayı yok; karttan onay `PreToolUse` ile yapılıyor ve agy'nin kendisinin sormayacağı komutlar da karta düşüyor. Hangi araçlar karta düşsün?
- "Terminale bırak" seçeneği denenmedi.
- Anthropic koşulları, kullanıcının kendi Claude Code'unu çalıştıran açık kaynak arayüzü açıkça ele almıyor.
- "Her terminal ajanı" Müdür olabilecek mi, yoksa Müdür yetkileri yalnız ayrıntılı durumu olan üç araçta mı?
- Depo adı da `meowdesk` olacak mı?

## Uygulama adımları

- [x] Küçük Electron denemesi: gömülü terminalde Claude, Codex, agy; kancalardan durum ve onay (Orca/Herdr kodu örnek).
- [x] Deneme sonucuna göre açık soruları kapat, 7 ve 8 numaralı kararları gerekirse güncelle.
- [x] TypeScript + React + Electron iskeleti, metinler Türkçe/İngilizce dosyalarda; MIT lisans dosyası.
- [x] Terminal modu: ajan listesi, bölünebilir panel, tepside çalışma.
- [x] 3D ofisi taşı; durumları kancalara bağla, kartta onay ve mesaj akışı.
- [x] İlk açılış sihirbazı ve ayarlar ekranı.
- [x] Worktree ile paralel ajanlar; diff, yorum, ana dala alma, temizlik.
- [ ] Müdür araçları: aç, bekle, oku, sürdür; onay ve sınır.
- [ ] Agent SDK katmanını ve sidekicks desteğini kaldır.
- [ ] macOS imza, noter onayı, GitHub Releases ve uygulama içi güncelleme.
- [ ] Windows sürümü (sonraki sürüm).
