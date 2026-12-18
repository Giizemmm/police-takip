# Poliçe takip

Sigorta poliçelerini takip etmek için telefona kurulan basit bir uygulama. Hesap veya giriş gerekmez.

- Poliçenin fotoğrafı çekilir ya da PDF poliçe yüklenir; sigortalı, TC, telefon, şirket, tür, poliçe no, plaka, prim ve tarihler telefonda okunup doldurulur.
- Bitişi yaklaşan poliçeler renkli gün sayacıyla listelenir; müşteri tek tuşla aranır veya WhatsApp'tan yazılır.
- Liste Excel'e aktarılır, eski Excel tablosu içe alınır, bitiş tarihleri hatırlatmalı olarak takvime eklenir.

Kayıtlar yalnızca kullanılan telefonun tarayıcısında saklanır; düzenli olarak Excel yedeği alın.

## Dosyalar

- `index.html`: uygulamanın kendisi (yayınlanan dosya)
- `src/parser.js`, `src/app.js`: `index.html` içine gömülü kodun okunaklı kaynakları
- `sw.js`, `manifest.webmanifest`, `icon-*`: ana ekrana eklenebilmesi ve internetsiz açılması için

## Google E-Tablolar sürümü

`google-sheets/` klasöründe, poliçeyi Google ile okuyup Google E-Tablolar'a kaydeden ve her sabah e-postayla hatırlatan sürüm var. Kurulum için: [google-sheets/KURULUM.md](google-sheets/KURULUM.md)
