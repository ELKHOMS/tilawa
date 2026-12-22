/* تلاوة: موقع الاستماع للقرآن الكريم */
{
const API="https://www.mp3quran.net/api/v3";
const TEXT_API="https://api.alquran.cloud/v1";
const AYAH_CDN="https://everyayah.com/data";
const $=id=>document.getElementById(id);
const app=$("app"),audio=$("audio");

/* ---------- أدوات صغيرة ---------- */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ar=n=>Number(n).toLocaleString("ar-EG");
const pad=n=>String(n).padStart(3,"0");
const store={
  get(k,d){try{const v=localStorage.getItem("tilawa:"+k);return v==null?d:JSON.parse(v)}catch{return d}},
  set(k,v){try{localStorage.setItem("tilawa:"+k,JSON.stringify(v))}catch{}}
};
const norm=s=>String(s).replace(/[أإآا]/g,"ا").replace(/[ىي]/g,"ي").replace(/ة/g,"ه").replace(/[\u064B-\u0652\u0670]/g,"").replace(/\s+/g," ").trim();
const fmt=t=>{if(!isFinite(t))return"0:00";t=Math.floor(t);const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=String(t%60).padStart(2,"0");return h?`${h}:${String(m).padStart(2,"0")}:${s}`:`${m}:${s}`};
const toast=msg=>{const t=$("toast");t.textContent=msg;t.classList.add("show");clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove("show"),2200)};
const COLORS=["#0d2a24","#5a3a1a","#1f3b57","#4a2545","#24462f","#6b2d1f","#2f3d4a","#3d3a14"];
const avColor=name=>{let h=0;for(const c of String(name))h=(h*31+c.charCodeAt(0))>>>0;return COLORS[h%COLORS.length]};
const initial=name=>{const w=String(name).replace(/^(الشيخ|القارئ)\s+/,"").trim();return w[0]||"ق"};
const avatar=(name,cls="av")=>`<span class="${cls}" style="background:${avColor(name)}">${esc(initial(name))}</span>`;
const ayCount=n=>`${ar(n)} ${n>=3&&n<=10?"آيات":"آية"}`;
const surahName=n=>SURAHS[n-1]?.[0]||"";
const ICON={
  play:'<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause:'<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  down:'<svg viewBox="0 0 24 24"><path d="M11 4h2v9l3.5-3.5 1.4 1.4L12 16.8 6.1 10.9l1.4-1.4L11 13zM5 18h14v2H5z"/></svg>',
  share:'<svg viewBox="0 0 24 24"><path d="M18 16a3 3 0 0 0-2.2 1l-7-4a3 3 0 0 0 0-2l7-4A3 3 0 1 0 15 5l-7 4a3 3 0 1 0 0 6l7 4a3 3 0 1 0 3-3z"/></svg>',
  heart:'<svg viewBox="0 0 24 24"><path d="M12 21l-1.4-1.3C5.4 15 2 12 2 8.3A5.3 5.3 0 0 1 7.5 3 6 6 0 0 1 12 5.1 6 6 0 0 1 16.5 3 5.3 5.3 0 0 1 22 8.3c0 3.7-3.4 6.7-8.6 11.4z"/></svg>',
  book:'<svg viewBox="0 0 24 24"><path d="M4 4h7a3 3 0 0 1 1 .2V20a3 3 0 0 0-1-.2H4zM20 4h-7a3 3 0 0 0-1 .2V20a3 3 0 0 1 1-.2h7z"/></svg>'
};

/* ---------- البيانات ---------- */
let reciters=[],radios=[];
async function getJSON(url,key,maxAgeH=24){
  const c=key&&store.get("cache:"+key);
  if(c&&Date.now()-c.at<maxAgeH*36e5)return c.data;
  try{
    const r=await fetch(url);if(!r.ok)throw new Error(r.status);
    const data=await r.json();
    if(key)store.set("cache:"+key,{at:Date.now(),data});
    return data;
  }catch(e){if(c)return c.data;throw e}
}
async function loadReciters(){
  if(reciters.length)return reciters;
  const d=await getJSON(`${API}/reciters?language=ar`,"reciters");
  reciters=(d.reciters||[]).filter(r=>r.moshaf?.length).map(r=>({
    id:r.id,name:r.name.trim(),letter:r.letter,
    moshaf:r.moshaf.map(m=>({id:m.id,name:m.name,server:m.server,total:m.surah_total,list:String(m.surah_list).split(",").map(Number).filter(Boolean)}))
  }));
  // قرّاء إضافيون بالمصحف كامل من quranicaudio.com
  for(const [id,name,path,mname] of (typeof EXTRA_RECITERS!=="undefined"?EXTRA_RECITERS:[])){
    const ms={id,name:mname,server:"https://download.quranicaudio.com/quran/"+path,total:114,list:Array.from({length:114},(_,i)=>i+1)};
    const same=reciters.find(r=>norm(r.name)===norm(name));
    if(same){if(!same.moshaf.some(m=>m.list.length>=114))same.moshaf.unshift(ms)}
    else reciters.push({id,name,letter:name.replace(/^(تراويح\s+)/,"")[0],moshaf:[ms]});
  }
  reciters.sort((a,b)=>a.name.localeCompare(b.name,"ar"));
  return reciters;
}
const findReciter=id=>reciters.find(r=>r.id==id);
const surahURL=(m,n)=>m.server.replace(/\/?$/,"/")+pad(n)+".mp3";
const totalSurahs=r=>Math.max(...r.moshaf.map(m=>m.total||m.list.length));
const isComplete=r=>r.moshaf.some(m=>m.list.length>=114);
const riwaya=m=>String(m.name).split(" - ")[0].replace(/^(برواية|رواية)\s+/,"").trim();

