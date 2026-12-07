
"use strict";
/* ================= constants ================= */
var THEMES=[
  {id:"car",name:"車両",src:"assets/bg-car.jpg"},
  {id:"space",name:"宇宙",src:"assets/bg-space.jpg"},
  {id:"mountain",name:"山道",src:"assets/bg-mountain.jpg"},
  {id:"coast",name:"海岸",src:"assets/bg-coast.jpg"},
  {id:"city",name:"夜景",src:"assets/bg-city.jpg"}
];
var ACCENTS={
  mono:{name:"モノクロ",hex:"#9aa0a6"},
  blue:{name:"青",hex:"#3b82f6"},
  cyan:{name:"シアン",hex:"#06b6d4"},
  green:{name:"緑",hex:"#22c55e"},
  orange:{name:"オレンジ",hex:"#f97316"},
  red:{name:"赤",hex:"#ef4444"}
};
var MAINT_TYPES=[
  {name:"エンジンオイル",interval:5000},
  {name:"オイルフィルター",interval:10000},
  {name:"タイヤ",interval:10000},
  {name:"バッテリー",interval:40000},
  {name:"タイヤ交換",interval:40000},
  {name:"車検",interval:0,dateBased:true}
];
/* 表示しない項目（インジケーター・項目選択・間隔設定のすべてから除外する） */
var REMOVED_TYPES={"スパークプラグ":1,"クーラント":1,"ブレーキフルード":1,"ブレーキフールド":1,"エアフィルター":1,"その他":1,"ワイパー":1};
var CIRC=301.6, JP={latMin:31,latMax:45.6,lngMin:129,lngMax:146};

/* ================= state ================= */
var S={
  settings:{carName:"",odometer:0,odoSet:false,gpsAdd:true,autoRec:false,heroKicker:"",heroModel:"",heroBadge:"",heroYear:"",specChips:"",accent:"mono",bg:"plain",bgLight:"plain",bgDark:"plain",hero:"car",heroAspect:0,theme:"dark",mapTheme:"dark",snapUrl:"",avEnabled:true,avLink:true,avVols:[15,22,30,37,45,52,60,72,84,92],avSmooth:true,avPresets:[{name:"プリセット1",vols:[15,22,30,37,45,52,60,72,84,92]},{name:"プリセット2",vols:[15,22,30,37,45,52,60,72,84,92]},null,null,null],avPresetSel:0,avPresetsSeeded:true,avPresetsSeedV2:true,avPresetsSeedV3:true,onboarded:false,btDevice:null,intervals:{},indicatorBase:{},shakenDate:""},
  customBg:null, customBgLight:null, customBgDark:null, customHero:null,
  maint:[], drives:[], purchases:[],
  tab:"home", settingsPage:null, drawerOpen:false, sheetOpen:null,
  editingMaint:null, editingDrive:null, editingPurchase:null, distPeriod:"day", drivePhotoDraft:undefined, maintSnap:"", indicatorTarget:null, maintFromIndicator:false,
  rec:{active:false,id:null,watchId:null,startedAt:0,elapsedBase:0,timer:null,sections:[],distance:0,points:0,forceNew:true,lastSave:0,wakeLock:null,lastPosAt:0}
};
function $(id){return document.getElementById(id);}
/* 表示領域の高さを実測して --appH に入れる: 100lvh は「最大の」ビューポート高で、
   ブラウザUI表示中など実表示より大きいことがあり、その分だけ .view が画面下へ
   はみ出して、中身が収まる高さでもスクロールバー（スクロール可能な余り）が生じる。
   innerHeight 実測なら .view が表示領域ぴったりになり、収まる画面はスクロールしない */
function setAppH(){document.documentElement.style.setProperty("--appH",window.innerHeight+"px");}
setAppH();
window.addEventListener("resize",setAppH);
window.addEventListener("orientationchange",function(){setTimeout(setAppH,80);});
if(window.visualViewport)window.visualViewport.addEventListener("resize",setAppH);
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function fmtInt(n){return Math.round(n).toLocaleString("ja-JP");}
function fmtKm(m){return (m/1000).toFixed(2)+" km";}
function fmtDur(ms){var s=Math.floor(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60;function p(x){return (x<10?"0":"")+x;}return p(h)+":"+p(m)+":"+p(ss);}
function fmtDurMin(ms){var m=Math.floor(ms/60000);if(m<60)return m+"分";return Math.floor(m/60)+"時間"+(m%60)+"分";}
function fmtDate(ts){var d=new Date(ts);return d.getFullYear()+"/"+(d.getMonth()+1)+"/"+d.getDate();}
function fmtDateTime(ts){var d=new Date(ts);function p(x){return (x<10?"0":"")+x;}return fmtDate(ts)+" "+p(d.getHours())+":"+p(d.getMinutes());}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
var toastTimer=null;
function toast(msg){var t=$("toast");t.textContent=msg;t.classList.add("on");clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove("on");},2200);}

/* ================= 永続化（IndexedDB + localStorage ミラー） =================
   設定（オートボリュームのプリセット含む）は kv ストアへの保存が本線。
   ただし埋め込み WebView や Safari では IndexedDB が開けない／書き込みが
   完了する前に画面が閉じられることがあり、従来はその失敗を握りつぶして
   いたため、保存したはずの設定が次回起動で消えていた。
   対策:
   - 保存時はその場でスナップショット（ディープコピー）を取り、生きた
     オブジェクト参照を非同期の書き込みへ渡さない
   - 設定キーは localStorage にも同期的に二重書きし、読み出し時は
     タイムスタンプの新しい方を採用する。どちらか一方でも残れば復元でき、
     アプリをすぐ閉じても同期書き込みの分は残る
   - DB を開くのに失敗したら dbPromise を捨て、次回の読み書きで再試行する。
     VersionError（既存 DB の方が新しい）のときはバージョン指定なしで開く */
var dbPromise=null;
function idb(){
  if(dbPromise)return dbPromise;
  var p=new Promise(function(res,rej){
    if(!("indexedDB" in window)){rej(new Error("no idb"));return;}
    var settled=false;
    function openDb(withVer){
      var rq=withVer?indexedDB.open("maikaguan-li",2):indexedDB.open("maikaguan-li");
      rq.onupgradeneeded=function(){var d=rq.result;
        if(!d.objectStoreNames.contains("kv"))d.createObjectStore("kv",{keyPath:"k"});
        if(!d.objectStoreNames.contains("maint"))d.createObjectStore("maint",{keyPath:"id"});
        if(!d.objectStoreNames.contains("drives"))d.createObjectStore("drives",{keyPath:"id"});
        if(!d.objectStoreNames.contains("purchases"))d.createObjectStore("purchases",{keyPath:"id"});
      };
      rq.onsuccess=function(){if(!settled){settled=true;res(rq.result);}};
      rq.onerror=function(ev){
        if(ev&&ev.preventDefault)ev.preventDefault();
        if(settled)return;
        var err=rq.error;
        if(withVer&&err&&err.name==="VersionError"){openDb(false);return;}
        settled=true; rej(err||new Error("idb open failed"));
      };
      rq.onblocked=function(){if(!settled){settled=true;rej(new Error("idb blocked"));}};
    }
    openDb(true);
  });
  dbPromise=p;
  p.catch(function(){if(dbPromise===p)dbPromise=null;});
  return p;
}
function idbTx(store,mode,fn){
  return idb().then(function(db){return new Promise(function(res,rej){
    var tx=db.transaction(store,mode),st=tx.objectStore(store),out;
    var r=fn(st); if(r){r.onsuccess=function(){out=r.result;};}
    tx.oncomplete=function(){res(out);}; tx.onerror=function(){rej(tx.error);};
  });});
}
/* localStorage ミラー: 対象は設定キーと消去（null）のみ。写真などの大きな
   データは IndexedDB だけに保存し、localStorage の容量を圧迫しない */
var LS_PREFIX="maikaguan-li:kv:", LS_MAX=2000000;
function lsMirrorEligible(k,v){return v===null||k==="settings";}
function lsRead(k){
  try{
    var raw=window.localStorage.getItem(LS_PREFIX+k);
    if(!raw)return null;
    var o=JSON.parse(raw);
    if(!o||typeof o.t!=="number")return null;
    return o; /* {t, v} */
  }catch(e){return null;}
}
function lsWrite(k,v,t){
  try{
    var raw=JSON.stringify({t:t,v:v===undefined?null:v});
    if(raw.length>LS_MAX)return false;
    window.localStorage.setItem(LS_PREFIX+k,raw);
    return true;
  }catch(e){return false;}
}
function kvSnapshot(v){
  if(v===null||typeof v!=="object")return v;
  try{return JSON.parse(JSON.stringify(v));}catch(e){return v;}
}
function kvGet(k){
  return idbTx("kv","readonly",function(st){return st.get(k);}).then(function(r){
    return r?{t:(typeof r.t==="number"?r.t:0),v:r.v}:null;
  }).catch(function(){return null;}).then(function(fromDb){
    var fromLs=lsRead(k);
    var best=fromDb||null;
    if(fromLs&&(!best||fromLs.t>=best.t))best=fromLs;
    if(best){memKV[k]=best.v; return best.v;}
    return memKV[k];
  });
}
/* 戻り値: Promise<boolean>。IndexedDB かミラーのどちらかへ書けたら true、
   両方失敗したら false（呼び出し側で保存失敗を表示できるようにする） */
function kvSet(k,v){
  var snap=kvSnapshot(v);
  memKV[k]=snap;
  var t=Date.now();
  var lsOk=lsMirrorEligible(k,snap)?lsWrite(k,snap,t):false;
  return idbTx("kv","readwrite",function(st){return st.put({k:k,v:snap,t:t});}).then(function(){return true;}).catch(function(){return lsOk;});
}
function putRec(store,rec){return idbTx(store,"readwrite",function(st){return st.put(rec);}).catch(function(){});}
function delRec(store,id){return idbTx(store,"readwrite",function(st){return st.delete(id);}).catch(function(){});}
function allRecs(store){return idbTx(store,"readonly",function(st){return st.getAll();}).catch(function(){return [];});}
function clearStore(store){return idbTx(store,"readwrite",function(st){return st.clear();}).catch(function(){});}
var memKV={};

/* ================= settings / theme ================= */
function accentHex(){return (ACCENTS[S.settings.accent]||ACCENTS.mono).hex;}
/* 背景はライト／ダーク別々: 現在のテーマに対応する設定キーを返す */
function bgKeyForTheme(th){return th==="light"?"bgLight":"bgDark";}
function bgValueForTheme(th){
  var k=bgKeyForTheme(th);
  var v=S.settings[k];
  if(v===undefined||v===null||v==="")v=S.settings.bg||"plain";
  return v;
}
function customBgForTheme(th){
  if(th==="light")return S.customBgLight||S.customBg||null;
  return S.customBgDark||S.customBg||null;
}
function currentBgValue(){return bgValueForTheme(S.settings.theme==="light"?"light":"dark");}
function themeSrc(which){
  if(which==="hero"){
    var hv=S.settings.hero;
    if(hv==="plain")return "";
    if(hv==="customHero"&&S.customHero)return S.customHero;
    for(var hi=0;hi<THEMES.length;hi++)if(THEMES[hi].id===hv)return THEMES[hi].src;
    return "assets/bg-car.jpg";
  }
  /* which: "bg" = 現在のテーマ, "bgLight" / "bgDark" = 指定テーマ */
  var th=which==="bgLight"?"light":which==="bgDark"?"dark":(S.settings.theme==="light"?"light":"dark");
  var v=bgValueForTheme(th);
  if(v==="plain")return "";
  if(v==="customBg"){
    var cd=customBgForTheme(th);
    if(cd)return cd;
    return "";
  }
  for(var i=0;i<THEMES.length;i++)if(THEMES[i].id===v)return THEMES[i].src;
  return "assets/bg-car.jpg";
}
function heroModelHTML(m){
  /* 型式表示は文字列全体を同じウェイト（Exo 300）で出す。末尾だけ細くする処理はしない */
  return esc(String(m||""));
}
function applyTheme(){
  /* アプリテーマ（ライト／ダーク）: 既定はダーク。html の data-theme で CSS 変数と各面の色を切り替える。
     地図テーマはアプリテーマに連動させ、theme-color メタも合わせる */
  var th=S.settings.theme==="light"?"light":"dark";
  document.documentElement.setAttribute("data-theme",th);
  S.settings.mapTheme=th;
  var tcm=document.querySelector('meta[name="theme-color"]');
  if(tcm)tcm.setAttribute("content",th==="light"?"#ffffff":"#000000");
  document.documentElement.style.setProperty("--accent",accentHex());
  /* 背景は無地固定（背景の選択・アップロードは廃止）。テーマ切替で変わるのは無地の色だけで、
     CSS 変数 --plain-bg がテーマ連動で担う（ライトは純白、ダークは濃色）。
     旧設定に背景画像の値が残っていても、ここでは常に無地として扱う。
     背景とヒーロー（車画像）は完全に独立で、ヒーローはテーマ共通のまま */
  S.settings.bg="plain"; S.settings.bgLight="plain"; S.settings.bgDark="plain";
  var bgEl=$("bg");
  bgEl.classList.add("plain");
  bgEl.style.backgroundImage="none";
  var shadeEl=$("bgShade"); if(shadeEl)shadeEl.classList.add("plain");
  /* 車画像（ヒーロー）はアップロードした画像のみを使う。プリセット選択は廃止したので、
     アップロードがなければ画像を出さず、プレースホルダ表示にする（背景側の選択とは無関係） */
  var hasHero=!!S.customHero;
  var hpEl=document.querySelector(".heroPhoto"); if(hpEl)hpEl.classList.toggle("nohero",!hasHero);
  /* ぼかし帯と上への広げは画像があるときだけ: .hero 側にも同じ状態を持たせる */
  var heroEl=document.querySelector(".hero"); if(heroEl)heroEl.classList.toggle("nohero",!hasHero);
  var hiEl=$("heroImg");
  var hbEl=$("heroImgBlur");
  if(hasHero){hiEl.src=S.customHero; if(hbEl)hbEl.src=S.customHero;}
  else{hiEl.removeAttribute("src"); if(hbEl)hbEl.removeAttribute("src");}
  var hphEl=$("heroPlaceholder"); if(hphEl)hphEl.style.display=hasHero?"none":"flex";
  layoutHero();
  /* 設定の「画像の位置を調整」は、画像が設定されているときだけ出す */
  var adjEl=$("btnHeroAdjust"); if(adjEl)adjEl.style.display=hasHero?"":"none";
  $("heroCarName").textContent=S.settings.carName||"";
  var hk=String(S.settings.heroKicker||"");
  $("heroKicker").textContent=hk; $("heroKicker").style.display=hk?"":"none";
  var hm=String(S.settings.heroModel||"");
  $("heroModel").innerHTML=heroModelHTML(hm); $("heroModel").style.display=hm?"":"none";
  /* ヒーロー右上のグレードバッジは撤去済み（設定項目 heroBadge 自体は残す） */
  $("heroYear").textContent=S.settings.heroYear||"";
  var specs=String(S.settings.specChips||"").split(/[,、]/).map(function(s){return s.trim();}).filter(Boolean);
  $("specChips").textContent=specs.join(" / ");
  $("specChips").style.display=specs.length?"":"none";
  $("mapBox").classList.toggle("dark",S.settings.mapTheme==="dark");
  var tseg=$("themeSeg");
  if(tseg){var tch=tseg.children; for(var ti=0;ti<tch.length;ti++)tch[ti].classList.toggle("sel",tch[ti].getAttribute("data-th")===th);}
  var sw=$("accentSwatches").children;
  for(var j=0;j<sw.length;j++)sw[j].classList.toggle("sel",sw[j].getAttribute("data-ac")===S.settings.accent);
}
/* ================= ヒーロー枠のレイアウト =================
   枠の縦横比は画像の比率に合わせる（1対1固定にはしない）:
   ・横長の画像: 枠も横長になり、左右が画面外へ切れず全体が収まる
   ・細長い画像: 枠の高さは幅の HERO_FRAME_MAX_H 倍で頭打ちにする。
     その内側では下部の最大で正方形ぶん（幅と同寸）までをシャープに表示し、
     それより上の帯は同じ画像をぼかした帯（.heroStripBlur）で埋める。
     帯の下端はマスクのグラデーションでシャープな部分へ溶かす */
var HERO_FRAME_MAX_H=1.45;
function heroAspectVal(){
  if(!S.customHero)return 1;
  var a=parseFloat(S.settings.heroAspect)||0;
  if(a>0)return a;
  var hi=$("heroImg");
  if(hi&&hi.naturalWidth&&hi.naturalHeight)return hi.naturalWidth/hi.naturalHeight;
  return 1;
}
function layoutHero(){
  var hp=document.querySelector(".heroPhoto"); if(!hp)return;
  var W=hp.clientWidth; if(!W)return;
  var a=heroAspectVal();
  var frameH=W/a;
  var maxH=Math.min(W*HERO_FRAME_MAX_H,window.innerHeight*0.82);
  if(frameH>maxH)frameH=maxH;
  if(frameH<40)frameH=40;
  hp.style.aspectRatio=W+" / "+frameH;
  var strip=$("heroStripBlur"), simg=$("heroImgStrip");
  if(!strip)return;
  if(simg&&S.customHero&&simg.getAttribute("src")!==S.customHero)simg.src=S.customHero;
  /* ぼかし帯は細長い画像（比率が1未満）のときだけ: シャープな表示は
     下部の最大で正方形ぶんまでで、それより上が帯になる */
  var stripH=(a<1&&S.customHero)?frameH-Math.min(W,frameH):0;
  if(stripH>4){
    strip.style.display="block";
    var f=stripH/frameH;
    var fade=Math.min(0.14,f*0.6);
    var solid=Math.max(0,f-fade)*100, end=f*100;
    var g="linear-gradient(180deg,#000 0%,#000 "+solid+"%,transparent "+end+"%)";
    strip.style.webkitMaskImage=g;
    strip.style.maskImage=g;
  }else{
    strip.style.display="none";
  }
}
window.addEventListener("resize",function(){layoutHero();});
(function(){
  var hi=$("heroImg"); if(!hi)return;
  hi.addEventListener("load",function(){
    if(!this.naturalWidth||!this.naturalHeight)return;
    var a=this.naturalWidth/this.naturalHeight;
    /* 保存済みの比率が無い／ずれている場合は実測で更新する（旧バージョンで
       正方形に切り抜いた画像は比率1として扱われ、従来どおり表示される） */
    if(Math.abs((parseFloat(S.settings.heroAspect)||0)-a)>0.01){
      S.settings.heroAspect=a; saveSettings();
    }
    layoutHero();
  });
})();
function markThumbSel(gridId,val){var g=$(gridId);if(!g)return;var b=g.children;for(var i=0;i<b.length;i++)b[i].classList.toggle("sel",b[i].getAttribute("data-v")===val);}
function saveSettings(){return kvSet("settings",S.settings);}
/* 自動記録開始トグル（設定「記録・データ」）: 既定はオフ。オンのときだけ起動時に startRec する */
function syncAutoRecToggle(){
  var t=$("tglAutoRec"); if(!t)return;
  var on=!!S.settings.autoRec;
  t.classList.toggle("on",on);
  t.setAttribute("aria-pressed",String(on));
}
function buildThumbGrid(gridId,kind){
  var g=$(gridId); if(!g)return; g.innerHTML="";
  THEMES.forEach(function(t){
    var b=document.createElement("button"); b.setAttribute("data-v",t.id);
    b.innerHTML='<img src="'+t.src+'" alt="'+esc(t.name)+'"><span class="cap">'+esc(t.name)+"</span>";
    b.addEventListener("click",function(){S.settings[kind]=t.id; if(kind==="bgLight"||kind==="bgDark"){ /* 現在テーマ側なら即反映、反対側は保存のみ */ } saveSettings();applyTheme();drawFallbackMap();});
    g.appendChild(b);
  });
  var bp=document.createElement("button"); bp.setAttribute("data-v","plain"); bp.setAttribute("aria-label","無地");
  var plainCls=kind==="bgLight"?"plainThumb plainThumbLight":kind==="bgDark"?"plainThumb plainThumbDark":"plainThumb";
  bp.innerHTML='<span class="'+plainCls+'" aria-hidden="true"></span><span class="cap">無地</span>';
  bp.addEventListener("click",function(){S.settings[kind]="plain";saveSettings();applyTheme();drawFallbackMap();});
  g.appendChild(bp);
  var customVal, customData;
  if(kind==="bgLight"){customVal="customBg"; customData=S.customBgLight||S.customBg;}
  else if(kind==="bgDark"){customVal="customBg"; customData=S.customBgDark||S.customBg;}
  else if(kind==="bg"){customVal="customBg"; customData=S.customBg;}
  else {customVal="customHero"; customData=S.customHero;}
  if(customData){
    var b2=document.createElement("button"); b2.setAttribute("data-v",customVal);
    b2.innerHTML='<img src="'+customData+'" alt="アップロード画像"><span class="cap">カスタム</span>';
    b2.addEventListener("click",function(){S.settings[kind]=customVal;saveSettings();applyTheme();drawFallbackMap();});
    g.appendChild(b2);
  }
}
function buildSettingsUI(){
  /* 背景は無地固定で選択グリッドは廃止。ヒーロー画像はアップロードのみ・テーマ共通 */
  var sw=$("accentSwatches"); sw.innerHTML="";
  Object.keys(ACCENTS).forEach(function(k){
    var b=document.createElement("button"); b.className="swatch"; b.setAttribute("data-ac",k); b.setAttribute("aria-label",ACCENTS[k].name);
    b.innerHTML='<i style="background:'+ACCENTS[k].hex+'"></i>';
    b.addEventListener("click",function(){S.settings.accent=k;saveSettings();applyTheme();drawFallbackMap();drawLeafAll();});
    sw.appendChild(b);
  });
  $("setCarName").value=S.settings.carName||"";
  $("setOdo").value=S.settings.odometer||0;
  $("setHeroKicker").value=S.settings.heroKicker||"";
  $("setHeroModel").value=S.settings.heroModel||"";
  $("setHeroBadge").value=S.settings.heroBadge||"";
  $("setHeroYear").value=S.settings.heroYear||"";
  $("setSpecChips").value=S.settings.specChips||"";
  $("setSnapUrl").value=S.settings.snapUrl||"";
  syncAutoRecToggle();
  buildIntervalSettings();
}
/* ================= 交換間隔の設定 =================
   優先順: 設定画面の値（settings.intervals）＞ 最新記録に保存された間隔 ＞ MAINT_TYPES の既定値 */
function intervalFor(name){
  var ov=S.settings.intervals&&S.settings.intervals[name];
  if(ov&&ov>0)return ov;
  var d=MAINT_TYPES.filter(function(t){return t.name===name;})[0];
  return d?d.interval:5000;
}
function currentInterval(name){return intervalFor(name);}
/* インジケーター／間隔設定に出す項目: プリセット＋ユーザーが追加した項目のみ。
   整備履歴の有無では変わらない（履歴とインジケーターは無関係）。削除対象のプリセットは出さない。 */
