{
const TURLER=PARSER.TURLER;
const SIRKETLER=["Allianz","Anadolu Sigorta","Axa","Ak Sigorta","Sompo","HDI","Mapfre","Türkiye Sigorta","Quick Sigorta","Ray Sigorta","Neova","Doğa Sigorta","Unico","Zurich","Generali","Bereket","Hepiyi","Corpus","Groupama","Magdeburger","Ankara Sigorta","Koru Sigorta","Gulf Sigorta","Orient","Eureko","Türk Nippon","Şeker Sigorta","Referans Sigorta","Prive Sigorta","Aveon","Atlas Sigorta"];
const F=["ad","tc","tel","sirket","tur","no","plaka","prim","bas","bit","not"];
const $=i=>document.getElementById(i),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
$("f_tur").innerHTML=TURLER.map(t=>`<option>${t}</option>`).join("");
$("sirketler").innerHTML=SIRKETLER.map(t=>`<option value="${t}">`).join("");

let items=[],editId=null,view="home",filter="all";
const LS="police-takip-v1";

/* dates */
const today=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
const pd=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||"");return m?new Date(+m[1],m[2]-1,+m[3]):null};
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const trd=s=>{const d=pd(s);return d?d.toLocaleDateString("tr-TR"):""};
const left=it=>{const d=pd(it.bit);return d?Math.round((d-today())/864e5):null};
const primNum=v=>{let s=String(v??"").replace(/[^\d.,]/g,"");if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,"").replace(",",".");else if(/\.\d{3}(\.|$)/.test(s))s=s.replace(/\./g,"");else s=s.replace(/,/g,"");const n=parseFloat(s);return isNaN(n)?null:n};
const money=v=>{const n=primNum(v);return n==null?"":n.toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2})+" TL"};
function normDate(v){
  if(v==null||v==="")return"";
  if(v instanceof Date&&!isNaN(v))return ymd(v);
  if(typeof v==="number"&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return ymd(new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()))}
  const s=String(v).trim();let m;
  if(m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))return ymd(new Date(+m[1],m[2]-1,+m[3]));
  if(m=/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(s)){let y=+m[3];if(y<100)y+=2000;return ymd(new Date(y,m[2]-1,+m[1]))}
  return"";
}
const urg=(n,ren)=>ren||n==null||n<0?"old":n<=7?"red":n<=30?"amb":"ok";
function dayLbl(n,ren){if(ren)return["✓","yenilendi"];if(n==null)return["?","tarih yok"];if(n<0)return[String(-n),"gün geçti"];if(n===0)return["Bugün","bitiyor"];return[String(n),"gün kaldı"]}
const phone=t=>{let d=String(t||"").replace(/\D/g,"");if(!d)return"";if(d.startsWith("0"))d="90"+d.slice(1);else if(d.length===10)d="90"+d;return d};

/* render */
function card(it){
  const n=left(it),[a,b]=dayLbl(n,it.ren),u=urg(n,it.ren),p=phone(it.tel);
  const sub=[it.bit?"Bitiş "+trd(it.bit):"",it.plaka,it.sirket].filter(Boolean).join(" · ");
  const msg=`Merhaba ${it.ad||""}, ${trd(it.bit)} tarihinde sona erecek ${it.tur||""} poliçeniz${it.plaka?" ("+it.plaka+")":""} için yenileme teklifi hazırlamamı ister misiniz?`;
  let acts="";
  if(p)acts+=`<a class="btn" href="tel:+${p}"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-3 2a11 11 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/></svg>Ara</a><a class="btn" href="https://wa.me/${p}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24"><path d="M4 20l1.5-4A8 8 0 1112 20a8 8 0 01-4-1z"/></svg>WhatsApp</a>`;
  if(!it.ren)acts+=`<button class="done" data-ren="${esc(it.id)}"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>Yenilendi</button>`;
  return`<article class="pc"><button class="pm" data-id="${esc(it.id)}"><h3>${esc(it.ad||"İsimsiz")}</h3><div class="pill p-${u}">${esc(a)}<small>${esc(b)}</small></div><div class="sub">${esc(sub)}</div><div class="chips">${it.tur?`<span class="chip">${esc(it.tur)}</span>`:""}${it.tel?`<span class="chip" style="background:var(--bg);color:var(--mute)">${esc(it.tel)}</span>`:""}</div></button>${acts?`<div class="pa">${acts}</div>`:""}</article>`;
}
const byBit=(a,b)=>(a.bit||"9").localeCompare(b.bit||"9");
const FLT=[["all","Hepsi"],["7","7 gün"],["30","30 gün"],["60","60 gün"],["active","Aktif"],["old","Süresi geçen"],["ren","Yenilenen"]];
function pass(it,f){const n=left(it),open=!it.ren&&n!=null;
  return f==="all"||(f==="7"&&open&&n>=0&&n<=7)||(f==="30"&&open&&n>=0&&n<=30)||(f==="60"&&open&&n>=0&&n<=60)||(f==="active"&&n!=null&&n>=0&&!it.ren)||(f==="old"&&open&&n<0)||(f==="ren"&&it.ren)}