/* ---------- المفضلة والمتابعة ---------- */
const favs={get:()=>store.get("favs",{reciters:[],surahs:[]}),
  has(t,id){return this.get()[t].includes(String(id))},
  toggle(t,id){const f=this.get(),i=f[t].indexOf(String(id));i<0?f[t].unshift(String(id)):f[t].splice(i,1);store.set("favs",f);return i<0}};

/* ---------- المشغّل ---------- */
let queue=[],qi=-1,repeat=store.get("repeat",0),speed=store.get("speed",1),sleepT=null;
const REP=["لا","السورة","الكل"],SPEEDS=[0.75,1,1.25,1.5,2];
function playQueue(items,i=0,startAt=0){
  queue=items;qi=i;loadItem(startAt,true);
}
function loadItem(startAt=0,autoplay=true){
  const it=queue[qi];if(!it)return;
  audio.src=it.url;audio.playbackRate=speed;
  $("player").hidden=false;
  $("pTitle").textContent=it.title;$("pSub").textContent=it.sub||"";
  $("pDown").href=it.url;
  const go=()=>{if(startAt)audio.currentTime=startAt;if(autoplay)audio.play().catch(()=>{})};
  if(startAt)audio.addEventListener("loadedmetadata",go,{once:true});else go();
  if(autoplay&&startAt)audio.play().catch(()=>{});
  if("mediaSession" in navigator){
    navigator.mediaSession.metadata=new MediaMetadata({title:it.title,artist:it.sub||"",album:"تلاوة"});
  }
  markPlaying();
}
function markPlaying(){
  const it=queue[qi];
  document.querySelectorAll("[data-key]").forEach(el=>{
    const on=it&&el.dataset.key===it.key;
    el.classList.toggle("playing",on);
    const b=el.querySelector(".play");if(b)b.innerHTML=on&&!audio.paused?ICON.pause:ICON.play;
  });
  $("pIcon").innerHTML=audio.paused?'<path d="M8 5v14l11-7z"/>':'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>';
  $("pPlay").setAttribute("aria-label",audio.paused?"تشغيل":"إيقاف مؤقت");
}
function next(dir=1){
  if(!queue.length)return;
  let n=qi+dir;
  if(n>=queue.length){if(repeat===2)n=0;else return}
  if(n<0)n=0;
  qi=n;loadItem();
}
audio.addEventListener("play",markPlaying);
audio.addEventListener("pause",markPlaying);
audio.addEventListener("ended",()=>{if(repeat===1){audio.currentTime=0;audio.play()}else next(1)});
audio.addEventListener("timeupdate",()=>{
  const d=audio.duration||0;
  $("pCur").textContent=fmt(audio.currentTime);$("pDur").textContent=fmt(d);
  if(!$("pSeek").dragging)$("pSeek").value=d?audio.currentTime/d*1000:0;
  const it=queue[qi];
  if(it&&!it.noResume&&Math.floor(audio.currentTime)%5===0)store.set("last",{item:it,t:audio.currentTime,q:queue.filter(x=>!x.noResume).length===queue.length?queue:[it],qi:queue.length?qi:0});
});
audio.addEventListener("error",()=>{if(audio.src)toast("تعذّر تشغيل هذا الملف، جرّب قارئًا أو رواية أخرى")});
$("pPlay").onclick=()=>audio.paused?audio.play().catch(()=>{}):audio.pause();
$("pNext").onclick=()=>next(1);
$("pPrev").onclick=()=>audio.currentTime>5?audio.currentTime=0:next(-1);
const seek=$("pSeek");
seek.addEventListener("input",()=>{seek.dragging=true;$("pCur").textContent=fmt(seek.value/1000*(audio.duration||0))});
seek.addEventListener("change",()=>{audio.currentTime=seek.value/1000*(audio.duration||0);seek.dragging=false});
const setRepeat=()=>{$("pRepeat").textContent="تكرار: "+REP[repeat];$("pRepeat").classList.toggle("on",repeat>0)};
$("pRepeat").onclick=()=>{repeat=(repeat+1)%3;store.set("repeat",repeat);setRepeat()};
const setSpeed=()=>{$("pSpeed").textContent=speed+"×";audio.playbackRate=speed};
$("pSpeed").onclick=()=>{speed=SPEEDS[(SPEEDS.indexOf(speed)+1)%SPEEDS.length];store.set("speed",speed);setSpeed()};
const SLEEPS=[0,15,30,60];let sleepI=0;
$("pSleep").onclick=()=>{
  sleepI=(sleepI+1)%SLEEPS.length;clearTimeout(sleepT);
  const m=SLEEPS[sleepI];$("pSleep").textContent=m?`إيقاف بعد ${ar(m)} د`:"مؤقت";$("pSleep").classList.toggle("on",!!m);
  if(m){sleepT=setTimeout(()=>{audio.pause();sleepI=0;$("pSleep").textContent="مؤقت";$("pSleep").classList.remove("on");toast("تم إيقاف التلاوة")},m*6e4);toast(`سيتوقف التشغيل بعد ${ar(m)} دقيقة`)}
};
$("pDown").onclick=e=>{const it=queue[qi];if(it){e.preventDefault();download(it.url,it.file||it.title+".mp3")}};
$("pClose").onclick=()=>{audio.pause();$("player").hidden=true};
setRepeat();setSpeed();
if("mediaSession" in navigator){
  navigator.mediaSession.setActionHandler("play",()=>audio.play());
  navigator.mediaSession.setActionHandler("pause",()=>audio.pause());
  navigator.mediaSession.setActionHandler("nexttrack",()=>next(1));
  navigator.mediaSession.setActionHandler("previoustrack",()=>next(-1));
}
document.addEventListener("keydown",e=>{
  if(e.target.matches("input,select,textarea")||$("player").hidden)return;
  if(e.code==="Space"){e.preventDefault();$("pPlay").click()}
});

