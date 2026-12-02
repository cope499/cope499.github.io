
/* 起動時の白フラッシュ防止: 保存済みテーマを先に反映し、背景色を連続させる */
(function(){try{var s=JSON.parse(localStorage.getItem("tasukuguan-li.settings.v1")||"{}");var t=s.theme||"auto";var light=t==="light"||(t!=="dark"&&window.matchMedia&&matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.setAttribute("data-theme",light?"light":"dark");document.documentElement.style.background=light?"#ffffff":"#0b0c10";}catch(e){}})();

;

(function(){
"use strict";
var CATS = ["仕事・勤怠","リモデス活用","自宅サーバー・VM","買い物・配送","開発","車","家・生活","音楽","その他"];
var TKEY="tasukuguan-li.tasks.v1", AKEY="tasukuguan-li.autos.v1", SKEY="tasukuguan-li.settings.v1", PKEY="tasukuguan-li.points.v1";

var SEED_TASKS=[
 {id:"t-kintai-button",title:"「勤務表申請」を月次提出ボタンとして扱っていいか決める",cat:"仕事・勤怠",due:"",pri:"高",status:"完了",claude:true,memo:"2026-11-30決定済み：「勤務表申請」が月次登録のこと。Museが条件を満たしたら自動で押す。"},
 {id:"t-a285-ubuntu",title:"ThinkPad A285にUbuntuを入れる",cat:"自宅サーバー・VM",due:"",pri:"中",status:"未着手",claude:false,memo:"Gateviaスタックの移設先。USBメモリでUbuntu Server 24.04 LTSをインストール。"},
 {id:"t-ue300",title:"UE300を受け取る",cat:"買い物・配送",due:"2026-12-02",pri:"中",status:"未着手",claude:false,memo:"TP-Link UE300（USB LANアダプタ）。楽天市場で注文済み。"},
 {id:"t-curtain",title:"遮光カーテンを受け取って取り付ける",cat:"買い物・配送",due:"2026-12-02",pri:"中",status:"未着手",claude:false,memo:"1級遮光カーテン5317ムック ライトグレーLGY 幅100×丈200cm・2枚組＋アジャスターフック。"},
 {id:"t-galvanox",title:"Galvanox充電器を受け取ってホルダーに貼る",cat:"買い物・配送",due:"2026-12-05",pri:"中",status:"未着手",claude:false,memo:"Galvanox MagSafeワイヤレス充電器15W（円盤・粘着）。ロードスターのDINポケットのホルダー面に貼る。"},
 {id:"t-hu1485-files",title:"HU1485のファイル整理",cat:"リモデス活用",due:"",pri:"中",status:"未着手",claude:true,memo:"デスクトップPCのファイルを整理して容量を減らす。リモートアクセスで実施。"}
];
var OLD_T1_MEMO="OZO勤務表の下部ボタンは「所定勤務登録」「勤務表申請」「CSVダウンロード」の3つで、「勤務表登録」は無い。Museは判断待ちのまま申請ボタンは押していない。";

var SEED_AUTOS=[
 {group:"勤怠OZO",items:[
  {id:"a-kintai-daily",name:"日次登録",env:"リモデス",status:"稼働中",sched:"平日 17:40〜",desc:"退勤が確定した日に、その日の勤怠を入力し、登録ボタンと確認ダイアログまで押して完了させる。2026-11-30から新運用（金曜まとめ締めは廃止）。",next:"次回: 11/30 17:40",memo:""},
  {id:"a-kintai-monthly",name:"月次ウォッチ（勤務表申請）",env:"リモデス",status:"稼働中",sched:"約3時間ごと",desc:"勤務表を開き、上長確認が全日入っていて提出ボタンが出たら登録まで進める。判定はスクショで行ごとに目視照合し、証拠スクショを毎回保存。",next:"「勤務表申請」＝月次登録として押してよい（2026-11-30 決定済み）",memo:""},
  {id:"a-kintai-mail",name:"メール監視",env:"VM",status:"稼働中",sched:"平日 30分ごと",desc:"iPhoneオートメーションが出す出社（SHUSHA）・退勤（TAIKIN）メールを記録。退勤時刻はメール時刻−18分を17:10起点の15分刻みに丸める。17:10より前のTAIKINは無効として記録。",next:"",memo:""},
  {id:"a-kintai-holidays",name:"祝日月初一括",env:"リモデス",status:"待機中",sched:"月初の日次登録時",desc:"その月の平日の祝日分を、入力なしでまとめて登録だけ済ませる。",next:"次は12月分を12/1に実施",memo:""}
 ]},
 {group:"エアコン",items:[
  {id:"a-ac-morning",name:"朝暖房",env:"クラウド",status:"稼働中",sched:"平日 6:30",desc:"起床（6:50）の前に、室温25℃未満なら暖房を25℃設定で入れる。土日祝は動かない。",next:"",memo:""},
  {id:"a-ac-bedtime",name:"就寝前暖房",env:"クラウド",status:"稼働中",sched:"平日 0:00",desc:"室温23℃未満かつエアコン停止中なら、暖房を標準の23℃設定で入れる。",next:"",memo:""},
  {id:"a-ac-nightoff",name:"深夜オフ",env:"クラウド",status:"稼働中",sched:"平日 1:00",desc:"1:00〜6:30はエアコンを消す（湿度監視の自動除湿が動いている場合は除く）。",next:"",memo:""},
  {id:"a-ac-depart",name:"出発前オフ",env:"クラウド",status:"稼働中",sched:"平日 7:18",desc:"出発（7:20）の直前にエアコンを消す。",next:"",memo:""},
  {id:"a-ac-humidity",name:"湿度監視",env:"クラウド",status:"稼働中",sched:"30分ごと",desc:"湿度が高ければ除湿を自動で入れる。土日祝は停止。",next:"",memo:""}
 ]},
 {group:"VM・開発",items:[
  {id:"a-vm-gatevia",name:"Gateviaスタック",env:"VM",status:"稼働中",sched:"常駐・15分ごと監視",desc:"本番スタックの常駐監視と自動復旧。報告はしない運用。スナップサーバーは固定URL（ngrok）で公開し、トンネル監視が切断を検知して自動再接続する。",next:"",memo:""},
  {id:"a-vm-p4",name:"P4検証",env:"VM",status:"検証中",sched:"実行中",desc:"新コア（Package 4）の検証。CCH Fix18の実タイル検証が実行中で、Factory系は順番待ち。方針はオフライン事前計算した証明を台帳に貯め、本番は台帳から答える形。",next:"",memo:""},
  {id:"a-vm-quota",name:"クォータウォッチ",env:"VM",status:"稼働中",sched:"10分ごと",desc:"ChatGPT Work側の残量を監視し、週間残量が5%以下になったら通知する。実行中は約30秒ごとに残量を見直す。リミットリセットは本人が行う。",next:"",memo:""},
  {id:"a-vm-pinkblue",name:"PINK&BLUE出品ウォッチ",env:"VM",status:"稼働中",sched:"毎日 11:46",desc:"Kei-Tee+LOVE DYNAMIGHTS『PINK&BLUE』の中古出品を監視。現在は買える出品なし。",next:"",memo:""}
 ]},
 {group:"リモデス活用",items:[
  {id:"a-remote-ozo",name:"OZO操作",env:"リモデス",status:"対応済み",sched:"DWService経由",desc:"FujitsuノートPCを遠隔操作してOZOを操作できる。ログイン情報はデスクトップのmemo.txtから1行ずつコピペ（打鍵が化けるため）。登録の確認ダイアログも押せる。",next:"",memo:""},
  {id:"a-remote-mail",name:"キャリアメール",env:"リモデス",status:"対応済み",sched:"DWService経由",desc:"au Webメール（haruki1485@au.com）をノートPCのChromeで読める。キャリアメール宛の通知はこちらで確認する。",next:"",memo:""},
  {id:"a-remote-files",name:"ファイル整理",env:"リモデス",status:"今後",sched:"DWService経由",desc:"ノートPC／デスクトップPCのファイルを整理して容量を減らす。DWServiceのFiles/Shellでも、将来のTailscale+SSHでも可。",next:"",memo:""}
 ]},
 {group:"配送",items:[
  {id:"a-delivery-ue300",name:"UE300",env:"クラウド",status:"配送待ち",sched:"楽天市場",desc:"TP-Link UE300（USB LANアダプター）¥1,700、ヤマト運輸。ThinkPad A285の有線LAN用。",next:"到着予定: 12/1〜12/2",memo:""},
  {id:"a-delivery-curtain",name:"遮光カーテン",env:"クラウド",status:"配送待ち",sched:"楽天市場",desc:"遮光カーテン 5317ムック ライトグレー、佐川急便。幅100×丈200 2枚組。",next:"到着予定: 12/2頃",memo:""},
  {id:"a-delivery-galvanox",name:"Galvanox充電器",env:"クラウド",status:"配送待ち",sched:"楽天市場",desc:"Galvanox MagSafe充電器 ¥3,439、佐川急便。NCロードスターのホルダーに貼って使う。",next:"到着予定: 12/3以降",memo:""}
 ]},
 {group:"ポイント",items:[
  {id:"a-point-watch",name:"ポイント失効ウォッチ",env:"VM",status:"稼働中",sched:"毎週月曜",desc:"毎週月曜にキャリアメール（au）をチェックし、ポイント失効の通知は送信ドメイン・リンク先・宛名の有無で真贋を判定してから扱う。対象は三井住友カードと楽天カード。",next:"",memo:"毎週月曜にキャリアメールをチェック。フィッシング判定つき。"}
 ]}
];
var STATUSES=["稼働中","確認待ち","待機中","検証中","配送待ち","対応済み","今後","停止中","連携中","未連携"];

var SEED_POINTS={
 asOf:"2026-11-30",
 programs:[
  {id:"p-rakuten",name:"楽天ポイント",brand:"楽天カード",balance:1257,unit:"pt",note:"通常757pt / 期間限定500pt。獲得予定473pt。",expiries:[{date:"2026-12-31",points:500,label:"期間限定ポイント"}],rows:[
    {k:"通常ポイント",v:"757 pt"},
    {k:"期間限定ポイント",v:"500 pt"},
    {k:"期間限定の失効",v:"2026-12-31"},
    {k:"獲得予定",v:"473 pt"}
   ],expiry:"2026-12-31",expiryLabel:"期間限定ポイント 500 pt",status:"連携中",memo:""},
  {id:"p-vpoint",name:"Vポイント（三井住友カード）",brand:"三井住友カード",balance:4272,unit:"pt",note:"有効期限は獲得した月の4年後の月末まで。",expiries:[{date:"2027-11-24",points:null,label:"最短有効期限"}],rows:[
    {k:"最短有効期限",v:"2027-11-24"},
    {k:"有効期限ルール",v:"獲得した月の4年後の月末まで"}
   ],expiry:"2027-11-24",expiryLabel:"最短有効期限",status:"連携中",memo:""},
  {id:"p-mizuho",name:"みずほカード",brand:"みずほカード",balance:null,unit:"pt",note:"未連携。後日つなげたらウォッチ対象に入る。",expiries:[],rows:[
    {k:"状態",v:"未連携"}
   ],expiry:"",expiryLabel:"",status:"未連携",memo:""}
 ],
 watch:{status:"稼働中",sched:"毎週月曜",lastCheck:"2026-11-30",
  desc:"毎週月曜にキャリアメール（au）をチェックし、ポイント失効の通知は送信ドメイン・リンク先・宛名の有無で真贋を判定してから扱う。対象は三井住友カードと楽天カード。",
  verdict:"2026-11-30、西日本シティ銀行を装った「NCBポイント有効期限」メールをフィッシングと判定（送信ドメインとリンク先が公式と不一致）。リンクは踏んでいないため被害なし。",
  mizuho:"未連携（後日接続予定）",memo:""}
};

var DEFAULT_SETTINGS={museEmail:"cope499@muse.ai",theme:"auto",bgLight:"plain",bgDark:"plain"};

function load(key,seed){ try{ var v=localStorage.getItem(key); if(v){ var p=JSON.parse(v); if(p) return p; } }catch(e){} return JSON.parse(JSON.stringify(seed)); }
function save(key,val){ try{ localStorage.setItem(key,JSON.stringify(val)); }catch(e){} }
var tasks=load(TKEY,SEED_TASKS);
var autos=load(AKEY,SEED_AUTOS);
var points=load(PKEY,SEED_POINTS);
var settings=Object.assign({},DEFAULT_SETTINGS,load(SKEY,{}));
var statusFilter="", envFilter="", editingId=null, currentTab="tasks";

/* 追加型マイグレーション: 既存データは壊さず、決定済み事項だけを未編集のシード記録に反映する */
(function migrate(){
  var changed=false;
  tasks.forEach(function(t){
    if(t.id==="t1" && t.status!=="完了" && t.memo===OLD_T1_MEMO){
      t.status="完了"; t.memo=SEED_TASKS[0].memo; changed=true;
    }
  });
  if(changed) save(TKEY,tasks);
  var a2=null; autos.forEach(function(g){ g.items.forEach(function(a){ if(a.id==="a2") a2=a; }); });
  if(a2 && a2.next==="「勤務表申請」が提出ボタンかは判断待ち"){ a2.next=SEED_AUTOS[0].items[1].next; save(AKEY,autos); }
  if(!points.programs) points=JSON.parse(JSON.stringify(SEED_POINTS));
})();

function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
function fmtDue(d){ if(!d) return ""; var p=d.split("-"); return Number(p[1])+"/"+Number(p[2]); }
function fmtDateJP(d){ if(!d) return ""; var p=d.split("-"); return Number(p[0])+"年"+Number(p[1])+"月"+Number(p[2])+"日"; }
function isOver(t){ if(!t.due||t.status==="完了") return false; return t.due < "2026-11-30"; }
function daysUntil(dateStr){
  if(!dateStr) return null;
  var p=dateStr.split("-");
  var target=new Date(Number(p[0]),Number(p[1])-1,Number(p[2]));
  var now=new Date(); var today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  return Math.round((target-today)/86400000);
}
function daysBadge(dateStr){
  var d=daysUntil(dateStr); if(d===null) return "";
  var label=d<0?("期限切れ "+Math.abs(d)+"日"):("あと"+d+"日");
  var cls=d<=31?"urgent":(d<=92?"warn":"");
  return '<span class="badge b-days '+cls+'">'+label+'</span>';
}
function pointExpiries(p){
  if(p.expiries && p.expiries.length) return p.expiries.filter(function(e){ return e && e.date; });
  if(p.expiry) return [{date:p.expiry,points:null,label:p.expiryLabel||""}];
  return [];
}
function pointEarliest(p){
  var es=pointExpiries(p); if(!es.length) return null;
  var best=es[0]; es.forEach(function(e){ if(e.date<best.date) best=e; });
  return best;
}
var toastTimer=null;
function toast(msg){
  var el=document.getElementById("toast"); el.textContent=msg; el.classList.add("on");
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ el.classList.remove("on"); },2400);
}

/* ---- stats ---- */
function nearestPointExpiry(){
  var best=null;
  points.programs.forEach(function(p){
    pointExpiries(p).forEach(function(e){
      var d=daysUntil(e.date);
      if(d===null) return;
      if(!best || d<best.days) best={name:p.name,label:e.label||"",days:d,date:e.date};
    });
  });
  return best;
}
function renderStats(){
  var open=tasks.filter(function(t){return t.status!=="完了";}).length;
  var allA=[]; autos.forEach(function(g){ allA=allA.concat(g.items); });
  var run=allA.filter(function(a){return a.status==="稼働中";}).length;
  var ship=allA.filter(function(a){return a.status==="配送待ち";}).length;
  var attn=allA.filter(function(a){return a.status==="確認待ち";}).length + tasks.filter(function(t){return t.status!=="完了"&&t.pri==="高";}).length;
  document.getElementById("st-open").textContent=open;
  document.getElementById("st-auto").textContent=run;
  document.getElementById("st-ship").textContent=ship;
  document.getElementById("st-attn").textContent=attn;
  var nextT=tasks.filter(function(t){return t.status!=="完了";})[0];
  document.getElementById("w-open").textContent=open+"件";
  var ne=nearestPointExpiry();
  document.getElementById("w-sub").textContent="稼働中の自動化 "+run+"件 ／ 配送待ち "+ship+"件"
    +(ne?("\nポイント失効: "+ne.name+" あと"+ne.days+"日"):"")
    +(nextT?("\n次: "+nextT.title):"");
  var total=points.programs.reduce(function(s,p){return s+(Number(p.balance)||0);},0);
  document.getElementById("drawer-summary").innerHTML=
    "未完了タスク <b>"+open+"件</b> ／ 稼働中の自動化 <b>"+run+"件</b><br>ポイント合計 <b>"+total.toLocaleString("ja-JP")+" pt</b>"
    +(ne?("<br>いちばん近い失効: "+esc(ne.name)+"（"+esc(ne.label||"")+"）<b>あと"+ne.days+"日</b>"):"");
  document.getElementById("drawer-mail").textContent=settings.museEmail;
}

/* ---- theme & background ---- */
var BG_PRESETS=[
 {id:"plain",name:"無地",css:null},
 {id:"grad-night",name:"夜空",css:"linear-gradient(160deg,#141e30,#243b55)"},
 {id:"grad-forest",name:"深緑",css:"linear-gradient(160deg,#1d3b2a,#3f7d5a)"},
 {id:"grad-ocean",name:"海",css:"linear-gradient(160deg,#16324f,#3d7ea6)"},
 {id:"grad-dusk",name:"夕暮れ",css:"linear-gradient(160deg,#7a3b1e,#d98a4b)"},
 {id:"grad-mist",name:"霧",css:"linear-gradient(160deg,#5a6672,#aeb9c2)"}
];
var BG_SOLIDS=["#ffffff","#eceff1","#dfe7dd","#0b0c10","#171922","#1d3557"];
function bgPreset(id){ for(var i=0;i<BG_PRESETS.length;i++) if(BG_PRESETS[i].id===id) return BG_PRESETS[i]; return null; }
function bgName(v){
  if(v==="plain") return "無地";
  var p=bgPreset(v); if(p) return p.name;
  if(v && v.charAt(0)==="#") return "単色 "+v;
  return "無地";
}
function effectiveTheme(){
  if(settings.theme==="light"||settings.theme==="dark") return settings.theme;
  return (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark";
}
function applyTheme(){
  var th=effectiveTheme();
  document.documentElement.setAttribute("data-theme",th);
  document.documentElement.style.background="";
  /* theme-color をアプリのテーマ設定に連動させる（ホーム画面追加時のステータスバー色） */
  var tcs=document.querySelectorAll('meta[name="theme-color"]');
  for(var ti=0;ti<tcs.length;ti++){
    if(ti===0){ tcs[ti].removeAttribute("media"); tcs[ti].setAttribute("content", th==="light"?"#ffffff":"#0b0c10"); }
    else if(tcs[ti].parentNode){ tcs[ti].parentNode.removeChild(tcs[ti]); }
  }
  var v=th==="light"?settings.bgLight:settings.bgDark;
  var bg=document.getElementById("bg"), shade=document.getElementById("bgShade");
  var p=bgPreset(v);
  if(!v || v==="plain" || (p && !p.css)){
    bg.classList.add("plain"); shade.classList.add("plain");
    bg.style.backgroundImage="none"; bg.style.backgroundColor="";
  } else if(p){
    bg.classList.remove("plain"); shade.classList.remove("plain");
    bg.style.backgroundImage=p.css; bg.style.backgroundColor="";
  } else if(v.charAt(0)==="#"){
    bg.classList.remove("plain"); shade.classList.add("plain");
    bg.style.backgroundImage="none"; bg.style.backgroundColor=v;
  }
  document.querySelectorAll("[data-theme-seg]").forEach(function(seg){
    seg.querySelectorAll("button").forEach(function(b){ b.classList.toggle("sel", b.getAttribute("data-tv")===settings.theme); });
  });
  document.getElementById("bgNoteLight").textContent="現在: "+bgName(settings.bgLight);
  document.getElementById("bgNoteDark").textContent="現在: "+bgName(settings.bgDark);
  buildBgPickers();
}
function buildBgPickers(){
  [["Light","bgLight"],["Dark","bgDark"]].forEach(function(pair){
    var cur=settings[pair[1]];
    var grid=document.getElementById("bgGrid"+pair[0]);
    grid.innerHTML=BG_PRESETS.map(function(p){
      var fill=p.css?p.css:"var(--plain-bg)";
      return '<button type="button" class="bgThumb'+(cur===p.id?" sel":"")+'" data-bg="'+pair[1]+'" data-val="'+p.id+'" aria-label="'+esc(p.name)+'"><span class="fill" style="background:'+fill+'"></span><span class="nm">'+esc(p.name)+'</span></button>';
    }).join("");
    var row=document.getElementById("swRow"+pair[0]);
    var isCustom=cur && cur.charAt(0)==="#" && BG_SOLIDS.indexOf(cur)<0;
    row.innerHTML=BG_SOLIDS.map(function(c){
      return '<button type="button" class="swatch'+(cur===c?" sel":"")+'" data-bg="'+pair[1]+'" data-val="'+c+'" style="background:'+c+'" aria-label="単色 '+c+'"></button>';
    }).join("")
    +'<label class="swCustom"><input type="color" data-bgcolor="'+pair[1]+'" value="'+(isCustom?cur:"#888888")+'">カスタム色</label>';
  });
}
document.querySelectorAll("[data-theme-seg]").forEach(function(seg){
  seg.addEventListener("click",function(e){
    var b=e.target.closest("button[data-tv]"); if(!b) return;
    settings.theme=b.getAttribute("data-tv"); save(SKEY,settings); applyTheme();
  });
});
["bgGridLight","bgGridDark","swRowLight","swRowDark"].forEach(function(id){
  document.getElementById(id).addEventListener("click",function(e){
    var b=e.target.closest("button[data-bg]"); if(!b) return;
    settings[b.getAttribute("data-bg")]=b.getAttribute("data-val");
    save(SKEY,settings); applyTheme(); toast("背景を設定しました");
  });
});
["swRowLight","swRowDark"].forEach(function(id){
  document.getElementById(id).addEventListener("input",function(e){
    var inp=e.target.closest("input[data-bgcolor]"); if(!inp) return;
    settings[inp.getAttribute("data-bgcolor")]=inp.value;
    save(SKEY,settings); applyTheme();
  });
});
if(window.matchMedia){
  var mq=window.matchMedia("(prefers-color-scheme: dark)");
  if(mq.addEventListener) mq.addEventListener("change",function(){ if(settings.theme==="auto") applyTheme(); });
}

/* ---- drawer（MOTIVE実物: プッシュ式＋指追従ドラッグ） ---- */
var drawer=document.getElementById("drawer"), scrim=document.getElementById("scrim");
var drawerIsOpen=false;
/* プッシュ式: ドロワーの開き具合に合わせてメイン画面全体（背景・コンテンツ・タブバー）を右へずらす。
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
}
function clearPush(){var root=document.documentElement.style;root.removeProperty("--push");root.removeProperty("--crr");}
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
  var d=drawer,s=scrim; if(!d||!s)return;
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
  var d=drawer,s=scrim; if(!d||!s)return;
  d.classList.remove("dragging"); s.classList.remove("dragging");
  document.documentElement.classList.remove("ddrag");
  d.style.transform=""; s.style.opacity="";
  drawerCurTx=open?0:-drawerTravel();
  drawerIsOpen=open;
  d.setAttribute("aria-hidden",open?"false":"true");
  if(open){d.classList.add("render");d.classList.add("on");s.classList.add("on");setPushPx(drawerPushMax());document.documentElement.classList.add("dopen");}
  else{d.classList.remove("on");d.classList.remove("render");s.classList.remove("on");clearPush();document.documentElement.classList.remove("dopen");}
}
/* 開閉アニメーション: ボタンタップでも指を離したスナップでも、ドロワーとメイン画面を同じイージングで同期させて滑らせる */
function animateDrawerTo(open,fromTx){
  var d=drawer,s=scrim; if(!d||!s)return;
  if(drawerAnim)cancelAnimationFrame(drawerAnim.raf);
  var T=drawerTravel();
  var target=open?0:-T;
  var from=(typeof fromTx==="number")?fromTx:(drawerCurTx!=null?drawerCurTx:(drawerIsOpen?0:-T));
  drawerIsOpen=open;
  d.setAttribute("aria-hidden",open?"false":"true");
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
function openDrawer(){animateDrawerTo(true);}
function closeDrawer(){animateDrawerTo(false);}
document.getElementById("menuBtn").addEventListener("click",function(){ drawerIsOpen?closeDrawer():openDrawer(); });
document.getElementById("drawer-close").addEventListener("click",closeDrawer);
scrim.addEventListener("click",closeDrawer);
/* 画面のどこからでも右スワイプでドロワーを指追従開閉（MOTIVE実物）。
   開く: メイン画面では開始位置を問わず、右向きで横成分が縦成分を十分上回るドラッグが対象。
   閉じる: 開いている間は画面の全域が対象。どちらも指に追従し、離した位置（と flick の向き）で
   全開／全閉へスナップする。追跡は document の capture フェーズで受ける */
var tsX=0,tsY=0,tsOnTab=false;
var drawerDrag=null;
/* ドロワー幅はドラッグ中不変なのでキャッシュする */
var _dwCache=0;
window.addEventListener("resize",function(){_dwCache=0;});
function drawerW(){if(_dwCache)return _dwCache;var w=drawer?drawer.offsetWidth:0;w=w||Math.min(320,Math.round(window.innerWidth*0.86));_dwCache=w;return w;}
/* 初動対策: 候補ができた touchstart の時点でドロワーを描画状態にし、レイアウトを済ませておく */
function prepDrawerDrag(){
  if(!drawer)return;
  drawer.classList.add("render");
  void drawer.offsetWidth; /* レイアウトをこの時点で確定させる */
  drawerW();
}
/* ドラッグにならなかった候補（タップ・縦スクロール）の後片付け: プリレンダーを畳む */
function clearDrawerPrep(){
  if(drawerIsOpen||drawerDrag||drawerAnim)return;
  if(drawer)drawer.classList.remove("render");
}
function setDrawerDragPos(tx){
  var d=drawer,s=scrim;if(!d||!s||!drawerDrag)return;
  var T=drawerTravel();
  tx=Math.max(-T,Math.min(0,tx));
  drawerDrag.tx=tx;
  applyDrawerTx(tx);
}
function activateDrawerDrag(dx){
  if(!drawerDrag||drawerDrag.active)return;
  drawerDrag.active=true;
  if(drawerAnim){cancelAnimationFrame(drawerAnim.raf);drawerAnim=null;}
  var d=drawer,s=scrim;
  d.classList.add("render");
  d.classList.remove("on"); s.classList.remove("on");
  d.classList.add("dragging"); s.classList.add("dragging");
  document.documentElement.classList.add("ddrag");
  /* 活性化した最初のフレームから、判定までに指が進んだ分も含めた実位置へ直接置く */
  setDrawerDragPos(drawerDrag.baseTx+(dx||0));
}
function finishDrawerDrag(open){
  var d=drawer,s=scrim;if(!d||!s)return;
  var fromTx=drawerDrag?drawerDrag.tx:null;
  drawerDrag=null;
  window.__ddEnd=Date.now(); /* ドラッグ直後のクリック（メニューボタン等）を誤って開閉に使わない */
  animateDrawerTo(open,fromTx);
}
document.addEventListener("touchstart",function(e){
  if(e.touches.length!==1)return; var t=e.touches[0];
  tsX=t.clientX; tsY=t.clientY; tsOnTab=!!e.target.closest("#tabbar");
  drawerDrag=null;
  if(drawerIsOpen){
    /* ドロワー内の入力欄（メール・JSON貼り付け等）の上では閉じドラッグの候補にしない:
       設定フォームの編集・選択・スクロールを妨げないため。それ以外の場所では従来どおり候補にする */
    if(e.target.closest("#drawer input, #drawer textarea, #drawer select")){ drawerDrag=null; return; }
    /* 開いている間は開始位置を問わない: ドロワー内のボタンの上でも、タブバーの上でも、
       右にずれて見えているメイン画面の上でも横ドラッグの候補にする。
       ここでは候補を作るだけで何も横取りしないので、横に動かさないタップは従来通り働く */
    drawerDrag={mode:"close",startX:tsX,startY:tsY,baseTx:0,tx:0,active:false,lastX:tsX,lastT:Date.now(),vx:0};
  }else{
    if(e.target.closest("input,textarea,select"))return;
    /* メイン画面では開始位置を問わない: どこから始めても候補にする（タブバーの上だけはタブ操作専用）。
       実際に開くかどうかは touchmove 側で「横が縦を十分上回る」場合にだけ決める */
    if(!tsOnTab)drawerDrag={mode:"open",startX:tsX,startY:tsY,baseTx:-drawerTravel(),tx:-drawerTravel(),active:false,lastX:tsX,lastT:Date.now(),vx:0};
  }
  /* 候補ができたら指が動き出す前に描画準備を済ませる（初動対策） */
  if(drawerDrag)prepDrawerDrag();
},{passive:true,capture:true});
document.addEventListener("touchmove",function(e){
  if(e.touches.length!==1)return;
  var t=e.touches[0]; if(!t)return;
  if(!drawerDrag)return;
  var dx=t.clientX-drawerDrag.startX, dy=t.clientY-drawerDrag.startY;
  if(!drawerDrag.active){
    var adx=Math.abs(dx), ady=Math.abs(dy);
    if(drawerDrag.mode==="open"){
      /* 開く側は画面のどこからでも始まるため、縦スクロールと競合させないよう厳しめに判定する:
         発火は右向きで横移動が18pxを超え、かつ横が縦の1.6倍を上回るときだけにする */
      if(adx<4&&ady<4)return;
      if(ady>=10&&ady>adx*0.9){drawerDrag=null;clearDrawerPrep();return;}
      if(dx<=0){if(adx>=10){drawerDrag=null;clearDrawerPrep();}return;}
      if(adx<18||adx<ady*1.6)return;
      activateDrawerDrag(dx);
    }else{
      if(adx===0&&ady===0)return; /* まだ指が動いていないときだけ待つ。最初の実移動イベントで即決する */
      if(ady>adx*1.15){drawerDrag=null;clearDrawerPrep();return;} /* 明確に縦方向が主のときだけ通常スクロールに任せる */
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
document.addEventListener("touchcancel",function(){ endDrawerDrag(true); },{passive:true,capture:true});
/* ドラッグを離した直後に発生するクリック（ドロワー内のボタン、スクリム、メニューボタン等）を
   誤作動させない: 追従ドラッグが有効だった指離しから450ms以内のクリックは丸ごと打ち消す */
document.addEventListener("click",function(e){
  if(window.__ddEnd&&Date.now()-window.__ddEnd<450){e.preventDefault();e.stopPropagation();}
},true);
document.addEventListener("touchend",function(){ endDrawerDrag(false); },{passive:true,capture:true});

/* ---- tabs ---- */
function showTab(which){
  currentTab=which;
  ["tasks","autos","points"].forEach(function(k){
    document.getElementById("view-"+k).hidden = which!==k;
    document.getElementById("tab-"+k).setAttribute("aria-selected", which===k?"true":"false");
  });
  window.scrollTo(0,0);
  moveTabInd(false);
}
/* ===== MOTIVE実物: 滑るピル＋シャボン玉（指追従・バネ揺れ・拡大鏡アイコン・長押し） ===== */
var tabbarEl=null, tabIndEl=null;
function moveTabInd(instant){
  if(!tabbarEl||!tabIndEl)return;
  var btn=tabbarEl.querySelector('.tabbtn[data-tab="'+currentTab+'"]');
  if(!btn||!btn.offsetWidth)return;
  tabIndEl.style.width=btn.offsetWidth+"px";
  tabIndEl.style.height=btn.offsetHeight+"px";
  tabIndEl.style.opacity="1";
  if(instant)tabIndEl.classList.add("noanim");
  tabIndEl.style.transform="translate("+btn.offsetLeft+"px,"+btn.offsetTop+"px)";
  if(instant){void tabIndEl.offsetWidth;tabIndEl.classList.remove("noanim");}
}
function initTabBar(){
  tabbarEl=document.getElementById("tabbar"); tabIndEl=document.getElementById("tabInd");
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
      if(t===currentTab)ci=i;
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
    var r=tabbarEl.getBoundingClientRect(), cx=e.clientX-r.left;
    var best=null,bd=Infinity;
    tabbarEl.querySelectorAll(".tabbtn").forEach(function(b){
      var d=Math.abs(b.offsetLeft+b.offsetWidth/2-cx);
      if(d<bd){bd=d;best=b;}
    });
    if(best)showTab(best.getAttribute("data-tab"));
    else moveTabInd(false);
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
      showTab(b.getAttribute("data-tab"));
    });
  });
  window.addEventListener("resize",function(){moveTabInd(true);});
  window.addEventListener("load",function(){moveTabInd(true);});
  moveTabInd(true);
}
/* ドロワー内のタブナビゲーションは廃止（設定はドロワーに集約、画面切替はタブバーのみ） */

/* ---- settings: Muse email ---- */
var mailInput=document.getElementById("set-mail");
mailInput.value=settings.museEmail;
document.getElementById("btn-save-mail").addEventListener("click",function(){
  var v=mailInput.value.trim();
  var st=document.getElementById("mail-save-status");
  if(!v || v.indexOf("@")<1){ st.textContent="メールアドレスの形式を確認してください。"; return; }
  settings.museEmail=v; save(SKEY,settings);
  st.textContent="保存しました";
  renderStats(); toast("保存しました");
});

/* ---- tasks ---- */
var catSel=document.getElementById("f-cat"), fcatSel=document.getElementById("fcat");
CATS.forEach(function(c){ catSel.innerHTML+='<option>'+esc(c)+'</option>'; fcatSel.innerHTML+='<option>'+esc(c)+'</option>'; });

function renderTasks(){
  var q=document.getElementById("q").value.trim().toLowerCase();
  var cat=fcatSel.value;
  var list=tasks.filter(function(t){
    if(statusFilter==="Muse"){ if(!t.Muse||t.status==="完了") return false; }
    else if(statusFilter && t.status!==statusFilter) return false;
    if(cat && t.cat!==cat) return false;
    if(q && (t.title+" "+(t.memo||"")).toLowerCase().indexOf(q)<0) return false;
    return true;
  });
  var order={"高":0,"中":1,"低":2};
  list.sort(function(a,b){
    if((a.status==="完了")!==(b.status==="完了")) return a.status==="完了"?1:-1;
    if((a.due||"9999")!==(b.due||"9999")) return (a.due||"9999")<(b.due||"9999")?-1:1;
    return (order[a.pri]||1)-(order[b.pri]||1);
  });
  var el=document.getElementById("task-list");
  if(!list.length){ el.innerHTML='<div class="empty">タスクはありません</div>'; renderStats(); return; }
  el.innerHTML=list.map(function(t){
    var cls=t.status==="完了"?"done":(t.status==="進行中"?"doing":"");
    var stBadge=t.status==="完了"?'<span class="badge b-done">完了</span>':(t.status==="進行中"?'<span class="badge b-doing">進行中</span>':'<span class="badge b-todo">未着手</span>');
    var priBadge=t.pri==="高"?'<span class="badge b-high">優先度 高</span>':(t.pri==="低"?'<span class="badge b-low">優先度 低</span>':'<span class="badge b-mid">優先度 中</span>');
    var nextBtn=t.status==="未着手"?'<button data-act="doing" data-id="'+t.id+'">進行中にする</button>':(t.status==="進行中"?'<button data-act="todo" data-id="'+t.id+'">未着手に戻す</button>':'<button data-act="todo" data-id="'+t.id+'">再開する</button>');
    return '<article class="task glass '+cls+'">'
      +'<div class="t-top"><button class="done-btn" data-act="toggle" data-id="'+t.id+'" aria-label="完了切り替え">✓</button>'
      +'<div class="t-main"><div class="t-title">'+esc(t.title)+'</div>'
      +(t.memo?'<div class="t-memo">'+esc(t.memo)+'</div>':"")
      +'<div class="t-meta"><span class="badge b-cat">'+esc(t.cat)+'</span>'+stBadge+priBadge
      +(t.due?'<span class="badge b-due'+(isOver(t)?" over":"")+'">期限 '+fmtDue(t.due)+(isOver(t)?"・過ぎています":"")+'</span>':"")
      +(t.Muse?'<span class="badge b-claude">Museに任せる</span>':"")
      +'</div></div></div>'
      +'<div class="t-actions">'+nextBtn+'<button data-act="edit" data-id="'+t.id+'">編集</button><button class="danger" data-act="del" data-id="'+t.id+'">削除</button></div>'
      +'</article>';
  }).join("");
  renderStats();
}
document.getElementById("task-list").addEventListener("click",function(e){
  var b=e.target.closest("button[data-act]"); if(!b) return;
  var id=b.getAttribute("data-id"), act=b.getAttribute("data-act");
  var t=tasks.filter(function(x){return x.id===id;})[0]; if(!t) return;
  if(act==="toggle"){ t.status=(t.status==="完了")?"未着手":"完了"; }
  else if(act==="doing"){ t.status="進行中"; }
  else if(act==="todo"){ t.status="未着手"; }
  else if(act==="del"){ if(b.getAttribute("data-arm")!=="1"){ b.setAttribute("data-arm","1"); b.textContent="本当に削除？"; return; } tasks=tasks.filter(function(x){return x.id!==id;}); save(TKEY,tasks); renderTasks(); return; }
  else if(act==="edit"){ openForm(t); return; }
  save(TKEY,tasks); renderTasks();
});
document.getElementById("q").addEventListener("input",renderTasks);
fcatSel.addEventListener("change",renderTasks);
document.getElementById("status-filters").addEventListener("click",function(e){
  var b=e.target.closest(".chip"); if(!b) return;
  statusFilter=b.getAttribute("data-s");
  this.querySelectorAll(".chip").forEach(function(c){ c.setAttribute("aria-pressed", c===b?"true":"false"); });
  renderTasks();
});

/* form */
var panel=document.getElementById("task-form-panel");
function openForm(t){
  editingId=t?t.id:null;
  document.getElementById("form-title").textContent=t?"タスクを編集":"タスクを追加";
  document.getElementById("f-title").value=t?t.title:"";
  document.getElementById("f-cat").value=t?t.cat:"その他";
  document.getElementById("f-due").value=t?(t.due||""):"";
  document.getElementById("f-pri").value=t?t.pri:"中";
  document.getElementById("f-status").value=t?t.status:"未着手";
  document.getElementById("f-memo").value=t?(t.memo||""):"";
  document.getElementById("f-Muse").checked=t?!!t.Muse:false;
  panel.hidden=false; panel.scrollIntoView({behavior:"smooth",block:"start"});
}
document.getElementById("btn-new").addEventListener("click",function(){ openForm(null); });
document.getElementById("form-cancel").addEventListener("click",function(){ panel.hidden=true; });
document.getElementById("task-form").addEventListener("submit",function(e){
  e.preventDefault();
  var data={ title:document.getElementById("f-title").value.trim(),
    cat:document.getElementById("f-cat").value, due:document.getElementById("f-due").value,
    pri:document.getElementById("f-pri").value, status:document.getElementById("f-status").value,
    memo:document.getElementById("f-memo").value.trim(), Muse:document.getElementById("f-Muse").checked };
  if(!data.title) return;
  if(editingId){ tasks=tasks.map(function(t){ return t.id===editingId? Object.assign({},t,data) : t; }); }
  else{ data.id="t"+Date.now(); tasks.unshift(data); }
  save(TKEY,tasks); panel.hidden=true; renderTasks();
});

/* ---- automations ---- */
function collectMemos(){
  var out=[];
  autos.forEach(function(g){ g.items.forEach(function(a){ if(a.memo && a.memo.trim()) out.push({group:g.group,name:a.name,memo:a.memo.trim()}); }); });
  points.programs.forEach(function(p){ if(p.memo && p.memo.trim()) out.push({group:"ポイント",name:p.name,memo:p.memo.trim()}); });
  if(points.watch && points.watch.memo && points.watch.memo.trim()) out.push({group:"ポイント",name:"ポイント失効ウォッチ",memo:points.watch.memo.trim()});
  return out;
}
function memosToText(){
  var list=collectMemos();
  if(!list.length) return "";
  var lines=["【MY DESK：自動化への修正依頼メモ】",""];
  list.forEach(function(m){ lines.push("■ "+m.group+" ／ "+m.name); lines.push(m.memo); lines.push(""); });
  return lines.join("\n");
}
function memoBlock(a){
  var hasMemo=!!(a.memo && a.memo.trim());
  return hasMemo
    ? '<div class="a-memo"><div class="a-memo-label">メモ</div><div class="a-memo-body">'+esc(a.memo)+'</div></div>'
    : '<div class="a-memo"><div class="a-memo-empty">メモなし</div></div>';
}
function statusOptions(cur){
  var list=STATUSES.slice();
  if(list.indexOf(cur)<0) list.push(cur);
  return list.map(function(s){ return '<option'+(s===cur?" selected":"")+'>'+esc(s)+'</option>'; }).join("");
}
function renderAutos(){
  var el=document.getElementById("auto-list");
  var html="";
  autos.forEach(function(g){
    var items=g.items.filter(function(a){ return !envFilter||a.env===envFilter; });
    if(!items.length) return;
    html+='<div class="group-title">'+esc(g.group)+'</div>';
    html+=items.map(function(a){
      var hasMemo=!!(a.memo && a.memo.trim());
      return '<article class="auto glass" id="auto-'+a.id+'"><div class="a-top"><div class="a-name">'+esc(a.name)+'</div>'
        +'<span class="badge st-'+esc(a.status)+'">'+esc(a.status)+'</span></div>'
        +'<div class="a-desc">'+esc(a.desc)+'</div>'
        +'<div class="a-meta"><span class="badge b-env">'+esc(a.env)+'</span>'
        +(a.sched?'<span class="badge b-sched">'+esc(a.sched)+'</span>':"")
        +(a.next?'<span class="badge b-sched">'+esc(a.next)+'</span>':"")
        +(hasMemo?'<span class="badge b-memo">メモあり</span>':"")+'</div>'
        + memoBlock(a)
        +'<div class="t-actions"><button data-aact="edit" data-id="'+a.id+'">編集</button><button data-aact="edit" data-id="'+a.id+'">メモ</button></div>'
        +'<div class="a-edit"><div class="grid2"><div class="field"><label>状態</label><select data-f="status">'+statusOptions(a.status)+'</select></div>'
        +'<div class="field"><label>次回・補足</label><input data-f="next" value="'+esc(a.next||"")+'" placeholder="例: 次回 12/1 17:40"></div></div>'
        +'<div class="field"><label>メモ</label><textarea class="a-memo-input" data-f="memo" rows="5" placeholder="直してほしいことなど">'+esc(a.memo||"")+'</textarea></div>'
        +'<div style="display:flex;gap:8px"><button class="primary" data-aact="save" data-id="'+a.id+'" style="flex:1">保存</button>'
        +'<button class="ghost" data-aact="cancel" data-id="'+a.id+'">キャンセル</button></div></div></article>';
    }).join("");
  });
  el.innerHTML=html||'<div class="empty">この環境の自動化はありません。</div>';
  renderStats();
}
function findAuto(id){ var f=null; autos.forEach(function(g){ g.items.forEach(function(a){ if(a.id===id) f=a; }); }); return f; }
document.getElementById("auto-list").addEventListener("click",function(e){
  var b=e.target.closest("button[data-aact]"); if(!b) return;
  var id=b.getAttribute("data-id"), card=document.getElementById("auto-"+id), a=findAuto(id); if(!a||!card) return;
  var act=b.getAttribute("data-aact");
  if(act==="edit"){ card.classList.add("editing"); }
  else if(act==="cancel"){ card.classList.remove("editing"); }
  else if(act==="save"){
    a.status=card.querySelector('[data-f="status"]').value;
    a.next=card.querySelector('[data-f="next"]').value.trim();
    var memoEl=card.querySelector('[data-f="memo"]');
    if(memoEl) a.memo=memoEl.value;
    save(AKEY,autos); renderAutos();
    var nc=document.getElementById("auto-"+id); if(nc) nc.scrollIntoView({block:"center"});
  }
});
document.getElementById("btn-mail-memos").addEventListener("click",function(){
  var status=document.getElementById("memo-copy-status");
  var text=memosToText();
  if(!text){ status.textContent="メモがありません"; return; }
  var subject="【MY DESK】自動化への修正依頼メモ";
  var href="mailto:"+encodeURIComponent(settings.museEmail)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(text);
  status.textContent="メールアプリを開きます";
  var link=document.createElement("a"); link.href=href; link.style.display="none";
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
});
document.getElementById("btn-copy-memos").addEventListener("click",function(){
  var status=document.getElementById("memo-copy-status");
  var text=memosToText();
  if(!text){ status.textContent="メモがありません"; return; }
  function done(){ status.textContent="コピーしました"; }
  function fallback(){
    var ta=document.createElement("textarea"); ta.value=text; ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); done(); }catch(e){ status.textContent="コピーできませんでした"; }
    document.body.removeChild(ta);
  }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(done,fallback); } else { fallback(); }
});
document.getElementById("btn-download-memos").addEventListener("click",function(){
  var status=document.getElementById("memo-copy-status");
  var text=memosToText();
  if(!text){ status.textContent="メモがありません"; return; }
  var blob=new Blob([text],{type:"text/plain;charset=utf-8"});
  var url=URL.createObjectURL(blob);
  var link=document.createElement("a"); link.href=url; link.download="claude-memo.txt";
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(function(){ URL.revokeObjectURL(url); },1000);
  status.textContent="保存しました";
});
document.getElementById("env-filters").addEventListener("click",function(e){
  var b=e.target.closest(".chip"); if(!b) return;
  envFilter=b.getAttribute("data-e");
  this.querySelectorAll(".chip").forEach(function(c){ c.setAttribute("aria-pressed", c===b?"true":"false"); });
  renderAutos();
});