function knownMaintTypes(){
  var out=[], seen={};
  function add(k){if(!k||REMOVED_TYPES[k]||seen[k])return;seen[k]=1;out.push(k);}
  MAINT_TYPES.forEach(function(t){add(t.name);});
  if(S.settings.intervals)Object.keys(S.settings.intervals).forEach(add);
  if(S.settings.indicatorBase)Object.keys(S.settings.indicatorBase).forEach(add);
  return out;
}
function buildIntervalSettings(){
  var box=$("intervalList"); if(!box)return;
  box.innerHTML="";
  knownMaintTypes().forEach(function(name){
    if(name==="車検")return; /* 車検は年月日で設定するので km 間隔は出さない */
    var row=document.createElement("div"); row.className="ivRow";
    row.innerHTML="<span>"+esc(name)+'</span><span class="ivIn"><input type="number" inputmode="numeric" min="0" step="100" value="'+currentInterval(name)+'" aria-label="'+esc(name)+'の交換間隔"><em>km</em></span>';
    var inp=row.querySelector("input");
    inp.addEventListener("change",function(){
      var v=parseInt(inp.value,10);
      if(!S.settings.intervals)S.settings.intervals={};
      if(!isNaN(v)&&v>0)S.settings.intervals[name]=v; else delete S.settings.intervals[name];
      inp.value=currentInterval(name);
      saveSettings(); renderHome();
      toast(name+" の交換間隔を "+fmtInt(currentInterval(name))+" kmに設定しました");
    });
    box.appendChild(row);
  });
}
function readImageFile(file,cb){
  var img=new Image(), url=URL.createObjectURL(file);
  img.onload=function(){
    var max=1280, w=img.naturalWidth, h=img.naturalHeight, sc=Math.min(1,max/Math.max(w,h));
    var c=document.createElement("canvas"); c.width=Math.round(w*sc); c.height=Math.round(h*sc);
    c.getContext("2d").drawImage(img,0,0,c.width,c.height);
    URL.revokeObjectURL(url); cb(c.toDataURL("image/jpeg",0.82));
  };
  img.onerror=function(){URL.revokeObjectURL(url);toast("画像を読み込めませんでした");};
  img.src=url;
}

/* ================= 車画像のトリミング（専用画面） =================
   アップロードした車画像を、ヒーロー表示と同じ枠の比率に合わせて切り抜く
   専用画面。枠の比率は画像の比率に合わせる（1対1固定にはしない）:
   横長の画像は枠も横長で、左右を切り取らず全体が入る。細長い画像は
   枠の高さを幅の HERO_FRAME_MAX_H 倍で頭打ちにし、ホーム画面では
   その下部がシャープに、上部がぼかしで表示される（layoutHero 参照）。
   枠の中でドラッグで位置を動かし、ピンチ／拡大スライダーで拡大率を
   調整して、「決定」で見えている範囲だけを枠の比率のまま切り抜いて
   customHero に保存する。表示中は window.__cropOpen を立て、
   背面のドロワー開閉スワイプ判定を止める */
var cropSrc=null, cropBase=1, cropZoomF=1, cropX=0, cropY=0, cropObjUrl=null, cropAspect=1;
function cropFrameSize(){
  var f=$("cropFrame");
  return f?{w:f.clientWidth,h:f.clientHeight}:{w:0,h:0};
}
/* 画像が枠からはみ出さないよう、位置を「枠を覆う範囲」に収める */
function cropClamp(){
  var s=cropFrameSize(); if(!cropSrc||!s.w)return;
  var sc=cropBase*cropZoomF;
  var iw=cropSrc.naturalWidth*sc, ih=cropSrc.naturalHeight*sc;
  cropX=Math.min(0,Math.max(s.w-iw,cropX));
  cropY=Math.min(0,Math.max(s.h-ih,cropY));
}
function cropPaint(){
  var el=$("cropImg"); if(!el||!cropSrc)return;
  var sc=cropBase*cropZoomF;
  el.style.transform="translate("+cropX+"px,"+cropY+"px) scale("+sc+")";
  var z=$("cropZoom"); if(z)z.value=String(Math.round(cropZoomF*100));
}
/* 拡大率の変更は枠の中心を固定して行う（中心に見えていたものがずれない） */
function cropSetZoom(nz){
  nz=Math.min(3,Math.max(1,nz));
  if(!cropSrc){cropZoomF=nz; return;}
  var s=cropFrameSize();
  var oldSc=cropBase*cropZoomF, newSc=cropBase*nz;
  var cx=s.w/2, cy=s.h/2;
  cropX=cx-(cx-cropX)*(newSc/oldSc);
  cropY=cy-(cy-cropY)*(newSc/oldSc);
  cropZoomF=nz;
  cropClamp(); cropPaint();
}
function openCrop(src){
  var scr=$("cropScreen"); if(!scr)return;
  window.__cropOpen=true;
  scr.classList.add("on");
  var img=new Image();
  img.onload=function(){
    cropSrc=img;
    var el=$("cropImg"); if(el)el.src=src;
    /* 枠の比率は画像に合わせる: 横長はそのままの比率、細長い画像は
       高さが幅の HERO_FRAME_MAX_H 倍の枠で頭打ちにする */
    var ia=img.naturalWidth/img.naturalHeight;
    cropAspect=ia<1?Math.max(ia,1/HERO_FRAME_MAX_H):ia;
    var fr=$("cropFrame");
    if(fr){fr.style.aspectRatio=String(cropAspect); fr.style.setProperty("--cropA",String(cropAspect));}
    var hint=document.querySelector(".cropHint");
    if(hint)hint.textContent=ia<1
      ?"細長い画像は、ホーム画面では上部がぼかし表示になります。枠の下部に車を合わせてください。ドラッグで位置を動かし、ピンチで拡大・縮小できます。"
      :"枠がホーム画面での表示範囲です。横長の画像は左右を切り取らず、そのままの比率で表示されます。ドラッグで位置を動かし、ピンチで拡大・縮小できます。";
    /* 枠を覆う（cover）最小倍率を基準にし、中央寄せから始める */
    requestAnimationFrame(function(){
      if(!cropSrc)return;
      var s=cropFrameSize(); if(!s.w)return;
      cropBase=Math.max(s.w/img.naturalWidth,s.h/img.naturalHeight);
      cropZoomF=1;
      cropX=(s.w-img.naturalWidth*cropBase)/2;
      cropY=(s.h-img.naturalHeight*cropBase)/2;
      cropClamp(); cropPaint();
    });
  };
  img.onerror=function(){ closeCrop(); toast("画像を読み込めませんでした"); };
  img.src=src;
}
function openCropFile(file){
  if(cropObjUrl)URL.revokeObjectURL(cropObjUrl);
  cropObjUrl=URL.createObjectURL(file);
  openCrop(cropObjUrl);
}
function closeCrop(){
  window.__cropOpen=false;
  var scr=$("cropScreen"); if(scr)scr.classList.remove("on");
  cropSrc=null;
  var el=$("cropImg"); if(el)el.removeAttribute("src");
  if(cropObjUrl){URL.revokeObjectURL(cropObjUrl); cropObjUrl=null;}
}
function cropCommit(){
  if(!cropSrc)return;
  var s=cropFrameSize(); if(!s.w)return;
  var sc=cropBase*cropZoomF;
  /* 枠に見えている範囲（元画像の座標系）を、枠の比率のまま切り抜く */
  var sx=-cropX/sc, sy=-cropY/sc, sw=s.w/sc, sh=s.h/sc;
  var ow=Math.max(2,Math.min(1200,Math.round(sw)));
  var oh=Math.round(ow/cropAspect);
  if(oh>1700){oh=1700; ow=Math.max(2,Math.round(oh*cropAspect));}
  var c=document.createElement("canvas"); c.width=ow; c.height=oh;
  c.getContext("2d").drawImage(cropSrc,sx,sy,sw,sh,0,0,ow,oh);
  var url=c.toDataURL("image/jpeg",0.85);
  S.settings.heroAspect=ow/oh;
  S.customHero=url; kvSet("customHero",url); S.settings.hero="customHero"; saveSettings(); applyTheme();
  closeCrop();
  toast("ヒーロー画像を設定しました");
}
function wireCrop(){
  var frame=$("cropFrame"); if(!frame)return;
  var pts={}, lastDist=0, lastX=0, lastY=0;
  frame.addEventListener("pointerdown",function(e){
    try{frame.setPointerCapture(e.pointerId);}catch(err){}
    pts[e.pointerId]={x:e.clientX,y:e.clientY};
    lastX=e.clientX; lastY=e.clientY;
    var ids=Object.keys(pts);
    if(ids.length===2){
      var a=pts[ids[0]], b=pts[ids[1]];
      lastDist=Math.hypot(a.x-b.x,a.y-b.y);
      lastX=(a.x+b.x)/2; lastY=(a.y+b.y)/2;
    }
  });
  frame.addEventListener("pointermove",function(e){
    if(!pts[e.pointerId]||!cropSrc)return;
    pts[e.pointerId]={x:e.clientX,y:e.clientY};
    var ids=Object.keys(pts);
    if(ids.length===2){
      var a=pts[ids[0]], b=pts[ids[1]];
      var d=Math.hypot(a.x-b.x,a.y-b.y);
      var mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
      if(lastDist>0&&d>0)cropSetZoom(cropZoomF*d/lastDist);
      lastDist=d;
      cropX+=mx-lastX; cropY+=my-lastY; lastX=mx; lastY=my;
      cropClamp(); cropPaint();
    }else if(ids.length===1){
      cropX+=e.clientX-lastX; cropY+=e.clientY-lastY;
      lastX=e.clientX; lastY=e.clientY;
      cropClamp(); cropPaint();
    }
  });
  function endPt(e){ delete pts[e.pointerId]; lastDist=0; }
  frame.addEventListener("pointerup",endPt);
  frame.addEventListener("pointercancel",endPt);
  frame.addEventListener("wheel",function(e){
    e.preventDefault();
    cropSetZoom(cropZoomF*(e.deltaY<0?1.08:0.93));
  },{passive:false});
  var z=$("cropZoom");
  if(z)z.addEventListener("input",function(){ cropSetZoom((parseInt(z.value,10)||100)/100); });
  var cancel=$("cropCancel"); if(cancel)cancel.addEventListener("click",closeCrop);
  var done=$("cropDone"); if(done)done.addEventListener("click",cropCommit);
  var adj=$("btnHeroAdjust");
  if(adj)adj.addEventListener("click",function(){ if(S.customHero)openCrop(S.customHero); });
}

/* ================= tabs / drawer / sheets ================= */
var SETTINGS_PAGES={general:"設定",vehicle:"車両・整備",trips:"走行の記録",exchange:"交換履歴",record:"記録・データ"};
function openSettingsPage(page){
  if(!SETTINGS_PAGES[page])return;
  S.settingsPage=page;
  document.documentElement.classList.add("settings-open");
  closeDrawer();
  ["home","drive","autovol"].forEach(function(t){$("view-"+t).classList.remove("on");});
  var sv=$("view-settings"); if(sv){sv.classList.add("on"); sv.scrollTop=0; sv.style.transform="";}
  Object.keys(SETTINGS_PAGES).forEach(function(k){
    var el=$("spage-"+k); if(el)el.classList.toggle("on",k===page);
  });
  var tt=$("settingsPageTitle"); if(tt)tt.textContent=SETTINGS_PAGES[page];
  if(page==="exchange")renderExchangeList();
  if(page==="trips")renderDistChart();
}
function closeSettingsPage(){
  S.settingsPage=null;
  document.documentElement.classList.remove("settings-open");
  document.documentElement.classList.remove("settings-drag");
  var sv=$("view-settings"); if(sv){sv.classList.remove("on"); sv.style.transform="";}
}
function switchTab(name){
  S.tab=name;
  /* サイドバー（ドロワー）はホーム画面からのみ開ける: ホームを離れたら
     丸ボタンを隠し（html.home-tab で CSS が制御）、開いていたら閉じる */
  document.documentElement.classList.toggle("home-tab",name==="home");
  if(name!=="home"&&S.drawerOpen)closeDrawer();
  closeSettingsPage();
  ["home","drive","autovol"].forEach(function(t){$("view-"+t).classList.toggle("on",t===name);});
  var btns=document.querySelectorAll(".tabbtn");
  for(var i=0;i<btns.length;i++)btns[i].setAttribute("aria-selected",String(btns[i].getAttribute("data-tab")===name));
  moveTabInd(false);
  if(name==="home"){layoutHero();}
  if(name==="drive"){setTimeout(function(){resizeFallback();initLeafMap();drawFallbackMap();drawLeafAll();},60);}
  if(name==="autovol"){if(typeof avOnTabShow==="function")avOnTabShow();}
  else if(typeof avOnTabHide==="function")avOnTabHide();
}
/* ===== カーナビ移植: 滑るピル＋シャボン玉（指追従・バネ揺れ・拡大鏡アイコン・長押し） ===== */
var tabbarEl=null, tabIndEl=null;
function moveTabInd(instant){
  if(!tabbarEl||!tabIndEl)return;
  var btn=tabbarEl.querySelector('.tabbtn[data-tab="'+S.tab+'"]');
  if(!btn||!btn.offsetWidth)return;
  tabIndEl.style.width=btn.offsetWidth+"px";
  tabIndEl.style.height=btn.offsetHeight+"px";
  tabIndEl.style.opacity="1";
  if(instant)tabIndEl.classList.add("noanim");
  tabIndEl.style.transform="translate("+btn.offsetLeft+"px,"+btn.offsetTop+"px)";
  if(instant){void tabIndEl.offsetWidth;tabIndEl.classList.remove("noanim");}
}
function initTabBar(){
  tabbarEl=$("tabbar"); tabIndEl=$("tabInd");
  if(!tabbarEl||!tabIndEl)return;
  var tabIndIn=tabIndEl.querySelector(".tab-ind-in");
  var tabDrag=null, tabDragSuppressClick=false;
  function tabIndFollow(cx,cy){
    var btns=tabbarEl.querySelectorAll(".tabbtn");
    if(!btns.length||!tabIndEl.offsetWidth)return;
    var w=tabIndEl.offsetWidth,h=tabIndEl.offsetHeight;
    var first=btns[0],last=btns[btns.length-1];
    var nx=Math.max(first.offsetLeft,Math.min(last.offsetLeft+last.offsetWidth-w,cx-w/2));
    var ny=Math.max(first.offsetTop,Math.min(first.offsetTop+first.offsetHeight-h,cy-h/2));
    tabIndEl.style.transform="translate("+nx+"px,"+ny+"px)";
  }
  var wob={on:false,raf:0,settle:0,tilt:0,grow:1,str:0,vx:0,lastX:0,lastT:0,lastMoveAt:0};
  function bubbleReturn(){
    tabIndEl.classList.add("snap");
    if(wob.settle)clearTimeout(wob.settle);
    wob.settle=0;
    tabIndEl.classList.remove("bubble");
    clearLensIcons();
    wob.settle=setTimeout(function(){wob.settle=0;tabIndEl.classList.remove("snap");},195);
  }
  try{
    var lensProbe=document.createElement("div");
    lensProbe.style.backdropFilter="url(#bubbleLens)";
    if(lensProbe.style.backdropFilter)document.documentElement.classList.add("lens-ok");
  }catch(e){}
  var lensRAF=0;
  function clearLensIcons(){tabbarEl.querySelectorAll(".tabbtn.lens-in").forEach(function(b){b.classList.remove("lens-in");});}
  function lensTick(){
    lensRAF=0;
    if(!tabIndEl.classList.contains("bubble")){clearLensIcons();return;}
    if(tabIndIn){
      var br=tabIndIn.getBoundingClientRect();
      tabbarEl.querySelectorAll(".tabbtn").forEach(function(b){
        var s=b.querySelector("svg"); if(!s)return;
        var r=s.getBoundingClientRect();
        var cx=r.left+r.width/2, cy=r.top+r.height/2;
        var inside=cx>=br.left&&cx<=br.right&&cy>=br.top-6&&cy<=br.bottom+6;
        b.classList.toggle("lens-in",inside);
      });
    }
    lensRAF=requestAnimationFrame(lensTick);
  }
  function startLens(){if(!lensRAF)lensRAF=requestAnimationFrame(lensTick);}
  window.__tabTapBubble=function(name){
    if(tabDragSuppressClick)return;
    var btns=tabbarEl.querySelectorAll(".tabbtn");
    var ci=-1,ti=-1;
    for(var i=0;i<btns.length;i++){
      var t=btns[i].getAttribute("data-tab");
      if(t===S.tab)ci=i;
      if(t===name)ti=i;
    }
    if(ci<0||ti<0||Math.abs(ti-ci)!==1)return;
    if(wob.settle){clearTimeout(wob.settle);wob.settle=0;}
    tabIndEl.classList.remove("snap");
    tabIndEl.classList.add("bubble");
    startLens();
    bubbleReturn();
  };
  var wobReduced=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function wobFrame(){
    wob.raf=0;
    if(!wob.on)return;
    var v=(performance.now()-wob.lastMoveAt>70)?0:wob.vx;
    var tTilt=Math.max(-3,Math.min(3,v*2.4));
    var tStretch=Math.min(0.035,Math.abs(v)*0.022);
    wob.tilt+=(tTilt-wob.tilt)*0.16;
    wob.grow+=(1.14-wob.grow)*0.14;
    wob.str+=(tStretch-wob.str)*0.16;
    if(tabIndIn){
      var sx=wob.grow+wob.str, sy=wob.grow-wob.str*0.55;
      tabIndIn.style.transform="rotate("+wob.tilt.toFixed(2)+"deg) scale("+sx.toFixed(3)+","+sy.toFixed(3)+")";
    }
    wob.raf=requestAnimationFrame(wobFrame);
  }
  function wobStart(e){
    if(wob.settle){clearTimeout(wob.settle);wob.settle=0;}
    tabIndEl.classList.remove("snap");
    tabIndEl.classList.add("bubble");
    startLens();
    if(!tabIndIn||wobReduced)return;
    wob.on=true; wob.tilt=0; wob.grow=1; wob.str=0; wob.vx=0;
    wob.lastX=e.clientX; wob.lastT=performance.now(); wob.lastMoveAt=wob.lastT;
    tabIndIn.style.transitionProperty="background,border-color,box-shadow";
    if(!wob.raf)wob.raf=requestAnimationFrame(wobFrame);
  }
  function wobMove(e){
    if(!wob.on)return;
    var now=performance.now(), dt=now-wob.lastT;
    if(dt>=8){
      var inst=(e.clientX-wob.lastX)/dt;
      if(isFinite(inst))wob.vx=wob.vx*0.55+inst*0.45;
      wob.lastX=e.clientX; wob.lastT=now;
    }
    wob.lastMoveAt=now;
  }
  function wobEnd(){
    if(wob.raf){cancelAnimationFrame(wob.raf);wob.raf=0;}
    wob.on=false;
    if(tabIndIn){tabIndIn.style.transitionProperty="";tabIndIn.style.transform="";}
    bubbleReturn();
  }
  var tabLpTimer=0;
  function tabLpClear(){if(tabLpTimer){clearTimeout(tabLpTimer);tabLpTimer=0;}}
  tabbarEl.addEventListener("pointerdown",function(e){
    tabDrag={x:e.clientX,y:e.clientY,moved:false};
    tabLpClear();
    tabLpTimer=setTimeout(function(){
      tabLpTimer=0;
      if(!tabDrag||tabDrag.moved)return;
      tabDrag.moved=true; tabDrag.lp=true;
      tabIndEl.classList.add("noanim");
      wobStart({clientX:tabDrag.x});
      var r=tabbarEl.getBoundingClientRect();
      tabIndFollow(tabDrag.x-r.left,tabDrag.y-r.top);
    },230);
  });
  window.addEventListener("pointermove",function(e){
    if(!tabDrag)return;
    if(!tabDrag.moved&&Math.abs(e.clientX-tabDrag.x)<5&&Math.abs(e.clientY-tabDrag.y)<5)return;
    if(!tabDrag.moved){
      tabLpClear();
      tabDrag.moved=true;
      tabIndEl.classList.add("noanim");
      wobStart(e);
    }else{
      wobMove(e);
    }
    var r=tabbarEl.getBoundingClientRect();
    tabIndFollow(e.clientX-r.left,e.clientY-r.top);
  },{passive:true});
  window.addEventListener("pointerup",function(e){
    tabLpClear();
    if(!tabDrag)return;
    var wasMoved=tabDrag.moved; tabDrag=null;
    if(!wasMoved)return;
    wobEnd();
    tabDragSuppressClick=true;
    setTimeout(function(){tabDragSuppressClick=false;},350);
    tabIndEl.classList.remove("noanim");
    /* タブの切替はタップのみ: バーの上を左右にドラッグして離してもタブは
       切り替えず、ピルは選択中のタブへ戻る（スワイプでタブ移動は不可） */
    moveTabInd(false);
  });
  window.addEventListener("pointercancel",function(){
    tabLpClear();
    if(!tabDrag)return;
    var wasMoved=tabDrag.moved; tabDrag=null;
    if(wasMoved){wobEnd();tabIndEl.classList.remove("noanim");moveTabInd(false);}
  });
  tabbarEl.addEventListener("click",function(e){
    if(tabDragSuppressClick){e.stopPropagation();e.preventDefault();}
  },true);
  tabbarEl.querySelectorAll(".tabbtn").forEach(function(b){
    b.addEventListener("click",function(){
      if(typeof window.__tabTapBubble==="function"){try{window.__tabTapBubble(b.getAttribute("data-tab"));}catch(e){}}
      switchTab(b.getAttribute("data-tab"));
    });
  });
  window.addEventListener("resize",function(){moveTabInd(true);});
  window.addEventListener("load",function(){moveTabInd(true);});
  moveTabInd(true);
}
/* プッシュ式: ドロワーの開き具合に合わせてメイン画面全体（#app・背景・タブバー）を右へずらす。
   ずらし量は CSS 変数 --push で渡し、各要素の transform が追従する */
function drawerTravel(){return drawerW()+60;} /* 逆角丸フィレット（--cr=52px）の張り出し分まで隠し切る移動量 */
function drawerPushMax(){return drawerW();} /* 全開時のメイン画面のずらし量 = ドロワー幅ちょうど（隙間なし） */
/* --push（右への移動量）と --crr（角丸半径）は必ず同じ更新で書き換える。
   角丸は開き具合に比例（全開で --cr=52px、閉で 0）させることで、角丸の変化とスライドが
   直列にならず、開く操作をした瞬間から両方が並行して進む。閉じるときも対称に連動する */
function setPushPx(px){
  px=Math.max(0,px);
  var root=document.documentElement.style;
  root.setProperty("--push",px+"px");
  var W=drawerPushMax();
  var r=W?Math.max(0,Math.min(52,52*px/W)):0;
  root.setProperty("--crr",r+"px");
  /* ダーク時の境目ハイライト（#app::after）の濃さも開き具合に比例させる */
  root.setProperty("--edge",W?String(Math.max(0,Math.min(1,px/W))):"0");
}
function clearPush(){var root=document.documentElement.style;root.removeProperty("--push");root.removeProperty("--crr");root.removeProperty("--edge");}
/* ドロワーの現在位置（translateX）。ドラッグとアニメーションの双方から更新する */
var drawerCurTx=null, drawerAnim=null;
function bezEase(t){
  var x1=.32,y1=.72,x2=.24,y2=1,u=t,i,x,dx;
  for(i=0;i<6;i++){
    x=3*(1-u)*(1-u)*u*x1+3*(1-u)*u*u*x2+u*u*u;
    dx=3*(1-u)*(1-u)*x1+6*(1-u)*u*(x2-x1)+3*u*u*(1-x2);
    if(Math.abs(x-t)<.001||!dx)break;
    u-=(x-t)/dx; if(u<0)u=0; if(u>1)u=1;
  }
  return 3*(1-u)*(1-u)*u*y1+3*(1-u)*u*u*y2+u*u*u;
}
/* tx に対してドロワー位置・スクリム・メイン画面のずらし・角丸をまとめて反映する。
   ずらし量は常にドロワー右端に一致させるので、途中のどの位置でも凸カーブと凹カーブが噛み合う */
