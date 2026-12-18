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