/* ---- points ---- */
function renderPoints(){
  document.getElementById("points-asof").textContent=(points.asOf||"2026-11-30")+" 時点の確認値";
  var progs=points.programs.slice().sort(function(a,b){
    var ea=pointEarliest(a), eb=pointEarliest(b);
    var da=ea?daysUntil(ea.date):null, db=eb?daysUntil(eb.date):null;
    if(da===null && db===null) return 0;
    if(da===null) return 1;
    if(db===null) return -1;
    return da-db;
  });
  /* 失効アラート（60日以内） */
  var alertHtml="";
  progs.forEach(function(p){
    pointExpiries(p).forEach(function(e){
      var d=daysUntil(e.date);
      if(d!==null && d<=60 && d>=0){
        alertHtml+='<div class="p-alert"><span class="big">'+esc(p.name)+'： '+esc(e.label||"ポイント")+(e.points!=null?(" "+e.points+" pt"):"")+' が あと'+d+'日</span><br>'
          +esc(fmtDateJP(e.date))+' に失効します。期限までに使い切るのがおすすめです。</div>';
      }
    });
  });
  document.getElementById("point-alert").innerHTML=alertHtml;
  document.getElementById("point-list").innerHTML=progs.map(function(p){
    var hasMemo=!!(p.memo && p.memo.trim());
    var rows=(p.rows||[]).map(function(r){ return '<div class="p-row"><span class="k">'+esc(r.k)+'</span><span class="v">'+esc(r.v)+'</span></div>'; }).join("");
    return '<article class="pcard glass" id="point-'+p.id+'"><div class="a-top"><div class="a-name">'+esc(p.name)+'</div>'
      +'<span class="badge st-'+esc(p.status)+'">'+esc(p.status)+'</span></div>'
      +'<div class="a-desc">'+esc(p.brand||"")+'</div>'
      +(p.note?'<div class="a-desc">'+esc(p.note)+'</div>':"")
      +'<div class="p-balance">'+(p.balance==null?"—":Number(p.balance).toLocaleString("ja-JP"))+'<span>'+esc(p.unit||"pt")+'</span></div>'
      +(pointExpiries(p).map(function(e){ return '<div class="a-meta"><span class="badge b-sched">'+esc(e.label||"失効予定")+(e.points!=null?(" "+e.points+" pt"):"")+'： '+esc(fmtDateJP(e.date))+'</span>'+daysBadge(e.date)+'</div>'; }).join(""))
      +(rows?'<div class="p-rows">'+rows+'</div>':"")
      + memoBlock(p)
      +'<div class="t-actions"><button data-pact="edit" data-id="'+p.id+'">編集</button><button data-pact="edit" data-id="'+p.id+'">メモ</button></div>'
      +'<div class="a-edit"><div class="field"><label>状態</label><select data-f="status">'+statusOptions(p.status)+'</select></div>'
      +'<div class="field"><label>メモ</label><textarea class="a-memo-input" data-f="memo" rows="4" placeholder="直してほしいことなど">'+esc(p.memo||"")+'</textarea></div>'
      +'<div style="display:flex;gap:8px"><button class="primary" data-pact="save" data-id="'+p.id+'" style="flex:1">保存</button>'
      +'<button class="ghost" data-pact="cancel" data-id="'+p.id+'">キャンセル</button></div></div></article>';
  }).join("");
  /* ウォッチカード */
  var w=points.watch||{};
  var wMemo=!!(w.memo && w.memo.trim());
  document.getElementById("watch-card").innerHTML=
    '<article class="pcard glass" id="point-watch"><div class="a-top"><div class="a-name">ポイント失効ウォッチ</div>'
    +'<span class="badge st-'+esc(w.status||"稼働中")+'">'+esc(w.status||"稼働中")+'</span></div>'
    +'<div class="a-desc">'+esc(w.desc||"")+'</div>'
    +'<div class="a-meta"><span class="badge b-env">キャリアメール</span>'
    +(w.sched?'<span class="badge b-sched">'+esc(w.sched)+'</span>':"")
    +(w.lastCheck?'<span class="badge b-sched">直近チェック '+esc(w.lastCheck)+'</span>':"")
    +(wMemo?'<span class="badge b-memo">メモあり</span>':"")+'</div>'
    +(w.verdict?'<div class="a-memo"><div class="a-memo-label">直近の判定記録</div><div class="a-memo-body">'+esc(w.verdict)+'</div></div>':"")
    +(w.mizuho?'<div class="a-memo"><div class="a-memo-label">みずほカード</div><div class="a-memo-body"><span class="badge st-未連携">未連携</span> '+esc(w.mizuho)+'。連携したらウォッチ対象に加わります。</div></div>':"")
    + memoBlock(w)
    +'<div class="t-actions"><button data-wact="edit">編集</button><button data-wact="edit">メモ</button></div>'
    +'<div class="a-edit"><div class="field"><label>状態</label><select data-f="status">'+statusOptions(w.status||"稼働中")+'</select></div>'
    +'<div class="field"><label>メモ</label><textarea class="a-memo-input" data-f="memo" rows="4" placeholder="直してほしいことなど">'+esc(w.memo||"")+'</textarea></div>'
    +'<div style="display:flex;gap:8px"><button class="primary" data-wact="save" style="flex:1">保存</button>'
    +'<button class="ghost" data-wact="cancel">キャンセル</button></div></div></article>';
  renderStats();
}
function findPoint(id){ var f=null; points.programs.forEach(function(p){ if(p.id===id) f=p; }); return f; }
document.getElementById("point-list").addEventListener("click",function(e){
  var b=e.target.closest("button[data-pact]"); if(!b) return;
  var id=b.getAttribute("data-id"), card=document.getElementById("point-"+id), p=findPoint(id); if(!p||!card) return;
  var act=b.getAttribute("data-pact");
  if(act==="edit"){ card.classList.add("editing"); }
  else if(act==="cancel"){ card.classList.remove("editing"); }
  else if(act==="save"){
    p.status=card.querySelector('[data-f="status"]').value;
    p.memo=card.querySelector('[data-f="memo"]').value;
    save(PKEY,points); renderPoints(); toast("保存しました");
  }
});
document.getElementById("watch-card").addEventListener("click",function(e){
  var b=e.target.closest("button[data-wact]"); if(!b) return;
  var card=document.getElementById("point-watch"); if(!card) return;
  var act=b.getAttribute("data-wact");
  if(act==="edit"){ card.classList.add("editing"); }
  else if(act==="cancel"){ card.classList.remove("editing"); }
  else if(act==="save"){
    points.watch.status=card.querySelector('[data-f="status"]').value;
    points.watch.memo=card.querySelector('[data-f="memo"]').value;
    save(PKEY,points); renderPoints(); toast("保存しました");
  }
});