function applyDrawerTx(tx){
  var d=$("drawer"),s=$("scrim"); if(!d||!s)return;
  var T=drawerTravel(),W=drawerW();
  tx=Math.max(-T,Math.min(0,tx));
  drawerCurTx=tx;
  d.style.transform="translateX("+tx+"px)";
  var progress=T?1+tx/T:0;
  s.style.opacity=String(Math.max(0,Math.min(1,progress)));
  var push=Math.max(0,Math.min(W,W+tx));
  setPushPx(push);
  document.documentElement.classList.toggle("dopen",push>0.5);
}
function finishDrawerAnim(open){
  var d=$("drawer"),s=$("scrim"); if(!d||!s)return;
  d.classList.remove("dragging"); s.classList.remove("dragging");
  document.documentElement.classList.remove("ddrag");
  d.style.transform=""; s.style.opacity="";
  drawerCurTx=open?0:-drawerTravel();
  if(open){d.classList.add("render");d.classList.add("on");s.classList.add("on");setPushPx(drawerPushMax());document.documentElement.classList.add("dopen");}
  else{d.classList.remove("on");d.classList.remove("render");s.classList.remove("on");clearPush();document.documentElement.classList.remove("dopen");}
}
/* 開閉アニメーション: ボタンタップでも指を離したスナップでも、ドロワーとメイン画面を同じイージングで同期させて滑らせる */
function animateDrawerTo(open,fromTx){
  var d=$("drawer"),s=$("scrim"); if(!d||!s)return;
  if(drawerAnim)cancelAnimationFrame(drawerAnim.raf);
  var T=drawerTravel();
  var target=open?0:-T;
  var from=(typeof fromTx==="number")?fromTx:(drawerCurTx!=null?drawerCurTx:(S.drawerOpen?0:-T));
  S.drawerOpen=open;
  d.classList.add("render");
  d.classList.remove("on"); s.classList.remove("on");
  d.classList.add("dragging"); s.classList.add("dragging");
  document.documentElement.classList.add("ddrag");
  var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dur=reduced?1:Math.max(110,Math.min(300,Math.round(300*Math.abs(target-from)/T)));
  var t0=performance.now();
  applyDrawerTx(from);
  function frame(now){
    var t=Math.min(1,(now-t0)/dur), e=bezEase(t);
    applyDrawerTx(from+(target-from)*e);
    if(t<1){drawerAnim={raf:requestAnimationFrame(frame)};}
    else{drawerAnim=null;finishDrawerAnim(open);}
  }
  drawerAnim={raf:requestAnimationFrame(frame)};
}
function openDrawer(){if(S.sheetOpen||S.settingsPage)return; if(S.tab!=="home")return; animateDrawerTo(true);}
function closeDrawer(){animateDrawerTo(false);}
function openSheet(id){
  S.sheetOpen=id; var w=$(id); w.classList.add("on");
  requestAnimationFrame(function(){requestAnimationFrame(function(){w.classList.add("show");});});
}
function closeSheet(){
  if(!S.sheetOpen)return; var w=$(S.sheetOpen); S.sheetOpen=null;
  w.classList.remove("show"); setTimeout(function(){w.classList.remove("on");},300);
}
function anySheetOpen(){return !!S.sheetOpen;}
/* 整備フォームの未保存チェック: 開いた時点の値と比べ、変わっていたら確認ダイアログを出す */
function maintFormStr(){return [$("mType").value,$("mInterval").value,$("mDate").value,$("mOdo").value,$("mBrand").value,$("mCost").value,$("mMemo").value].join("|");}
function maintDirty(){return maintFormStr()!==S.maintSnap;}
function requestCloseSheet(){
  if(S.sheetOpen==="sheetMaint"&&maintDirty()){$("confirmWrap").classList.add("on");return;}
  closeSheet();
}
/* シート全域スワイプで畳む: スクロールが先頭のとき、下スワイプでシートが指に追従し、
   閾値を超えて離すと閉じる（閉じるボタン・背景タップと同じ経路を通す） */
function initSheetGestures(){
  document.querySelectorAll(".sheet").forEach(function(sheet){
    var sc=sheet.querySelector(".sheetScroll");
    var drag=null, suppressClick=false;
    sheet.addEventListener("click",function(e){
      if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false;}
    },true);
    sheet.addEventListener("touchstart",function(e){
      if(e.touches.length!==1){drag=null;return;}
      var t=e.touches[0];
      drag={y:t.clientY,x:t.clientX,active:false,atTop:!sc||sc.scrollTop<=0};
    },{passive:true});
    sheet.addEventListener("touchmove",function(e){
      if(!drag||!drag.atTop)return;
      var t=e.touches[0]; if(!t)return;
      var dy=t.clientY-drag.y, dx=t.clientX-drag.x;
      if(!drag.active){
        if(dy>10&&dy>Math.abs(dx)*1.2){drag.active=true;sheet.style.transition="none";}
        else return;
      }
      if(dy<=0){sheet.style.transform="translateY(0px)";return;}
      e.preventDefault();
      sheet.style.transform="translateY("+dy+"px)";
    },{passive:false});
    function endDrag(e){
      if(!drag)return;
      var wasActive=drag.active, dy=0;
      if(e.changedTouches&&e.changedTouches[0])dy=e.changedTouches[0].clientY-drag.y;
      drag=null;
      if(!wasActive)return;
      sheet.style.transition=""; sheet.style.transform="";
      if(dy>24){suppressClick=true;setTimeout(function(){suppressClick=false;},400);}
      if(dy>80)requestCloseSheet();
    }
    sheet.addEventListener("touchend",endDrag);
    sheet.addEventListener("touchcancel",endDrag);
  });
}

/* pull-to-refresh / pinch guards */
/* iOS double-tap zoom / loupe suppression (as far as the web can):
   touch-action:manipulation (CSS) + viewport maximum-scale already set;
   below blocks the remaining double-tap gesture Safari still honours in
   webviews/PWA, and gesture events for pinch. The system loupe inside a
   focused text field itself cannot be removed by a page — outside fields,
   user-select:none + -webkit-touch-callout:none above suppress it. */
document.addEventListener("gesturestart",function(e){e.preventDefault();});
document.addEventListener("gesturechange",function(e){e.preventDefault();});
document.addEventListener("gestureend",function(e){e.preventDefault();});
document.addEventListener("dblclick",function(e){e.preventDefault();},{passive:false});
var lastTapEnd=0,lastTapX=0,lastTapY=0;
document.addEventListener("touchend",function(e){
  var t=e.changedTouches&&e.changedTouches[0]; if(!t)return;
  var now=Date.now();
  var dx=t.clientX-lastTapX, dy=t.clientY-lastTapY;
  if(now-lastTapEnd<=350 && dx*dx+dy*dy<1600){
    if(!e.target.closest("input,textarea,select"))e.preventDefault();
  }
  lastTapEnd=now; lastTapX=t.clientX; lastTapY=t.clientY;
},{passive:false});
document.addEventListener("touchmove",function(e){
  if(e.touches.length>1){e.preventDefault();return;}
  if(anySheetOpen() && !e.target.closest(".sheetScroll") && !e.target.closest(".sheet"))e.preventDefault();
},{passive:false});
document.addEventListener("contextmenu",function(e){if(!e.target.closest("input,textarea,select"))e.preventDefault();});

/* ホーム画面での右スワイプでドロワーを指追従開閉（タブスワイプは無し）
   ※ ドロワー（サイドバー）はホーム画面からのみ遷移できる: 開くドラッグ候補は
     ホームタブのときだけ作り、ドライブ／オートボリュームでは右スワイプしても
     サイドバーは出ない。ホームではヒーロー・走行距離・ゲージ・統計・一覧・
     グラフなど各カードの上から始めた右スワイプで開ける。
     左右スワイプでタブが切り替わる遷移は全タブで無効（切替はタブバーのタップのみ）
   開く: メイン画面では開始位置を問わず、右向きで横成分が縦成分を十分上回るドラッグが対象
   （縦スクロール・シート操作と競合させないため、横が支配的な動きでのみ発火させる）。
   閉じる: 開いている間は画面の全域が対象。ドロワー内の入力欄・トグル類の上、タブバーの上、
   右に少し見えているメイン画面（ホーム／整備記録／走行どのタブでも、カードやボタンの上を含む）から
   始めても横ドラッグで閉じられる。除外は確認系ダイアログの上だけ。
   追跡は document の capture フェーズで受け、個別要素がタッチを飲んでも候補が消えないようにする。
   タップだけ（横移動なし）なら候補は有効化されず、入力フォーカスやボタンのタップは従来通り働く。
   開始判定: 閉じる側は最初の実移動イベントで即決する（横成分が縦成分をわずかでも上回れば追従を始め、
   明確に縦方向が主体のときだけ通常スクロールに任せる）。開く側は開始位置を問わない分、
   横移動18px超かつ横が縦の1.6倍超のときだけ発火させ、縦スクロールとは競合させない。
   候補ができた touchstart の時点でドロワーの描画準備（プリレンダー＋レイアウト確定）を済ませ、
   活性化した最初のフレームから判定分も含めた指の実位置へ直接置くので、初動に待ちも追いつきも出ない。
   どちらも指に追従し、離した位置（と flick の向き）で全開／全閉へスナップする。 */
var tsX=0,tsY=0,tsT=0,tsOnMap=false,tsOnTab=false;
var drawerDrag=null;
/* ドロワー幅はドラッグ中不変なのでキャッシュする。touchmove のたびに offsetWidth を読むと
   直前に書いた CSS 変数のせいで毎フレーム強制レイアウトが走り、初動と追従の両方が遅れる */
var _dwCache=0;
window.addEventListener("resize",function(){_dwCache=0;});
function drawerW(){if(_dwCache)return _dwCache;var d=$("drawer");var w=d?d.offsetWidth:0;w=w||Math.min(264,Math.round(window.innerWidth*0.72));_dwCache=w;return w;}
/* 初動対策: 候補ができた touchstart の時点でドロワーを描画状態にし、レイアウトを済ませておく。
   閉じている間ドロワーは display:none で、従来はドラッグ活性化の最初のフレームで
   初回レイアウト＋ぼかし描画まで一気に走って、それが「動き出しの遅れ」になっていた。
   ここで先に払っておけば、最初の touchmove では transform の更新だけで済む */
function prepDrawerDrag(){
  var d=$("drawer"); if(!d)return;
  d.classList.add("render");
  void d.offsetWidth; /* レイアウトをこの時点で確定させる */
  drawerW();
}
/* ドラッグにならなかった候補（タップ・縦スクロール）の後片付け: プリレンダーを畳む */
function clearDrawerPrep(){
  if(S.drawerOpen||drawerDrag||drawerAnim)return;
  var d=$("drawer"); if(d)d.classList.remove("render");
}
function setDrawerDragPos(tx){
  var d=$("drawer"),s=$("scrim");if(!d||!s||!drawerDrag)return;
  var T=drawerTravel();
  tx=Math.max(-T,Math.min(0,tx));
  drawerDrag.tx=tx;
  applyDrawerTx(tx);
}
/* ===== 設定ページの右スワイプ戻り（指追従） =====
   設定ページ表示中、右向きの横ドラッグで設定ページ自体が指に追従して右へ滑り、
   下に元のタブ画面が見える。離した位置と flick の向きで、最後まで滑って戻るか
   その場へスナップバックするかを決める。アニメーションはドロワーと同じ
   bezEase を rAF で回し、指を離した位置から滑らかに続ける */
var settingsDrag=null, settingsAnim=null;
function settingsRevealUnderlying(){
  var v=$("view-"+(S.tab||"home")); if(v)v.classList.add("on");
}
function settingsHideUnderlying(){
  /* スナップバックで設定ページに戻ったときだけ、下に見せていた元のタブを畳む */
  var v=$("view-"+(S.tab||"home")); if(v)v.classList.remove("on");
}
function setSettingsTx(dx){
  var sv=$("view-settings"); if(!sv)return;
  dx=Math.max(0,Math.min(window.innerWidth||360,dx));
  if(settingsDrag)settingsDrag.tx=dx;
  sv.style.transform="translateX("+dx+"px)";
}
function finishSettingsAnim(goBack){
  var sv=$("view-settings"); if(!sv)return;
  document.documentElement.classList.remove("settings-drag");
  sv.style.transform="";
  if(goBack){switchTab(S.tab||"home");}
  else{settingsHideUnderlying();}
}
function animateSettingsTo(goBack,fromDx){
  var sv=$("view-settings"); if(!sv)return;
  if(settingsAnim)cancelAnimationFrame(settingsAnim.raf);
  var W=window.innerWidth||360;
  var target=goBack?W:0;
  var from=(typeof fromDx==="number")?fromDx:0;
  var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduced){settingsAnim=null;finishSettingsAnim(goBack);return;}
  document.documentElement.classList.add("settings-drag");
  var dur=Math.max(110,Math.min(300,Math.round(300*Math.abs(target-from)/W)));
  var t0=performance.now();
  sv.style.transform="translateX("+from+"px)";
  function frame(now){
    var t=Math.min(1,(now-t0)/dur), e=bezEase(t);
    sv.style.transform="translateX("+(from+(target-from)*e)+"px)";
    if(t<1){settingsAnim={raf:requestAnimationFrame(frame)};}
    else{settingsAnim=null;finishSettingsAnim(goBack);}
  }
  settingsAnim={raf:requestAnimationFrame(frame)};
}
function activateSettingsDrag(dx){
  if(!settingsDrag||settingsDrag.active)return;
  settingsDrag.active=true;
  if(settingsAnim){cancelAnimationFrame(settingsAnim.raf);settingsAnim=null;}
  document.documentElement.classList.add("settings-drag");
  settingsRevealUnderlying();
  /* 活性化した最初のフレームから、判定までに指が進んだ分も含めた実位置へ直接置く */
  setSettingsTx(dx);
}
function finishSettingsDrag(goBack){
  var from=settingsDrag?settingsDrag.tx:0;
  settingsDrag=null;
  window.__ddEnd=Date.now(); /* ドラッグ直後のクリック（戻るボタン等）を誤作動させない。既存のクリック打ち消しが __ddEnd を見る */
  animateSettingsTo(goBack,from);
}
function endSettingsDrag(cancelled){
  if(!settingsDrag)return false;
  if(!settingsDrag.active){settingsDrag=null;return false;}
  var drag=settingsDrag, W=window.innerWidth||360;
  var goBack;
  if(cancelled)goBack=drag.tx>=W*0.5;
  else if(drag.vx>0.28)goBack=true;
  else if(drag.vx<-0.28)goBack=false;
  else goBack=drag.tx>=Math.min(120,W*0.32);
  finishSettingsDrag(goBack);
  return true;
}
function activateDrawerDrag(dx){
  if(!drawerDrag||drawerDrag.active)return;
  drawerDrag.active=true;
  if(drawerAnim){cancelAnimationFrame(drawerAnim.raf);drawerAnim=null;}
  var d=$("drawer"),s=$("scrim");
  d.classList.add("render");
  d.classList.remove("on"); s.classList.remove("on");
  d.classList.add("dragging"); s.classList.add("dragging");
  document.documentElement.classList.add("ddrag");
  /* 活性化した最初のフレームから、判定までに指が進んだ分も含めた実位置へ置く。
     baseTx に戻してから追いかけると「後から追いつく」動きになるので、dx を加えた位置を直接書く。
     transition は ddrag/dragging でこの同じフレーム内に無効化されるため、イージングの残りも出ない */
  setDrawerDragPos(drawerDrag.baseTx+(dx||0));
}
function finishDrawerDrag(open){
  var d=$("drawer"),s=$("scrim");if(!d||!s)return;
  var fromTx=drawerDrag?drawerDrag.tx:null;
  drawerDrag=null;
  window.__ddEnd=Date.now(); /* ドラッグ直後のクリック（メニューボタン等）を誤って開閉に使わない */
  animateDrawerTo(open,fromTx);
}
document.addEventListener("touchstart",function(e){
  if(e.touches.length!==1)return; var t=e.touches[0];
  tsX=t.clientX; tsY=t.clientY; tsT=Date.now(); tsOnMap=!!e.target.closest("#mapBox"); tsOnTab=!!e.target.closest("#tabbar");
  drawerDrag=null; settingsDrag=null;
  if(anySheetOpen())return;
  if(window.__obOpen||window.__cropOpen)return; /* 初期設定スライド／画像調整画面の表示中は背面のドロワー開閉スワイプを止める */
  /* 設定ページ表示中はドロワー開閉の候補を作らず、代わりに「指追従で戻る」候補を作る:
     左端からでも画面のどこからでも、右向きの横ドラッグで設定ページが指に追従する。
     ここでは候補を作るだけで何も横取りしないので、タップや縦スクロールは従来通り働く */
  if(S.settingsPage){
    if(e.target.closest("#dialogWrap,#confirmWrap"))return;
    settingsDrag={startX:tsX,startY:tsY,tx:0,active:false,lastX:tsX,lastT:Date.now(),vx:0};
    return;
  }
  /* サイドバー（ドロワー）はホーム画面からのみ開ける: 開く候補はホームタブの
     ときだけ作る。ドライブ／オートボリュームのタブでは右スワイプしても
     サイドバーは出ない（オートボリュームでは、その横スワイプがプリセットの
     ページャーにそのまま渡り、プリセットが切り替わる）。
     開いている間の閉じるドラッグは、ドロワーがホームからしか開かない以上
     実質ホーム上での操作になるが、従来どおり全域で候補を作る */
  if(S.drawerOpen){
    /* 開いている間は開始位置を問わない: ドロワー内の入力欄・トグル・ボタンの上でも、タブバーの上でも、
       右にずれて見えているメイン画面（スクリム越しのカードやボタン）の上でも、メニューボタン上でも
       横ドラッグの候補にする。除外は確認系ダイアログの上だけ（その操作を横取りしないため）。
       ここでは候補を作るだけで何も横取りしないので、横に動かさないタップは入力フォーカスや
       ボタンのタップとして従来通り働く */
    if(e.target.closest("#dialogWrap,#confirmWrap"))return;
    drawerDrag={mode:"close",startX:tsX,startY:tsY,baseTx:0,tx:0,active:false,lastX:tsX,lastT:Date.now(),vx:0};
  }else{
    if(e.target.closest("input,textarea,select"))return;
    /* 走行距離グラフのカードも右スワイプ対応にする: グラフがまだ右方向へスクロールできる間
       （scrollLeft が残っている間）はグラフの横スクロールを優先して候補を作らないが、
       左端まで遡り切った位置（scrollLeft≒0）からの右スワイプはグラフでは消費できないので
       ドロワーに渡す。グラフ以外の部分（見出し・合計など）から始めた場合は通常どおり候補を作る */
    var distScroller=e.target.closest("#distChart .distScroll");
    if(distScroller&&distScroller.scrollLeft>1)return;
    if(e.target.closest("#dialogWrap,#confirmWrap"))return;
    /* メイン画面では開始位置を問わない: どこから始めても候補にする（タブバーの上だけはタブ操作専用）。
       実際に開くかどうかは touchmove 側で「横が縦を十分上回る」場合にだけ決める。
       ホームタブ以外では候補自体を作らない（サイドバーはホームからのみ）。
       プリセットのページャーの上から始めた横スワイプも候補にしない
       （ページャーの横スクロールをドロワーが横取りしないための保険） */
    if(!tsOnTab&&S.tab==="home"&&!e.target.closest("#avPresets"))drawerDrag={mode:"open",startX:tsX,startY:tsY,baseTx:-drawerTravel(),tx:-drawerTravel(),active:false,lastX:tsX,lastT:Date.now(),vx:0};
  }
  /* 候補ができたら指が動き出す前に描画準備を済ませる（初動対策） */
  if(drawerDrag)prepDrawerDrag();
},{passive:true,capture:true});
document.addEventListener("touchmove",function(e){
  if(e.touches.length!==1)return;
  var t=e.touches[0]; if(!t)return;
  /* 設定ページ表示中はドロワーではなく設定ページ自体を指に追従させる:
     右向きで横が縦を上回るドラッグでのみ活性化し、縦スクロールとは競合させない。
     活性化後は判定までに進んだ分も含めた実位置へ直接置き、以降は毎フレーム指に追従する */
  if(settingsDrag){
    var sdx=t.clientX-settingsDrag.startX, sdy=t.clientY-settingsDrag.startY;
    if(!settingsDrag.active){
      var sadx=Math.abs(sdx), sady=Math.abs(sdy);
      if(sadx<4&&sady<4)return;
      if(sady>=10&&sady>sadx*0.9){settingsDrag=null;return;}
      if(sdx<=0){if(sadx>=10)settingsDrag=null;return;}
      if(sadx<14||sadx<sady*1.4)return;
      activateSettingsDrag(sdx);
    }
    if(!settingsDrag||!settingsDrag.active)return;
    e.preventDefault();
    var snow=Date.now(), sdt=snow-settingsDrag.lastT;
    if(sdt>=8){var sinst=(t.clientX-settingsDrag.lastX)/sdt; if(isFinite(sinst))settingsDrag.vx=settingsDrag.vx*0.55+sinst*0.45; settingsDrag.lastX=t.clientX; settingsDrag.lastT=snow;}
    setSettingsTx(sdx);
    return;
  }
  if(!drawerDrag)return;
  var dx=t.clientX-drawerDrag.startX, dy=t.clientY-drawerDrag.startY;
  if(!drawerDrag.active){
    var adx=Math.abs(dx), ady=Math.abs(dy);
    if(drawerDrag.mode==="open"){
      /* 開く側は画面のどこからでも始まるため、縦スクロールと競合させないよう厳しめに判定する:
         縦が横に近い／上回る動きは早めに通常スクロールへ渡し、発火は右向きで
         横移動が18pxを超え、かつ横が縦の1.6倍を上回るときだけにする */
      if(adx<4&&ady<4)return;
      if(ady>=10&&ady>adx*0.9){drawerDrag=null;clearDrawerPrep();return;}
      if(dx<=0){if(adx>=10){drawerDrag=null;clearDrawerPrep();}return;}
      if(adx<18||adx<ady*1.6)return;
      activateDrawerDrag(dx);
    }else{
      if(adx===0&&ady===0)return; /* まだ指が動いていないときだけ待つ。最初の実移動イベントで即決し、数イベント様子を見る待ちは入れない */
      if(ady>adx*1.15){drawerDrag=null;clearDrawerPrep();return;} /* 明確に縦方向が主のときだけ通常スクロールに任せる。横が縦を少しでも上回れば横ドラッグと判定し、斜め気味でも縦が横を大きく上回らなければ追従を始める */
      /* 閉じる側は左右どちらの横動きでも追従を開始する（右向きは全開位置でクランプされる） */
      activateDrawerDrag(dx);
    }
  }
  if(!drawerDrag||!drawerDrag.active)return;
  e.preventDefault();
  var now=Date.now(),dt=now-drawerDrag.lastT;
  if(dt>=8){var inst=(t.clientX-drawerDrag.lastX)/dt;if(isFinite(inst))drawerDrag.vx=drawerDrag.vx*0.55+inst*0.45;drawerDrag.lastX=t.clientX;drawerDrag.lastT=now;}
  setDrawerDragPos(drawerDrag.baseTx+dx);
},{passive:false,capture:true});
function endDrawerDrag(cancelled){
  if(!drawerDrag)return false;
  var wasActive=drawerDrag.active, drag=drawerDrag;
  if(!wasActive){drawerDrag=null;clearDrawerPrep();return false;}
  var T=drawerTravel(), progress=T?(1+drag.tx/T):0, open;
  if(cancelled)open=progress>=0.5;
  else if(drag.vx>0.28)open=true;
  else if(drag.vx<-0.28)open=false;
  else open=progress>=0.5;
  finishDrawerDrag(open);
  return true;
}
document.addEventListener("touchcancel",function(){if(endSettingsDrag(true))return; endDrawerDrag(true);},{passive:true,capture:true});
/* ドラッグを離した直後に発生するクリック（ドロワー内のトグル・ボタン、スクリム、メニューボタン等）を
   誤作動させない: 追従ドラッグが有効だった指離しから450ms以内のクリックは丸ごと打ち消す */
