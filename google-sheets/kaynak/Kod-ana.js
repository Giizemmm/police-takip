/**
 * Poliçe takip – Google E-Tablolar sürümü
 * Poliçenin fotoğrafı ya da PDF'i Google Drive ile okunur, bilgiler "Poliçeler"
 * sayfasına yazılır. Uygulama şifreyle açılır, Google girişi gerekmez.
 */
// ▼▼▼ UYGULAMA ŞİFRESİ: bunu kendine göre değiştir (telefonda bir kez sorulur) ▼▼▼
const SIFRE = '1234';
// ▲▲▲

const SAYFA = 'Poliçeler';
const KLASOR = 'Poliçe belgeleri';
const BASLIK = ['Sigortalı','TC / Vergi no','Telefon','Şirket','Poliçe türü','Poliçe no','Plaka','Prim (TL)','Başlangıç','Bitiş','Kalan gün','Durum','Yenilendi','Not','Belge','Eklenme'];
const ALAN = ['ad','tc','tel','sirket','tur','no','plaka','prim','bas','bit']; // A..J sütunları

/* ---------- tablo: ilk kullanımda kendiliğinden hazırlanır ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Poliçe takip')
    .addItem('Tabloyu hazırla', 'kurulum')
    .addToUi();
}

/** İsteğe bağlı: elle çalıştırılırsa tabloyu hemen hazırlar. */
function kurulum() {
  sayfa_();
  try { SpreadsheetApp.getUi().alert('Tablo hazır.'); } catch (e) {}
}

/** Kodun bağlı olduğu tablo; kod tek başına eklendiyse "Poliçe takip" adlı yeni bir tablo açar. */
function ss_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('TABLO');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  let ss = null;
  try { ss = SpreadsheetApp.getActive(); } catch (e) {}
  if (!ss) ss = SpreadsheetApp.create('Poliçe takip');
  p.setProperty('TABLO', ss.getId());
  return ss;
}

function sayfa_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SAYFA);
  if (sh) return sh;
  const ilk = ss.getSheets()[0];
  sh = ss.getSheets().length === 1 && ilk.getLastRow() === 0 ? ilk.setName(SAYFA) : ss.insertSheet(SAYFA);
  sh.getRange(1, 1, 1, BASLIK.length).setValues([BASLIK])
    .setFontWeight('bold').setBackground('#0d3b85').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  // Kalan gün ve Durum her satır için otomatik hesaplanır
  sh.getRange('K1').setFormula('={"Kalan gün";ARRAYFORMULA(IF(J2:J="","",J2:J-TODAY()))}');
  sh.getRange('L1').setFormula('={"Durum";ARRAYFORMULA(IF(A2:A="","",IF(M2:M=TRUE,"Yenilendi",IF(J2:J="","",IF(J2:J<TODAY(),"Süresi geçti",IF(J2:J-TODAY()<=30,"Yaklaşıyor","Aktif"))))))}');
  sh.getRange('I2:J').setNumberFormat('dd.mm.yyyy');
  sh.getRange('P2:P').setNumberFormat('dd.mm.yyyy hh:mm');
  sh.getRange('H2:H').setNumberFormat('#,##0.00');
  sh.getRange('K2:K').setNumberFormat('0');
  sh.getRange('M2:M1000').insertCheckboxes();
  [26,14,15,16,14,16,12,12,12,12,10,13,10,30,12,15].forEach((w, i) => sh.setColumnWidth(i + 1, w * 8));
  // renkler: 7 gün kırmızı, 30 gün turuncu, süresi geçen gri
  const r = sh.getRange('A2:P1000');
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$M2=TRUE').setFontColor('#9aa6b8').setRanges([r]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($J2<>"",$J2<TODAY())').setBackground('#eceff3').setRanges([r]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($J2<>"",$J2-TODAY()<=7)').setBackground('#fdebea').setRanges([r]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($J2<>"",$J2-TODAY()<=30)').setBackground('#fff1e4').setRanges([r]).build()
  ]);
  // önceki sürümden kalan e-posta hatırlatmalarını kaldır
  try { ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t)); } catch (e) {}
  return sh;
}

function klasor_() {
  const it = DriveApp.getFoldersByName(KLASOR);
  return it.hasNext() ? it.next() : DriveApp.createFolder(KLASOR);
}

/* ---------- web uygulaması ---------- */
function sifre_(pin) {
  const c = CacheService.getScriptCache();
  const n = +(c.get('hatali') || 0);
  if (n >= 10) throw new Error('Çok fazla yanlış şifre denendi, 10 dakika sonra tekrar dene.');
  if (String(pin || '') !== String(SIFRE)) { c.put('hatali', String(n + 1), 600); throw new Error('SIFRE'); }
}