/* ---- データ連携（muse-task-data JSON のインポート／エクスポート） ---- */
function seedAutoItem(id){ var f=null; SEED_AUTOS.forEach(function(g){ g.items.forEach(function(a){ if(a.id===id) f=a; }); }); return f; }
function seedPointProg(id){ var f=null; SEED_POINTS.programs.forEach(function(p){ if(p.id===id) f=p; }); return f; }
function fmtUpdatedAt(v){
  if(!v) return "日時不明";
  var d=new Date(v);
  if(isNaN(d.getTime())) return String(v);
  try{ return d.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}); }catch(e){ return String(v); }
}
function nowISOJST(){ return new Date(Date.now()+9*60*60*1000).toISOString().replace("Z","+09:00"); }
function setDataStatus(msg,isErr){
  var el=document.getElementById("data-status");
  el.textContent=msg; el.classList.toggle("err",!!isErr);
}
function applyImportData(obj){
  if(!obj || typeof obj!=="object" || Array.isArray(obj)){
    return {ok:false,error:"JSONの形式が違います。オブジェクト形式のデータを貼ってください。"};
  }
  if(obj.schema!=="muse-task-data"){
    return {ok:false,error:"schema が \"muse-task-data\" ではありません（受け取った schema: "+(obj.schema===undefined?"なし":String(obj.schema))+"）。Muse の連携JSONを取り込んでください。"};
  }
  var counts={tasks:0,autos:0,points:0}, touched=[];
  /* tasks: IDでマージ（同じIDはJSONが優先、アプリ側だけのタスクは残す） */
  if(Array.isArray(obj.tasks)){
    obj.tasks.forEach(function(st){
      if(!st || typeof st!=="object" || !st.id || !st.title) return;
      var nt={ id:String(st.id), title:String(st.title),
        cat:(typeof st.category==="string"&&st.category)?st.category:"その他",
        due:(typeof st.due==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(st.due))?st.due:"",
        pri:["高","中","低"].indexOf(st.priority)>=0?st.priority:"中",
        status:["未着手","進行中","完了"].indexOf(st.status)>=0?st.status:"未着手",
        memo:(typeof st.memo==="string")?st.memo:"", Muse:!!st.delegate };
      var idx=-1; tasks.forEach(function(t,i){ if(t.id===nt.id) idx=i; });
      if(idx>=0) tasks[idx]=nt; else tasks.push(nt);
      counts.tasks++;
    });
    if(counts.tasks){ save(TKEY,tasks); touched.push("タスク "+counts.tasks+"件"); }
  }
  /* autos: JSONの内容で置き換え（表示用の補足情報は同IDの既存／シードから引き継ぐ） */
  if(Array.isArray(obj.autos)){
    var groups=[], gmap={};
    obj.autos.forEach(function(sa){
      if(!sa || typeof sa!=="object" || !sa.id || !sa.name) return;
      var prev=findAuto(String(sa.id)) || seedAutoItem(String(sa.id)) || {};
      var item={ id:String(sa.id), name:String(sa.name), env:prev.env||"",
        status:(typeof sa.status==="string"&&sa.status)?sa.status:"稼働中",
        sched:prev.sched||"", desc:prev.desc||"", next:prev.next||"",
        memo:(typeof sa.memo==="string")?sa.memo:"" };
      var gname=(typeof sa.group==="string"&&sa.group)?sa.group:"その他";
      if(!gmap[gname]){ gmap[gname]={group:gname,items:[]}; groups.push(gmap[gname]); }
      gmap[gname].items.push(item); counts.autos++;
    });
    if(counts.autos){ autos=groups; save(AKEY,autos); touched.push("自動化 "+counts.autos+"件"); }
  }
  /* points: JSONの内容で置き換え（ウォッチカードは維持） */
  if(Array.isArray(obj.points)){
    var progs=[];
    obj.points.forEach(function(sp){
      if(!sp || typeof sp!=="object" || !sp.id || !sp.name) return;
      var prev=findPoint(String(sp.id)) || seedPointProg(String(sp.id)) || {};
      var exps=[];
      if(Array.isArray(sp.expiries)) sp.expiries.forEach(function(e){
        if(e && typeof e.date==="string" && /^\d{4}-\d{2}-\d{2}$/.test(e.date))
          exps.push({date:e.date,points:(typeof e.points==="number")?e.points:null,label:(typeof e.label==="string")?e.label:""});
      });
      var earliest=null; exps.forEach(function(e){ if(!earliest||e.date<earliest.date) earliest=e; });
      var rows=prev.rows||null;
      if(!rows) rows=exps.map(function(e){ return {k:e.label||"有効期限",v:fmtDateJP(e.date)+(e.points!=null?(" ／ "+e.points+" pt"):"")}; });
      progs.push({ id:String(sp.id), name:String(sp.name), brand:prev.brand||"",
        balance:(typeof sp.balance==="number")?sp.balance:null,
        unit:(typeof sp.unit==="string"&&sp.unit)?sp.unit:"pt",
        note:(typeof sp.note==="string")?sp.note:"", expiries:exps, rows:rows,
        expiry:earliest?earliest.date:"", expiryLabel:earliest?(earliest.label+(earliest.points!=null?(" "+earliest.points+" pt"):"")):"",
        status:(typeof sp.status==="string"&&sp.status)?sp.status:"連携中",
        memo:(typeof sp.memo==="string")?sp.memo:"" });
      counts.points++;
    });
    if(counts.points){
      var asOf=points.asOf;
      if(typeof obj.updatedAt==="string" && /^\d{4}-\d{2}-\d{2}/.test(obj.updatedAt)) asOf=obj.updatedAt.slice(0,10);
      points={asOf:asOf,programs:progs,watch:points.watch||JSON.parse(JSON.stringify(SEED_POINTS.watch))};
      save(PKEY,points); touched.push("ポイント "+counts.points+"件");
    }
  }
  /* settings.museEmail */
  var mailChanged=false;
  if(obj.settings && typeof obj.settings.museEmail==="string" && obj.settings.museEmail.indexOf("@")>0){
    settings.museEmail=obj.settings.museEmail.trim(); save(SKEY,settings);
    mailInput.value=settings.museEmail; mailChanged=true;
  }
  if(!touched.length && !mailChanged){
    return {ok:false,error:"取り込める項目がありませんでした（tasks / autos / points のいずれも含まれていません）。内容を確認してください。"};
  }
  renderTasks(); renderAutos(); renderPoints(); renderStats();
  return {ok:true,summary:"取り込みました："+touched.join("・")+"を更新（データ日時："+fmtUpdatedAt(obj.updatedAt)+"）"};
}
function applyImportText(text){
  var obj;
  try{ obj=JSON.parse(text); }
  catch(e){ return {ok:false,error:"JSONとして読み取れませんでした（"+e.message+"）。貼り付け内容を確認してください。"}; }
  return applyImportData(obj);
}
function reportImport(res){
  if(res.ok){ setDataStatus(res.summary,false); toast("データを取り込みました"); }
  else setDataStatus(res.error,true);
}
document.getElementById("btn-import-json").addEventListener("click",function(){
  var txt=document.getElementById("import-json").value.trim();
  if(!txt){ setDataStatus("JSONが貼り付けられていません。欄に貼ってから押してください。",true); return; }
  reportImport(applyImportText(txt));
});
document.getElementById("file-json").addEventListener("change",function(){
  var f=this.files && this.files[0];
  this.value="";
  if(!f) return;
  var reader=new FileReader();
  reader.onload=function(){ reportImport(applyImportText(String(reader.result||""))); };
  reader.onerror=function(){ setDataStatus("ファイルを読めませんでした。別のファイルで試してください。",true); };
  reader.readAsText(f);
});
document.getElementById("btn-fetch-json").addEventListener("click",function(){
  setDataStatus("muse-data.json を読み込んでいます…",false);
  if(!window.fetch){ setDataStatus("この環境では自動読み込みが使えません。ファイル選択か貼り付けで取り込んでください。",true); return; }
  fetch("muse-data.json",{cache:"no-store"}).then(function(r){
    if(!r.ok) throw new Error("HTTP "+r.status);
    return r.text();
  }).then(function(txt){
    var obj=null;
    try{ obj=JSON.parse(txt); }catch(e){ obj=null; }
    if(!obj){
      setDataStatus("muse-data.json を読み込めませんでした。この環境にはまだファイルが置かれていないようです。ファイル選択か貼り付けでも取り込めます。",true);
      return;
    }
    reportImport(applyImportData(obj));
  }).catch(function(){
    setDataStatus("muse-data.json を読み込めませんでした。この環境にはまだファイルが置かれていないようです（デプロイ先でアプリの隣に置くと読み込めます）。ファイル選択か貼り付けでも取り込めます。",true);
  });
});
function buildExportData(){
  var flatAutos=[];
  autos.forEach(function(g){ g.items.forEach(function(a){
    flatAutos.push({id:a.id,group:g.group,name:a.name,status:a.status,memo:a.memo||""});
  }); });
  return {
    schema:"muse-task-data", version:1, updatedAt:nowISOJST(),
    tasks:tasks.map(function(t){
      return {id:t.id,title:t.title,category:t.cat,due:t.due?t.due:null,priority:t.pri,status:t.status,memo:t.memo||"",delegate:!!t.Muse};
    }),
    autos:flatAutos,
    points:points.programs.map(function(p){
      var exps=pointExpiries(p).map(function(e){ return {date:e.date,points:(typeof e.points==="number")?e.points:null,label:e.label||""}; });
      var note=p.note||"";
      if(!note && p.rows && p.rows.length) note=p.rows.map(function(r){ return r.k+"："+r.v; }).join(" / ");
      return {id:p.id,name:p.name,balance:(p.balance===undefined?null:p.balance),unit:p.unit||"pt",note:note,expiries:exps,status:p.status,memo:p.memo||""};
    }),
    settings:{museEmail:settings.museEmail}
  };
}
function exportText(){ return JSON.stringify(buildExportData(),null,2); }
document.getElementById("btn-export-dl").addEventListener("click",function(){
  var blob=new Blob([exportText()],{type:"application/json;charset=utf-8"});
  var url=URL.createObjectURL(blob);
  var link=document.createElement("a"); link.href=url; link.download="muse-data.json";
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(function(){ URL.revokeObjectURL(url); },1000);
  setDataStatus("muse-data.json を書き出しました。Muse に渡すと正本データに取り込めます。",false);
});
document.getElementById("btn-export-copy").addEventListener("click",function(){
  var text=exportText();
  function done(){ setDataStatus("JSONをコピーしました",false); toast("JSONをコピーしました"); }
  function fallback(){
    var ta=document.createElement("textarea"); ta.value=text; ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); done(); }catch(e){ setDataStatus("コピーできませんでした",true); }
    document.body.removeChild(ta);
  }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(done,fallback); } else { fallback(); }
});