document.addEventListener("click",function(e){
  if(window.__ddEnd&&Date.now()-window.__ddEnd<450){e.preventDefault();e.stopPropagation();}
},true);
document.addEventListener("touchend",function(e){
  if(endSettingsDrag(false))return;
  if(endDrawerDrag(false))return;
  var t=e.changedTouches[0]; if(!t)return;
  var dx=t.clientX-tsX, dy=t.clientY-tsY;
  if(tsOnTab)return;
  if(anySheetOpen())return;
  if(window.__obOpen||window.__cropOpen)return;
  if(S.drawerOpen)return;
  if(S.settingsPage){
    /* 設定ページ表示中: 右スワイプ（左端からのドラッグ含む）でサイドバーを開かず、
       設定ページを閉じて元のタブ表示に戻る。縦スクロールや左スワイプでは閉じないよう、
       右向きで横成分が主のときだけ判定する。ゆっくりしたドラッグでも効くよう時間制限は設けない */
    if(dx>=56&&Math.abs(dy)<=Math.abs(dx)*0.75)switchTab(S.tab||"home");
    return;
  }
  /* 左右スワイプでのタブ遷移は全タブで無効: タブの切替はタブバーのタップのみ。
     右スワイプでサイドバー（ドロワー）を開く処理は、この関数の冒頭の
     endDrawerDrag で既に処理済みなので、ここで打ち切っても影響はない
     （ドロワーを開く候補自体もホームタブのときだけ作られる） */
  return;
},{passive:true,capture:true});

;

"use strict";
/* ================= maintenance logic ================= */
function lastMaintOf(name){
  var best=null;
  S.maint.forEach(function(r){if(r.type===name&&(!best||r.odo>best.odo))best=r;});
  return best;
}
function maintStatus(){
  /* ホームのインジケーターは整備履歴とは無関係。基準は項目ごとに独自保持する:
     通常項目は settings.indicatorBase（リセットした日付・走行距離）、車検は settings.shakenDate（満了日）。 */
  var bases=S.settings.indicatorBase||{};
  return knownMaintTypes().map(function(name){
    if(name==="車検"){
      var dv=String(S.settings.shakenDate||"");
      var ts=dv?new Date(dv+"T12:00:00").getTime():null;
      if(ts!=null&&isNaN(ts))ts=null;
      var daysLeft=ts==null?null:Math.ceil((ts-Date.now())/86400000);
      var ratio=0;
      if(daysLeft!=null)ratio=daysLeft<0?1:Math.max(0,Math.min(1,1-daysLeft/730));
      return {type:name,dateBased:true,has:ts!=null,shakenTs:ts,daysLeft:daysLeft,ratio:ratio,interval:0,elapsed:0,remain:0,lastOdo:null,lastDate:null};
    }
    var interval=intervalFor(name);
    var base=bases[name]||null;
    var has=!!base;
    var elapsed=has?Math.max(0,(S.settings.odometer||0)-(base.odo||0)):0;
    return {type:name,dateBased:false,interval:interval,lastOdo:has?base.odo:null,lastDate:has?base.ts:null,elapsed:elapsed,remain:interval-elapsed,ratio:interval?elapsed/interval:0,has:has};
  }).sort(function(a,b){return b.ratio-a.ratio;});
}
function renderHome(){
  if(S.settings.odoSet){
    $("odoVal").textContent=fmtInt(S.settings.odometer);
    $("odoState").textContent="";
  }else{
    $("odoVal").textContent="—";
    $("odoState").textContent="未入力";
  }
  $("heroCarName").textContent=S.settings.carName||"";
  var qi=$("odoQuickInput");
  if(qi)qi.placeholder=S.settings.odoSet?fmtInt(S.settings.odometer):"走行距離を入力";
  var st=maintStatus();
  var grid=$("gaugeGrid"); grid.innerHTML="";
  st.forEach(function(it){
    var b=document.createElement("button"); b.className="gaugeCell";
    var pct=Math.max(0,Math.min(1,it.ratio));
    var off=(CIRC*(1-pct)).toFixed(1);
    var colStyle=it.ratio>=1?"stroke:var(--danger)":"stroke:var(--accent)";
    var centerB, centerS, longCls="", rm, rmCls="gaugeRm";
    if(it.dateBased){
      if(!it.has){centerB="—"; centerS="車検日 未設定"; rm="タップで年月日を設定";}
      else if(it.daysLeft>0){centerB=fmtInt(it.daysLeft); centerS="日・車検まで"; rm="満了日 "+fmtDate(it.shakenTs);}
      else if(it.daysLeft===0){centerB="0"; centerS="日・車検まで"; rm="満了日 "+fmtDate(it.shakenTs)+"（本日）"; rmCls+=" over";}
      else{centerB=fmtInt(-it.daysLeft); centerS="日・超過"; rm="満了日 "+fmtDate(it.shakenTs); rmCls+=" over";}
    }else{
      centerB=fmtInt(it.elapsed);
      centerS="/ "+fmtInt(it.interval)+" km";
      longCls=(centerB.length+fmtInt(it.interval).length)>9?" long":"";
      if(!it.has)rm="前回交換 未登録";
      else if(it.remain>0)rm="あと "+fmtInt(it.remain)+" km";
      else if(it.remain===0){rm="交換時期です"; rmCls+=" over";}
      else{rm=fmtInt(-it.remain)+" km 超過"; rmCls+=" over";}
    }
    b.innerHTML='<span class="gaugeWrap"><svg width="118" height="118" viewBox="0 0 118 118">'
      +'<circle cx="59" cy="59" r="48" fill="none" stroke="rgba(160,165,180,.28)" stroke-width="9"/>'
      +'<circle cx="59" cy="59" r="48" fill="none" style="'+colStyle+'" stroke-width="9" stroke-linecap="round" stroke-dasharray="'+CIRC+'" stroke-dashoffset="'+off+'"/>'
      +'</svg><span class="gaugeC"><b class="'+longCls.trim()+'">'+centerB+'</b><span>'+centerS+'</span></span></span>'
      +'<span class="gaugeNm">'+esc(it.type)+'</span><span class="'+rmCls+'">'+rm+"</span>";
    b.addEventListener("click",function(){openIndicatorSheet(it);});
    grid.appendChild(b);
  });
  var totalKm=S.drives.reduce(function(a,d){return a+(d.distance||0);},0);
  $("statDriveKm").textContent=(totalKm/1000).toFixed(1)+" km";
  $("statDrives").textContent=S.drives.length;
  $("statMaint").textContent=S.maint.length;
  $("cntMaint").textContent=S.maint.length+"件";
  var cntP=$("cntPurchases"); if(cntP)cntP.textContent=S.purchases.length+"件";
  $("cntDrives").textContent=S.drives.length+"件";
  /* ホームに出す履歴は交換履歴だけ（取り替えたエンジンオイル等の記録。走行の記録は出さない） */
  var rb=$("recentBox"); rb.innerHTML="";
  var recents=S.maint.slice().sort(function(a,b){return b.ts-a.ts;}).slice(0,3);
  if(!recents.length)rb.innerHTML='<div class="empty">交換履歴がありません</div>';
  recents.forEach(function(r){
    var b=document.createElement("button"); b.className="rowItem";
    b.innerHTML='<div class="grow"><div class="t1">'+esc(r.type)+'</div><div class="t2">'+fmtDate(r.ts)+" ・ "+fmtInt(r.odo)+" km"+(r.brand?" ・ "+esc(r.brand):"")+"</div></div>"+(r.cost?'<span class="amt">¥'+fmtInt(r.cost)+"</span>":"");
    b.addEventListener("click",function(){openMaintSheet(r);});
    rb.appendChild(b);
  });
  renderDistChart();
}
function renderMaintList(){
  /* 購入履歴の追加は廃止し、購入一覧の表示もやめた（既存の購入データ自体は保持する）。
     履歴の一覧はサイドバーの「交換履歴」ページだけになり、ここではその最新化だけを行う */
  renderExchangeList();
}
/* ================= 交換履歴（サイドバーの専用ページ） =================
   交換記録だけを、整備としての項目（項目名・日付・実施時の走行距離・銘柄・費用・メモ）で
   一覧表示する。新規登録の導線は置かず（登録はインジケーター経由）、
   既存レコードはタップで従来どおり編集・削除できる */
function renderExchangeList(){
  var box=$("exchangeList"); if(!box)return; box.innerHTML="";
  var list=S.maint.slice().sort(function(a,b){return b.ts-a.ts;});
  if(!list.length){box.innerHTML='<div class="empty">交換履歴がありません</div>';return;}
  list.forEach(function(r){
    var b=document.createElement("button"); b.className="rowItem";
    b.innerHTML='<div class="grow"><div class="t1">'+esc(r.type)+'</div><div class="t2">'+fmtDate(r.ts)+" ・ "+fmtInt(r.odo)+" km"+(r.brand?" ・ "+esc(r.brand):"")+(r.memo?" ・ "+esc(r.memo):"")+"</div></div>"+(r.cost?'<span class="amt">¥'+fmtInt(r.cost)+"</span>":"");
    b.addEventListener("click",function(){openMaintSheet(r);});
    box.appendChild(b);
  });
}
/* ================= 走行距離グラフ（履歴タブ上部） =================
   保存済みの走行記録（S.drives）を startedAt の日付で 日／週／月／年 に集計し、棒グラフにする。
   集計から外すのは「いま記録中」の1件だけ。アプリが途中で閉じられて未完了のまま
   残った走行も、保存済みの距離はその日の分として集計に入れる */
function fmtKmVal(v){var r=Math.round(v*10)/10;return (r%1===0)?String(Math.round(r)):String(r);}
function pad2(n){return (n<10?"0":"")+n;}
function distBuckets(period){
  var drives=S.drives.filter(function(d){return (d.distance||0)>0&&!(d.status==="recording"&&S.rec.active&&d.id===S.rec.id);});
  function sumRange(a,b){var s=0;drives.forEach(function(d){if(d.startedAt>=a&&d.startedAt<b)s+=(d.distance||0);});return s/1000;}
  var out=[],today=new Date(); today.setHours(0,0,0,0);
  var t0=today.getTime(), DAY=86400000, i, a;
  /* 過去分は基準選択ではなく横スクロールで辿るため、表示本数は多めに用意する。
     最も古い記録まで届くよう記録の範囲に合わせて伸ばし、上限で頭打ちにする */
  var earliest=drives.length?Math.min.apply(null,drives.map(function(d){return d.startedAt;})):t0;
  if(period==="week"){
    var mon=t0-((today.getDay()+6)%7)*DAY; /* 週は月曜始まり */
    var eMon=earliest-((new Date(earliest).getDay()+6)%7)*DAY;
    var nW=Math.max(52,Math.min(156,Math.floor((mon-eMon)/(7*DAY))+1));
    for(i=nW-1;i>=0;i--){a=mon-i*7*DAY;var dw=new Date(a);out.push({label:(dw.getMonth()+1)+"/"+dw.getDate(),km:sumRange(a,a+7*DAY),cur:i===0});}
  }else if(period==="month"){
    var eD=new Date(earliest);
    var nM=Math.max(36,Math.min(72,(today.getFullYear()-eD.getFullYear())*12+(today.getMonth()-eD.getMonth())+1));
    var by=today.getFullYear(), bm=today.getMonth();
    for(i=nM-1;i>=0;i--){var m0=new Date(by,bm-i,1),m1=new Date(by,bm-i+1,1);out.push({label:(m0.getMonth()+1)+"月",km:sumRange(m0.getTime(),m1.getTime()),cur:i===0});}
  }else if(period==="year"){
    var y0=today.getFullYear(), earliestY=y0;
    drives.forEach(function(d){var y=new Date(d.startedAt).getFullYear(); if(y<earliestY)earliestY=y;});
    var from=Math.min(y0-4,earliestY);
    for(var y=from;y<=y0;y++){out.push({label:String(y),km:sumRange(new Date(y,0,1).getTime(),new Date(y+1,0,1).getTime()),cur:y===y0});}
  }else{ /* day: 今日までの日別。月初だけ月/日で示し、スクロール中も月が分かるようにする */
    var eDay=new Date(earliest); eDay.setHours(0,0,0,0);
    var nD=Math.max(90,Math.min(730,Math.floor((t0-eDay.getTime())/DAY)+1));
    for(i=nD-1;i>=0;i--){a=t0-i*DAY;var dd=new Date(a);out.push({label:dd.getDate()===1?(dd.getMonth()+1)+"/1":String(dd.getDate()),km:sumRange(a,a+DAY),cur:i===0});}
  }
  return out;
}
function renderDistChart(){
  var box=$("distChart"); if(!box)return;
  var seg=$("distSeg");
  if(seg){var bs=seg.querySelectorAll("button");for(var bi=0;bi<bs.length;bi++)bs[bi].classList.toggle("sel",bs[bi].getAttribute("data-p")===S.distPeriod);}
  var data=distBuckets(S.distPeriod);
  var max=0,total=0;
  data.forEach(function(d){if(d.km>max)max=d.km;total+=d.km;});
  /* 1本あたりの幅は種別ごとに固定し、全体の幅は本数ぶんだけ広げる（横スクロールで見る）。
     高さは種別によらず 148 で固定するので、カードの大きさは切り替えても変わらない */
  var H=148,padT=16,padB=18,ch=H-padT-padB,n=data.length;
  var slot={day:36,week:44,month:44,year:56}[S.distPeriod]||40;
  var W=Math.max(1,slot*n), bw=Math.max(10,Math.min(26,slot*0.56));
  var svg='<svg viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="走行距離グラフ">';
  data.forEach(function(d,i){
    var h=max>0?(d.km/max)*ch:0;
    if(d.km>0&&h<2)h=2;
    var x=(i+0.5)*slot-bw/2, y=padT+ch-h;
    svg+='<rect class="chBar'+(d.cur?"":" past")+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="3"/>';
    if(d.km>0)svg+='<text class="chVal" x="'+((i+0.5)*slot).toFixed(1)+'" y="'+(y-4).toFixed(1)+'">'+fmtKmVal(d.km)+"</text>";
    svg+='<text class="chLab" x="'+((i+0.5)*slot).toFixed(1)+'" y="'+(H-4)+'">'+esc(d.label)+"</text>";
  });
  svg+='<line class="chBase" x1="0" y1="'+(padT+ch)+'" x2="'+W+'" y2="'+(padT+ch)+'"/></svg>';
  box.innerHTML='<div class="distScroll" aria-label="走行距離グラフ（横スクロールで過去を表示）">'+svg+"</div>";
  /* 初期表示は最新の端（右端）に合わせる */
  var sc=box.querySelector(".distScroll");
  if(sc)sc.scrollLeft=sc.scrollWidth;
  var tot=$("distTotal");
  if(tot){
    if(total<=0)tot.textContent="この期間の走行記録はありません";
    else{
      var per={day:"過去"+n+"日",week:"過去"+n+"週",month:"過去"+n+"か月",year:"表示期間"}[S.distPeriod]||"表示期間";
      tot.textContent=per+"の合計 "+fmtKmVal(total)+" km";
    }
  }
}
/* 購入履歴の追加は廃止: 登録導線（＋ボタン）・入力シート・購入一覧は撤去した。
   既存の購入データ（purchases ストア）は削除せず、そのまま保持する */
function fillMaintTypes(sel){
  var s=$("mType"); s.innerHTML="";
  MAINT_TYPES.forEach(function(t){var o=document.createElement("option");o.value=t.name;o.textContent=t.name;s.appendChild(o);});
  if(sel==="タイヤローテーション")sel="タイヤ";
  if(sel){
    var found=false;
    for(var i=0;i<s.options.length;i++)if(s.options[i].value===sel)found=true;
    if(!found){var o2=document.createElement("option");o2.value=sel;o2.textContent=sel;s.appendChild(o2);}
    s.value=sel;
  }
  $("mInterval").value=currentInterval(s.value);
}
function updateMaintBaseNote(){
  var note=$("mBaseNote"); if(!note)return;
  var t=$("mType").value;
  var ivField=$("mInterval").closest(".field");
  if(ivField)ivField.style.display=(S.maintFromIndicator||t==="車検")?"none":"";
  /* インジケーターの「交換した」から開いた登録シートには説明文を出さない */
  if(S.maintFromIndicator){note.classList.remove("on");note.textContent="";return;}
  var has=S.maint.some(function(r){var tp=r.type==="タイヤローテーション"?"タイヤ":r.type;return tp===t;});
  if(!S.editingMaint&&!has){
    note.textContent="「"+t+"」の整備履歴はまだありません。これは履歴への記録で、ホームのインジケーターには影響しません。";
    note.classList.add("on");
  }else{
    note.classList.remove("on");
  }
}
function openMaintSheet(rec,presetType,opts){
  S.editingMaint=rec?rec.id:null;
  S.maintFromIndicator=!!(opts&&opts.fromIndicator);
  $("maintSheetTitle").textContent=S.maintFromIndicator?"交換を記録":(rec?"整備を編集":"整備を記録");
  $("btnMaintSave").textContent=S.maintFromIndicator?"登録":"保存";
  fillMaintTypes(rec?rec.type:(presetType||"エンジンオイル"));
  /* インジケーターから開いたときは項目をタップしたインジケーターに固定する */
  $("mType").disabled=S.maintFromIndicator;
  if(rec){
    $("mInterval").value=rec.interval||5000;
    $("mDate").value=new Date(rec.ts).toISOString().slice(0,10);
    $("mOdo").value=rec.odo; $("mBrand").value=rec.brand||""; $("mCost").value=rec.cost||""; $("mMemo").value=rec.memo||"";
  }else{
    $("mDate").value=new Date().toISOString().slice(0,10);
    $("mOdo").value=S.settings.odometer||0; $("mBrand").value=""; $("mCost").value=""; $("mMemo").value="";
  }
  $("maintDeleteRow").style.display=rec?"flex":"none";
  updateMaintBaseNote();
  S.maintSnap=maintFormStr();
  openSheet("sheetMaint");
}
function saveMaint(){
  var type=$("mType").value, interval=parseInt($("mInterval").value,10)||5000;
  var odo=parseInt($("mOdo").value,10);
  if(isNaN(odo)){toast("走行距離を入力してください");return;}
  var dv=$("mDate").value, ts=dv?new Date(dv+"T12:00:00").getTime():Date.now();
  var rec={id:S.editingMaint||uid(),type:type,interval:interval,odo:odo,ts:ts,
    cost:parseInt($("mCost").value,10)||0,memo:$("mMemo").value.trim(),brand:$("mBrand").value.trim()};
  var fromInd=S.maintFromIndicator;
  var ix=S.maint.findIndex(function(r){return r.id===rec.id;});
  if(ix>=0)S.maint[ix]=rec; else S.maint.push(rec);
  putRec("maint",rec);
  /* インジケーターの「交換した」から開いた登録のときだけ、登録した日付・走行距離を
     その項目の基準にしてゲージを更新する（過去の日付で登録してもその内容で反映される）。
     履歴側の通常の追加・編集ではインジケーターには触れない */
  if(fromInd){
    if(!S.settings.indicatorBase)S.settings.indicatorBase={};
    S.settings.indicatorBase[type]={odo:odo,ts:ts};
    saveSettings();
  }
  S.maintFromIndicator=false;
  $("mType").disabled=false;
  closeSheet(); renderHome(); renderMaintList(); toast(fromInd?"登録しました":"保存しました");
}

/* ================= インジケーター（ホーム専用・基準は履歴と独立） =================
   タップでシートを開く（状態表示と「交換した」ボタンのみで、入力欄は置かない）。
   通常項目は「交換した」で登録シートが開き、そこで入力して「登録」すると
   交換履歴へ1件追加され、登録した日付・走行距離が基準になってゲージが更新される。
   車検は年月日（満了日）を設定し、残り日数を表示する（履歴には追加しない）。
   履歴側の通常の追加・編集・削除ではインジケーターは変わらない。 */
function openIndicatorSheet(it){
  S.indicatorTarget=it.type;
  $("indTitle").textContent=it.type;
  function row(k,v){return '<div class="kvRow"><span>'+esc(k)+"</span><b>"+esc(v)+"</b></div>";}
  var html="";
  if(it.dateBased){
    html=row("車検満了日",it.has?fmtDate(it.shakenTs):"未設定");
    if(it.has)html+=row("残り",it.daysLeft>=0?fmtInt(it.daysLeft)+" 日":fmtInt(-it.daysLeft)+" 日 超過");
    $("indShakenDate").value=S.settings.shakenDate||"";
  }else{
    html=row("走行距離",S.settings.odoSet?fmtInt(S.settings.odometer)+" km":"未入力")
      +row("前回交換",it.has?fmtDate(it.lastDate)+" ・ "+fmtInt(it.lastOdo)+" km":"未登録")
      +row("交換間隔",fmtInt(it.interval)+" km");
    if(it.has)html+=row("前回から",fmtInt(it.elapsed)+" km");
  }
  $("indInfo").innerHTML=html;
  $("indResetRow").style.display=it.dateBased?"none":"flex";
  $("indShakenField").style.display=it.dateBased?"block":"none";
  $("indShakenRow").style.display=it.dateBased?"flex":"none";
  openSheet("sheetIndicator");
}

/* ================= drives list / detail ================= */
function renderDriveList(){
  /* 走行履歴のリストは追跡画面から撤去済み（履歴は地図上の軌跡の線でのみ残す）。
     要素が無い画面では何もしない */
  var box=$("driveList"); if(!box)return;
  box.innerHTML="";
  var list=S.drives.slice().sort(function(a,b){return b.startedAt-a.startedAt;});
  if(!list.length){box.innerHTML='<div class="empty">走行記録がありません</div>';return;}
  list.forEach(function(d){
    var b=document.createElement("button"); b.className="rowItem";
    b.innerHTML=(d.photo?'<img class="thumb" src="'+d.photo+'" alt="走行写真">':"")+
      '<div class="grow"><div class="t1">'+fmtKm(d.distance||0)+'</div><div class="t2">'+fmtDateTime(d.startedAt)+(d.memo?" ・ "+esc(d.memo):"")+"</div></div>"+
      '<span class="amt">'+fmtDur((d.endedAt||d.startedAt)-d.startedAt)+"</span>";
    b.addEventListener("click",function(){openDriveSheet(d);});
    box.appendChild(b);
  });
}
function openDriveSheet(d){
  S.editingDrive=d.id; S.drivePhotoDraft=undefined;
  $("dDate").textContent=fmtDateTime(d.startedAt);
  $("dDist").textContent=fmtKm(d.distance||0);
  $("dDur").textContent=fmtDur((d.endedAt||d.startedAt)-d.startedAt);
  $("dSecs").textContent=(d.sections?d.sections.length:0)+" 区間";
  $("dMemo").value=d.memo||"";
  $("dPhotoBox").innerHTML=d.photo?'<img src="'+d.photo+'" alt="走行写真">':"";
  openSheet("sheetDrive");
}
function currentDriveRec(){return S.drives.filter(function(d){return d.id===S.editingDrive;})[0];}