function render(){
  const open=items.filter(i=>!i.ren&&left(i)!=null);
  const g7=open.filter(i=>left(i)>=0&&left(i)<=7).sort(byBit);
  const g30=open.filter(i=>left(i)>7&&left(i)<=30).sort(byBit);
  const gold=open.filter(i=>left(i)<0&&left(i)>=-60).sort(byBit).reverse();
  $("s7").textContent=g7.length;$("s30").textContent=g7.length+g30.length;$("sold").textContent=open.filter(i=>left(i)<0).length;
  $("c-home").textContent=g7.length+g30.length;$("c-all").textContent=items.length;
  const grp=(t,l)=>l.length?`<div class="grp"><h2>${t}<span class="c">${l.length} poliçe</span></h2><div class="list">${l.map(card).join("")}</div></div>`:"";
  $("groups").innerHTML=(grp("Bu hafta bitiyor",g7)+grp("Bu ay bitiyor",g30)+grp("Süresi geçti, yenilenmedi",gold))||`<div class="grp"><div class="empty">${items.length?"Önümüzdeki 30 günde biten poliçe yok.":"Henüz poliçe yok. İlk poliçenin fotoğrafını çek ya da PDF'ini yükle."}</div></div>`;
  $("flt").innerHTML=FLT.map(([k,t])=>`<button data-f="${k}" aria-pressed="${k===filter}">${t}</button>`).join("");
  const q=$("q").value.trim().toLocaleLowerCase("tr");
  const rows=items.filter(it=>pass(it,filter)&&(!q||F.some(k=>String(it[k]??"").toLocaleLowerCase("tr").includes(q)))).sort(byBit);
  $("all").innerHTML=rows.length?rows.map(card).join(""):`<div class="empty">Bu aramaya uyan poliçe yok.</div>`;
  backupNote();
}
function go(v,f){view=v;if(f)filter=f;$("v-home").classList.toggle("hide",v!=="home");$("v-all").classList.toggle("hide",v!=="all");$("t-home").setAttribute("aria-selected",v==="home");$("t-all").setAttribute("aria-selected",v==="all");render();scrollTo({top:0})}
$("t-home").onclick=()=>go("home");$("t-all").onclick=()=>go("all");
$$("[data-go]").forEach(b=>b.onclick=()=>go("all",b.dataset.go));
$("flt").onclick=e=>{const b=e.target.closest("[data-f]");if(b){filter=b.dataset.f;render()}};
$("q").oninput=render;

/* storage: this phone only */
function load(){try{items=JSON.parse(localStorage.getItem(LS)||"[]")}catch(e){items=[]}}
function persist(){try{localStorage.setItem(LS,JSON.stringify(items));return true}catch(e){toast("Kaydedilemedi: telefonda yer kalmamış olabilir");return false}}
function save(it){const i=items.findIndex(x=>x.id===it.id);if(i<0)items.push(it);else items[i]=it;persist();render()}
function remove(id){items=items.filter(x=>x.id!==id);persist();render()}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function backupNote(){
  let last=null;try{last=localStorage.getItem(LS+"-backup")}catch(e){}
  const days=last?Math.floor((Date.now()-+last)/864e5):null;
  const need=items.length>=5&&(days==null||days>=14);
  $("mode").innerHTML=`Kayıtlar bu telefonda saklanır. ${last?`Son yedek: ${days===0?"bugün":days+" gün önce"}.`:"Henüz yedek alınmadı."} ${need?`<button class="line" id="bkBtn" style="min-height:38px;margin-left:6px">Şimdi Excel yedeği al</button>`:""}`;
  $("bkBtn")?.addEventListener("click",exportXls);
}