/* ---------- تحميل ومشاركة ---------- */
async function download(url,name){
  toast("جاري تجهيز التحميل…");
  try{
    const r=await fetch(url);if(!r.ok)throw 0;
    const b=await r.blob(),a=document.createElement("a");
    a.href=URL.createObjectURL(b);a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast("بدأ التحميل");
  }catch{
    window.open(url,"_blank","noopener");
    toast("اتفتح الملف، اضغط على النقاط الثلاث ثم تنزيل");
  }
}
async function share(title,hash){
  const url=location.href.split("#")[0]+"#"+hash;
  try{if(navigator.share){await navigator.share({title,url});return}}catch{return}
  try{await navigator.clipboard.writeText(url);toast("تم نسخ الرابط")}catch{toast(url)}
}

/* ---------- صفوف السور ---------- */
function surahRow(r,m,n){
  const key=`${r.id}-${m.id}-${n}`,[name,ayat,mk]=SURAHS[n-1];
  return `<div class="srow" data-key="${key}">
    <span class="num">${ar(n)}</span>
    <div class="nm"><b>${esc(name)}</b><small>${mk?"مكية":"مدنية"} · ${ayCount(ayat)}</small></div>
    <a class="ib" href="#surah-${n}" title="اقرأ السورة" aria-label="اقرأ سورة ${esc(name)}">${ICON.book}</a>
    <button class="ib" data-act="down" data-n="${n}" title="تحميل" aria-label="تحميل سورة ${esc(name)}">${ICON.down}</button>
    <button class="ib play" data-act="play" data-n="${n}" aria-label="تشغيل سورة ${esc(name)}">${ICON.play}</button>
  </div>`;
}
const itemFor=(r,m,n)=>({key:`${r.id}-${m.id}-${n}`,url:surahURL(m,n),title:"سورة "+surahName(n),sub:r.name+(riwaya(m)?" · "+riwaya(m):""),file:`${surahName(n)} - ${r.name}.mp3`,hash:`reciter-${r.id}-${m.id}`});

/* ---------- الصفحات ---------- */
const views={};

views.home=async()=>{
  const last=store.get("last");
  app.innerHTML=`
  <section class="hero">
    <div>
      <h1>القرآن الكريم كاملًا بصوت من تحب من القرّاء</h1>
      <p>اختر الشيخ، واستمع لأي سورة من المئة والأربع عشرة سورة، واقرأ معها نص المصحف، وحمّلها لتسمعها في أي وقت.</p>
      <form class="search" id="hs" role="search"><input id="hq" placeholder="ابحث عن قارئ أو سورة…" aria-label="ابحث عن قارئ أو سورة"><button>بحث</button></form>
      <div class="stats"><div><b id="stR">…</b><span>قارئ</span></div><div><b>${ar(114)}</b><span>سورة</span></div><div><b>${ar(6236)}</b><span>آية</span></div></div>
    </div>
    <div class="verse">﴿وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا﴾<small>سورة المزمل، الآية ٤</small></div>
  </section>
  ${last?`<h2>تابع الاستماع</h2><div class="srow" style="max-width:560px"><span class="num">▶</span><div class="nm"><b>${esc(last.item.title)}</b><small>${esc(last.item.sub||"")} · توقفت عند ${fmt(last.t)}</small></div><button class="ib play" id="resume" aria-label="تابع">${ICON.play}</button></div>`:""}
  <div class="sec-head"><h2>أشهر القرّاء</h2><a href="#reciters">كل القرّاء ←</a></div>
  <p class="lead">أصوات مختارة، ومعها أكثر من مئتي قارئ في صفحة القرّاء.</p>
  <div class="grid" id="feat"><p class="loading">جاري تحميل القرّاء…</p></div>
  <div class="sec-head"><h2>حديث اليوم</h2><a href="#hadith">أحاديث أخرى ←</a></div>
  ${hadithCard(HADITH[new Date().getDate()%HADITH.length])}
  <div class="sec-head"><h2>من الأقسام</h2></div>
  <div class="grid">
    ${[["ruqyah","الرقية الشرعية","آيات الرقية بصوت القارئ مع النص"],["adhkar","أذكار الصباح والمساء","مع عدّاد لكل ذكر"],["radio","الإذاعات المباشرة","بث مباشر على مدار اليوم"],["surahs","فهرس السور","اقرأ واستمع سورة سورة"]].map(([h,t,s])=>`<a class="rc" href="#${h}">${avatar(t)}<div><b>${t}</b><small>${s}</small></div></a>`).join("")}
  </div>`;
  $("hs").onsubmit=e=>{e.preventDefault();store.set("q",$("hq").value.trim());location.hash="search"};
  if(last)$("resume").onclick=()=>playQueue(last.q||[last.item],last.qi||0,last.t);
  try{
    await loadReciters();
    $("stR").textContent=ar(reciters.length);
    const feat=[];for(const f of FEATURED){const r=reciters.find(x=>norm(x.name).includes(norm(f))&&!feat.includes(x));if(r)feat.push(r)}
    $("feat").innerHTML=feat.map(reciterCard).join("");
  }catch{$("feat").innerHTML=errBox()}
};
const errBox=()=>`<div class="note">تعذّر الاتصال بخادم التلاوات. تأكد من الإنترنت ثم <a href="javascript:location.reload()">أعد المحاولة</a>.</div>`;
const reciterCard=r=>`<a class="rc" href="#reciter-${r.id}">${avatar(r.name)}<div><b>${esc(r.name)}</b><small>${isComplete(r)?`<span class="full">المصحف كامل</span>`:`${ar(totalSurahs(r))} سورة`}${r.moshaf.length>1?" · "+ar(r.moshaf.length)+" مصاحف":""}</small></div></a>`;

