/**
 * Poliçe takip – Google E-Tablolar sürümü
 * Poliçenin fotoğrafı ya da PDF'i Google Drive ile okunur, bilgiler "Poliçeler"
 * sayfasına yazılır, her sabah bitişi yaklaşanlar için e-posta gönderilir.
 */
const SAYFA = 'Poliçeler';
const KLASOR = 'Poliçe belgeleri';
const BASLIK = ['Sigortalı','TC / Vergi no','Telefon','Şirket','Poliçe türü','Poliçe no','Plaka','Prim (TL)','Başlangıç','Bitiş','Kalan gün','Durum','Yenilendi','Not','Belge','Eklenme'];
const ALAN = ['ad','tc','tel','sirket','tur','no','plaka','prim','bas','bit']; // A..J sütunları
const HATIRLAT_GUN = [30, 15, 7, 3, 1, 0];

/* ---------- menü ve kurulum ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Poliçe takip')
    .addItem('Kurulum (bir kez çalıştır)', 'kurulum')
    .addItem('Hatırlatmayı şimdi gönder', 'hatirlat')
    .addToUi();
}

function kurulum() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SAYFA);
  if (!sh) {
    sh = ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0 ? ss.getSheets()[0].setName(SAYFA) : ss.insertSheet(SAYFA);
  }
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
  klasor_();
  // her sabah 08:00-09:00 arası hatırlatma
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'hatirlat').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('hatirlat').timeBased().everyDays(1).atHour(8).create();
  try { SpreadsheetApp.getUi().alert('Kurulum tamam. Şimdi Dağıt > Yeni dağıtım ile web uygulamasını oluştur.'); } catch (e) {}
}

function klasor_() {
  const it = DriveApp.getFoldersByName(KLASOR);
  return it.hasNext() ? it.next() : DriveApp.createFolder(KLASOR);
}
function sayfa_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SAYFA);
  if (!sh) throw new Error('Önce menüden "Kurulum" çalıştırılmalı.');
  return sh;
}

/* ---------- web uygulaması ---------- */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Poliçe takip')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Belgeyi Drive'a kaydeder, Google ile okur, alanları çıkarır. */
function oku(base64, mime, ad) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, ad || 'police');
  const dosya = klasor_().createFile(blob);
  const metin = ocr_(blob, ad);
  const f = PARSER.parse(metin);
  const tekrar = f.no ? satirlar_().find(s => s.no && String(s.no) === f.no) : null;
  return { alan: f, metin: metin, belge: dosya.getUrl(), tekrar: tekrar ? tekrar.ad : '' };
}

function ocr_(blob, ad) {
  const kaynak = { mimeType: MimeType.GOOGLE_DOCS };
  let doc;
  if (Drive.Files.create) { // Drive API v3
    kaynak.name = 'okuma-' + (ad || Date.now());
    doc = Drive.Files.create(kaynak, blob, { ocrLanguage: 'tr', fields: 'id' });
  } else {                  // Drive API v2
    kaynak.title = 'okuma-' + (ad || Date.now());
    doc = Drive.Files.insert(kaynak, blob, { ocr: true, ocrLanguage: 'tr' });
  }
  try {
    return DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    DriveApp.getFileById(doc.id).setTrashed(true);
  }
}

/** Formdaki (düzeltilmiş) bilgileri tabloya yeni satır olarak yazar. */
function kaydet(f, belge) {
  const sh = sayfa_();
  const a = sh.getRange('A:A').getValues();
  let row = a.length;
  while (row > 1 && a[row - 1][0] === '') row--;
  row++;
  const tarih = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : ''; };
  const prim = parseFloat(String(f.prim || '').replace(',', '.'));
  sh.getRange(row, 1, 1, 10).setValues([[f.ad || '', f.tc ? "'" + f.tc : '', f.tel || '', f.sirket || '', f.tur || '', f.no ? "'" + f.no : '', (f.plaka || '').toUpperCase(), isNaN(prim) ? '' : prim, tarih(f.bas), tarih(f.bit)]]);
  sh.getRange(row, 13).insertCheckboxes().setValue(false);
  sh.getRange(row, 14, 1, 3).setValues([[f.not || '', belge ? '=HYPERLINK("' + belge + '","Belgeyi aç")' : '', new Date()]]);
  return row;
}

function satirlar_() {
  const sh = sayfa_();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const bugun = new Date(); bugun.setHours(0, 0, 0, 0);
  return sh.getRange(2, 1, n - 1, 16).getValues().map((r, i) => {
    const bit = r[9] instanceof Date ? r[9] : null;
    return {
      row: i + 2, ad: r[0], tc: String(r[1]), tel: String(r[2]), sirket: r[3], tur: r[4], no: String(r[5]), plaka: r[6],
      bit: bit ? Utilities.formatDate(bit, Session.getScriptTimeZone(), 'yyyy-MM-dd') : '',
      kalan: bit ? Math.round((new Date(bit.getFullYear(), bit.getMonth(), bit.getDate()) - bugun) / 864e5) : null,
      ren: r[12] === true
    };
  }).filter(s => s.ad || s.no);
}

/** Uygulamadaki "Yaklaşanlar" listesi. */
function liste() {
  return satirlar_().filter(s => !s.ren && s.kalan !== null && s.kalan <= 30 && s.kalan >= -60)
    .sort((a, b) => a.kalan - b.kalan);
}

function yenilendi(row) {
  sayfa_().getRange(row, 13).setValue(true);
  return true;
}

/* ---------- günlük e-posta ---------- */
function hatirlat() {
  const l = satirlar_().filter(s => !s.ren && s.kalan !== null && (HATIRLAT_GUN.indexOf(s.kalan) >= 0 || s.kalan === -1))
    .sort((a, b) => a.kalan - b.kalan);
  if (!l.length) return;
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const gun = k => k < 0 ? 'Dün bitti' : k === 0 ? 'Bugün bitiyor' : k + ' gün kaldı';
  const tr = l.map(s => `<tr><td style="padding:8px;border-bottom:1px solid #dfe4ec"><b>${esc(s.ad)}</b><br><span style="color:#5b6678">${esc([s.tur, s.plaka, s.sirket].filter(String).join(' · '))}</span></td><td style="padding:8px;border-bottom:1px solid #dfe4ec;white-space:nowrap">${esc(s.tel)}</td><td style="padding:8px;border-bottom:1px solid #dfe4ec;white-space:nowrap;color:${s.kalan <= 7 ? '#d4291a' : '#c25a00'};font-weight:bold">${gun(s.kalan)}</td></tr>`).join('');
  const url = SpreadsheetApp.getActive().getUrl();
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: `Poliçe hatırlatma: ${l.length} poliçe yenileme bekliyor`,
    htmlBody: `<div style="font-family:Arial,sans-serif;max-width:600px"><h2 style="color:#0d3b85">Yenilemesi yaklaşan poliçeler</h2><table style="border-collapse:collapse;width:100%">${tr}</table><p><a href="${url}" style="color:#e8710a;font-weight:bold">Tabloyu aç</a></p></div>`
  });
}