function doGet() {
  return HtmlService.createHtmlOutput(SAYFA_HTML)
    .setTitle('Poliçe takip')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Belgeyi Drive'a kaydeder, Google ile okur, alanları çıkarır. */
function oku(pin, base64, mime, ad) {
  sifre_(pin);
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, ad || 'police');
  const dosya = klasor_().createFile(blob);
  const metin = ocr_(blob, ad);
  const f = PARSER.parse(metin);
  const tekrar = f.no ? satirlar_().find(s => s.no && String(s.no) === f.no) : null;
  return { alan: f, metin: metin, belge: dosya.getUrl(), tekrar: tekrar ? tekrar.ad : '' };
}

function ocr_(blob, ad) {
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v2/files?uploadType=media&convert=true&ocr=true&ocrLanguage=tr', {
    method: 'post', contentType: blob.getContentType(), payload: blob.getBytes(),
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('Google belgeyi okuyamadı (' + res.getResponseCode() + ')');
  const id = JSON.parse(res.getContentText()).id;
  try {
    return DocumentApp.openById(id).getBody().getText();
  } finally {
    DriveApp.getFileById(id).setTrashed(true);
  }
}

/** Yeni poliçeyi tabloya ekler; row verilirse o satırı günceller. */
function kaydet(pin, f, belge, row) {
  sifre_(pin);
  const sh = sayfa_();
  const yeni = !row;
  if (yeni) {
    const a = sh.getRange('A:A').getValues();
    row = a.length;
    while (row > 1 && a[row - 1][0] === '') row--;
    row++;
  }
  const tarih = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : ''; };
  const prim = parseFloat(String(f.prim || '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  sh.getRange(row, 1, 1, 10).setValues([[f.ad || '', f.tc ? "'" + f.tc : '', f.tel ? "'" + f.tel : '', f.sirket || '', f.tur || '', f.no ? "'" + f.no : '', (f.plaka || '').toUpperCase(), isNaN(prim) ? '' : prim, tarih(f.bas), tarih(f.bit)]]);
  sh.getRange(row, 13).insertCheckboxes().setValue(!!f.ren);
  sh.getRange(row, 14).setValue(f.not || '');
  if (yeni) sh.getRange(row, 15, 1, 2).setValues([[belge ? '=HYPERLINK("' + belge + '","Belgeyi aç")' : '', new Date()]]);
  return row;
}

function sil(pin, row) {
  sifre_(pin);
  sayfa_().deleteRow(row);
  return true;
}

/** Tablonun Excel kopyasını hazırlar ve indirme bağlantısını döndürür. Önceki kopya silinir. */
function excel(pin) {
  sifre_(pin);
  const ss = ss_(), sh = sayfa_();
  const res = UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + ss.getId() + '/export?format=xlsx&gid=' + sh.getSheetId(), {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('Excel hazırlanamadı (' + res.getResponseCode() + ')');
  const ad = 'policeler-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') + '.xlsx';
  const p = PropertiesService.getScriptProperties();
  const eski = p.getProperty('EXCEL');
  if (eski) { try { DriveApp.getFileById(eski).setTrashed(true); } catch (e) {} }
  const dosya = klasor_().createFile(res.getBlob().setName(ad));
  dosya.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  p.setProperty('EXCEL', dosya.getId());
  return 'https://drive.google.com/uc?export=download&id=' + dosya.getId();
}

function satirlar_() {
  const sh = sayfa_();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const tz = Session.getScriptTimeZone();
  const gun = d => d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : '';
  const bugun = new Date(); bugun.setHours(0, 0, 0, 0);
  return sh.getRange(2, 1, n - 1, 16).getValues().map((r, i) => {
    const bit = r[9] instanceof Date ? r[9] : null;
    return {
      row: i + 2, ad: String(r[0]), tc: String(r[1]), tel: String(r[2]), sirket: String(r[3]), tur: String(r[4]), no: String(r[5]), plaka: String(r[6]),
      prim: r[7] === '' ? '' : String(r[7]), bas: gun(r[8]), bit: gun(bit), not: String(r[13]),
      kalan: bit ? Math.round((new Date(bit.getFullYear(), bit.getMonth(), bit.getDate()) - bugun) / 864e5) : null,
      ren: r[12] === true
    };
  }).filter(s => s.ad || s.no);
}

/** Uygulamadaki listeler için tüm poliçeler, bitiş tarihine göre. */
function liste(pin) {
  sifre_(pin);
  return satirlar_().sort((a, b) => (a.bit || '9').localeCompare(b.bit || '9'));
}

function yenilendi(pin, row) {
  sifre_(pin);
  sayfa_().getRange(row, 13).setValue(true);
  return true;
}