/* ---------- البحث: سور وقرّاء ---------- */
const toLatinDigits=s=>String(s).replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d));
const searchSurahs=q=>{
  q=norm(toLatinDigits(q)).replace(/^سوره\s*/,"").trim();if(!q)return[];
  const bare=x=>x.replace(/^ال/,"");
  if(/^\d+$/.test(q)){const n=+q;return n>=1&&n<=114?[n]:[]}
  return SURAHS.map((s,i)=>[norm(s[0]),i+1]).filter(([nm])=>nm.includes(q)||bare(nm).includes(bare(q)))
    .sort((a,b)=>(bare(a[0]).startsWith(bare(q))?0:1)-(bare(b[0]).startsWith(bare(q))?0:1)||a[1]-b[1]).map(x=>x[1]);
};
const surahResult=n=>{const [name,ay,mk]=SURAHS[n-1];return `<a class="srow" href="#surah-${n}" style="text-decoration:none"><span class="num">${ar(n)}</span><div class="nm"><b>سورة ${esc(name)}</b><small>${mk?"مكية":"مدنية"} · ${ayCount(ay)}</small></div></a>`};
views.search=async()=>{
  const q0=store.get("q","");
  app.innerHTML=`<h2>البحث</h2>
  <div class="tools"><input id="sq2" placeholder="اكتب اسم قارئ أو سورة…" aria-label="ابحث عن قارئ أو سورة" value="${esc(q0)}"></div>
  <p class="lead" id="sres">جاري البحث…</p><div id="sout"></div>`;
  document.title="البحث | تلاوة";
  const draw=()=>{
    const raw=$("sq2").value.trim();store.set("q",raw);
    if(!raw){$("sres").textContent="اكتب اسم قارئ أو سورة أو رقم سورة.";$("sout").innerHTML="";return}
    const ss=searchSurahs(raw);
    const qq=norm(raw).replace(/^(الشيخ|القارئ)\s+/,"");
    const rs=reciters.filter(r=>norm(r.name).includes(qq));
    $("sres").textContent=ss.length||rs.length?`${ar(ss.length)} سورة و${ar(rs.length)} قارئ`:"مفيش نتايج، جرّب تكتب الاسم بطريقة تانية.";
    $("sout").innerHTML=(ss.length?`<h2 style="font-size:24px;margin-top:10px">السور</h2><div class="slist">${ss.map(surahResult).join("")}</div>`:"")
      +(rs.length?`<h2 style="font-size:24px">القرّاء</h2><div class="grid">${rs.map(reciterCard).join("")}</div>`:"");
  };
  $("sq2").oninput=draw;
  try{await loadReciters()}catch{}
  draw();$("sq2").focus();
};
views.reciters=async()=>{
  app.innerHTML=`<h2>القرّاء</h2><p class="lead" id="rcount">جاري التحميل…</p>
  <div class="tools"><input id="rq" placeholder="اكتب اسم القارئ…" aria-label="ابحث عن قارئ" value="${esc(views.q||"")}">
  <select id="rw" aria-label="الرواية"><option value="">كل الروايات</option></select>
  <select id="rf" aria-label="عدد السور"><option value="full">المصحف كامل فقط</option><option value="">كل القرّاء</option></select>
  <select id="rs" aria-label="الترتيب"><option value="a">ترتيب أبجدي</option><option value="n">الأكثر سورًا</option></select></div>
  <div class="letters scroll" id="lt"></div><div class="grid" id="rl"></div>`;
  views.q="";
  try{await loadReciters()}catch{$("rl").innerHTML=errBox();return}
  const rws=[...new Set(reciters.flatMap(r=>r.moshaf.map(riwaya)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ar"));
  $("rw").innerHTML+=rws.map(x=>`<option>${esc(x)}</option>`).join("");
  const letters=[...new Set(reciters.map(r=>r.letter).filter(Boolean))];
  let L="";
  $("rf").value=store.get("fullOnly",true)?"full":"";
  $("lt").innerHTML=`<button class="on" data-l="">الكل</button>`+letters.map(l=>`<button data-l="${esc(l)}">${esc(l)}</button>`).join("");
  const draw=()=>{
    const q=norm($("rq").value),w=$("rw").value,full=$("rf").value==="full";
    store.set("fullOnly",full);
    let list=reciters.filter(r=>(!q||norm(r.name).includes(q))&&(!L||r.letter===L)&&(!w||r.moshaf.some(m=>riwaya(m)===w&&(!full||m.list.length>=114)))&&(!full||isComplete(r)));
    if($("rs").value==="n")list=[...list].sort((a,b)=>totalSurahs(b)-totalSurahs(a));
    $("rcount").textContent=full?`${ar(list.length)} قارئ عندهم المصحف كامل (من ${ar(reciters.length)} قارئ)`:`${ar(list.length)} قارئ، منهم ${ar(list.filter(isComplete).length)} بالمصحف كامل`;
    $("rl").innerHTML=list.map(reciterCard).join("")||`<p class="empty">لا يوجد قارئ بهذا الاسم.</p>`;
  };
  $("lt").onclick=e=>{const b=e.target.closest("button");if(!b)return;L=b.dataset.l;$("lt").querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));draw()};
  ["rq","rw","rf","rs"].forEach(i=>$(i).addEventListener("input",draw));
  draw();
};

views.reciter=async(id,mid)=>{
  app.innerHTML=`<p class="loading">جاري التحميل…</p>`;
  try{await loadReciters()}catch{app.innerHTML=errBox();return}
  const r=findReciter(id);if(!r){app.innerHTML=`<p class="empty">لم نجد هذا القارئ. <a href="#reciters">ارجع لقائمة القرّاء</a></p>`;return}
  const m=r.moshaf.find(x=>x.id==mid)||r.moshaf[0];
  const isFav=favs.has("reciters",r.id);
  app.innerHTML=`<section class="rhead">${avatar(r.name)}<div><h1>${esc(r.name)}</h1><p>${esc(m.name)} · ${ar(m.list.length)} سورة</p></div>
    <div class="acts"><button class="btn gold" id="playAll">${ICON.play.replace("<svg",'<svg width="18" height="18" fill="currentColor"')} تشغيل الكل</button>
    <button class="btn" id="fav">${isFav?"في المفضلة":"أضف للمفضلة"}</button><button class="btn" id="shr">مشاركة</button></div></section>
    ${r.moshaf.length>1?`<div class="moshafs scroll">${r.moshaf.map(x=>`<button class="${x===m?"on":""}" data-m="${x.id}">${esc(x.name)}</button>`).join("")}</div>`:""}
    <div class="tools" style="margin-top:18px"><input id="sq" placeholder="ابحث عن سورة…" aria-label="ابحث عن سورة"></div>
    <div class="slist" id="sl"></div>`;
  const items=m.list.map(n=>itemFor(r,m,n));
  const draw=()=>{const q=norm($("sq").value);$("sl").innerHTML=m.list.filter(n=>!q||norm(surahName(n)).includes(q)||String(n)===q).map(n=>surahRow(r,m,n)).join("");markPlaying()};
  draw();$("sq").oninput=draw;
  $("sl").onclick=e=>{const b=e.target.closest("[data-act]");if(!b)return;const n=+b.dataset.n,i=m.list.indexOf(n);
    if(b.dataset.act==="play"){const it=queue[qi];if(it&&it.key===items[i].key){audio.paused?audio.play():audio.pause()}else playQueue(items,i)}
    else download(items[i].url,items[i].file)};
  $("playAll").onclick=()=>playQueue(items,0);
  $("fav").onclick=()=>{const on=favs.toggle("reciters",r.id);$("fav").textContent=on?"في المفضلة":"أضف للمفضلة";toast(on?"أضيف للمفضلة":"حُذف من المفضلة")};
  $("shr").onclick=()=>share(r.name,`reciter-${r.id}`);
  app.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>location.hash=`reciter-${r.id}-${b.dataset.m}`);
  document.title=`${r.name} | تلاوة`;
};