/* ---- init ---- */
applyTheme();
showTab("tasks");
initTabBar();
renderTasks(); renderAutos(); renderPoints();
/* PWA: 単一ファイルで完結する範囲の manifest を blob で動的生成し、スプラッシュを消す */
(function initPWA(){
  try{
    var iconSvg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><rect width='512' height='512' rx='96' fill='#171922'/><path d='M140 268l72 72 160-176' stroke='#3ec79f' stroke-width='44' fill='none' stroke-linecap='round' stroke-linejoin='round'/></svg>";
    var manifest={name:"MY DESK",short_name:"MY DESK",lang:"ja",start_url:".",scope:".",display:"standalone",background_color:"#0b0c10",theme_color:"#0b0c10",icons:[{src:"data:image/svg+xml,"+encodeURIComponent(iconSvg),sizes:"any",type:"image/svg+xml",purpose:"any"}]};
    var blob=new Blob([JSON.stringify(manifest)],{type:"application/json"});
    var link=document.createElement("link"); link.rel="manifest"; link.href=URL.createObjectURL(blob);
    document.head.appendChild(link);
  }catch(e){}
  var sp=document.getElementById("splash");
  if(sp){ setTimeout(function(){ sp.classList.add("hide"); setTimeout(function(){ if(sp.parentNode) sp.parentNode.removeChild(sp); },450); },350); }
})();
})();
