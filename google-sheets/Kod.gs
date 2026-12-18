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

/* ---------- telefon ekranı (kaynak: kaynak/Index.html) ---------- */
const SAYFA_HTML = "<!DOCTYPE html>\n<html lang=\"tr\">\n<head>\n<base target=\"_top\">\n<meta charset=\"utf-8\">\n<style>\n:root{--blue:#0d3b85;--or:#e8710a;--bg:#f2f4f8;--card:#fff;--ink:#111a2b;--mute:#5b6678;--line:#dfe4ec;--red:#d4291a;--amb:#c25a00;--soft:#eaf0fa;--osoft:#fff1e4;--rsoft:#fdebea}\n*{box-sizing:border-box;min-width:0}\nbody{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif}\nbutton,.btn,input,select,textarea{font:inherit;color:inherit}\n.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;min-height:48px;padding:0 18px;font-weight:600;cursor:pointer;text-decoration:none;background:var(--soft);color:var(--blue)}\n.or{background:var(--or);color:#fff}\n.line{background:#fff;border:1.5px solid var(--line);color:var(--ink)}\n:focus-visible{outline:3px solid var(--or);outline-offset:2px}\ninput[type=file]{position:absolute;width:1px;height:1px;opacity:0}\nheader{background:var(--blue);color:#fff;padding:14px 16px}\nheader h1{margin:0;font-size:20px}\nheader p{margin:2px 0 0;font-size:13px;opacity:.75}\nmain{max-width:720px;margin:auto;padding:16px}\n.add{background:var(--blue);color:#fff;border-radius:18px;padding:18px;display:grid;gap:12px}\n.add h2{margin:0;font-size:20px}\n.add p{margin:0;opacity:.8;font-size:14px}\n.add .row{display:flex;gap:10px;flex-wrap:wrap}\n.add .btn{flex:1 1 150px;min-height:54px}\n.add .ghost{background:rgba(255,255,255,.14);color:#fff}\n.box{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin-top:14px}\n.st{display:flex;gap:12px;align-items:center;border-radius:12px;padding:12px;background:var(--soft);margin-bottom:12px}\n.st.warn{background:var(--osoft)}.st b{display:block}\n.spin{width:20px;height:20px;border:3px solid var(--blue);border-right-color:transparent;border-radius:50%;animation:sp .8s linear infinite;flex:none}\n@keyframes sp{to{transform:rotate(360deg)}}\n.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}\n@media(max-width:520px){.grid{grid-template-columns:minmax(0,1fr)}}\n.full{grid-column:1/-1}\nlabel{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:var(--mute)}\ninput,select,textarea{min-height:48px;border:1.5px solid var(--line);background:var(--bg);border-radius:12px;padding:10px 12px;font-size:16px;font-weight:400;color:var(--ink);width:100%}\ntextarea{min-height:70px}\n.acts{display:flex;gap:10px;margin-top:14px}\n.acts .or{flex:1}\ndetails{margin-top:12px;font-size:14px}summary{cursor:pointer;color:var(--blue);font-weight:600}\ndetails textarea{min-height:150px;font-size:13px;margin-top:8px}\nh3{margin:22px 0 10px;font-size:18px}\n.pc{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:10px;overflow:hidden}\n.pm{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:12px 14px}\n.pm b{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pm span{color:var(--mute);font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pill{grid-row:1/3;grid-column:2;text-align:center;border-radius:10px;padding:6px 10px;min-width:70px;font-weight:800;font-size:20px;line-height:1.05}\n.pill small{display:block;font-size:11px;font-weight:600}\n.p-red{background:var(--rsoft);color:var(--red)}.p-amb{background:var(--osoft);color:var(--amb)}.p-old{background:var(--bg);color:var(--mute)}\n.pa{display:flex;border-top:1px solid var(--line)}\n.pa>*{flex:1;border-radius:0;background:none;min-height:44px;font-size:14px}\n.pa>*+*{border-left:1px solid var(--line)}\n.empty{color:var(--mute);text-align:center;padding:18px;border:1px dashed var(--line);border-radius:14px}\n.hide{display:none!important}\n#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:var(--ink);color:#fff;padding:12px 18px;border-radius:12px;display:none;max-width:92vw}\n.hin{max-width:720px;margin:auto;display:flex;align-items:center;gap:12px}.hin>div{margin-right:auto}\n.hb{background:rgba(255,255,255,.14);color:#fff;min-height:44px;white-space:nowrap;flex:none}\n.tabs{display:flex;gap:6px;margin:22px 0 12px;border-bottom:1px solid var(--line)}\n.tab{background:none;border:0;border-bottom:3px solid transparent;min-height:48px;padding:0 10px;font-weight:600;color:var(--mute);cursor:pointer}\n.tab span{background:var(--soft);color:var(--blue);border-radius:99px;padding:1px 8px;font-size:13px}\n.tab[aria-selected=true]{color:var(--ink);border-bottom-color:var(--or)}\nbutton.pm{width:100%;background:none;border:0;text-align:start;cursor:pointer;color:inherit;font:inherit}\n.p-ok{background:var(--soft);color:#1f7a45}\n.del{background:none;color:var(--red);margin-right:auto;padding:0 8px}\n.ren{flex-direction:row!important;align-items:center;gap:10px!important;color:var(--ink)!important;font-size:15px!important}\n.ren input{width:22px;height:22px;min-height:0}\n.st a{color:var(--blue);font-weight:600}\n</style>\n</head>\n<body>\n<header><div class=\"hin\"><div><h1>Poliçe takip</h1><p>Bilgiler Google E-Tablolar'a kaydedilir</p></div><button class=\"btn hb hide\" id=\"xls\" type=\"button\">Excel'e aktar</button></div></header>\n<form class=\"box hide\" id=\"pinBox\" style=\"max-width:420px;margin:24px auto\">\n  <h2 style=\"margin:0 0 6px;font-size:20px\">Şifreyi gir</h2>\n  <p style=\"margin:0 0 12px;color:var(--mute);font-size:14px\">Bu telefonda bir kez sorulur.</p>\n  <input id=\"pin\" type=\"password\" inputmode=\"numeric\" autocomplete=\"current-password\" aria-label=\"Şifre\">\n  <p id=\"pinErr\" style=\"color:var(--red);font-size:14px;margin:8px 0 0\"></p>\n  <button class=\"btn or\" style=\"width:100%;margin-top:12px\">Giriş</button>\n</form>\n<main id=\"app\" class=\"hide\">\n  <div class=\"add\">\n    <h2>Yeni poliçe ekle</h2>\n    <p>Fotoğrafını çek ya da PDF poliçeyi seç; bilgiler otomatik dolsun.</p>\n    <div class=\"row\">\n      <label class=\"btn or\">Fotoğraf çek<input type=\"file\" class=\"pick\" accept=\"image/*\" capture=\"environment\"></label>\n      <label class=\"btn ghost\">Belgeden oku<input type=\"file\" class=\"pick\" accept=\"application/pdf,.pdf,image/*\"></label>\n    </div>\n    <button class=\"btn ghost\" id=\"manual\" type=\"button\">Elle gir</button>\n  </div>\n\n  <form class=\"box hide\" id=\"frm\">\n    <h2 id=\"fTitle\" style=\"margin:0 0 12px;font-size:20px\">Yeni poliçe</h2>\n    <div class=\"st\" id=\"st\"></div>\n    <div class=\"grid\">\n      <label class=\"full\">Sigortalı ad soyad / unvan<input id=\"f_ad\"></label>\n      <label>Telefon<input id=\"f_tel\" type=\"tel\"></label>\n      <label>TC / vergi no<input id=\"f_tc\" inputmode=\"numeric\"></label>\n      <label>Poliçe türü<select id=\"f_tur\"></select></label>\n      <label>Sigorta şirketi<input id=\"f_sirket\"></label>\n      <label>Poliçe no<input id=\"f_no\"></label>\n      <label>Plaka<input id=\"f_plaka\"></label>\n      <label>Prim (TL)<input id=\"f_prim\" inputmode=\"decimal\"></label>\n      <label>Başlangıç<input id=\"f_bas\" type=\"date\"></label>\n      <label>Bitiş<input id=\"f_bit\" type=\"date\"></label>\n      <label class=\"full\">Not<textarea id=\"f_not\"></textarea></label>\n      <label class=\"full ren\"><input type=\"checkbox\" id=\"f_ren\"> Yenilendi, hatırlatma listesinden çıkar</label>\n    </div>\n    <details id=\"rawBox\" class=\"hide\"><summary>Okunan metin</summary><textarea id=\"raw\" readonly></textarea></details>\n    <div class=\"acts\"><button type=\"button\" class=\"btn del hide\" id=\"del\">Sil</button><button type=\"button\" class=\"btn line\" id=\"cancel\">Vazgeç</button><button class=\"btn or\" id=\"save\">Kaydet</button></div>\n  </form>\n\n  <div class=\"tabs\" role=\"tablist\">\n    <button type=\"button\" class=\"tab\" id=\"t-yakin\" aria-selected=\"true\">Yaklaşanlar <span id=\"c-yakin\">0</span></button>\n    <button type=\"button\" class=\"tab\" id=\"t-tum\" aria-selected=\"false\">Tüm poliçeler <span id=\"c-tum\">0</span></button>\n  </div>\n  <input id=\"q\" class=\"hide\" type=\"search\" placeholder=\"İsim, plaka, poliçe no, şirket, telefon ara\" aria-label=\"Ara\" style=\"margin-bottom:12px\">\n  <div id=\"list\"><div class=\"empty\">Yükleniyor…</div></div>\n</main>\n<div id=\"toast\"></div>\n<script>\n{\nconst TURLER=[\"Trafik\",\"Kasko\",\"DASK\",\"Konut\",\"Sağlık\",\"Tamamlayıcı sağlık\",\"Ferdi kaza\",\"İşyeri\",\"Seyahat\",\"Hayat\",\"Nakliyat\",\"Sorumluluk\",\"Diğer\"];\nconst F=[\"ad\",\"tc\",\"tel\",\"sirket\",\"tur\",\"no\",\"plaka\",\"prim\",\"bas\",\"bit\",\"not\"];\nconst $=i=>document.getElementById(i);\nconst esc=s=>String(s??\"\").replace(/[&<>\"']/g,c=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]));\n$(\"f_tur\").innerHTML=TURLER.map(t=>`<option>${t}</option>`).join(\"\");\nlet belge=\"\",busy=false,editRow=null,rows=[],tab=\"yakin\";\nlet tt;const toast=m=>{const t=$(\"toast\");t.textContent=m;t.style.display=\"block\";clearTimeout(tt);tt=setTimeout(()=>t.style.display=\"none\",4000)};\n\n/* şifre */\nconst KEY=\"police-pin\";\nlet PIN=\"\";try{PIN=localStorage.getItem(KEY)||\"\"}catch(e){}\nconst raw=(fn,...a)=>new Promise((res,rej)=>google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...a));\nasync function run(fn,...a){try{return await raw(fn,PIN,...a)}catch(e){if(/SIFRE/.test(e?.message||e)){askPin(\"Şifre yanlış.\");throw new Error(\"Şifre gerekli\")}throw e}}\nfunction askPin(msg){try{localStorage.removeItem(KEY)}catch(e){}PIN=\"\";$(\"app\").classList.add(\"hide\");$(\"xls\").classList.add(\"hide\");$(\"pinBox\").classList.remove(\"hide\");$(\"pinErr\").textContent=msg||\"\";$(\"pin\").value=\"\";$(\"pin\").focus()}\nfunction openApp(){$(\"pinBox\").classList.add(\"hide\");$(\"app\").classList.remove(\"hide\");$(\"xls\").classList.remove(\"hide\")}\n$(\"pinBox\").addEventListener(\"submit\",async e=>{e.preventDefault();PIN=$(\"pin\").value.trim();if(!PIN)return;\n  try{const l=await raw(\"liste\",PIN);try{localStorage.setItem(KEY,PIN)}catch(e){}openApp();rows=l;render()}\n  catch(err){$(\"pinErr\").textContent=/SIFRE/.test(err?.message||err)?\"Şifre yanlış.\":String(err?.message||err)}});\n\nconst phone=t=>{let d=String(t||\"\").replace(/\\D/g,\"\");if(d.length<10)return\"\";if(d.startsWith(\"0\"))d=\"90\"+d.slice(1);else if(d.length===10)d=\"90\"+d;return d};\nconst trd=s=>{const m=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s||\"\");return m?`${m[3]}.${m[2]}.${m[1]}`:\"\"};\n\n/* form */\nfunction status(kind,html){const s=$(\"st\");if(!kind){s.classList.add(\"hide\");return}s.className=\"st\"+(kind===\"warn\"?\" warn\":\"\");s.innerHTML=(kind===\"busy\"?'<span class=\"spin\"></span>':\"\")+`<span>${html}</span>`}\nfunction fill(o){for(const k of F)$(\"f_\"+k).value=o?.[k]??(k===\"tur\"?\"Trafik\":\"\");$(\"f_ren\").checked=!!o?.ren}\nfunction openForm(title,row){editRow=row||null;$(\"fTitle\").textContent=title;$(\"del\").classList.toggle(\"hide\",!editRow);$(\"frm\").classList.remove(\"hide\");$(\"frm\").scrollIntoView({behavior:\"smooth\"})}\nfunction closeForm(){$(\"frm\").classList.add(\"hide\");belge=\"\";editRow=null;$(\"rawBox\").classList.add(\"hide\")}\n$(\"manual\").onclick=()=>{belge=\"\";fill(null);status(null);$(\"rawBox\").classList.add(\"hide\");openForm(\"Yeni poliçe\")};\n$(\"cancel\").onclick=closeForm;\n\nfunction toBase64(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(\",\")[1]);r.onerror=rej;r.readAsDataURL(blob)})}\nfunction shrink(file){return new Promise(res=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const s=Math.min(1,2400/Math.max(im.width,im.height)),c=document.createElement(\"canvas\");c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext(\"2d\").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>res(b||file),\"image/jpeg\",.9)};im.onerror=()=>{URL.revokeObjectURL(u);res(file)};im.src=u})}\n\nasync function scan(file){\n  if(!file||busy)return;busy=true;\n  fill(null);$(\"rawBox\").classList.add(\"hide\");openForm(\"Yeni poliçe\");\n  status(\"busy\",\"<b>Poliçe okunuyor…</b>Google belgeyi okuyor, 10–30 saniye sürebilir.\");\n  try{\n    const pdf=file.type===\"application/pdf\"||/\\.pdf$/i.test(file.name);\n    const blob=pdf?file:await shrink(file);\n    const r=await run(\"oku\",await toBase64(blob),pdf?\"application/pdf\":\"image/jpeg\",file.name||\"police\");\n    belge=r.belge;fill(r.alan);\n    $(\"raw\").value=r.metin||\"\";$(\"rawBox\").classList.remove(\"hide\");\n    const miss=[[\"ad\",\"sigortalı\"],[\"bit\",\"bitiş tarihi\"],[\"no\",\"poliçe no\"],[\"tel\",\"telefon\"]].filter(([k])=>!r.alan[k]).map(x=>x[1]);\n    if(r.tekrar)status(\"warn\",`<b>Bu poliçe no zaten tabloda var (${esc(r.tekrar)}).</b>Kaydedersen ikinci satır olarak eklenir.`);\n    else status(miss.length?\"warn\":\"ok\",`<b>Bilgiler dolduruldu, kontrol edip kaydet.</b>${miss.length?\"Bulunamayan: \"+esc(miss.join(\", \"))+\". Poliçede yıldızlı yazılan bilgiler okunamaz, elle gir.\":\"Tüm ana alanlar bulundu.\"}`);\n  }catch(e){status(\"warn\",`<b>Belge okunamadı.</b>${esc(e?.message||e)}. Bilgileri elle girebilirsin.`)}\n  busy=false;\n}\ndocument.querySelectorAll(\".pick\").forEach(i=>i.addEventListener(\"change\",e=>{const f=e.target.files[0];e.target.value=\"\";scan(f)}));\n\n$(\"frm\").addEventListener(\"submit\",async e=>{\n  e.preventDefault();\n  const o={};for(const k of F)o[k]=$(\"f_\"+k).value.trim();o.ren=$(\"f_ren\").checked;\n  if(!o.ad&&!o.no){toast(\"En azından sigortalı adını ya da poliçe no'yu yaz\");return}\n  if(!o.bit){toast(\"Hatırlatma için bitiş tarihi gerekli\");return}\n  $(\"save\").disabled=true;\n  try{await run(\"kaydet\",o,belge,editRow);toast(editRow?\"Değişiklikler kaydedildi\":\"Tabloya kaydedildi\");closeForm();load()}catch(err){toast(\"Kaydedilemedi: \"+(err?.message||err))}\n  $(\"save\").disabled=false;\n});\n$(\"del\").onclick=async()=>{\n  const b=$(\"del\");if(b.dataset.sure!==\"1\"){b.dataset.sure=\"1\";b.textContent=\"Emin misin? Tekrar bas\";setTimeout(()=>{b.dataset.sure=\"\";b.textContent=\"Sil\"},4000);return}\n  b.dataset.sure=\"\";b.textContent=\"Sil\";\n  try{await run(\"sil\",editRow);toast(\"Poliçe silindi\");closeForm();load()}catch(err){toast(\"Silinemedi: \"+(err?.message||err))}\n};\n\n/* liste */\nfunction card(s){\n  const k=s.kalan,u=s.ren||k==null||k<0?\"old\":k<=7?\"red\":k<=30?\"amb\":\"ok\",p=phone(s.tel);\n  const [a,b]=s.ren?[\"✓\",\"yenilendi\"]:k==null?[\"?\",\"tarih yok\"]:k<0?[-k,\"gün geçti\"]:k===0?[\"Bugün\",\"bitiyor\"]:[k,\"gün kaldı\"];\n  const msg=`Merhaba ${s.ad}, ${trd(s.bit)} tarihinde sona erecek ${s.tur||\"\"} poliçeniz${s.plaka?\" (\"+s.plaka+\")\":\"\"} için yenileme teklifi hazırlamamı ister misiniz?`;\n  const acts=(p?`<a class=\"btn\" href=\"tel:+${p}\">Ara</a><a class=\"btn\" href=\"https://wa.me/${p}?text=${encodeURIComponent(msg)}\" target=\"_blank\">WhatsApp</a>`:\"\")+(s.ren?\"\":`<button type=\"button\" class=\"btn\" data-ren=\"${s.row}\" style=\"color:#1f7a45\">Yenilendi</button>`);\n  return `<div class=\"pc\"><button type=\"button\" class=\"pm\" data-row=\"${s.row}\"><b>${esc(s.ad||\"İsimsiz\")}</b><div class=\"pill p-${u}\">${esc(a)}<small>${b}</small></div><span>${esc([s.bit?\"Bitiş \"+trd(s.bit):\"\",s.tur,s.plaka,s.sirket].filter(Boolean).join(\" · \"))}</span></button>${acts?`<div class=\"pa\">${acts}</div>`:\"\"}</div>`;\n}\nfunction render(){\n  const yakin=rows.filter(s=>!s.ren&&s.kalan!=null&&s.kalan<=30&&s.kalan>=-60).sort((a,b)=>a.kalan-b.kalan);\n  $(\"c-yakin\").textContent=yakin.length;$(\"c-tum\").textContent=rows.length;\n  $(\"t-yakin\").setAttribute(\"aria-selected\",tab===\"yakin\");$(\"t-tum\").setAttribute(\"aria-selected\",tab===\"tum\");\n  $(\"q\").classList.toggle(\"hide\",tab!==\"tum\");\n  let l=yakin;\n  if(tab===\"tum\"){const q=$(\"q\").value.trim().toLocaleLowerCase(\"tr\");l=rows.filter(s=>!q||F.some(k=>String(s[k]||\"\").toLocaleLowerCase(\"tr\").includes(q)))}\n  $(\"list\").innerHTML=l.length?l.map(card).join(\"\"):`<div class=\"empty\">${tab===\"yakin\"?\"Önümüzdeki 30 günde biten poliçe yok. Tüm poliçeleri görmek için “Tüm poliçeler”e bas.\":rows.length?\"Bu aramaya uyan poliçe yok.\":\"Henüz poliçe yok.\"}</div>`;\n}\nasync function load(){\n  try{rows=await run(\"liste\");render()}\n  catch(e){$(\"list\").innerHTML=`<div class=\"empty\">Liste yüklenemedi: ${esc(e?.message||e)}</div>`}\n}\n$(\"t-yakin\").onclick=()=>{tab=\"yakin\";render()};\n$(\"t-tum\").onclick=()=>{tab=\"tum\";render()};\n$(\"q\").oninput=render;\n$(\"list\").addEventListener(\"click\",async e=>{\n  const r=e.target.closest(\"[data-ren]\");\n  if(r){r.disabled=true;try{await run(\"yenilendi\",+r.dataset.ren);toast(\"Yenilendi olarak işaretlendi\");load()}catch(err){toast(\"İşaretlenemedi\");r.disabled=false}return}\n  const c=e.target.closest(\".pm[data-row]\");\n  if(c){const s=rows.find(x=>x.row===+c.dataset.row);if(!s)return;belge=\"\";fill(s);status(null);$(\"rawBox\").classList.add(\"hide\");openForm(s.ad||\"Poliçe\",s.row)}\n});\n\n/* Excel */\n$(\"xls\").onclick=async()=>{\n  const b=$(\"xls\");b.disabled=true;b.textContent=\"Hazırlanıyor…\";\n  try{const url=await run(\"excel\");const a=document.createElement(\"a\");a.href=url;a.target=\"_blank\";a.rel=\"noopener\";document.body.appendChild(a);a.click();a.remove();\n    $(\"list\").insertAdjacentHTML(\"beforebegin\",`<div class=\"st\" id=\"xlsNote\"><span><b>Excel dosyası hazır.</b>İnmediyse <a href=\"${esc(url)}\" target=\"_blank\" rel=\"noopener\">buraya bas</a>.</span></div>`);setTimeout(()=>$(\"xlsNote\")?.remove(),20000)}\n  catch(err){toast(\"Excel hazırlanamadı: \"+(err?.message||err))}\n  b.disabled=false;b.textContent=\"Excel'e aktar\";\n};\n\nif(PIN){openApp();load()}else askPin();\n}\n</script>\n</body>\n</html>\n";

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
  const after=(re,stopRe,ok,skip)=>{for(let i=0;i<lines.length;i++){const m=re.exec(fl[i]);if(!m||(skip&&skip.test(fl[i])))continue;let v=lines[i].slice(m.index+m[0].length).replace(/^[\s:;.\-–=]+/,"");if(stopRe){const s=stopRe.exec(fold(v));if(s)v=v.slice(0,s.index)}v=v.trim();if(v&&(!ok||ok(v)))return{v,i};if(v)continue;
    const n=lines[i+1];if(n&&!/^:/.test(n)&&!/:/.test(n.slice(0,25))&&(!ok||ok(n)))return{v:n,i:i+1};
    for(let j=i+1;j<Math.min(lines.length,i+(ok?16:6));j++){if(/^:/.test(lines[j])){const w=lines[j].replace(/^:\s*/,"").trim();if(w&&(!ok||ok(w)))return{v:w,i:j};if(!ok)break}}}return null};
  const STOP=/\s{2,}|\b(t\.?c\.?|tc kimlik|kimlik|vergi|v\.?k\.?n|tel|telefon|gsm|cep|adres|dogum|plaka|police|baslangic|bitis|e-?posta|uyruk|meslek|sigorta ettiren)\b/;
  // name: "SİGORTALI BİLGİLERİ", then "SİGORTA ETTİREN", then any name label (never insurer/agency lines)
  const nameOk=v=>{const t=v.replace(/\s+/g," ").trim(),f=fold(t);return t.length>=4&&!/[\d*@]/.test(t)&&/[A-Za-zÇĞİÖŞÜçğıöşü]{2,}\s+[A-Za-zÇĞİÖŞÜçğıöşü.]{2,}/.test(t)&&!/(sigorta|acente|aracilik|bilgi|mah\b|cad\b|sok\b|\/)/.test(f)||/\b(ltd|a\.?s\.?|san|tic)\b/.test(f)&&!/sigorta|acente/.test(f)&&!/\d|\*/.test(t)};
  const NL=/(adi\s*soyadi|ad\s*soyad|adi\s*\/\s*unvani|ad\s*\/\s*unvan|unvani)/;
  const inSec=head=>{const i=fl.findIndex(l=>head.test(l));if(i<0)return null;for(let j=i+1;j<Math.min(lines.length,i+10);j++){const m=NL.exec(fl[j]);if(!m)continue;let v=lines[j].slice(m.index+m[0].length).replace(/^[\s:]+/,"").split(/\s{2,}/)[0].trim();if(v&&nameOk(v))return v;for(let k=j+1;k<Math.min(lines.length,j+16);k++){if(/^:/.test(lines[k])){const w=lines[k].replace(/^:\s*/,"").trim();if(nameOk(w))return w}}}return null};
  out.ad=inSec(/^sigortali\s*(bilgi|:|$)/)||inSec(/sigorta ettiren\s*bilgi/)||"";
  if(!out.ad){for(const re of[/sigortali(nin)?\s*(adi\s*soyadi|ad\s*soyad|adi\s*\/\s*unvani|unvani|ad\s*\/\s*unvan|adi)\b/,/sigortali\s*:/,NL,/^sigortali\b(?!\s*(bilgi|ile|ya|nin|yer))/]){const r=after(re,STOP,nameOk,/sirket|acente/);if(r){out.ad=r.v.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü .&\-]/g," ").replace(/\s+/g," ").trim().slice(0,70);break}}}
  // TC / VKN
  const nums=text.match(/\b\d{10,11}\b/g)||[];
  out.tc=nums.find(tcOk)||"";
  if(!out.tc){const r=after(/(vergi\s*(no|numarasi|kimlik)|v\.?k\.?n)/);const m=r&&/\b\d{10}\b/.exec(r.v);if(m)out.tc=m[0]}
  // phone: mobile numbers not next to company/agency words
  const PRE=/(?:\+?90[\s.-]?|0[\s.-]?)?\(?5\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g;
  let best=null;for(let i=0;i<lines.length;i++){PRE.lastIndex=0;const m=PRE.exec(lines[i]);if(!m)continue;const ctx=fl[i]+" "+(fl[i-1]||"");const bad=/acente|sirket|cagri|musteri hiz|merkez|fax|faks/.test(ctx);const good=/sigortali|cep|gsm|tel/.test(ctx);const sc=(good?2:0)-(bad?3:0);if(!best||sc>best.sc)best={v:m[0],sc}}
  if(best&&best.sc>-3){let d=best.v.replace(/\D/g,"");d=d.slice(-10);out.tel="0"+d.slice(0,3)+" "+d.slice(3,6)+" "+d.slice(6,8)+" "+d.slice(8)}
  // policy number
  {const r=after(/police\s*(no|numarasi|nr)\b\.?/,null,v=>/\d{5,}/.test(v));if(r){const m=/[A-Z0-9][A-Z0-9\-\/]{4,}/i.exec(r.v);if(m&&/\d/.test(m[0]))out.no=m[0]}}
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
  {for(const re of[/odenecek\s*(toplam\s*)?(prim|tutar)/,/(police|brut|toplam)\s*primi\b/,/toplam\s*(brut\s*)?prim/,/brut\s*prim/,/net\s*prim/,/prim\s*tutari/,/\bprim\b/]){const r=after(re,null,v=>/\d,\d{2}\b|\d\.\d{2}\b|\bTL\b/.test(v)&&!/\d{4}\s*-\s*\d{4}/.test(v));if(!r)continue;const m=/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+,\d{1,2}|\d{2,7}(?:\.\d{1,2})?)/.exec(r.v);if(m){let s=m[1];if(/,\d{1,2}$/.test(s)||/\.\d{3}/.test(s))s=s.replace(/\./g,"").replace(",",".");const n=parseFloat(s);if(n>0){out.prim=String(n);break}}}}
  // note: vehicle
  {const mk=after(/\bmarka\b/,/\s{2,}|\bmodel\b|\btip\b|\byil\b/),md=after(/\bmodel(\s*yili)?\b/,/\s{2,}|\bmarka\b|\bplaka\b/);const p=[mk?.v,md?.v].filter(Boolean).map(s=>s.slice(0,30));if(p.length)out.not=p.join(" · ");if(/DASK|Konut|İşyeri/.test(out.tur)){const il=after(/il\s*\/\s*ilce(\s*\/\s*bucak-?\s*koy)?/,/\s{2,}/,v=>/[a-zçğıöşü]{3,}/i.test(v)),ad=after(/^(riziko\s*)?adres(i)?\s*(:|$)/,/\s{2,}/,v=>/[a-zçğıöşü]{3,}/i.test(v));const q=[ad?.v,il?.v].filter(v=>v&&!/\*/.test(v));if(q.length)out.not=q.join(", ").slice(0,120)}}
  return out;
}
return{parse,fold,TURLER};
})();