/* ================= GPS recording ================= */
function haversine(a,b){
  var R=6371000, dLa=(b.lat-a.lat)*Math.PI/180, dLo=(b.lng-a.lng)*Math.PI/180;
  var la1=a.lat*Math.PI/180, la2=b.lat*Math.PI/180;
  var h=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(la1)*Math.cos(la2)*Math.sin(dLo/2)*Math.sin(dLo/2);
  return 2*R*Math.asin(Math.sqrt(h));
}
function recElapsed(){return S.rec.elapsedBase+(S.rec.active?Date.now()-S.rec.startedAt:0);}
function updateRecUI(){
  $("recTime").textContent=S.rec.active?fmtDurMin(recElapsed()):fmtDur(recElapsed());
  $("recDist").textContent=fmtKm(S.rec.distance);
  $("recPts").textContent=S.rec.points;
  $("recDot").classList.toggle("on",S.rec.active);
  $("recState").textContent="記録中";
  /* 待機中は状態行も数値行も一切出さない（00:00:00 等のプレースホルダ含む）。記録開始で表示する */
  $("recTop").style.display=S.rec.active?"flex":"none";
  $("recNums").style.display=S.rec.active?"flex":"none";
  $("recBtnsIdle").style.display=S.rec.active?"none":"flex";
  $("recBtnsRun").style.display=S.rec.active?"flex":"none";
  /* 待機中は記録開始ボタンだけになるので、囲むカードを外してボタンだけの表示にする */
  var rp=$("recPanel"); if(rp)rp.classList.toggle("bare",!S.rec.active);
}
function persistRec(finished){
  var rec={id:S.rec.id,startedAt:S.rec.startedAt0,endedAt:finished?Date.now():null,
    distance:S.rec.distance,sections:S.rec.sections,status:finished?"done":"recording",memo:"",photo:null};
  var ix=S.drives.findIndex(function(d){return d.id===rec.id;});
  if(ix>=0){rec.memo=S.drives[ix].memo||"";rec.photo=S.drives[ix].photo||null;S.drives[ix]=rec;}
  else S.drives.push(rec);
  return putRec("drives",rec);
}
function onPos(pos){
  var R=S.rec; if(!R.active)return;
  var p={lat:pos.coords.latitude,lng:pos.coords.longitude,t:pos.timestamp||Date.now(),acc:pos.coords.accuracy==null?999:pos.coords.accuracy};
  if(p.acc>100)return;
  R.lastPosAt=p.t;
  var secs=R.sections, cur=secs[secs.length-1];
  if(!cur||R.forceNew||(cur.length&&p.t-cur[cur.length-1].t>20000)){
    /* 区間が切れたとき（画面ロックやバックグラウンドで測位が止まった間）は、
       前の区間の最終地点から新しい地点までの直線距離を加算する。
       これをしないと、止まっていた間に走った距離がまるごと記録から抜け落ちる。
       15分以内の途切れで、平均速度が走行としてあり得る範囲のときだけ加算する */
    if(cur&&cur.length){
      var prev=cur[cur.length-1], gd=haversine(prev,p), gdt=(p.t-prev.t)/1000;
      if(gdt>0&&gdt<=900&&gd/gdt<=55)R.distance+=gd;
    }
    cur=[]; secs.push(cur); R.forceNew=false;
  }else if(cur.length){
    var last=cur[cur.length-1], d=haversine(last,p), dt=(p.t-last.t)/1000;
    if(dt<=0)return;
    var speed=d/dt;
    if(speed>55)return;
    if(d<Math.max(4,p.acc*0.6)&&speed<1.2)return;
    R.distance+=d;
  }
  cur.push(p); R.points++;
  updateRecUI(); drawLive();
  if(p.t-R.lastSave>3000){R.lastSave=p.t;persistRec(false);}
}
function onPosErr(){ /* 記録は継続し、次の測位を待つ */ }
function requestWake(){
  if("wakeLock" in navigator){
    navigator.wakeLock.request("screen").then(function(wl){
      S.rec.wakeLock=wl; $("wakeChip").classList.add("on");
      wl.addEventListener("release",function(){$("wakeChip").classList.remove("on");});
    }).catch(function(){$("wakeChip").classList.remove("on");});
  }
}
function releaseWake(){if(S.rec.wakeLock){try{S.rec.wakeLock.release();}catch(e){}S.rec.wakeLock=null;}$("wakeChip").classList.remove("on");}
function startRec(){
  if(!("geolocation" in navigator)){toast("位置情報が利用できません");return;}
  var R=S.rec;
  R.active=true; R.id=uid(); R.startedAt0=Date.now(); R.startedAt=Date.now(); R.elapsedBase=0;
  R.sections=[]; R.distance=0; R.points=0; R.forceNew=true; R.lastSave=0;
  persistRec(false);
  R.watchId=navigator.geolocation.watchPosition(onPos,onPosErr,{enableHighAccuracy:true,maximumAge:1000,timeout:20000});
  R.timer=setInterval(updateRecUI,500);
  requestWake(); updateRecUI(); drawLive(); toast("記録を開始しました");
}
function stopRec(save){
  var R=S.rec; if(!R.active)return;
  if(R.watchId!=null)navigator.geolocation.clearWatch(R.watchId);
  clearInterval(R.timer); releaseWake();
  var dist=R.distance, id=R.id;
  R.active=false; R.watchId=null;
  if(save){
    persistRec(true).then(function(){
      /* GPS加算は常時オン固定（トグルは廃止）。保存済みの設定値に関わらず常に加算する */
      S.settings.gpsAdd=true;
      S.settings.odometer=Math.round((S.settings.odometer||0)+dist/1000);
      if(dist>0)S.settings.odoSet=true;
      saveSettings();
      var so=$("setOdo"); if(so)so.value=S.settings.odometer;
      renderHome(); renderDriveList(); drawFallbackMap(); drawLeafAll(); toast("保存しました");
    });
  }else{
    delRec("drives",id);
    S.drives=S.drives.filter(function(d){return d.id!==id;});
    renderHome(); renderDriveList(); drawFallbackMap(); drawLeafAll(); toast("破棄しました");
  }
  R.sections=[]; R.distance=0; R.points=0; R.elapsedBase=0;
  updateRecUI(); drawLive();
}
document.addEventListener("visibilitychange",function(){
  if(document.hidden){ if(S.rec.active)S.rec.forceNew=true; }
  else if(S.rec.active&&!S.rec.wakeLock)requestWake();
});

/* ================= fallback map (canvas) ================= */
function proj(lat,lng,w,h){
  return {x:(lng-JP.lngMin)/(JP.lngMax-JP.lngMin)*w, y:(1-(lat-JP.latMin)/(JP.latMax-JP.latMin))*h};
}
function allSections(){
  ensureSnaps();
  var out=[];
  S.drives.forEach(function(d){displaySections(d).forEach(function(s){out.push(s);});});
  if(S.rec.active)S.rec.sections.forEach(function(s){if(s.length>1)out.push(s);});
  return out;
}
function resizeFallback(){
  var c=$("fallbackMap"); if(!c)return;
  var r=c.parentElement.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
  c.width=Math.max(1,r.width*dpr); c.height=Math.max(1,r.height*dpr);
}
function drawFallbackMap(){
  var c=$("fallbackMap"); if(!c)return;
  if(leafMap){drawLeafLive();return;}
  resizeFallback();
  var ctx=c.getContext("2d"), w=c.width, h=c.height;
  var dark=S.settings.mapTheme==="dark";
  ctx.fillStyle=dark?"#000000":"#e8ebee"; ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=dark?"rgba(255,255,255,.06)":"rgba(20,30,40,.06)"; ctx.lineWidth=1;
  for(var gx=0;gx<w;gx+=w/8){ctx.beginPath();ctx.moveTo(gx,0);ctx.lineTo(gx,h);ctx.stroke();}
  for(var gy=0;gy<h;gy+=h/8){ctx.beginPath();ctx.moveTo(0,gy);ctx.lineTo(w,gy);ctx.stroke();}
  /* フォールバック地図は日本全国表示＝最も縮小した状態に相当する。以前は
     縮小側の下限より太めに描いていたが、縮小しすぎたときに太く見えすぎるため、
     Leaflet 側の上限引き下げに合わせて芯線・縁取りとも少し細くした。芯線は
     テーマ連動（ダーク=白／ライト=黒系）で、縁取りは逆色の細い下地に留めて
     目立たせすぎない。出発点・終端・曲がり角のマークは付けず、線だけを描く */
  var dpr=window.devicePixelRatio||1;
  var coreCol=dark?"#ffffff":"#14151c";
  var casingCol=dark?"#000000":"#ffffff";
  ctx.lineJoin="round"; ctx.lineCap="round";
  var secsFb=allSections();
  ctx.strokeStyle=casingCol; ctx.lineWidth=dpr*5.7; ctx.globalAlpha=.38;
  secsFb.forEach(function(s){
    ctx.beginPath();
    s.forEach(function(p,i){var q=proj(p.lat,p.lng,w,h); if(i===0)ctx.moveTo(q.x,q.y); else ctx.lineTo(q.x,q.y);});
    ctx.stroke();
  });
  ctx.strokeStyle=coreCol; ctx.lineWidth=dpr*4.3; ctx.globalAlpha=1;
  secsFb.forEach(function(s){
    ctx.beginPath();
    s.forEach(function(p,i){var q=proj(p.lat,p.lng,w,h); if(i===0)ctx.moveTo(q.x,q.y); else ctx.lineTo(q.x,q.y);});
    ctx.stroke();
  });
  ctx.globalAlpha=1;
}
function drawLive(){ if(leafMap){drawLeafLive();} else {drawFallbackMap();} }

/* ================= 地図（カーナビ移植: Leaflet＋テーマ別タイル） =================
   ダーク: Esri Dark Gray（≤17, .tilefx-esri で紺色化）＋地理院淡色（≥17, .tilefx-darkhi）
   ライト: 同じスタックに反転フィルタ（.tilefx-esri-light / .tilefx-lighthi）
   Esri が落ちたら地理院淡色＋.tilefx-invert へフォールバック（カーナビと同じ） */
var leafMap=null, leafBase=null, leafPolys=[], leafLive=null, leafFitted=false;
function leafDark(){return S.settings.mapTheme==="dark";}
/* ---------- 軌跡線の太さ（ズーム連動） ----------
   固定ピクセル幅にはしない。拡大するほど画面上では細く、縮小するほど太くなるよう
   ズームから太さを決め、拡大時に線が街を埋めないようにする。
   ただし縮小側で細くなりすぎて消えないよう下限を、拡大側で太くなりすぎないよう
   上限を設けてクランプする（例: 履歴 z5≒7.3px / z10≒6.4px / z15≒4.0px / z18≒3.2px）。
   上限は以前より少し下げてある: 途中（z10前後）の太さはそのままで、日本全国まで
   縮小したときにだけ効く上限が細くなり、縮小しすぎたときに線が太く見えすぎない。
   ライブ線は履歴より少しだけ太くする。芯線の色はテーマ連動（ダーク=白／
   ライト=黒系）。縁取りは芯線と同化しないよう逆色（ダーク=黒／ライト=白）の
   細い下地に留め、薄くして目立たせすぎない。出発点・終端・曲がり角のマークは
   付けず、線だけを描く */
function trackCoreWeight(z,live){
  var w=11.2-0.48*z+(live?0.7:0);
  var min=live?3.6:3.2, max=live?8.0:7.3;
  return Math.max(min,Math.min(max,w));
}
function trackCasingWeight(z,live){return trackCoreWeight(z,live)+1.4;}
function trackCoreColor(){return leafDark()?"#ffffff":"#14151c";}
function trackCasingColor(){return leafDark()?"#000000":"#ffffff";}
function makeTrackLine(path,live){
  var z=leafMap?leafMap.getZoom():13;
  var casing=L.polyline(path,{color:trackCasingColor(),weight:trackCasingWeight(z,live),opacity:.38,lineJoin:"round",lineCap:"round"}).addTo(leafMap);
  var core=L.polyline(path,{color:trackCoreColor(),weight:trackCoreWeight(z,live),opacity:1,lineJoin:"round",lineCap:"round"}).addTo(leafMap);
  return {casing:casing,core:core,live:!!live};
}
function removeTrackEntry(e){
  if(!e)return;
  [e.casing,e.core].forEach(function(p){if(p)try{leafMap.removeLayer(p);}catch(err){}});
}
function refreshTrackWeights(){
  if(!leafMap)return;
  var z=leafMap.getZoom();
  leafPolys.concat(leafLive||[]).forEach(function(e){
    if(!e)return;
    try{
      e.casing.setStyle({weight:trackCasingWeight(z,e.live),color:trackCasingColor(),opacity:.38});
      e.core.setStyle({weight:trackCoreWeight(z,e.live),color:trackCoreColor()});
    }catch(err){}
  });
}
function attachLeafBase(){
  if(!leafMap||!window.L)return;
  try{leafMap.attributionControl.setPrefix(false);}catch(e){}
  var retina=!!(window.L&&L.Browser&&L.Browser.retina);
  var nativeCap=function(n){return retina?n-1:n;};
  if(leafBase){try{leafMap.removeLayer(leafBase);}catch(e){} leafBase=null;}
  var group, primaryTiles, fbClass;
  if(leafDark()){
    var o1={maxZoom:(retina?18:17),maxNativeZoom:(retina?15:16),detectRetina:true,className:"tilefx-esri",attribution:"Esri, HERE, Garmin, © OpenStreetMap contributors"};
    var b1=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",o1);
    var r1=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",o1);
    var h1=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png",{minZoom:17,maxZoom:19,maxNativeZoom:nativeCap(18),detectRetina:true,className:"tilefx-darkhi",attribution:"地理院タイル（国土地理院）"});
    var he=0;
    h1.on("tileerror",function(){he++; if(he<6)return; b1.options.maxZoom=19; r1.options.maxZoom=19; try{b1.redraw();r1.redraw();}catch(e){}});
    group=L.layerGroup([b1,r1,h1]); primaryTiles=b1; fbClass="tilefx-invert";
  }else{
    var o2={maxZoom:(retina?18:17),maxNativeZoom:(retina?15:16),detectRetina:true,className:"tilefx-esri-light",attribution:"Esri, HERE, Garmin, © OpenStreetMap contributors"};
    var b2=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",o2);
    var r2=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",o2);
    var h2=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png",{minZoom:17,maxZoom:19,maxNativeZoom:nativeCap(18),detectRetina:true,className:"tilefx-lighthi",attribution:"地理院タイル（国土地理院）"});
    var he2=0;
    h2.on("tileerror",function(){he2++; if(he2<6)return; b2.options.maxZoom=19; r2.options.maxZoom=19; try{b2.redraw();r2.redraw();}catch(e){}});
    group=L.layerGroup([b2,r2,h2]); primaryTiles=b2; fbClass="tilefx-lighthi";
  }
  leafBase=group.addTo(leafMap);
  var errs=0, curGroup=group;
  primaryTiles.on("tileerror",function(){
    errs++; if(errs<6)return;
    if(leafBase!==curGroup)return;
    try{leafMap.removeLayer(curGroup);}catch(e){}
    var fb=L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png",{maxZoom:18,maxNativeZoom:nativeCap(18),detectRetina:true,className:fbClass,attribution:"地理院タイル（国土地理院）"});
    leafBase=fb.addTo(leafMap);
  });
}
function refreshLeafBase(){ if(leafMap)attachLeafBase(); }
function initLeafMap(){
  if(!window.L)return false;
  if(leafMap){ setTimeout(function(){try{leafMap.invalidateSize();}catch(e){} drawLeafAll();},40); return true; }
  var el=$("leafMap"); if(!el)return false;
  el.style.display="block"; $("fallbackMap").style.display="none";
  leafMap=L.map("leafMap",{zoomControl:false,doubleClickZoom:false}).setView([36.8,138.2],5);
  leafMap.options.maxZoom=18; leafMap.options.minZoom=4;
  /* ズームが変わるたびに軌跡線の太さをその拡大率に合わせて付け替える */
  leafMap.on("zoomend",refreshTrackWeights);
  attachLeafBase();
  drawLeafAll();
  return true;
}
function drawLeafAll(){
  if(!leafMap)return;
  ensureSnaps();
  leafPolys.forEach(removeTrackEntry); leafPolys=[];
  var pts=[];
  S.drives.forEach(function(d){
    displaySections(d).forEach(function(s){
      if(s.length<2)return;
      var path=s.map(function(p){return [p.lat,p.lng];});
      path.forEach(function(pt){pts.push(pt);});
      leafPolys.push(makeTrackLine(path,false));
    });
  });
  if(pts.length&&!leafFitted){ try{leafMap.fitBounds(pts,{padding:[18,18]}); leafFitted=true; }catch(e){} }
  drawLeafLive();
}
function drawLeafLive(){
  if(!leafMap)return;
  if(leafLive){leafLive.forEach(removeTrackEntry); leafLive=null;}
  if(!S.rec.active)return;
  leafLive=[];
  S.rec.sections.forEach(function(s){
    if(s.length<2)return;
    leafLive.push(makeTrackLine(s.map(function(p){return [p.lat,p.lng];}),true));
  });
  var secs=S.rec.sections,last=secs[secs.length-1];
  if(last&&last.length){var lp=last[last.length-1]; try{leafMap.panTo([lp.lat,lp.lng]);}catch(e){}}
}
/* ================= 軌跡の吸着（自前Valhalla trace_route） =================
   記録データは生GPSのまま保持し、表示用にだけ吸着済み形状を取得する。
   吸着サーバーURLが未設定・通信失敗・エラー時は生軌跡表示にフォールバックする。 */
var snapCache={}, snapState={};
function snapEndpoint(){
  var u=String(S.settings.snapUrl||"").trim().replace(/\/+$/,"");
  if(!u)return "";
  return /\/trace_route$/.test(u)?u:u+"/trace_route";
}
function decodePolyline6(str){
  var index=0, lat=0, lng=0, coords=[], shift, result, byte, dLat, dLng, factor=1000000;
  while(index<str.length){
    shift=0; result=0;
    do{ byte=str.charCodeAt(index++)-63; result|=(byte&0x1f)<<shift; shift+=5; }while(byte>=0x20);
    dLat=(result&1)?~(result>>1):(result>>1);
    shift=0; result=0;
    do{ byte=str.charCodeAt(index++)-63; result|=(byte&0x1f)<<shift; shift+=5; }while(byte>=0x20);
    dLng=(result&1)?~(result>>1):(result>>1);
    lat+=dLat; lng+=dLng;
    coords.push({lat:lat/factor,lng:lng/factor});
  }
  return coords;
}
function driveShapeKey(d){var n=0;(d.sections||[]).forEach(function(s){n+=s.length;});return d.id+":"+n;}
function displaySections(d){
  var c=snapCache[driveShapeKey(d)];
  if(c)return c;
  return (d.sections||[]).filter(function(s){return s.length>1;});
}
function anySnapped(){for(var k in snapCache)return true;return false;}
function snapSection(ep,sec){
  var pts=sec;
  if(pts.length>400){
    var step=Math.ceil(pts.length/400), smp=[], i;
    for(i=0;i<pts.length;i+=step)smp.push(pts[i]);
    if(smp[smp.length-1]!==pts[pts.length-1])smp.push(pts[pts.length-1]);
    pts=smp;
  }
  var t0=pts[0].t||0;
  var shape=pts.map(function(p){
    var o={lat:p.lat,lon:p.lng};
    if(p.t)o.time=Math.max(0,Math.round((p.t-t0)/1000));
    return o;
  });
  return fetch(ep,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({shape:shape,costing:"auto",shape_match:"map_snap"})})
    .then(function(r){if(!r.ok)throw new Error("http "+r.status);return r.json();})
    .then(function(j){
      var legs=(j.trip&&j.trip.legs)||[], out=[];
      legs.forEach(function(l){if(l.shape)decodePolyline6(l.shape).forEach(function(c){out.push(c);});});
      return out.length>1?out:null;
    })
    .catch(function(){return null;});
}
function ensureSnaps(){
  var ep=snapEndpoint(); if(!ep||typeof fetch!=="function")return;
  S.drives.forEach(function(d){
    var key=driveShapeKey(d);
    if(snapCache[key]||snapState[key])return;
    var secs=(d.sections||[]).filter(function(s){return s.length>1;});
    if(!secs.length)return;
    snapState[key]="pending";
    Promise.all(secs.map(function(s){return snapSection(ep,s);})).then(function(res){
      if(res.length&&res.every(function(r){return r&&r.length>1;})){snapCache[key]=res;snapState[key]="ok";}
      else snapState[key]="fail";
      drawFallbackMap(); drawLeafAll();
    });
  });
}

/* ================= オートボリューム（速度連動音量） =================
   GPS速度に応じて目標音量を決める。音量は固定の速度ポイントごとに持ち、
   低速域は10 km/h刻みで細かく刻む（0,10,20,…,60,80,100,120 km/h）。
   ポイント間は単調3次補間（Fritsch–Carlson）で滑らかにつなぐので、グラフは
   階段にならず、目標音量も速度に合わせて連続的に変化する。
   カーブは全速度域で単調非減少（速度が上がって音量が下がることはない）。
   ポイントの値を変えると、前後のポイントも指数関数的に連動する: 変化量に
   減衰率 AV_SPREAD_RATIO（1ポイント離れるごとに 1/2）を距離の累乗で掛けた分だけ
   前後も動き（隣は変化量の 1/2、その隣は 1/4、…）、離れるほど影響が小さくなる
   （avSpreadExp）。その上で単調非減少が崩れる場合は押し上げ／引き下げで保つ
   （avEnforceMono）。
   この連動は設定 avLink（既定オン）のスイッチでオン・オフできる。オフのときは
   変えたポイントだけを 0〜100 の全範囲で設定でき、前後の値へ指数連動はしない。
   単調非減少は従来の単調化（avEnforceMono、必要なら前後を押し広げる）で保ち、
   隣接ポイントの値で対象ポイントをクランプすることはしない。
   ポイントごとの音量（%）は settings.avVols に AV_KNOTS と同じ並びで保存する。
   上部の「ボリューム」スライダーを手で動かすと、現在の速度に最も近い速度ポイントの
   音量設定自体がその値に書き換わり、前後も指数連動してカーブ全体へ即座に反映される。
   GPSの監視はオートボリュームタブを表示している間だけ行い、離れたら止める */
