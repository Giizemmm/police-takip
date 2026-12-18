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

/* ---------- poliçe metnini okuma kuralları ---------- */
/* Poliçe metninden alanları çıkaran kurallar (cihaz üzerinde, hesap gerektirmez) */
const PARSER=(()=>{
const TURLER=["Trafik","Kasko","DASK","Konut","Sağlık","Tamamlayıcı sağlık","Ferdi kaza","İşyeri","Seyahat","Hayat","Nakliyat","Sorumluluk","Diğer"];
const SIRKET=[["anadolu","Anadolu Sigorta"],["allianz","Allianz"],["axa","Axa"],["aksigorta","Ak Sigorta"],["ak sigorta","Ak Sigorta"],["sompo","Sompo"],["hdi","HDI"],["mapfre","Mapfre"],["turkiye sigorta","Türkiye Sigorta"],["quick","Quick Sigorta"],["ray sigorta","Ray Sigorta"],["neova","Neova"],["doga sigorta","Doğa Sigorta"],["unico","Unico"],["zurich","Zurich"],["generali","Generali"],["bereket","Bereket"],["hepiyi","Hepiyi"],["corpus","Corpus"],["groupama","Groupama"],["magdeburger","Magdeburger"],["ankara sigorta","Ankara Sigorta"],["koru sigorta","Koru Sigorta"],["gulf sigorta","Gulf Sigorta"],["orient","Orient"],["eureko","Eureko"],["aveon","Aveon"],["turk nippon","Türk Nippon"],["seker sigorta","Şeker Sigorta"],["referans sigorta","Referans Sigorta"],["prive sigorta","Prive Sigorta"],["arex","Arex"],["atlas sigorta","Atlas Sigorta"],["dubai starr","Dubai Starr"],["agesa","Agesa"],["anadolu hayat","Anadolu Hayat"]];
const TURK=[["DASK",/zorunlu deprem|\bdask\b/],["Tamamlayıcı sağlık",/tamamlayici saglik/],["Kasko",/kasko/],["Trafik",/zorunlu mali sorumluluk|karayollari motorlu|trafik sigorta/],["Konut",/konut sigorta|konutum|ev sigorta/],["İşyeri",/isyeri|is yeri/],["Ferdi kaza",/ferdi kaza/],["Seyahat",/seyahat/],["Sağlık",/saglik sigorta|ozel saglik/],["Hayat",/hayat sigorta/],["Nakliyat",/nakliyat|emtia/],["Sorumluluk",/sorumluluk sigorta/]];
const fold=s=>String(s||"").replace(/İ/g,"i").replace(/I/g,"ı").toLowerCase().replace(/[ıİ]/g,"i").replace(/ş/g,"s").replace(/ğ/g,"g").replace(/ü/g,"u").replace(/ö/g,"o").replace(/ç/g,"c").replace(/â/g,"a").replace(/î/g,"i").replace(/û/g,"u");
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const DRE=/(\d{1,2})\s?[.\/-]\s?(\d{1,2})\s?[.\/-]\s?(\d{4})/g;
function dates(s){const o=[];let m;DRE.lastIndex=0;while(m=DRE.exec(s)){const d=+m[1],mo=+m[2],y=+m[3];if(d>=1&&d<=31&&mo>=1&&mo<=12&&y>=2000&&y<=2100)o.push({d:new Date(y,mo-1,d),i:m.index})}return o}
function tcOk(t){if(!/^[1-9]\d{10}$/.test(t))return false;const a=[...t].map(Number);const o=a[0]+a[2]+a[4]+a[6]+a[8],e=a[1]+a[3]+a[5]+a[7];return((o*7-e)%10+10)%10===a[9]&&(a.slice(0,10).reduce((x,y)=>x+y,0))%10===a[10]}
function parse(raw){
  const text=String(raw||"").replace(/\r/g,"").replace(/[ \t\u00a0]+/g," ");
  const lines=text.split("\n").map(l=>l.trim()).filter(Boolean);
  const fl=lines.map(fold),ft=fold(text);
  const out={ad:"",tc:"",tel:"",sirket:"",tur:"",no:"",plaka:"",prim:"",bas:"",bit:"",not:""};
  // label → value on the same line (after the label) or the next line
  const after=(re,stopRe)=>{for(let i=0;i<lines.length;i++){const m=re.exec(fl[i]);if(!m)continue;let v=lines[i].slice(m.index+m[0].length).replace(/^[\s:;.\-–=]+/,"");if(stopRe){const s=stopRe.exec(fold(v));if(s)v=v.slice(0,s.index)}v=v.trim();if(v)return{v,i};const n=lines[i+1];if(n&&!/:/.test(n.slice(0,25)))return{v:n,i:i+1};}return null};
  const STOP=/\s{2,}|\b(t\.?c\.?|tc kimlik|kimlik|vergi|v\.?k\.?n|tel|telefon|gsm|cep|adres|dogum|plaka|police|baslangic|bitis|e-?posta|uyruk|meslek|sigorta ettiren)\b/;
  // name
  for(const re of[/sigortali(nin)?\s*(adi\s*soyadi|ad\s*soyad|adi\s*\/\s*unvani|unvani|ad\s*\/\s*unvan|adi)\b/,/sigortali\s*:/,/(adi\s*soyadi|ad\s*soyad|ad\s*\/\s*unvan|unvani)\s*:/,/^sigortali\b(?!\s*(bilgi|ile|ya|nin|ya ait))/]){
    const r=after(re,STOP);if(r){const v=r.v.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü .&\-]/g," ").replace(/\s+/g," ").trim();if(v.length>=4&&/[A-Za-zÇĞİÖŞÜçğıöşü]{2,}\s+[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(v)&&!/bilgi|sigorta ettiren/.test(fold(v))){out.ad=v.slice(0,70);break}}
  }
  // TC / VKN
  const nums=text.match(/\b\d{10,11}\b/g)||[];
  out.tc=nums.find(tcOk)||"";
  if(!out.tc){const r=after(/(vergi\s*(no|numarasi|kimlik)|v\.?k\.?n)/);const m=r&&/\b\d{10}\b/.exec(r.v);if(m)out.tc=m[0]}
  // phone: mobile numbers not next to company/agency words
  const PRE=/(?:\+?90[\s.-]?|0[\s.-]?)?\(?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g;
  let best=null;for(let i=0;i<lines.length;i++){PRE.lastIndex=0;const m=PRE.exec(lines[i]);if(!m)continue;const ctx=fl[i]+" "+(fl[i-1]||"");const bad=/acente|sirket|cagri|musteri hiz|merkez|fax|faks/.test(ctx);const good=/sigortali|cep|gsm|tel/.test(ctx);const sc=(good?2:0)-(bad?3:0);if(!best||sc>best.sc)best={v:m[0],sc}}
  if(best&&best.sc>-3){let d=best.v.replace(/\D/g,"");d=d.slice(-10);out.tel="0"+d.slice(0,3)+" "+d.slice(3,6)+" "+d.slice(6,8)+" "+d.slice(8)}
  // policy number
  {const r=after(/police\s*(no|numarasi|nr)\b\.?/);if(r){const m=/[A-Z0-9][A-Z0-9\-\/]{4,}/i.exec(r.v);if(m&&/\d/.test(m[0]))out.no=m[0]}}
  // plate
  {const PL=/\b(0[1-9]|[1-7]\d|8[01])\s?([A-ZÇĞİÖŞÜ]{1,3})\s?(\d{2,4})\b/;let m=null;const r=after(/plaka/);if(r)m=PL.exec(r.v.toUpperCase());if(!m)m=PL.exec(text.toUpperCase().replace(/\b(TL|TRY|NO|TC)\b/g," "));if(m&&(r||/kasko|trafik|mali sorumluluk|arac/.test(ft)))out.plaka=`${m[1]} ${m[2]} ${m[3]}`}
  // company
  {let pos=1e9;for(const[k,v]of SIRKET){const i=ft.indexOf(k);if(i>=0&&i<pos){pos=i;out.sirket=v}}}
  // type: title area first, then whole text
  {const head=fl.slice(0,15).join(" ");for(const src of[head,ft]){const t=TURK.find(([,re])=>re.test(src));if(t){out.tur=t[0];break}}if(!out.tur)out.tur="Diğer"}
  // dates
  {const all=dates(text);
   const inLine=(re)=>{for(let i=0;i<lines.length;i++){const m=re.exec(fl[i]);if(!m)continue;const rest=lines[i].slice(m.index);const ds=dates(rest);if(ds.length)return ds;const nx=dates(lines[i+1]||"");if(nx.length)return nx}return null};
   const b=inLine(/baslangi?c|baslama|vade bas/),e=inLine(/bitis|vade son|sona er/);
   let bas=b?.[0]?.d,bit=e?.[0]?.d;
   if(b&&!e&&b.length>1)bit=b[1].d;
   if(bas&&bit&&bit<=bas)bit=null;
   if(!bas||!bit){outer:for(const x of all)for(const y of all){const diff=(y.d-x.d)/864e5;if(diff>=355&&diff<=372){bas=bas||x.d;bit=bit||y.d;break outer}}}
   if(bas)out.bas=ymd(bas);if(bit)out.bit=ymd(bit);
   if(!out.bit&&bas){const d=new Date(bas);d.setFullYear(d.getFullYear()+1);out.bit=ymd(d)}}
  // premium
  {for(const re of[/odenecek\s*(toplam\s*)?(prim|tutar)/,/toplam\s*(brut\s*)?prim/,/brut\s*prim/,/net\s*prim/,/prim\s*tutari/,/\bprim\b/]){const r=after(re);if(!r)continue;const m=/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{1,2}|\d{2,7}(?:\.\d{1,2})?)/.exec(r.v);if(m){let s=m[1];if(/,\d{1,2}$/.test(s)||/\.\d{3}/.test(s))s=s.replace(/\./g,"").replace(",",".");const n=parseFloat(s);if(n>0){out.prim=String(n);break}}}}
  // note: vehicle
  {const mk=after(/\bmarka\b/,/\s{2,}|\bmodel\b|\btip\b|\byil\b/),md=after(/\bmodel(\s*yili)?\b/,/\s{2,}|\bmarka\b|\bplaka\b/);const p=[mk?.v,md?.v].filter(Boolean).map(s=>s.slice(0,30));if(p.length)out.not=p.join(" · ")}
  return out;
}
return{parse,fold,TURLER};
})();