/* toast with undo */
let tt,undoFn=null;
function toast(m,undo,ms=4000){$("tmsg").textContent=m;undoFn=undo||null;$("tundo").classList.toggle("hide",!undo);$("toast").style.display="flex";clearTimeout(tt);tt=setTimeout(()=>{$("toast").style.display="none";undoFn=null},undo?6000:ms)}
$("tundo").onclick=()=>{const f=undoFn;undoFn=null;$("toast").style.display="none";if(f)f()};

/* sheets */
const openSh=id=>{$$("dialog[open]").forEach(d=>{if(d.id!=="dlg")d.close()});$(id).showModal()};
$$("[data-add]").forEach(b=>b.onclick=()=>openSh("addSh"));
$("menuBtn").onclick=()=>openSh("menuSh");
$$("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
$$("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d&&d.id!=="dlg")d.close()}));
$("manBtn").onclick=()=>{$("addSh").close();openDlg(null)};

/* form */
let scanning=0;
function setScan(state,txt,thumb){
  const b=$("sbox");b.classList.toggle("hide",!state);b.classList.toggle("warn",state==="warn");
  if(thumb!==undefined)$("sthumb").innerHTML=thumb;
  $("stxt").innerHTML=txt||"";
  $("frm").querySelectorAll("fieldset,textarea,#sBtn").forEach(e=>e.disabled=state==="busy");
}
function fill(it){for(const k of F)$("f_"+k).value=it?.[k]??(k==="tur"?"Trafik":"");$("f_ren").checked=!!it?.ren}
function quick(it){
  const q=$("qa");const p=phone(it?.tel);
  q.classList.toggle("hide",!(editId&&p));
  if(editId&&p)q.innerHTML=`<a class="btn" href="tel:+${p}">Ara: ${esc(it.tel)}</a><a class="btn" href="https://wa.me/${p}" target="_blank" rel="noopener">WhatsApp</a>`;
}
function openDlg(it){
  editId=it?.id||null;scanning++;
  $("dTitle").textContent=editId?(it.ad||"Poliçe"):"Yeni poliçe";
  fill(it);quick(it);setScan(null);$("rawBox").classList.add("hide");
  $("delBtn").classList.toggle("hide",!editId);
  $$("dialog[open]").forEach(d=>d.close());
  $("dlg").showModal();
}
$("xBtn").onclick=$("cBtn").onclick=()=>{scanning++;$("dlg").close()};
$("plus1").onclick=()=>{const d=pd($("f_bas").value);if(d){d.setFullYear(d.getFullYear()+1);$("f_bit").value=ymd(d)}};
$("frm").addEventListener("submit",e=>{
  e.preventDefault();
  const it={id:editId||uid()};
  for(const k of F)it[k]=$("f_"+k).value.trim();
  if(!it.ad&&!it.no){toast("En azından sigortalı adını ya da poliçe no'yu yaz");return}
  if(!it.bit){toast("Hatırlatma için bitiş tarihi gerekli");$("f_bit").focus();return}
  it.plaka=it.plaka.toLocaleUpperCase("tr");
  it.ren=$("f_ren").checked;
  it.updated=new Date().toISOString();
  const old=items.find(x=>x.id===it.id);it.created=old?.created||it.updated;
  save(it);$("dlg").close();toast(old?"Değişiklikler kaydedildi":"Poliçe eklendi");
});
$("delBtn").onclick=()=>{const it=items.find(x=>x.id===editId);if(!it)return;remove(it.id);$("dlg").close();toast("Poliçe silindi",()=>save(it))};
document.addEventListener("click",e=>{
  const r=e.target.closest("[data-ren]");
  if(r){const it=items.find(x=>x.id===r.dataset.ren);if(!it)return;const prev={...it};save({...it,ren:true,updated:new Date().toISOString()});toast(`${it.ad||"Poliçe"} yenilendi olarak işaretlendi`,()=>save(prev));return}
  const c=e.target.closest(".pm[data-id]");
  if(c){const it=items.find(x=>x.id===c.dataset.id);if(it)openDlg(it)}
});

/* reading a policy on the phone */
function loadScript(src){return new Promise((res,rej)=>{if(document.querySelector(`script[src="${src}"]`))return res();const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>{s.remove();rej(new Error("İnternet bağlantısı gerekli (okuma bileşeni indirilemedi)."))};document.head.appendChild(s)})}
let pdfReady=null,ocrWorker=null,ocrProg=()=>{};
function pdfLib(){
  return pdfReady||=(async()=>{
    const B="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
    await loadScript(B+"pdf.min.js");await loadScript(B+"pdf.worker.min.js");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc=B+"pdf.worker.min.js";
    return window.pdfjsLib;
  })().catch(e=>{pdfReady=null;throw e});
}
async function ocr(blobs,prog){
  await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js");
  ocrProg=prog;
  if(!ocrWorker)ocrWorker=await Tesseract.createWorker("tur",1,{logger:m=>{if(m.status==="recognizing text")ocrProg("Yazılar okunuyor",m.progress);else if(/loading|initializ/.test(m.status))ocrProg("Okuma bileşeni hazırlanıyor (ilk seferde biraz sürer)",m.progress)}}).catch(e=>{ocrWorker=null;throw new Error("İnternet bağlantısı gerekli (okuma bileşeni indirilemedi).")});
  let txt="";for(let i=0;i<blobs.length;i++){const r=await ocrWorker.recognize(blobs[i]);txt+="\n"+r.data.text}
  return txt;
}
function prep(src,maxSide){const c=document.createElement("canvas");const s=Math.min(2.5,maxSide/Math.max(src.width,src.height));c.width=Math.round(src.width*s);c.height=Math.round(src.height*s);const x=c.getContext("2d");x.filter="grayscale(1) contrast(1.35)";x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height);return c}
function imgCanvas(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const c=prep(im,2400);URL.revokeObjectURL(u);res(c)};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("Görsel açılamadı. iPhone HEIC fotoğrafıysa kamerayla yeniden çekmeyi dene."))};im.src=u})}
async function readPdf(file,prog){
  const lib=await pdfLib();
  const pdf=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  const N=Math.min(pdf.numPages,4);let text="";
  for(let i=1;i<=N;i++){const pg=await pdf.getPage(i);const tc=await pg.getTextContent();let last=null;text+="\n";for(const t of tc.items){const y=t.transform?.[5];if(last!=null&&Math.abs(y-last)>3)text+="\n";else if(last!=null)text+="  ";text+=t.str;last=y}}
  if(text.replace(/\s/g,"").length>=150)return text;
  const imgs=[];
  for(let i=1;i<=Math.min(N,2);i++){const pg=await pdf.getPage(i);const v0=pg.getViewport({scale:1});const vp=pg.getViewport({scale:Math.min(3,2400/Math.max(v0.width,v0.height))});const c=document.createElement("canvas");c.width=vp.width;c.height=vp.height;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;imgs.push(c)}
  return ocr(imgs,prog);
}
const isPdf=f=>f.type==="application/pdf"||/\.pdf$/i.test(f.name||"");
async function scan(file){
  if(!file)return;
  openDlg(null);const my=scanning;
  const pdf=isPdf(file),url=pdf?null:URL.createObjectURL(file);
  const thumb=pdf?`<span class="doc">PDF</span>`:`<img src="${url}" alt="">`;
  const busy=(t,p)=>{if(my!==scanning)return;setScan("busy",`<span style="display:flex;gap:10px;align-items:center"><span class="spin"></span><span><b>${esc(t)}${p!=null?" %"+Math.round(p*100):""}</b>Lütfen bekle, bu ekranı kapatma.</span></span>`)};
  setScan("busy","",thumb);busy(pdf?"PDF poliçe okunuyor":"Fotoğraf hazırlanıyor");
  try{
    const text=pdf?await readPdf(file,busy):await ocr([await imgCanvas(file)],busy);
    if(my!==scanning)return;
    const it=PARSER.parse(text);
    fill(it);
    $("raw").value=text.trim();$("rawBox").classList.remove("hide");
    const miss=[["ad","sigortalı"],["bit","bitiş tarihi"],["no","poliçe no"],["tel","telefon"],["plaka","plaka"]].filter(([k])=>!it[k]&&!(k==="plaka"&&!/Kasko|Trafik/.test(it.tur))).map(x=>x[1]);
    const found=F.filter(k=>it[k]&&k!=="tur").length;
    const dup=it.no&&items.find(x=>x.no&&x.no===it.no);
    if(dup)setScan("warn",`<b>Bu poliçe no zaten kayıtlı (${esc(dup.ad)}).</b>Kaydedersen ikinci bir kayıt olarak eklenir.`);
    else if(found<2)setScan("warn",`<b>Belgeden pek bilgi çıkarılamadı.</b>Daha net, düz ve aydınlık bir fotoğrafla tekrar dene ya da elle doldur.`);
    else setScan(miss.length?"warn":"ok",`<b>Bilgiler dolduruldu, kontrol edip kaydet.</b>${miss.length?"Bulunamayan: "+esc(miss.join(", "))+". Aşağıdaki “Okunan metin” bölümünden bakabilirsin.":"Tüm ana alanlar bulundu."}`);
  }catch(err){
    if(my!==scanning)return;
    setScan("warn",`<b>${esc(err?.message||"Belge okunamadı.")}</b>Bilgileri elle girebilirsin.`);
  }finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
$$(".camIn,.docIn").forEach(inp=>inp.addEventListener("change",e=>{const f=e.target.files[0];e.target.value="";scan(f)}));
$("copyRaw").onclick=async()=>{try{await navigator.clipboard.writeText($("raw").value);toast("Metin kopyalandı")}catch(e){$("raw").select();toast("Metni seçtim, kopyalayabilirsin")}};

/* files out */
function download(filename,blob){
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
}
const COLS=[["ad","Sigortalı"],["tc","TC / Vergi no"],["tel","Telefon"],["sirket","Şirket"],["tur","Poliçe türü"],["no","Poliçe no"],["plaka","Plaka"],["prim","Prim (TL)"],["bas","Başlangıç"],["bit","Bitiş"],["kalan","Kalan gün"],["durum","Durum"],["not","Not"]];
async function exportXls(){
  $("menuSh").close();
  if(!items.length){toast("Aktarılacak poliçe yok");return}
  try{await loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js")}catch(e){toast(e.message);return}
  const rows=[...items].sort(byBit).map(it=>{const n=left(it),o={};for(const[k,h]of COLS){
    if(k==="bas"||k==="bit")o[h]=pd(it[k])||"";
    else if(k==="prim")o[h]=primNum(it.prim)??"";
    else if(k==="kalan")o[h]=it.ren||n==null?"":n;
    else if(k==="durum")o[h]=it.ren?"Yenilendi":n==null?"":n<0?"Süresi geçti":n<=30?"Yaklaşıyor":"Aktif";
    else o[h]=it[k]||""}return o});
  const ws=XLSX.utils.json_to_sheet(rows,{cellDates:true});
  ws["!cols"]=COLS.map(([k])=>({wch:k==="not"?40:k==="ad"?26:14}));
  const R=XLSX.utils.decode_range(ws["!ref"]);
  for(let r=1;r<=R.e.r;r++){for(const c of[8,9]){const a=XLSX.utils.encode_cell({r,c});if(ws[a]?.t==="d")ws[a].z="dd.mm.yyyy"}const p=ws[XLSX.utils.encode_cell({r,c:7})];if(p?.t==="n")p.z="#,##0.00"}
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Poliçeler");
  download(`policeler-${ymd(new Date())}.xlsx`,new Blob([XLSX.write(wb,{bookType:"xlsx",type:"array",cellDates:true})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  try{localStorage.setItem(LS+"-backup",String(Date.now()))}catch(e){}
  backupNote();toast("Excel dosyası indirildi");
}
$("xlsBtn").onclick=$("xlsBtn2").onclick=exportXls;

$("icsBtn").onclick=()=>{
  $("menuSh").close();
  const up=items.filter(i=>!i.ren&&left(i)!=null&&left(i)>=0);
  if(!up.length){toast("Takvime eklenecek, süresi devam eden poliçe yok");return}
  const e=s=>String(s||"").replace(/[\\;,]/g,m=>"\\"+m).replace(/\n/g,"\\n");
  const stamp=new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
  const f=x=>ymd(x).replace(/-/g,"");
  const ev=up.map(it=>{const d=pd(it.bit),n=new Date(d);n.setDate(n.getDate()+1);return["BEGIN:VEVENT",`UID:${it.id}@police-takip`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${f(d)}`,`DTEND;VALUE=DATE:${f(n)}`,`SUMMARY:${e(`Poliçe bitiyor: ${it.ad} (${it.tur}${it.plaka?" "+it.plaka:""})`)}`,`DESCRIPTION:${e(`${it.sirket} · Poliçe no: ${it.no}\nTel: ${it.tel}\n${it.not||""}`)}`,"BEGIN:VALARM","ACTION:DISPLAY","TRIGGER:-P15D","DESCRIPTION:15 gün sonra poliçe bitiyor","END:VALARM","BEGIN:VALARM","ACTION:DISPLAY","TRIGGER:-P3D","DESCRIPTION:3 gün sonra poliçe bitiyor","END:VALARM","END:VEVENT"].join("\r\n")});
  download("police-hatirlatmalari.ics",new Blob([["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Police takip//TR","CALSCALE:GREGORIAN",...ev,"END:VCALENDAR"].join("\r\n")],{type:"text/calendar"}));
  toast("Takvim dosyası indirildi; açınca takvime eklenir");
};

/* Excel import (also restores a backup made by this app) */
$("xlsIn").addEventListener("change",async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  $("menuSh").close();
  try{
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js");
    const wb=XLSX.read(await file.arrayBuffer(),{cellDates:true});
    const aoa=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:""}).filter(r=>r.some(c=>c!==""));
    if(aoa.length<2){toast("Dosyada satır bulunamadı");return}
    const hdr=aoa[0].map(h=>PARSER.fold(h).trim());
    const exact=Object.fromEntries(COLS.map(([k,h])=>[k,hdr.indexOf(PARSER.fold(h))]));
    let map;
    if(exact.ad>=0&&exact.bit>=0)map=exact;
    else{const g=re=>hdr.findIndex(h=>re.test(h));map={ad:g(/sigortali|ad.?soyad|musteri|unvan|^ad/),tc:g(/\btc\b|vergi|kimlik|vkn/),tel:g(/tel|gsm|cep/),sirket:g(/sirket|firma/),tur:g(/tur|brans|urun/),no:g(/police.?(no|num)/),plaka:g(/plaka/),prim:g(/prim|tutar/),bas:g(/basla/),bit:g(/bitis|vade|son tarih/),not:g(/^not|aciklama/),durum:g(/^durum/)}}
    const have=new Set(items.map(x=>x.no).filter(Boolean));
    let n=0,skip=0;
    for(const r of aoa.slice(1)){
      const it={id:uid()};
      for(const k of F){const i=map[k];it[k]=Number.isInteger(i)&&i>=0?r[i]:""}
      it.bas=normDate(it.bas);it.bit=normDate(it.bit);
      for(const k of F)it[k]=String(it[k]??"").trim();
      if(!it.ad&&!it.no)continue;
      if(it.no&&have.has(it.no)){skip++;continue}
      if(it.tur&&!TURLER.includes(it.tur))it.tur=TURLER.find(t=>PARSER.fold(it.tur).includes(PARSER.fold(t)))||it.tur;
      it.ren=map.durum>=0&&PARSER.fold(r[map.durum]).startsWith("yenilendi");
      it.created=it.updated=new Date().toISOString();
      items.push(it);have.add(it.no);n++;
    }
    persist();render();
    toast(`${n} poliçe eklendi${skip?`, ${skip} tanesi zaten kayıtlıydı`:""}`);
  }catch(err){toast("Dosya okunamadı: "+(err?.message||err))}
});

/* boot */
load();render();
try{navigator.storage?.persist?.()}catch(e){}
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
}