var avWatchId=null, avLastPos=null, avSpeedKmh=null, avGpsMsg="GPS待機中", avVolAdjusting=false;
var AV_KNOTS=[0,10,20,30,40,50,60,80,100,120];
var AV_DEFAULT_VOLS=[15,22,30,37,45,52,60,72,84,92];
/* プリセットの既定値: 初期状態で登録済みなのはこの2つだけ。
   名前は「プリセット1」「プリセット2」で、設定内容（カーブ）は2つとも
   カーブ自体の既定値（AV_DEFAULT_VOLS）そのもので同一にする。
   残りの枠（最大5枠まで）は空きで、ユーザーが編集モードから追加する。
   既存ユーザーの空き枠へも、初回だけこの2つを埋める（init のシード処理） */
var AV_PRESET_MAX=5;
var AV_DEFAULT_PRESETS=[
  {name:"プリセット1",vols:[15,22,30,37,45,52,60,72,84,92]},
  {name:"プリセット2",vols:[15,22,30,37,45,52,60,72,84,92]}
];
/* 初期状態のプリセット配列（最大枠まで null で埋めた5枠分を返す） */
function avDefaultPresets(){
  var out=[];
  for(var i=0;i<AV_PRESET_MAX;i++){
    var p=AV_DEFAULT_PRESETS[i];
    out.push(p?{name:p.name,vols:p.vols.slice()}:null);
  }
  return out;
}
/* 単調非減少の強制。changedIdx のポイントはユーザーが決めた値をそのまま残し、
   それより高速側は「前のポイント以下にならない」よう押し上げ、低速側は
   「次のポイント以上にならない」よう引き下げて連動させる。
   changedIdx が無効なときは低速側の値を基準に全体を押し上げて揃える */
function avEnforceMono(vols,changedIdx){
  var n=vols.length, i;
  if(typeof changedIdx==="number"&&changedIdx>=0&&changedIdx<n){
    for(i=changedIdx+1;i<n;i++)if(vols[i]<vols[i-1])vols[i]=vols[i-1];
    for(i=changedIdx-1;i>=0;i--)if(vols[i]>vols[i+1])vols[i]=vols[i+1];
  }else{
    for(i=1;i<n;i++)if(vols[i]<vols[i-1])vols[i]=vols[i-1];
  }
  return vols;
}
/* 指数連動: changedIdx のポイントを newVal に変えたとき、その変化量を
   前後のポイントへ指数関数的に伝える。伝わり方は「1ポイント離れるごとに
   AV_SPREAD_RATIO 倍」で、隣は変化量の 1/2、その隣は 1/4、さらに離れると
   1/8, 1/16, … と急速に小さくなる。伝えた後は avEnforceMono で単調非減少を保つ。
   ドラッグ中は開始時点のカーブを基準（avSpreadAnchor）に変化量の累計から
   毎回計算し直す: 1ずつの小さな刻みでも、丸めで遠いポイントへの伝わりが
   消えてしまわないようにするため。操作が終わったら avSpreadEnd で基準を捨てる */
var AV_SPREAD_RATIO=0.5;
var avSpreadAnchor=null;
function avSpreadExp(vols,changedIdx,newVal){
  var n=vols.length;
  if(typeof changedIdx!=="number"||changedIdx<0||changedIdx>=n){
    return avEnforceMono(vols.slice(),changedIdx);
  }
  var target=Math.max(0,Math.min(100,Math.round(newVal)));
  if(S.settings.avLink===false){
    /* 連動オフ: 変えたポイントだけを 0〜100 の全範囲で設定し、前後の値へは
       指数連動させない。単調非減少は従来の単調化（avEnforceMono）で保ち、
       必要なら前後を押し広げる。隣接ポイントの値へのハードクランプはしない:
       クランプすると可動域が前後の値の範囲内に狭まって調節できなくなる */
    var solo=vols.slice();
    solo[changedIdx]=target;
    avSpreadAnchor=null;
    return avEnforceMono(solo,changedIdx);
  }
  if(!avSpreadAnchor||avSpreadAnchor.idx!==changedIdx||avSpreadAnchor.base.length!==n){
    avSpreadAnchor={idx:changedIdx,base:vols.slice(),baseVal:vols[changedIdx]};
  }
  var base=avSpreadAnchor.base, delta=target-avSpreadAnchor.baseVal, out=[];
  for(var j=0;j<n;j++){
    if(j===changedIdx){out.push(target); continue;}
    var w=Math.pow(AV_SPREAD_RATIO,Math.abs(j-changedIdx));
    out.push(Math.max(0,Math.min(100,Math.round(base[j]+delta*w))));
  }
  return avEnforceMono(out,changedIdx);
}
function avSpreadEnd(){ avSpreadAnchor=null; }
function avVols(){
  var v=Array.isArray(S.settings.avVols)?S.settings.avVols:[];
  var out=AV_KNOTS.map(function(_,i){
    var x=parseInt(v[i],10);
    return isNaN(x)?AV_DEFAULT_VOLS[i]:Math.max(0,Math.min(100,x));
  });
  /* 旧データに単調でない並びが残っていても、読み出し時点で必ず単調非減少に揃える */
  return avEnforceMono(out,-1);
}
/* 音量カーブのプリセット: 最大5枠（settings.avPresets、未登録は null）。
   既定で登録済みなのは2つだけ（AV_DEFAULT_PRESETS。新規・全体リセット時は
   この2つ＋空き3枠になり、既存ユーザーの空き枠は init で初回だけ2つを埋める）。
   追加は最大3つまで（合計5つまで）。削除は残り1つになるまで可能で、
   最低1つは必ず残る（最後の1つは削除できない）。
   選択は左右スワイプのページャーで行う: 登録済みのプリセットだけをページに出し
   （空き枠のページは出さない）、1つだけが見える状態で横にスライドすると
   そのプリセットのカーブが現在のカーブに適用される。見えているものが選択中
   なので、チェックマークは置かない。
   プリセット選択中にカーブを変えると、その変更は選択中のプリセットへ
   その場で書き戻される（自動保存。保存ボタンは置かない。選択も外れない）。
   「編集」ボタンで編集モードに入ると、表示中のページの名前がテキストボックスに
   変わってその場で変更でき、編集パネルから追加（現在のカーブを新規プリセットに）・
   表示中プリセットのリセット・全リセット・削除ができる */
function avPresets(){
  var p=Array.isArray(S.settings.avPresets)?S.settings.avPresets:[];
  var out=[];
  for(var i=0;i<AV_PRESET_MAX;i++){
    var s=p[i];
    if(s&&Array.isArray(s.vols)){
      out.push({name:(typeof s.name==="string"&&s.name)?s.name:("プリセット"+(i+1)),vols:s.vols});
    }else out.push(null);
  }
  return out;
}
/* プリセット選択中のカーブ変更を、選択中のプリセットへ即書き戻す（自動保存）。
   未選択のとき、または選択枠が未登録のときは何もしない（呼び出し側の通常保存のみ）。
   書き戻し先の音量は avVols() で正規化済みの現在のカーブを使う */
function avSyncSelectedPreset(){
  var sel=S.settings.avPresetSel;
  if(typeof sel!=="number"||sel<0||sel>=AV_PRESET_MAX)return;
  var presets=avPresets();
  if(!presets[sel])return;
  presets[sel]={name:presets[sel].name,vols:avVols()};
  S.settings.avPresets=presets;
}
/* ページャーのページ並び（登録済みプリセットの枠番号を順に並べたもの）と、
   編集モードで対象にするプリセットの枠番号。編集対象は「表示中のページ」の
   プリセットで、適用中のプリセット（settings.avPresetSel）とは別に持つ。
   ページの組み直しは buildAvPresets のみが行い、renderAv（GPS更新などでも
   呼ばれる）はページに触らない（名前入力中のテキストボックスを消さないため） */
var avPagerSlots=[];
var avEditSlot=-1;
var avPagerJump=false;
var avPagerTimer=null;
/* 登録済みプリセットの数と、最初の登録済み枠の番号 */
function avPresetCount(){
  return avPresets().filter(function(p){return !!p;}).length;
}
function avFirstPresetIndex(){
  var presets=avPresets();
  for(var i=0;i<presets.length;i++)if(presets[i])return i;
  return -1;
}
/* 登録済みプリセットの枠番号を順に並べたもの（ページャーのページ並び） */
function avRegSlots(){
  var presets=avPresets(), out=[];
  presets.forEach(function(p,i){ if(p)out.push(i); });
  return out;
}
/* プリセット i を現在のカーブへ適用する */
function avApplyPreset(i){
  /* プリセットの中身は適用時点に読み直す。古いオブジェクトを捕捉したままだと、
     選択中プリセットへの自動保存（avSyncSelectedPreset が S.settings.avPresets を
     新しいオブジェクトへ差し替える）で p が古いカーブのまま取り残され、
     別のプリセットを選んで戻ってきたときに編集が反映されなくなる */
  var cur=avPresets()[i];
  if(!cur)return;
  S.settings.avVols=cur.vols.slice();
  S.settings.avVols=avVols(); /* 長さ・範囲・単調非減少に正規化して取り込む */
  S.settings.avPresetSel=i;
  buildAvPoints(); renderAv();
  /* 適用できたこと自体は知らせない（トーストは出さないのがユーザーの指定）。
     保存に失敗したときだけ伝える */
  saveSettings().then(function(ok){
    if(!ok)toast("保存できませんでした");
  });
}
/* ページ1枚分の送り量（ストライド）: 隣り合うページの左端どうしの距離。
   カードは窓より短く、ページ幅≠ページャーの表示幅なので、丸の位置も
   ページ送りもすべてこの実測ストライドを基準にする（表示幅で割ると
   落ち着き位置がずれ、選択中の丸がグレードットの中心から外れて見える） */
function avPageStride(box){
  var pages=box.querySelectorAll(".avPage");
  if(pages.length>1)return pages[1].offsetLeft-pages[0].offsetLeft;
  if(pages.length===1)return pages[0].offsetWidth;
  return box.clientWidth;
}
/* 赤い円盤を、ページャーのスクロール量に追従させる。
   円盤の位置は scrollLeft をページ送り量（ストライド）で割った小数位置から決め、
   隣り合うグレードット（窓）の実測 offsetLeft の間をその割合で補間する。
   スライドし始めた瞬間から円盤が動き出し、指の動きにそのまま追従する。
   円盤は各窓の中に置いた複製（.avDotIn）を、円盤の絶対位置から窓ごとの
   相対位置へ直して動かすことで描く。窓は円形に切り取る（overflow:hidden）
   ため、円盤は窓の内側でしか見えず、ドット列の外や隣のドットへはみ出して
   見えることはない。位置は最初と最後のドットの間でクランプする。
   落ち着いた位置（scrollLeft がページの倍数）では補間係数が 0 になり、
   円盤が対応する窓いっぱいに重なって、そのドットだけが赤く見える。
   スクロールイベントのたびに呼ぶ */
function avSyncDots(){
  var box=$("avPresets"), dots=$("avPresetDots");
  if(!box||!dots||!avPagerSlots.length)return;
  var all=dots.querySelectorAll("i");
  if(!all.length||!box.clientWidth)return;
  var stride=avPageStride(box);
  if(!stride)return;
  var pos=box.scrollLeft/stride;
  pos=Math.max(0,Math.min(all.length-1,pos));
  var lo=Math.floor(pos);
  var hi=Math.min(all.length-1,lo+1);
  var frac=pos-lo;
  var x=all[lo].offsetLeft+(all[hi].offsetLeft-all[lo].offsetLeft)*frac;
  for(var k=0;k<all.length;k++){
    var disc=all[k].querySelector(".avDotIn");
    if(disc)disc.style.transform="translateX("+(x-all[k].offsetLeft)+"px)";
  }
}
/* ページャーがページに落ち着いたときの処理: ドットを現在のページに合わせ、
   通常モードでは表示中のプリセットを適用し、編集モードでは編集対象を
   表示中のプリセットへ移す（編集モードではスワイプしても適用はしない）。
   iOS ではスナップアニメーションの途中でスクロールイベントの間隔が空き、
   デバウンス（120ms）だけだと「まだ動いている途中」でここが走ってしまう
   ことがある（カードが半分ずれた状態で適用が走る）。なので、呼ばれるたびに
   スクロール位置を記録し、前回と同位置＝本当に止まってから初めて処理する */
var avSettleLastPos=null;
function avPagerSettle(){
  var box=$("avPresets"); if(!box||!box.clientWidth||!avPagerSlots.length)return;
  if(avSettleLastPos!==box.scrollLeft){
    avSettleLastPos=box.scrollLeft;
    if(avPagerTimer)clearTimeout(avPagerTimer);
    avPagerTimer=setTimeout(avPagerSettle,90);
    return;
  }
  avSettleLastPos=null;
  var stride=avPageStride(box); if(!stride)return;
  var page=Math.round(box.scrollLeft/stride);
  page=Math.max(0,Math.min(avPagerSlots.length-1,page));
  avSyncDots();
  var slot=avPagerSlots[page];
  if(slot==null)return;
  if(avPresetEditing){
    if(slot!==avEditSlot){avEditSlot=slot; avUpdatePresetEditUI();}
    return;
  }
  if(slot!==S.settings.avPresetSel)avApplyPreset(slot);
}
/* 「追加」: 現在のカーブを新しいプリセットとして、最初の空き枠に登録する。
   合計5つ（＝追加は最大3つ）まで。追加は登録だけで、適用中のプリセットも
   編集対象も切り替えない（新しいプリセットはページャーの新しいページになる） */
function avAddPreset(){
  if(!avPresetEditing)return; /* 追加は編集モードでのみ可能 */
  var presets=avPresets();
  if(avPresetCount()>=AV_PRESET_MAX){toast("プリセットは最大5つまでです");return;}
  var idx=presets.indexOf(null);
  if(idx<0)return;
  presets[idx]={name:"プリセット"+(idx+1),vols:avVols()};
  S.settings.avPresets=presets;
  buildAvPresets(); renderAv();
  saveSettings().then(function(ok){
    toast(ok?("プリセット「"+presets[idx].name+"」を追加しました"):"保存できませんでした");
  });
}
/* プリセット名の変更: 編集モードで表示中ページに出るテキストボックスから確定した時点で保存する。
   空欄にしたら元の名前に戻す */
function avRenamePreset(i,inp){
  var presets=avPresets();
  if(typeof i!=="number"||i<0||i>=AV_PRESET_MAX||!presets[i])return;
  var nm=(inp.value||"").trim();
  if(!nm){inp.value=presets[i].name; return;}
  if(nm===presets[i].name)return;
  presets[i]={name:nm,vols:presets[i].vols};
  S.settings.avPresets=presets;
  saveSettings().then(function(ok){
    toast(ok?("名前を「"+nm+"」に変更しました"):"保存できませんでした");
  });
}
/* ページャーを組み直す: 登録済みプリセットを1ページずつ並べ、現在のプリセットの
   ページへスクロール位置を合わせる。プログラム側で寄せたスクロールでは
   適用が誤発しないよう、avPagerJump を立てている間は settle を無視する */
function buildAvPresets(){
  var box=$("avPresets"); if(!box)return;
  var presets=avPresets();
  avPagerSlots=avRegSlots();
  /* 現在のページ: 通常時は適用中のプリセット、編集時は編集対象のプリセット */
  var curSlot=avPresetEditing?avEditSlot:S.settings.avPresetSel;
  var curPage=avPagerSlots.indexOf(curSlot);
  if(curPage<0)curPage=0;
  if(avPresetEditing)avEditSlot=avPagerSlots.length?avPagerSlots[curPage]:-1;
  box.innerHTML="";
  avPagerSlots.forEach(function(slot){
    var p=presets[slot];
    var page=document.createElement("div");
    page.className="avPage";
    if(avPresetEditing){
      /* 編集モード: 名前表示そのものをテキストボックスにして、その場で書き換えられるようにする */
      var inp=document.createElement("input");
      inp.type="text"; inp.className="pNameInput"; inp.maxLength=20; inp.autocomplete="off";
      inp.value=p.name;
      inp.setAttribute("aria-label","プリセット"+(slot+1)+"の名前");
      inp.addEventListener("change",function(){ avRenamePreset(slot,inp); });
      inp.addEventListener("keydown",function(e){ if(e.key==="Enter"){e.preventDefault(); inp.blur();} });
      page.appendChild(inp);
    }else{
      var nm=document.createElement("span"); nm.className="pName"; nm.textContent=p.name;
      page.appendChild(nm);
    }
    box.appendChild(page);
  });
  /* ドット: ページが2つ以上あるときだけ出す。各グレードットは円形の窓で、
     その内側に赤い円盤（.avDotIn）を1枚ずつ入れ、avSyncDots が全窓の
     円盤を同じ絶対位置に揃えて動かす（見えるのは窓の内側だけ） */
  var dots=$("avPresetDots");
  if(dots){
    dots.innerHTML="";
    avPagerSlots.forEach(function(){
      var win=document.createElement("i");
      var disc=document.createElement("b");
      disc.className="avDotIn";
      win.appendChild(disc);
      dots.appendChild(win);
    });
    dots.style.display=avPagerSlots.length>1?"flex":"none";
  }
  avPagerJump=true;
  box.scrollLeft=curPage*avPageStride(box);
  avSyncDots();
  setTimeout(function(){avPagerJump=false;},100);
}
/* 表示中のプリセットを削除する。プリセットは最低1つ残すため、
   残り1つのときは削除できない（ボタン自体も出さない） */
function avDeletePreset(){
  if(!avPresetEditing)return; /* 削除は編集モードでのみ可能 */
  var presets=avPresets();
  var i=avEditSlot;
  if(i<0||!presets[i])return;
  if(avPresetCount()<=1){toast("プリセットは最低1つ必要です");return;}
  var nm=presets[i].name;
  presets[i]=null;
  /* 適用中のプリセットを消したら適用なしにする（現在のカーブ自体はそのまま残す） */
  if(S.settings.avPresetSel===i)S.settings.avPresetSel=-1;
  S.settings.avPresets=presets;
  avEditSlot=avFirstPresetIndex();
  buildAvPresets(); renderAv();
  saveSettings().then(function(ok){
    toast(ok?("プリセット「"+nm+"」を削除しました"):"保存できませんでした");
  });
}
/* プリセットの「編集」モード: カーブ見出し右端の編集ボタンで開閉する。
   開いている間は表示中ページの名前がテキストボックスになり、編集パネル
   （追加／表示中プリセットのリセット／全リセット／削除）も出る。
   ボタンは「完了」に変わる */
var avPresetEditing=false;
var avResetAllArmed=false, avResetAllTimer=null;
function avDisarmResetAll(){
  avResetAllArmed=false;
  if(avResetAllTimer){clearTimeout(avResetAllTimer); avResetAllTimer=null;}
  var b=$("avPresetResetAll");
  if(b){b.textContent="すべてのプリセットをリセット"; b.classList.remove("armed");}
}
/* 折りたたみの開閉: 開くときは display:none（.foldOff）を外してから次フレームで
   .open/.on を付け、0fr→1fr のアニメーションを効かせる。閉じるときはクラスを外し、
   アニメーションが終わる頃に .foldOff を戻して完全に隠す */
var avPanelShown=false;
function foldSet(el,openCls,open){
  if(!el)return;
  if(open){
    el.classList.remove("foldOff");
    requestAnimationFrame(function(){requestAnimationFrame(function(){el.classList.add(openCls);});});
  }else{
    el.classList.remove(openCls);
    setTimeout(function(){if(!el.classList.contains(openCls))el.classList.add("foldOff");},380);
  }
}
function avUpdatePresetEditUI(){
  var btn=$("avPresetEditBtn");
  if(btn){btn.textContent=avPresetEditing?"完了":"編集"; btn.setAttribute("aria-expanded",String(!!avPresetEditing));}
  var panel=$("avPresetEditPanel");
  if(panel&&!!avPresetEditing!==avPanelShown){avPanelShown=!!avPresetEditing; foldSet(panel,"on",avPanelShown);}
  if(!avPresetEditing)return;
  /* 「追加」は枠に空きがある間だけ出す */
  var add=$("avPresetAdd");
  if(add)add.style.display=avPresetCount()<AV_PRESET_MAX?"block":"none";
  /* リセットは表示中のプリセットがある間だけ出す */
  var rs=$("avPresetResetSel");
  if(rs)rs.style.display=avEditSlot>=0?"block":"none";
  /* 削除は表示中のプリセットがあり、消しても最低1つ残るときだけ出す */
  var del=$("avPresetDel");
  if(del)del.style.display=(avEditSlot>=0&&avPresetCount()>1)?"block":"none";
  /* 「すべてのプリセットをリセット」は選択の有無にかかわらず常に出す */
}
function avTogglePresetEdit(){
  avPresetEditing=!avPresetEditing;
  if(avPresetEditing){
    /* 編集開始時は、適用中のプリセット（なければ最初の登録済み）を表示して始める */
    avEditSlot=S.settings.avPresetSel;
    if(avEditSlot<0||!avPresets()[avEditSlot])avEditSlot=avFirstPresetIndex();
  }
  if(!avPresetEditing)avDisarmResetAll();
  buildAvPresets();
  avUpdatePresetEditUI();
}
/* プリセット配列の枠 i を既定値に戻す（保存・再描画はしない内部処理）。
   初期プリセット（1・2枠目）は名前も含めてその枠の既定に戻し、それ以外の枠は
   名前を残してカーブだけを既定（プリセット1）のカーブに戻す。適用中のプリセットなら、
   現在のカーブもリセット後の値に合わせる */