views.surahs=()=>{
  app.innerHTML=`<h2>فهرس السور</h2><p class="lead">اختر سورة لتقرأها وتستمع إليها بصوت أي قارئ.</p>
  <div class="tools"><input id="sq" placeholder="اسم السورة أو رقمها…" aria-label="ابحث عن سورة">
  <select id="st" aria-label="النوع"><option value="">مكية ومدنية</option><option value="1">مكية</option><option value="0">مدنية</option></select></div>
  <div class="slist" id="sl"></div>`;
  const draw=()=>{const q=norm($("sq").value),t=$("st").value;
    $("sl").innerHTML=SURAHS.map((s,i)=>[s,i+1]).filter(([s,n])=>(!q||norm(s[0]).includes(q)||String(n)===q)&&(t===""||String(s[2])===t))
    .map(([[name,ay,mk],n])=>`<a class="srow" href="#surah-${n}" style="text-decoration:none"><span class="num">${ar(n)}</span><div class="nm"><b>${esc(name)}</b><small>${mk?"مكية":"مدنية"} · ${ayCount(ay)}</small></div></a>`).join("")||`<p class="empty">لا توجد سورة بهذا الاسم.</p>`};
  draw();$("sq").oninput=draw;$("st").oninput=draw;
};

views.surah=async n=>{
  n=Math.min(114,Math.max(1,+n||1));
  const [name,ay,mk]=SURAHS[n-1];
  const pref=store.get("surahReciter",null),ayR=store.get("ayahReader",AYAH_READERS[0].id);
  app.innerHTML=`<section class="rhead"><span class="av" style="background:#0a201b">${ar(n)}</span><div><h1>سورة ${esc(name)}</h1><p>${mk?"مكية":"مدنية"} · ${ayCount(ay)}</p></div>
   <div class="acts">${n>1?`<a class="btn" href="#surah-${n-1}">→ ${esc(surahName(n-1))}</a>`:""}${n<114?`<a class="btn" href="#surah-${n+1}">${esc(surahName(n+1))} ←</a>`:""}</div></section>
   <div class="picker"><label for="sr">استمع بصوت:</label><select id="sr"><option>جاري تحميل القرّاء…</option></select>
   <button class="btn gold" id="sp">${ICON.play.replace("<svg",'<svg width="18" height="18" fill="currentColor"')} تشغيل السورة</button>
   <button class="btn" id="sd">تحميل</button><button class="btn" id="sf">${favs.has("surahs",n)?"في المفضلة":"أضف للمفضلة"}</button></div>
   <div class="reader"><div class="picker" style="margin-top:0"><small>اضغط على أي آية لتسمعها وحدها بصوت:</small><select id="ar">${AYAH_READERS.map(x=>`<option value="${x.id}" ${x.id===ayR?"selected":""}>${x.name}</option>`).join("")}</select></div>
   ${n!==1&&n!==9?`<div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>`:""}<div class="mushaf" id="mt"><p class="loading">جاري تحميل نص السورة…</p></div></div>`;
  document.title=`سورة ${name} | تلاوة`;
  $("ar").onchange=()=>store.set("ayahReader",$("ar").value);
  $("sf").onclick=()=>{const on=favs.toggle("surahs",n);$("sf").textContent=on?"في المفضلة":"أضف للمفضلة"};
  // النص
  getJSON(`${TEXT_API}/surah/${n}/quran-uthmani`,"text:"+n,24*365).then(d=>{
    const ayahs=d.data.ayahs;
    $("mt").innerHTML=ayahs.map(a=>{let t=a.text;if(n!==1&&a.numberInSurah===1)t=stripBasmala(t);return `<span class="ay" data-a="${a.numberInSurah}" role="button" tabindex="0">${esc(t)}</span><span class="end" data-a="${a.numberInSurah}">${ar(a.numberInSurah)}</span> `}).join("");
    $("mt").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&e.target.closest(".ay")){e.preventDefault();e.target.click()}};
    $("mt").onclick=e=>{const hit=e.target.closest("[data-a]");if(!hit)return;const a=+hit.dataset.a,s=$("mt").querySelector(`.ay[data-a="${a}"]`);
      $("mt").querySelectorAll(".ay").forEach(x=>x.classList.toggle("cur",x===s));
      const rd=AYAH_READERS.find(x=>x.id===$("ar").value)||AYAH_READERS[0];
      const list=ayahs.slice(a-1).map(x=>({key:`ayah-${n}-${x.numberInSurah}`,url:`${AYAH_CDN}/${rd.id}/${pad(n)}${pad(x.numberInSurah)}.mp3`,title:`${name} · آية ${ar(x.numberInSurah)}`,sub:rd.name,noResume:true,ayah:x.numberInSurah}));
      playQueue(list,0)};
  }).catch(()=>{$("mt").innerHTML=`<p class="note">تعذّر تحميل نص السورة الآن، ويمكنك الاستماع لها من الأعلى.</p>`});
  // القرّاء
  try{await loadReciters()}catch{$("sr").innerHTML=`<option>تعذّر التحميل</option>`;return}
  const opts=[];for(const r of reciters)for(const m of r.moshaf)if(m.list.includes(n))opts.push([r,m]);
  const label=([r,m])=>r.name+(r.moshaf.length>1?" ("+m.name+")":"");
  $("sr").innerHTML=opts.map((o,i)=>`<option value="${i}">${esc(label(o))}</option>`).join("");
  let sel=opts.findIndex(([r,m])=>pref&&r.id==pref.r&&m.id==pref.m);
  if(sel<0)sel=Math.max(0,opts.findIndex(([r])=>norm(r.name).includes(norm("المنشاوي"))));
  $("sr").value=sel;
  $("sr").onchange=()=>{const [r,m]=opts[$("sr").value];store.set("surahReciter",{r:r.id,m:m.id})};
  $("sp").onclick=()=>{const [r,m]=opts[$("sr").value];playQueue([itemFor(r,m,n)])};
  $("sd").onclick=()=>{const it=itemFor(...opts[$("sr").value]);download(it.url,it.file)};
};
const stripBasmala=t=>{const w=t.split(" ");return w.length>4&&w[0].replace(/[\u064B-\u065F\u0670]/g,"")==="بسم"?w.slice(4).join(" "):t};

