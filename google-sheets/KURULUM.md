# Google E-Tablolar sürümü: kurulum

Bu kurulumu **erkek arkadaşının Google hesabıyla** yap, böylece tablo onda durur ve hatırlatma e-postaları ona gelir. Bilgisayardan yapmak en kolayı. Toplam 15–20 dakika sürer.

Bu sayfadaki üç dosyayı kopyalayacaksın: `Kod.gs`, `Parser.gs`, `Index.html`. Her birini GitHub'da açınca sağ üstte **Kopyala** simgesi (iki üst üste kare) var.

## 1. Tabloyu oluştur
1. https://sheets.new adresini aç (onun Google hesabıyla).
2. Sol üstteki "Adsız e-tablo" yazısına tıklayıp adını **Poliçe takip** yap.

## 2. Kodu ekle
1. Menüden **Uzantılar → Apps Komut Dosyası**'nı aç. Yeni bir sekme açılır.
2. Açılan `Kod.gs` dosyasındaki her şeyi sil, yerine **Kod.gs** içeriğini yapıştır.
3. Soldaki **Dosyalar** yanındaki **+** düğmesine bas, **Komut dosyası** seç, adını `Parser` yap ve **Parser.gs** içeriğini yapıştır.
4. Yine **+** düğmesine bas, **HTML** seç, adını `Index` yap. İçindekileri sil ve **Index.html** içeriğini yapıştır.
5. Soldaki **Hizmetler** yanındaki **+** düğmesine bas, listeden **Drive API**'yi seç ve **Ekle** de.
6. Üstteki disket simgesiyle (**Projeyi kaydet**) kaydet.

## 3. Kurulumu çalıştır
1. Üstteki işlev listesinden **kurulum**'u seç ve **Çalıştır**'a bas.
2. Google izin isteyecek: **İzinleri incele** → hesabını seç.
3. "Google bu uygulamayı doğrulamadı" uyarısı çıkarsa **Gelişmiş** → **Poliçe takip (güvenli değil) sayfasına git** → **İzin ver**. Bu uyarı, kodu kendin eklediğin için çıkıyor. Kod yalnızca senin tablona, Drive'ına ve e-postana erişiyor.
4. Altta "Yürütme tamamlandı" yazınca tabloya dön. **Poliçeler** sayfası başlıklarıyla oluşmuş olmalı.

## 4. Telefon uygulamasını oluştur
1. Apps Komut Dosyası sekmesinde sağ üstte **Dağıt → Yeni dağıtım**'a bas.
2. Dişli simgesinden **Web uygulaması**'nı seç.
3. **Yürütme kimliği:** Ben. **Erişimi olanlar:** Yalnızca ben.
4. **Dağıt**'a bas. Çıkan **Web uygulaması URL'sini** kopyala.
5. Bu adresi ona WhatsApp'tan gönder. Telefonunda (aynı Google hesabıyla giriş yapılmış Chrome'da) açsın ve menüden **Ana ekrana ekle** desin.

## Kullanım
- **Fotoğraf çek / Belgeden oku:** Poliçeyi Google okur, bilgiler forma dolar. Kontrol edip **Tabloya kaydet**'e basar.
- Poliçe belgesi Drive'da **Poliçe belgeleri** klasörüne kaydedilir; tablodaki **Belgeyi aç** bağlantısıyla açılır.
- Her sabah 08:00–09:00 arası, bitişine 30, 15, 7, 3, 1 ve 0 gün kalan poliçeler için e-posta gelir.
- Yenilenen poliçede uygulamadaki **Yenilendi**'ye basar ya da tablodaki **Yenilendi** kutusunu işaretler.
- Excel'e almak için tabloda **Dosya → İndir → Microsoft Excel (.xlsx)**.
- Eski Excel'deki poliçeler tabloya yapıştırılabilir: sütun sırası A'dan J'ye Sigortalı, TC, Telefon, Şirket, Tür, Poliçe no, Plaka, Prim, Başlangıç, Bitiş. K ve L sütunlarına bir şey yazma, onlar kendiliğinden hesaplanır.

## Kodu güncellersem
Kodda değişiklik olursa yeni içeriği yapıştırıp kaydettikten sonra **Dağıt → Dağıtımları yönet → kalem simgesi → Sürüm: Yeni sürüm → Dağıt** yap. Adres değişmez.