function avResetPresetData(presets,i){
  var def=AV_DEFAULT_PRESETS[i];
  var nm=def?def.name:presets[i].name;
  var vols=(def?def.vols:AV_DEFAULT_PRESETS[0].vols).slice();
  presets[i]={name:nm,vols:vols};
  if(S.settings.avPresetSel===i){
    S.settings.avVols=vols.slice();
    S.settings.avVols=avVols();
  }
}
/* 編集パネルの「このプリセットをリセット」: 表示中のプリセットが対象 */
function avResetSelectedPreset(){
  if(!avPresetEditing)return; /* リセットは編集モードでのみ可能 */
  var presets=avPresets();
  var i=avEditSlot;
  if(i<0||!presets[i])return;
  avResetPresetData(presets,i);
  S.settings.avPresets=presets;
  avDisarmResetAll();
  buildAvPresets(); buildAvPoints(); renderAv();
  saveSettings().then(function(ok){
    toast(ok?"プリセットを推奨値にリセットしました":"保存できませんでした");
  });
}
/* すべてのプリセットを初期状態（既定の2つ＋空き枠）に戻す。誤タップ防止に2回タップで確定する */
function avResetAllPresets(){
  if(!avPresetEditing)return; /* リセットは編集モードでのみ可能 */
  var b=$("avPresetResetAll");
  if(!avResetAllArmed){
    avResetAllArmed=true;
    if(b){b.textContent="もう一度押すとすべてのプリセットをリセットします"; b.classList.add("armed");}
    avResetAllTimer=setTimeout(avDisarmResetAll,3500);
    return;
  }
  avDisarmResetAll();
  S.settings.avPresets=avDefaultPresets();
  S.settings.avPresetSel=0;
  avEditSlot=0;
  S.settings.avVols=AV_DEFAULT_PRESETS[0].vols.slice();
  S.settings.avVols=avVols();
  buildAvPresets(); buildAvPoints(); renderAv();
  saveSettings().then(function(ok){
    toast(ok?"すべてのプリセットを初期状態（2つ）にリセットしました":"保存できませんでした");
  });
}
/* Fritsch–Carlson の接線: 補間カーブがポイントの音量を追い越さない（単調性を保つ） */
function avTangents(xs,ys){
  var n=xs.length, d=[], m=[], i;
  for(i=0;i<n-1;i++)d.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));
  m[0]=d[0]; m[n-1]=d[n-2];
  for(i=1;i<n-1;i++)m[i]=(d[i-1]+d[i])/2;
  for(i=0;i<n-1;i++){
    if(d[i]===0){m[i]=0;m[i+1]=0;}
    else{
      var a=m[i]/d[i], b=m[i+1]/d[i], s=a*a+b*b;
      if(s>9){var t=3/Math.sqrt(s); m[i]=t*a*d[i]; m[i+1]=t*b*d[i];}
    }
  }
  return m;
}
/* 任意の速度における音量（連続値）。ポイントの外側は端の音量で一定 */
function avVolAt(kmh){
  var xs=AV_KNOTS, ys=avVols(), n=xs.length;
  if(kmh<=xs[0])return ys[0];
  if(kmh>=xs[n-1])return ys[n-1];
  var m=avTangents(xs,ys), i=0;
  while(i<n-2&&kmh>xs[i+1])i++;
  var h=xs[i+1]-xs[i], t=(kmh-xs[i])/h, t2=t*t, t3=t2*t;
  var v=(2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1];
  return Math.max(0,Math.min(100,v));
}
function avNearestKnot(kmh){
  var bi=0, bd=Infinity;
  AV_KNOTS.forEach(function(k,i){var d=Math.abs(k-kmh); if(d<bd){bd=d;bi=i;}});
  return bi;
}
function avTargetVol(){
  if(!S.settings.avEnabled||avSpeedKmh==null)return null;
  return avVolAt(avSpeedKmh);
}
/* 速度ポイントごとの音量スライダーを現在の avVols から組み直す */
function buildAvPoints(){
  var box=$("avBands"); if(!box)return;
  avSpreadEnd(); /* スライダーを組み直したら指数連動の基準も捨てる */
  box.innerHTML="";
  var vols=avVols();
  AV_KNOTS.forEach(function(k,i){
    var row=document.createElement("div"); row.className="avBandRow"; row.id="avBandRow"+i;
    var lab=document.createElement("span"); lab.className="avBandLabel"; lab.textContent=k+" km/h";
    var inp=document.createElement("input");
    inp.type="range"; inp.min="0"; inp.max="100"; inp.step="1"; inp.value=vols[i];
    inp.setAttribute("aria-label",k+" km/h の音量");
    inp.addEventListener("pointerdown",function(){ avSpreadEnd(); });
    inp.addEventListener("input",function(){
      /* 変えたポイントの変化量を、前後へ指数関数的に連動させる（離れるほど小さい） */
      S.settings.avVols=avSpreadExp(avVols(),i,parseInt(inp.value,10)||0);
      S.settings.avSmooth=true;
      avSyncSelectedPreset(); /* プリセット選択中なら、変更をそのプリセットへ即反映（自動保存） */
      saveSettings(); renderAv();
    });
    inp.addEventListener("change",function(){ avSpreadEnd(); });
    var val=document.createElement("span"); val.className="avBandVal"; val.id="avBandVal"+i;
    row.appendChild(lab); row.appendChild(inp); row.appendChild(val);
    box.appendChild(row);
  });
}
function avChartSVG(){
  var W=300,H=88,padL=6,padR=6,padT=8,padB=16;
  var maxS=140;
  var cw=W-padL-padR, ch=H-padT-padB;
  function X(s){return padL+cw*s/maxS;}
  function Y(v){return padT+ch-(v/100)*ch;}
  /* 補間カーブを2 km/h刻みでサンプリングし、滑らかな線として描く */
  var pts=[], sv;
  for(sv=0;sv<=maxS;sv+=2)pts.push([sv,avVolAt(sv)]);
  var line=pts.map(function(p,j){return (j?"L":"M")+X(p[0]).toFixed(1)+" "+Y(p[1]).toFixed(1);}).join(" ");
  var area=line+" L"+X(maxS).toFixed(1)+" "+Y(0).toFixed(1)+" L"+X(0).toFixed(1)+" "+Y(0).toFixed(1)+" Z";
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="速度ごとの音量">';
  [0,50,100].forEach(function(g){
    s+='<line class="avGrid" x1="'+padL+'" y1="'+Y(g).toFixed(1)+'" x2="'+(W-padR)+'" y2="'+Y(g).toFixed(1)+'"/>';
  });
  s+='<path class="avArea" d="'+area+'"/><path class="avCurve" d="'+line+'"/>';
  AV_KNOTS.forEach(function(k){
    s+='<circle class="avKnot" cx="'+X(k).toFixed(1)+'" cy="'+Y(avVolAt(k)).toFixed(1)+'" r="2.6"/>';
  });
  [0,20,40,60,80,100,120].forEach(function(g){
    s+='<text class="avLab" x="'+X(g).toFixed(1)+'" y="'+(H-4)+'">'+g+"</text>";
  });
  s+='<text class="avLab" style="text-anchor:end" x="'+X(maxS).toFixed(1)+'" y="'+(H-4)+'">'+maxS+" km/h</text>";
  s+="</svg>";
  return s;
}
function renderAv(){
  var tgl=$("tglAvEnabled");
  if(tgl){tgl.classList.toggle("on",!!S.settings.avEnabled);tgl.setAttribute("aria-pressed",String(!!S.settings.avEnabled));}
  var linkTgl=$("tglAvLink");
  if(linkTgl){var linkOn=S.settings.avLink!==false;linkTgl.classList.toggle("on",linkOn);linkTgl.setAttribute("aria-pressed",String(linkOn));}
  var sp=$("avSpeed");
  if(sp)sp.textContent=avSpeedKmh==null?"—":String(Math.round(avSpeedKmh));
  /* 速度メーター（円弧）: フルスケール140 km/h に対する現在の速度の割合ぶんだけ
     テーマカラーの弧を光らせる。dashoffset は CSS トランジションで補間されるので、
     GPS更新のたびに弧が滑らかに伸縮して速度に追従する */
  var gFrac=avSpeedKmh==null?0:Math.max(0,Math.min(1,avSpeedKmh/140));
  var gOff=String(100-gFrac*100);
  /* 割合0では dashoffset=100 でも終端に丸キャップの点が残るため、弧自体を隠す */
  var gVis=gFrac<=0.005?"hidden":"visible";
  var gLit=$("avGaugeLit"); if(gLit){gLit.style.strokeDashoffset=gOff; gLit.style.visibility=gVis;}
  var gGlow=$("avGaugeGlow"); if(gGlow){gGlow.style.strokeDashoffset=gOff; gGlow.style.visibility=gVis;}
  var st=$("avGpsState"); if(st)st.textContent=avGpsMsg;
  var tv=avTargetVol();
  var tvEl=$("avTargetVol"); if(tvEl)tvEl.textContent=tv==null?"—":Math.round(tv)+" %";
  /* ボリュームバー（スライダー）: 現在の目標音量に追従して自動で動く。調整中（ドラッグ中）は
     指の位置を補間値で上書きしない。速度が取れていない／オフのときは操作できない */
  var vsl=$("avVolSlider");
  if(vsl){
    vsl.disabled=(tv==null);
    if(!avVolAdjusting)vsl.value=tv==null?0:Math.round(tv);
    /* 左側のテーマカラー充填の境界（--avfill）: トラック幅に対する割合で渡す。
       つまみの中心位置に合わせるため、値の割合をそのまま使わず、つまみ幅（46px）を
       考慮して補正する。無効時（tv==null）は充填なし。ドラッグ中は指の値をそのまま使う */
    var vFill="0%";
    if(tv!=null){
      var vEff=avVolAdjusting?(parseInt(vsl.value,10)||0):Math.round(tv);
      var vTw=vsl.clientWidth||0, vThw=46;
      var vFp=vTw>vThw?((vThw/2+(vTw-vThw)*vEff/100)/vTw*100):vEff;
      vFill=vFp.toFixed(2)+"%";
    }
    vsl.style.setProperty("--avfill",vFill);
  }
  var vols=avVols();
  AV_KNOTS.forEach(function(k,i){
    var row=$("avBandRow"+i);
    if(row){
      var inp=row.querySelector("input");
      if(inp&&document.activeElement!==inp)inp.value=vols[i];
      row.classList.toggle("cur",!!S.settings.avEnabled&&avSpeedKmh!=null&&avNearestKnot(avSpeedKmh)===i);
    }
    var val=$("avBandVal"+i); if(val)val.textContent=vols[i]+" %";
  });
  var chart=$("avChart"); if(chart)chart.innerHTML=avChartSVG();
  /* プリセットのページャーには触らない（ページ位置とドットは buildAvPresets と
     スクロールの settle が管理する。GPS更新のたびに組み直すとスワイプが妨げられるため）。
     編集パネル（追加・リセット・削除）の表示だけを編集モードと対象に合わせる */
  avUpdatePresetEditUI();
}
function avOnPos(pos){
  var c=pos.coords, kmh=null;
  if(c.speed!=null&&!isNaN(c.speed)&&c.speed>=0)kmh=c.speed*3.6;
  else if(avLastPos){
    var dt=(pos.timestamp-avLastPos.t)/1000;
    if(dt>0.5){
      var v=haversine(avLastPos,{lat:c.latitude,lng:c.longitude})/dt*3.6;
      if(v<=200)kmh=v;
    }
  }
  avLastPos={lat:c.latitude,lng:c.longitude,t:pos.timestamp||Date.now()};
  if(kmh!=null){
    avSpeedKmh=avSpeedKmh==null?kmh:avSpeedKmh*0.6+kmh*0.4;
    if(avSpeedKmh<0.6)avSpeedKmh=0;
    avGpsMsg="GPS取得中";
  }
  renderAv();
}
function avOnErr(){
  avGpsMsg="位置情報を取得できません（許可が必要です）";
  renderAv();
}
function avOnTabShow(){
  buildAvPresets(); buildAvPoints(); renderAv();
  if(avWatchId!=null)return;
  if(!("geolocation" in navigator)){avGpsMsg="位置情報が利用できません";renderAv();return;}
  avGpsMsg="GPS取得中…"; renderAv();
  avWatchId=navigator.geolocation.watchPosition(avOnPos,avOnErr,{enableHighAccuracy:true,maximumAge:1000,timeout:20000});
}
function avOnTabHide(){
  if(avWatchId!=null){try{navigator.geolocation.clearWatch(avWatchId);}catch(e){} avWatchId=null;}
  avLastPos=null; avSpeedKmh=null;
}

/* ================= 初期設定スライド =================
   初回起動時（settings.onboarded が未完了）に表示し、サイドバーの「初期設定」からも開き直せる。
   4枚: 1.位置情報の許可 2.Bluetooth機器の登録 3.自動制御のON/OFF 4.完了。
   音量カーブの段階設定はここには出さない（オートボリュームタブ側）。
   表示中は window.__obOpen を立て、背面のドロワー開閉スワイプ判定を止める */
var obIndex=0, obLocOk=false;
function openOnboarding(){
  obIndex=0;
  window.__obOpen=true;
  var el=$("onboard"); if(el)el.classList.add("on");
  syncOb();
  /* 既に許可済みなら、開き直したときもスライド1を「許可されました」で出す */
  try{
    if(navigator.permissions&&navigator.permissions.query){
      navigator.permissions.query({name:"geolocation"}).then(function(r){
        if(r.state==="granted"&&!obLocOk){obLocOk=true; syncObLoc(); syncObSummary();}
      }).catch(function(){});
    }
  }catch(e){}
}
function closeOnboarding(finished){
  window.__obOpen=false;
  var el=$("onboard"); if(el)el.classList.remove("on");
  if(finished&&!S.settings.onboarded){
    S.settings.onboarded=true;
    saveSettings();
  }
}
function obGo(i){
  obIndex=Math.max(0,Math.min(3,i));
  syncOb();
}
function syncOb(){
  var track=$("obTrack");
  if(track)track.style.transform="translateX("+(-obIndex*100)+"%)";
  var lab=$("obStepLabel"); if(lab)lab.textContent=(obIndex+1)+" / 4";
  var fill=$("obProgFill"); if(fill)fill.style.width=((obIndex+1)/4*100)+"%";
  /* 戻る（1枚目）とスキップ（最終枚）は隠さず、無効化＋減光で「今は押せない」状態として残す */
  var back=$("obBack"); if(back){back.disabled=obIndex===0; back.style.opacity=obIndex===0?".35":"";}
  var skip=$("obSkip"); if(skip){skip.disabled=obIndex===3; skip.style.opacity=obIndex===3?".35":"";}
  var next=$("obNext"); if(next)next.textContent=obIndex===3?"はじめる":"次へ";
  var dots=$("obDots");
  if(dots){var db=dots.children; for(var i=0;i<db.length;i++)db[i].classList.toggle("sel",i===obIndex);}
  syncObLoc(); syncObBt(); syncObAv(); syncObSummary();
}
function syncObLoc(){
  var st=$("obLocState"); if(!st)return;
  if(obLocOk){st.textContent="許可されました"; st.classList.add("ok");}
  else if(st.getAttribute("data-tried")){st.classList.remove("ok");}
  else{st.textContent="まだ許可されていません"; st.classList.remove("ok");}
  /* 許可済みならボタン自体も「許可しました」に変えて暗くし、押せない状態にする */
  var btn=$("obBtnLoc");
  if(btn){
    if(obLocOk){btn.textContent="許可しました"; btn.disabled=true; btn.style.opacity=".55";}
    else{btn.textContent="位置情報を許可する"; btn.disabled=false; btn.style.opacity="";}
  }
}
function syncObBt(){
  var st=$("obBtState"), btn=$("obBtnBt"), del=$("obBtnBtDel");
  var dev=S.settings.btDevice;
  if(dev&&dev.name){
    if(st){st.textContent="登録済み："+dev.name; st.classList.add("ok");}
    if(btn){btn.textContent="登録済みの機器"; btn.disabled=true; btn.style.opacity=".55";}
    if(del)del.style.display="";
  }else{
    if(st){st.textContent="未登録"; st.classList.remove("ok");}
    if(btn){btn.textContent="接続中の機器を登録"; btn.disabled=false; btn.style.opacity="";}
    if(del)del.style.display="none";
  }
}
function syncObAv(){
  var t=$("tglObAv"); if(!t)return;
  var on=!!S.settings.avEnabled;
  t.classList.toggle("on",on);
  t.setAttribute("aria-pressed",String(on));
}
function syncObSummary(){
  var box=$("obSummary"); if(!box)return;
  var dev=S.settings.btDevice;
  var rows=[
    ["位置情報",obLocOk?"許可済み":"未設定"],
    ["Bluetooth機器",(dev&&dev.name)?dev.name:"未登録"],
    ["オートボリューム",S.settings.avEnabled?"オン":"オフ"]
  ];
  box.innerHTML=rows.map(function(r){
    return '<div class="obSumRow"><span>'+esc(r[0])+"</span><b>"+esc(r[1])+"</b></div>";
  }).join("");
}
function wireOnboarding(){
  var next=$("obNext"), back=$("obBack"), skip=$("obSkip");
  if(next)next.addEventListener("click",function(){
    if(obIndex>=3){closeOnboarding(true); toast("初期設定が完了しました");}
    else obGo(obIndex+1);
  });
  if(back)back.addEventListener("click",function(){obGo(obIndex-1);});
  if(skip)skip.addEventListener("click",function(){
    closeOnboarding(true);
    toast("あとから設定できます");
  });
  var dots=$("obDots");
  if(dots){var db=dots.children; for(var i=0;i<db.length;i++)(function(idx){
    db[idx].addEventListener("click",function(){obGo(idx);});
  })(i);}
  var track=$("obTrack"), tx0=null;
  if(track){
    track.addEventListener("touchstart",function(e){tx0=e.touches[0].clientX;},{passive:true});
    track.addEventListener("touchend",function(e){
      if(tx0==null)return;
      var dx=e.changedTouches[0].clientX-tx0; tx0=null;
      if(Math.abs(dx)<42)return;
      if(dx<0)obGo(obIndex+1); else obGo(obIndex-1);
    },{passive:true});
  }
  var locBtn=$("obBtnLoc");
  if(locBtn)locBtn.addEventListener("click",function(){
    var st=$("obLocState");
    if(!("geolocation" in navigator)){
      if(st){st.setAttribute("data-tried","1"); st.textContent="この環境では位置情報を利用できません"; st.classList.remove("ok");}
      return;
    }
    if(st){st.textContent="確認しています…"; st.classList.remove("ok");}
    navigator.geolocation.getCurrentPosition(function(){
      obLocOk=true;
      if(st)st.removeAttribute("data-tried");
      syncObLoc();
      syncObSummary();
    },function(){
      if(st){st.setAttribute("data-tried","1"); st.textContent="許可されませんでした（端末の設定から変更できます）"; st.classList.remove("ok");}
    },{timeout:10000});
  });
  var btBtn=$("obBtnBt");
  if(btBtn)btBtn.addEventListener("click",function(){
    var st=$("obBtState");
    if(!(navigator.bluetooth&&navigator.bluetooth.requestDevice)){
      if(st){st.textContent="この環境ではBluetooth登録を利用できません"; st.classList.remove("ok");}
      return;
    }
    navigator.bluetooth.requestDevice({acceptAllDevices:true}).then(function(dev){
      S.settings.btDevice={name:dev.name||"名称不明の機器",id:dev.id||""};
      saveSettings(); syncObBt(); syncObSummary();
      toast("機器を登録しました");
    }).catch(function(){
      if(st&&!S.settings.btDevice){st.textContent="登録がキャンセルされました"; st.classList.remove("ok");}
    });
  });
  var btDel=$("obBtnBtDel");
  if(btDel)btDel.addEventListener("click",function(){
    S.settings.btDevice=null;
    saveSettings(); syncObBt(); syncObSummary();
    toast("登録を削除しました");
  });
  var avT=$("tglObAv");
  if(avT)avT.addEventListener("click",function(){
    S.settings.avEnabled=!S.settings.avEnabled;
    saveSettings(); renderAv(); syncObAv(); syncObSummary();
  });
  var nav=$("btnOpenOnboard");
  if(nav)nav.addEventListener("click",function(){closeDrawer(); openOnboarding();});
}

/* ================= 設定セクションの折りたたみ =================
   各 .dsec の見出しをタップで開閉できるアコーディオンに変換する。
   初期状態は「車両」だけ開き、他は閉じる（開閉はセッション内のみ保持）。 */
function initCollapsibleSettings(){
  document.querySelectorAll("#drawer .dsec").forEach(function(sec,idx){
    var h=sec.querySelector(":scope > h3");
    if(!h)return;
    var title=h.textContent;
    var head=document.createElement("button");
    head.type="button"; head.className="dsecHead";
    var open=idx===0;
    head.setAttribute("aria-expanded",String(open));
    head.innerHTML='<span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    head.querySelector("span").textContent=title;
    var body=document.createElement("div"); body.className="dsecBody";
    var inner=document.createElement("div"); inner.className="dsecInner";
    var nodes=[];
    for(var i=0;i<sec.childNodes.length;i++){ if(sec.childNodes[i]!==h)nodes.push(sec.childNodes[i]); }
    sec.replaceChild(head,h);
    nodes.forEach(function(n){inner.appendChild(n);});
    body.appendChild(inner); sec.appendChild(body);
    function apply(){
      sec.classList.toggle("collapsed",!open);
      head.setAttribute("aria-expanded",String(open));
      body.setAttribute("aria-hidden",String(!open));
      try{ inner.inert=!open; }catch(e){}
    }
    head.addEventListener("click",function(){ open=!open; apply(); });
    apply();
  });
}