views.ruqyah=async()=>{
  const rd=store.get("ayahReader",AYAH_READERS[0].id);
  app.innerHTML=`<section class="rhead"><div><h1>الرقية الشرعية</h1><p>آيات الرقية من القرآن الكريم، وأدعية الرقية الثابتة عن النبي ﷺ.</p></div>
   <div class="acts"><button class="btn gold" id="rqAll">${ICON.play.replace("<svg",'<svg width="18" height="18" fill="currentColor"')} تشغيل الرقية كاملة</button></div></section>
   <div class="picker"><label for="rr">بصوت:</label><select id="rr">${AYAH_READERS.map(x=>`<option value="${x.id}" ${x.id===rd?"selected":""}>${x.name}</option>`).join("")}</select><span id="rqRadio"></span></div>
   <div class="note">الرقية تُقرأ بنية الشفاء مع اليقين بأن الشافي هو الله وحده. اقرأها على نفسك، وانفث في يديك وامسح بهما جسدك.</div>
   <h2>آيات الرقية</h2><div class="cards" id="rqA">${RUQYAH_AYAT.map(([s,a,b,t],i)=>`<div class="card" data-key="rq-${i}"><div class="card-h"><b>${t}</b><button class="ib play" data-i="${i}" aria-label="تشغيل ${t}">${ICON.play}</button></div><div class="q" id="rqt${i}">…</div></div>`).join("")}</div>
   <h2>أدعية الرقية من السنة</h2><div class="cards">${RUQYAH_DUAS.map(d=>`<div class="card"><div class="tx">${d.t}</div><div class="src">${d.s}</div></div>`).join("")}</div>`;
  const reader=()=>AYAH_READERS.find(x=>x.id===$("rr").value)||AYAH_READERS[0];
  $("rr").onchange=()=>store.set("ayahReader",$("rr").value);
  const itemsFor=i=>{const [s,a,b,t]=RUQYAH_AYAT[i],r=reader(),out=[];for(let k=a;k<=b;k++)out.push({key:`rq-${i}`,url:`${AYAH_CDN}/${r.id}/${pad(s)}${pad(k)}.mp3`,title:`الرقية: ${t}`,sub:`${r.name} · آية ${ar(k)}`,noResume:true});return out};
  $("rqA").onclick=e=>{const b=e.target.closest("[data-i]");if(!b)return;const i=+b.dataset.i,it=queue[qi];
    if(it&&it.key===`rq-${i}`){audio.paused?audio.play():audio.pause();return}playQueue(itemsFor(i))};
  $("rqAll").onclick=()=>playQueue(RUQYAH_AYAT.flatMap((_,i)=>itemsFor(i)));
  // نصوص الآيات
  const bySurah={};RUQYAH_AYAT.forEach(([s])=>bySurah[s]=1);
  for(const s of Object.keys(bySurah)){
    getJSON(`${TEXT_API}/surah/${s}/quran-uthmani`,"text:"+s,24*365).then(d=>{
      RUQYAH_AYAT.forEach(([ss,a,b],i)=>{if(ss!=s)return;
        $("rqt"+i)&&($("rqt"+i).innerHTML=d.data.ayahs.slice(a-1,b).map(x=>{let t=x.text;if(+s!==1&&x.numberInSurah===1)t=stripBasmala(t);return esc(t)+` <span class="end">${ar(x.numberInSurah)}</span>`}).join(" "))});
    }).catch(()=>{RUQYAH_AYAT.forEach(([ss],i)=>{if(ss==s&&$("rqt"+i))$("rqt"+i).textContent="تعذّر تحميل النص، ويمكنك الاستماع."})});
  }
  // إذاعة الرقية إن وجدت
  try{await loadRadios();const r=radios.find(x=>norm(x.name).includes(norm("الرقية")));
    if(r){$("rqRadio").innerHTML=`<button class="btn">بث مباشر: ${esc(r.name)}</button>`;$("rqRadio").firstChild.onclick=()=>playQueue([{key:"radio-"+r.id,url:r.url,title:r.name,sub:"بث مباشر",noResume:true}])}}catch{}
};