/* ================= wiring ================= */
function wire(){
  initTabBar();
  wireOnboarding();
  wireCrop();
  document.querySelectorAll(".dNavBtn[data-spage]").forEach(function(b){
    b.addEventListener("click",function(){openSettingsPage(b.getAttribute("data-spage"));});
  });
  var backBtn=$("btnSettingsBack");
  if(backBtn)backBtn.addEventListener("click",function(){switchTab(S.tab||"home");});
  $("scrim").addEventListener("click",closeDrawer);
  $("menuBtn").addEventListener("click",function(){
    if(window.__ddEnd&&Date.now()-window.__ddEnd<450)return;
    if(S.drawerOpen)closeDrawer(); else openDrawer();
  });
  document.querySelectorAll("[data-close]").forEach(function(b){b.addEventListener("click",requestCloseSheet);});
  document.querySelectorAll(".sheetWrap").forEach(function(w){
    w.querySelector(".bk").addEventListener("click",requestCloseSheet);
  });
  initSheetGestures();
  $("cfSave").addEventListener("click",function(){$("confirmWrap").classList.remove("on");saveMaint();});
  $("cfDiscard").addEventListener("click",function(){$("confirmWrap").classList.remove("on");closeSheet();});
  $("cfCancel").addEventListener("click",function(){$("confirmWrap").classList.remove("on");});
  var avTgl=$("tglAvEnabled");
  if(avTgl)avTgl.addEventListener("click",function(){
    S.settings.avEnabled=!S.settings.avEnabled;
    saveSettings(); renderAv();
    toast(S.settings.avEnabled?"オートボリュームをオンにしました":"オートボリュームをオフにしました");
  });
  /* 「前後も一緒に変える」（前後のポイントへの指数連動）のオン・オフ。オフにすると、
     ポイントや走行中のボリュームを動かしても変えたポイントだけが変わり、前後は動かない */
  var avLinkTgl=$("tglAvLink");
  if(avLinkTgl)avLinkTgl.addEventListener("click",function(){
    S.settings.avLink=!(S.settings.avLink!==false);
    avSpreadEnd(); /* 連動の基準（ドラッグ中のアンカー）は切り替えで捨てる */
    saveSettings(); renderAv();
    toast(S.settings.avLink?"前後も一緒に変えるをオンにしました":"前後も一緒に変えるをオフにしました");
  });
  /* カーブ見出し右端の「編集」ボタン: 編集モードの入り口。
     追加・名前変更・リセット・削除はこのモードに入ってからだけできる
     （追加は編集パネルのボタン、名前変更は表示中ページのテキストボックス、
     リセット・削除は編集パネルから表示中のプリセットに対して行う） */
  var avEditBtn=$("avPresetEditBtn");
  if(avEditBtn)avEditBtn.addEventListener("click",avTogglePresetEdit);
  var avAddBtn=$("avPresetAdd");
  if(avAddBtn)avAddBtn.addEventListener("click",avAddPreset);
  /* プリセットのページャー: スクロールが落ち着いたら表示中のページを適用する。
     プログラム側で寄せたスクロール（avPagerJump 中）は無視する */
  var avPagerEl=$("avPresets");
  if(avPagerEl)avPagerEl.addEventListener("scroll",function(){
    /* 選択中の丸はスクロールのたびに、スクロール量に比例してドット間を
       連続的に追従させる。プリセットの適用だけは従来どおり、
       スクロールが落ち着いてから行う */
    avSyncDots();
    if(avPagerJump)return;
    if(avPagerTimer)clearTimeout(avPagerTimer);
    avPagerTimer=setTimeout(avPagerSettle,120);
  },{passive:true});
  var avResetSelBtn=$("avPresetResetSel");
  if(avResetSelBtn)avResetSelBtn.addEventListener("click",avResetSelectedPreset);
  var avResetAllBtn=$("avPresetResetAll");
  if(avResetAllBtn)avResetAllBtn.addEventListener("click",avResetAllPresets);
  var avDel=$("avPresetDel");
  if(avDel)avDel.addEventListener("click",avDeletePreset);
  /* ボリュームスライダーを動かしたら、現在の速度に最も近い速度ポイントの音量設定
     自体をその値に書き換え、前後のポイントも指数関数的に連動させる
     （隣は変化量の 1/2、その隣は 1/4、…と離れるほど小さい。カーブ全体がその場で変わる）。
     ポイント側のスライダーと同じく、プリセット選択中なら変更はそのプリセットへ即反映される */
  var avVolSl=$("avVolSlider");
  if(avVolSl){
    avVolSl.addEventListener("pointerdown",function(){ avSpreadEnd(); });
    avVolSl.addEventListener("input",function(){
      if(avSpeedKmh==null)return;
      avVolAdjusting=true;
      var ki=avNearestKnot(avSpeedKmh);
      S.settings.avVols=avSpreadExp(avVols(),ki,parseInt(avVolSl.value,10)||0);
      S.settings.avSmooth=true;
      avSyncSelectedPreset(); /* プリセット選択中なら、変更をそのプリセットへ即反映（自動保存） */
      saveSettings(); renderAv();
    });
    avVolSl.addEventListener("change",function(){avVolAdjusting=false; avSpreadEnd(); renderAv();});
  }
  var dseg=$("distSeg");
  if(dseg)dseg.querySelectorAll("button").forEach(function(b){
    b.addEventListener("click",function(){S.distPeriod=b.getAttribute("data-p");renderDistChart();});
  });
  $("btnGaugeAdd").addEventListener("click",function(){openMaintSheet(null);});
  $("btnOdoSave").addEventListener("click",function(){
    var v=parseInt($("odoInput").value,10); if(isNaN(v)||v<0){toast("数値を入力してください");return;}
    S.settings.odometer=v; S.settings.odoSet=true; $("setOdo").value=v; saveSettings(); closeSheet(); renderHome(); toast("保存しました");
  });
  $("btnOdoQuick").addEventListener("click",function(){
    var v=parseInt($("odoQuickInput").value,10); if(isNaN(v)||v<0){toast("走行距離を入力してください");return;}
    S.settings.odometer=v; S.settings.odoSet=true; $("setOdo").value=v; $("odoQuickInput").value=""; saveSettings(); renderHome(); toast("走行距離を更新しました");
  });
  $("btnOdoFold").addEventListener("click",function(){
    var body=$("odoFoldBody"), open=this.getAttribute("aria-expanded")!=="true";
    foldSet(body,"open",open);
    this.classList.toggle("open",open); this.setAttribute("aria-expanded",String(open));
    if(open){var inp=$("odoQuickInput"); if(inp)setTimeout(function(){try{inp.focus();}catch(e){}},120);}
  });
  /* オートボリュームの「ポイントごとの調整」折りたたみ: 初期状態は開。
     開閉はこのセッション内だけの表示状態で、設定には保存しない */
  $("btnAvFold").addEventListener("click",function(){
    var body=$("avFoldBody"), open=this.getAttribute("aria-expanded")!=="true";
    foldSet(body,"open",open);
    this.classList.toggle("open",open); this.setAttribute("aria-expanded",String(open));
  });
  $("btnIndReset").addEventListener("click",function(){
    var t=S.indicatorTarget; if(!t)return;
    /* 「交換した」を押したら、その画面のまま登録シートを開く（項目はタップしたインジケーターで固定）。
       インジケーターシートは即座に畳み、登録シート側の「登録」で履歴反映とゲージ更新を行う */
    var w=$("sheetIndicator");
    if(w){w.classList.remove("show"); w.classList.remove("on");}
    if(S.sheetOpen==="sheetIndicator")S.sheetOpen=null;
    openMaintSheet(null,t,{fromIndicator:true});
  });
  $("btnIndShakenSave").addEventListener("click",function(){
    var v=$("indShakenDate").value; if(!v){toast("年月日を選択してください");return;}
    S.settings.shakenDate=v; saveSettings(); closeSheet(); renderHome(); toast("車検の日付を設定しました");
  });
  $("mType").addEventListener("change",function(){
    $("mInterval").value=currentInterval($("mType").value);
    updateMaintBaseNote();
  });
  $("btnMaintSave").addEventListener("click",saveMaint);
  $("btnMaintDelete").addEventListener("click",function(){
    if(!S.editingMaint)return;
    delRec("maint",S.editingMaint);
    S.maint=S.maint.filter(function(r){return r.id!==S.editingMaint;});
    closeSheet(); renderHome(); renderMaintList(); toast("削除しました");
  });
  $("btnRecStart").addEventListener("click",startRec);
  $("btnRecStop").addEventListener("click",function(){stopRec(true);});
  $("btnRecDiscard").addEventListener("click",function(){stopRec(false);});
  $("btnDriveSave").addEventListener("click",function(){
    var d=currentDriveRec(); if(!d)return;
    d.memo=$("dMemo").value.trim();
    if(S.drivePhotoDraft!==undefined)d.photo=S.drivePhotoDraft;
    putRec("drives",d); closeSheet(); renderDriveList(); renderHome(); toast("保存しました");
  });
  $("btnDriveDelete").addEventListener("click",function(){
    if(!S.editingDrive)return;
    delRec("drives",S.editingDrive);
    S.drives=S.drives.filter(function(d){return d.id!==S.editingDrive;});
    closeSheet(); renderDriveList(); renderHome(); drawFallbackMap(); drawLeafAll(); toast("削除しました");
  });
  $("btnDrivePhoto").addEventListener("click",function(){$("fileDrivePhoto").click();});
  $("fileDrivePhoto").addEventListener("change",function(){
    var f=this.files[0]; if(!f)return;
    readImageFile(f,function(url){S.drivePhotoDraft=url;$("dPhotoBox").innerHTML='<img src="'+url+'" alt="走行写真">';});
    this.value="";
  });
  /* settings */
  $("setCarName").addEventListener("change",function(){S.settings.carName=this.value.trim();saveSettings();applyTheme();renderHome();});
  $("setOdo").addEventListener("change",function(){var v=parseInt(this.value,10);if(!isNaN(v)&&v>=0){S.settings.odometer=v;S.settings.odoSet=true;saveSettings();renderHome();}});
  [["setHeroKicker","heroKicker"],["setHeroModel","heroModel"],["setHeroBadge","heroBadge"],["setHeroYear","heroYear"],["setSpecChips","specChips"]].forEach(function(pair){
    $(pair[0]).addEventListener("change",function(){S.settings[pair[1]]=this.value.trim();saveSettings();applyTheme();});
  });
  $("themeSeg").querySelectorAll("button").forEach(function(b){
    b.addEventListener("click",function(){
      S.settings.theme=b.getAttribute("data-th"); saveSettings(); applyTheme(); refreshLeafBase(); refreshTrackWeights(); drawFallbackMap();
    });
  });
  $("tglAutoRec").addEventListener("click",function(){
    S.settings.autoRec=!S.settings.autoRec;
    saveSettings(); syncAutoRecToggle();
    toast(S.settings.autoRec?"自動で記録開始をオンにしました":"自動で記録開始をオフにしました");
  });
  $("setSnapUrl").addEventListener("change",function(){
    S.settings.snapUrl=this.value.trim(); saveSettings();
    snapCache={}; snapState={};
    drawFallbackMap(); drawLeafAll();
    toast(S.settings.snapUrl?"吸着サーバーURLを保存しました":"吸着サーバーURLを消しました");
  });
  $("btnDebugAdd").addEventListener("click",function(){
    var v=parseFloat($("setDebugKm").value);
    if(isNaN(v)||v<=0){toast("今日走った距離を入力してください");return;}
    S.settings.odometer=Math.round(((S.settings.odometer||0)+v)*10)/10;
    S.settings.odoSet=true; saveSettings();
    $("setOdo").value=S.settings.odometer; $("setDebugKm").value="";
    renderHome(); toast(v+" km を走行距離に加算しました");
  });
  $("btnHeroUpload").addEventListener("click",function(){$("fileHero").click();});
  /* ホームのプレースホルダ（車画像 未設定時）をタップしてもアップロードを選べるようにする */
  var heroPhBtn=$("heroPlaceholder");
  if(heroPhBtn)heroPhBtn.addEventListener("click",function(){$("fileHero").click();});
  /* AI画像生成プロンプトのコピー: 編集済みテンプレート＋カスタム指示（入力があれば末尾に追記）を
     まとめてコピーし、トーストとボタン文言の両方でコピー完了を示す */
  var copyPromptBtn=$("btnCopyPrompt");
  if(copyPromptBtn)copyPromptBtn.addEventListener("click",function(){
    var base=($("aiPromptText").value||"").trim();
    var custom=($("aiPromptCustom").value||"").trim();
    var text=base+(custom?"\n追加の指示："+custom:"");
    if(!text){toast("プロンプトが空です");return;}
    function done(){
      toast("プロンプトをコピーしました");
      copyPromptBtn.textContent="コピーしました";
      setTimeout(function(){copyPromptBtn.textContent="プロンプトをコピー";},2000);
    }
    function fallback(){
      var ta=document.createElement("textarea");
      ta.value=text; ta.style.position="fixed"; ta.style.opacity="0";
      document.body.appendChild(ta); ta.select();
      try{document.execCommand("copy");done();}
      catch(err){toast("コピーできませんでした");}
      document.body.removeChild(ta);
    }
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done,fallback);
    }else fallback();
  });
  /* 車画像のアップロード: そのまま保存せず、まずトリミング専用画面を開いて
     ヒーロー枠のサイズに合わせて位置と拡大率を調整してから切り抜いて保存する */
  $("fileHero").addEventListener("change",function(){
    var f=this.files[0]; if(!f)return;
    openCropFile(f);
    this.value="";
  });
  $("btnWipe").addEventListener("click",function(){
    if(this.getAttribute("data-arm")){ 
      clearStore("maint");clearStore("drives");clearStore("purchases");kvSet("settings",null);kvSet("customBg",null);kvSet("customBgLight",null);kvSet("customBgDark",null);kvSet("customHero",null);
      S.maint=[];S.drives=[];S.purchases=[];S.customBg=null;S.customBgLight=null;S.customBgDark=null;S.customHero=null;
      S.settings={carName:"",odometer:0,odoSet:false,gpsAdd:true,autoRec:false,heroKicker:"",heroModel:"",heroBadge:"",heroYear:"",specChips:"",accent:"mono",bg:"plain",bgLight:"plain",bgDark:"plain",hero:"car",heroAspect:0,theme:"dark",mapTheme:"dark",snapUrl:"",avEnabled:true,avLink:true,avVols:[15,22,30,37,45,52,60,72,84,92],avSmooth:true,avPresets:avDefaultPresets(),avPresetSel:0,avPresetsSeeded:true,avPresetsSeedV2:true,avPresetsSeedV3:true,onboarded:false,btDevice:null,intervals:{},indicatorBase:{},shakenDate:""};
      buildSettingsUI();applyTheme();renderHome();renderMaintList();renderDriveList();drawFallbackMap();
      this.removeAttribute("data-arm");this.textContent="すべてのデータを削除";toast("削除しました");
    }else{this.setAttribute("data-arm","1");this.textContent="もう一度押すと削除します";
      var b=this;setTimeout(function(){b.removeAttribute("data-arm");b.textContent="すべてのデータを削除";},3500);}
  });
  $("dlgSave").addEventListener("click",function(){
    var d=window.__pendingRec; if(d){d.status="done";d.endedAt=d.endedAt||Date.now();putRec("drives",d);}
    $("dialogWrap").classList.remove("on"); window.__pendingRec=null;
    renderHome(); renderDriveList(); drawFallbackMap(); drawLeafAll();
  });
  $("dlgDiscard").addEventListener("click",function(){
    var d=window.__pendingRec; if(d){delRec("drives",d.id);S.drives=S.drives.filter(function(x){return x.id!==d.id;});}
    $("dialogWrap").classList.remove("on"); window.__pendingRec=null;
    renderHome(); renderDriveList(); drawFallbackMap();
  });
  window.addEventListener("resize",function(){drawFallbackMap();});
}

/* ================= init ================= */
/* 上端の黒帯対策は head/CSS 側で完結する（viewport-fit=cover + black-translucent、
   背景は画面端まで、要素は env(safe-area-inset-top) で逃がす）。旧 --topgap 実測方式は
   帯がレイアウトビューポートの外にあり原理的に効かなかったため撤去した */
function init(){
  wire();
  /* ブラウザ側のストレージ削除（容量逼迫時の自動消去）の対象外にしてもらう申請。
     対応環境でのみ効き、失敗しても通常動作に影響しない */
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});}catch(e){}
  Promise.all([kvGet("settings"),kvGet("customBg"),kvGet("customHero"),allRecs("maint"),allRecs("drives"),allRecs("purchases"),kvGet("customBgLight"),kvGet("customBgDark")]).then(function(r){
    if(r[0])S.settings=Object.assign(S.settings,r[0]);
    delete S.settings.apiKey; /* 旧Google APIキーは使わない */
    if(!S.settings.intervals||typeof S.settings.intervals!=="object")S.settings.intervals={};
    if(!S.settings.indicatorBase||typeof S.settings.indicatorBase!=="object")S.settings.indicatorBase={};
    if(typeof S.settings.shakenDate!=="string")S.settings.shakenDate="";
    if(S.settings.theme!=="light"&&S.settings.theme!=="dark")S.settings.theme="dark";
    S.settings.gpsAdd=true; /* GPS加算は常時オン固定。旧設定でオフになっていても常に加算する */
    if(typeof S.settings.autoRec!=="boolean")S.settings.autoRec=false; /* 自動記録開始は既定オフ。未保存ならオフとして扱う */
    if(typeof S.settings.avEnabled!=="boolean")S.settings.avEnabled=true; /* オートボリュームの自動制御は既定オン */
    if(typeof S.settings.avLink!=="boolean")S.settings.avLink=true; /* 前後のポイントへの指数連動は既定オン */
    if(typeof S.settings.onboarded!=="boolean")S.settings.onboarded=false; /* 初期設定スライド: 未完了なら初回起動として表示する */
    if(!("btDevice" in S.settings))S.settings.btDevice=null;
    /* オートボリューム: 旧形式（帯＋境界）で保存された設定は、固定ポイント形式へ変換する。
       各ポイント速度における旧・帯モデルの音量を、そのポイントの音量として引き継ぐ */
    if(S.settings.avSmooth!==true){
      var oldEdges=(r[0]&&Array.isArray(r[0].avEdges)&&r[0].avEdges.length)?r[0].avEdges.slice():null;
      var oldVols=Array.isArray(S.settings.avVols)?S.settings.avVols:[];
      if(!oldEdges){
        /* 境界の保存がない最古の形式: 5帯は境界 [30,50,70,90]、それ以外は20刻みとして受ける */
        oldEdges=[];
        for(var lbi=1;lbi<oldVols.length;lbi++)oldEdges.push(oldVols.length===5?lbi*20+10:lbi*20);
      }
      S.settings.avVols=AV_KNOTS.map(function(k,ki){
        var bi=0;
        oldEdges.forEach(function(e){if(k>=e)bi++;});
        var x=parseInt(oldVols[bi],10);
        return isNaN(x)?AV_DEFAULT_VOLS[ki]:Math.max(0,Math.min(100,x));
      });
      S.settings.avSmooth=true;
      delete S.settings.avEdges;
    }
    /* 音量の配列をポイント数に揃え直す（形式が壊れていた場合の保険） */
    S.settings.avVols=avVols();
    /* プリセット: 最大5枠に揃え直し、各枠の音量もポイント数・範囲・単調非減少に合わせて正規化する */
    S.settings.avPresets=avPresets().map(function(p){
      if(!p)return null;
      return {name:p.name,vols:avEnforceMono(AV_KNOTS.map(function(_,ki){
        var x=parseInt(p.vols[ki],10);
        return isNaN(x)?AV_DEFAULT_VOLS[ki]:Math.max(0,Math.min(100,x));
      }),-1)};
    });
    if(typeof S.settings.avPresetSel!=="number"||S.settings.avPresetSel<-1||S.settings.avPresetSel>=AV_PRESET_MAX)S.settings.avPresetSel=-1;
    if(S.settings.avPresetSel>=0&&!S.settings.avPresets[S.settings.avPresetSel])S.settings.avPresetSel=-1;
    /* 既定プリセットのシード: 未実施の保存データでは、空き枠のうち先頭2枠だけを
       既定の2プリセットで埋める（登録済みの枠はそのまま。残りの枠は空きのまま）。
       一度きりの処理で、フラグを立てて保存するので、その後にユーザーが削除した
       枠が勝手に復活することはない */
    if(!S.settings.avPresetsSeeded){
      S.settings.avPresets=S.settings.avPresets.map(function(p,i){
        if(p)return p;
        var def=AV_DEFAULT_PRESETS[i];
        return def?{name:def.name,vols:def.vols.slice()}:null;
      });
      S.settings.avPresetsSeeded=true;
      S.settings.avPresetsSeedV2=true;
      saveSettings();
    }else if(!S.settings.avPresetsSeedV2){
      /* 旧シード（3枠）からの移行: 3枠目が未編集の旧既定「大きめ」のままなら外し、
         初期登録を2つに揃える。ユーザーが手を入れた3枠目はそのまま残す */
      var old3=S.settings.avPresets[2];
      var oldDefVols=[22,30,38,45,52,59,66,76,86,95];
      if(old3&&old3.name==="大きめ"&&Array.isArray(old3.vols)&&old3.vols.length===oldDefVols.length&&old3.vols.every(function(v,vi){return v===oldDefVols[vi];})){
        S.settings.avPresets[2]=null;
        if(S.settings.avPresetSel===2)S.settings.avPresetSel=-1;
      }
      S.settings.avPresetsSeedV2=true;
      saveSettings();
    }
    /* 既定プリセットの改名・統一への移行: 旧既定のまま未編集の枠だけを、
       新しい既定（プリセット1／プリセット2、内容は同一）に置き換える。
       ユーザーが名前やカーブを変えた枠はそのまま残す。一度きりの処理 */
    if(!S.settings.avPresetsSeedV3){
      var oldDefs=[
        {name:"推奨",vols:[15,22,30,37,45,52,60,72,84,92]},
        {name:"控えめ",vols:[10,16,22,28,34,40,46,56,66,74]}
      ];
      var replaced=[false,false];
      S.settings.avPresets=S.settings.avPresets.map(function(p,i){
        var od=oldDefs[i];
        if(!p||!od)return p;
        var untouched=p.name===od.name&&Array.isArray(p.vols)&&p.vols.length===od.vols.length&&p.vols.every(function(v,vi){return v===od.vols[vi];});
        if(!untouched)return p;
        replaced[i]=true;
        return {name:AV_DEFAULT_PRESETS[i].name,vols:AV_DEFAULT_PRESETS[i].vols.slice()};
      });
      /* 適用中のプリセットが移行で置き換わり、カーブが変わった場合（2枠目）は、
         現在のカーブも新しい既定に合わせる */
      var selI=S.settings.avPresetSel;
      if((selI===0||selI===1)&&replaced[selI]){
        S.settings.avVols=S.settings.avPresets[selI].vols.slice();
        S.settings.avVols=avVols();
      }
      S.settings.avPresetsSeedV3=true;
      saveSettings();
    }
    /* プリセットは最低1つ必須: 旧バージョンで全て削除された保存データでも、
       既定の2つに戻して必ず1つ以上ある状態にする */
    if(!S.settings.avPresets.some(function(p){return !!p;})){
      S.settings.avPresets=avDefaultPresets();
      S.settings.avPresetSel=0;
      saveSettings();
    }
    if(r[0]&&r[0].odoSet===undefined&&S.settings.odometer>0)S.settings.odoSet=true;
    /* 背景のライト／ダーク分離への移行: 旧・共通設定（bg / customBg）しか無い場合は
       その値を両テーマの初期値として引き継ぎ、既存ユーザーの見た目を変えない。
       既に bgLight / bgDark が保存済みならそちらを優先する */
    var hadSplitBg=(r[0]&&(typeof r[0].bgLight==="string"||typeof r[0].bgDark==="string"));
    if(!hadSplitBg){
      var legacyBg=S.settings.bg||"plain";
      S.settings.bgLight=legacyBg;
      S.settings.bgDark=legacyBg;
    }else{
      if(typeof S.settings.bgLight!=="string"||!S.settings.bgLight)S.settings.bgLight=S.settings.bg||"plain";
      if(typeof S.settings.bgDark!=="string"||!S.settings.bgDark)S.settings.bgDark=S.settings.bg||"plain";
    }
    S.customBg=r[1]||null; S.customHero=r[2]||null;
    S.customBgLight=r[6]||null; S.customBgDark=r[7]||null;
    if(!hadSplitBg&&S.customBg){
      if(!S.customBgLight)S.customBgLight=S.customBg;
      if(!S.customBgDark)S.customBgDark=S.customBg;
    }
    /* 現在テーマの値を旧キーにも合わせておく（applyTheme でも同期する） */
    S.settings.bg=bgValueForTheme(S.settings.theme);
    S.maint=r[3]||[]; S.drives=r[4]||[]; S.purchases=r[5]||[];
    S.maint.forEach(function(rec){ if(rec.type==="タイヤローテーション"){rec.type="タイヤ"; putRec("maint",rec);} });
    buildSettingsUI(); applyTheme();
    buildAvPresets(); buildAvPoints(); renderAv();
    renderHome(); renderMaintList(); renderDriveList(); updateRecUI();
    resizeFallback(); drawFallbackMap();
    var pending=S.drives.filter(function(d){return d.status==="recording";})[0];
    if(pending){
      window.__pendingRec=pending;
      $("dlgText").textContent=fmtDateTime(pending.startedAt)+" 開始 ・ "+fmtKm(pending.distance||0)+" の走行が未完了です。";
      $("dialogWrap").classList.add("on");
    }
    /* 初期設定スライド: 未完了なら初回起動として表示する（サイドバーの「初期設定」からも開き直せる） */
    if(!S.settings.onboarded)openOnboarding();
    /* 設定「アプリを開いたら自動で記録開始」がオンのときだけ、起動時に記録を開始する（既定オフ）。
       未完了走行の確認ダイアログが出ているときは自動開始しない */
    if(S.settings.autoRec&&!pending&&!S.rec.active)startRec();
  });
}
document.addEventListener("DOMContentLoaded",init);

;

/* Service Worker: GitHub Pages 上でのみ登録する（プレビュー等 sw.js が無い環境では登録しない）。
   更新版が有効化されたら1回だけ自動リロードして最新化する。初回登録時はリロードしない。 */
(function(){
  if(location.hostname!=="cope499.github.io")return;
  if(!("serviceWorker" in navigator))return;
  var hadController=!!navigator.serviceWorker.controller;
  var refreshing=false;
  navigator.serviceWorker.addEventListener("controllerchange",function(){
    if(!hadController)return;
    if(refreshing)return;
    refreshing=true;
    location.reload();
  });
  function registerSW(){
    try{
      var p=navigator.serviceWorker.register("sw.js");
      if(p&&typeof p.catch==="function")p.catch(function(){});
    }catch(e){}
  }
  try{
    if(document.readyState==="complete"){registerSW();}
    else{window.addEventListener("load",registerSW);}
  }catch(e){}
})();