views.adhkar=()=>{
  const h=new Date().getHours(),def=h>=4&&h<15?"m":"e";
  let mode=views.adhkarMode||def;
  const draw=()=>{
    const list=ADHKAR.filter(d=>mode==="m"?!d.eOnly:true);
    const counts=store.get("dhikr:"+mode+":"+new Date().toDateString(),{});
    app.innerHTML=`<section class="rhead"><div><h1>أذكار ${mode==="m"?"الصباح":"المساء"}</h1><p>${mode==="m"?"وقتها من بعد الفجر إلى ارتفاع الشمس":"وقتها من بعد العصر إلى ما بعد المغرب"}، اضغط على العدّاد مع كل مرة.</p></div></section>
    <div class="tabs"><button data-m="m" class="${mode==="m"?"on":""}">أذكار الصباح</button><button data-m="e" class="${mode==="e"?"on":""}">أذكار المساء</button></div>
    <div class="cards">${list.map((d,i)=>{const t=d.t||(mode==="m"?d.m:d.e),c=counts[i]||0;return `<div class="card"><div class="tx">${t}</div><div class="card-h" style="margin-top:8px"><span class="src">${d.s}${d.c>1?` · ${ar(d.c)} مرات`:""}</span><button class="counter ${c>=d.c?"done":""}" data-i="${i}" data-c="${d.c}">${c>=d.c?"تم ✓":`${ar(c)} / ${ar(d.c)}`}</button></div></div>`}).join("")}</div>`;
    app.querySelectorAll("[data-m]").forEach(b=>b.onclick=()=>{mode=views.adhkarMode=b.dataset.m;draw()});
    app.querySelectorAll(".counter").forEach(b=>b.onclick=()=>{const i=b.dataset.i,k="dhikr:"+mode+":"+new Date().toDateString(),c=store.get(k,{});c[i]=Math.min(+b.dataset.c,(c[i]||0)+1);store.set(k,c);
      b.classList.toggle("done",c[i]>=+b.dataset.c);b.textContent=c[i]>=+b.dataset.c?"تم ✓":`${ar(c[i])} / ${ar(+b.dataset.c)}`;if(navigator.vibrate)navigator.vibrate(15)});
  };
  draw();
};

const hadithCard=d=>`<div class="card"><div class="tx">قال رسول الله ﷺ: «${d.t}»</div><div class="src">${d.s}</div></div>`;
views.hadith=()=>{
  app.innerHTML=`<section class="rhead"><div><h1>أحاديث نبوية</h1><p>أحاديث صحيحة قصيرة، مع ذكر من رواها.</p></div></section>
  <div class="cards" style="margin-top:20px">${HADITH.map(hadithCard).join("")}</div>`;
};

async function loadRadios(){if(radios.length)return radios;const d=await getJSON(`${API}/radios?language=ar`,"radios");radios=(d.radios||[]).map(r=>({id:r.id,name:r.name.trim(),url:r.url}));return radios}
views.radio=async()=>{
  app.innerHTML=`<h2>الإذاعات المباشرة</h2><p class="lead">بث متواصل لتلاوات القرّاء والرقية والتفسير.</p>
  <div class="tools"><input id="rdq" placeholder="ابحث عن إذاعة…" aria-label="ابحث عن إذاعة"></div><div class="slist" id="rdl"><p class="loading">جاري التحميل…</p></div>`;
  try{await loadRadios()}catch{$("rdl").innerHTML=errBox();return}
  const draw=()=>{const q=norm($("rdq").value);$("rdl").innerHTML=radios.filter(r=>!q||norm(r.name).includes(q)).map(r=>`<div class="srow" data-key="radio-${r.id}"><span class="num">●</span><div class="nm"><b style="font-size:18px">${esc(r.name)}</b><small>بث مباشر</small></div><button class="ib play" data-id="${r.id}" aria-label="تشغيل ${esc(r.name)}">${ICON.play}</button></div>`).join("");markPlaying()};
  draw();$("rdq").oninput=draw;
  $("rdl").onclick=e=>{const b=e.target.closest("[data-id]");if(!b)return;const r=radios.find(x=>x.id==b.dataset.id),it=queue[qi];
    if(it&&it.key==="radio-"+r.id){audio.paused?audio.play():audio.pause();return}
    playQueue([{key:"radio-"+r.id,url:r.url,title:r.name,sub:"بث مباشر",noResume:true}])};
};

views.favorites=async()=>{
  const f=favs.get();
  app.innerHTML=`<h2>المفضلة</h2><p class="lead">القرّاء والسور التي حفظتها على هذا الجهاز.</p><h2 style="font-size:24px">القرّاء</h2><div class="grid" id="fr"></div><h2 style="font-size:24px">السور</h2><div class="slist" id="fs"></div>`;
  $("fs").innerHTML=f.surahs.map(n=>`<a class="srow" href="#surah-${n}" style="text-decoration:none"><span class="num">${ar(n)}</span><div class="nm"><b>${esc(surahName(n))}</b></div></a>`).join("")||`<p class="lead">لم تضف سورًا بعد. افتح أي سورة واضغط «أضف للمفضلة».</p>`;
  if(!f.reciters.length){$("fr").innerHTML=`<p class="lead">لم تضف قرّاء بعد. افتح صفحة أي قارئ واضغط «أضف للمفضلة».</p>`;return}
  try{await loadReciters();$("fr").innerHTML=f.reciters.map(findReciter).filter(Boolean).map(reciterCard).join("")}catch{$("fr").innerHTML=errBox()}
};

/* ---------- التوجيه ---------- */
function route(){
  const h=location.hash.slice(1)||"home",[v,a,b]=h.split("-");
  const name=views[v]?v:"home";
  document.querySelectorAll("#nav a").forEach(x=>x.classList.toggle("on",x.dataset.v===name||(name==="reciter"&&x.dataset.v==="reciters")||(name==="surah"&&x.dataset.v==="surahs")));
  if(!["reciter","surah"].includes(name))document.title="تلاوة | القرآن الكريم بأصوات كل القرّاء";
  window.scrollTo(0,0);
  views[name](a,b);
  const on=document.querySelector("#nav a.on");on&&on.scrollIntoView({block:"nearest",inline:"nearest"});
}
addEventListener("hashchange",route);
route();
}
