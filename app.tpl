<!doctype html><html lang="zh-Hant"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=theme-color content="#141619"><link rel=manifest href="manifest.webmanifest"><link rel=icon href="icon-192.png"><title>穿搭日記｜Closet Studio Template</title>
<style>
:root{--bg:#f6f4ef;--surface:#ffffff;--surface-2:#edeae1;--studio:#ffffff;--ink:#141619;--muted:#5e646e;--line:#e2dfd6;--accent:#c4532c;--primary:#141619;--primary-ink:#ffffff;--shadow:0 10px 30px rgba(20,22,25,.06);--mono:ui-monospace,"Cascadia Mono","Consolas",monospace}
html.dark{--bg:#0e1014;--surface:#161a21;--surface-2:#202631;--studio:#ffffff;--ink:#f3f1ec;--muted:#98a0ad;--line:#29303d;--accent:#e3734a;--primary:#f3f1ec;--primary-ink:#141619;--shadow:0 16px 40px rgba(0,0,0,.45)}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--ink)}
body{margin:auto;max-width:1160px;padding:0 4% 64px;color:var(--ink);background:var(--bg);font:15px/1.65 "Segoe UI","Microsoft JhengHei",sans-serif;text-wrap:pretty}
button,input,select,textarea{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:7px 12px;min-height:44px;max-width:100%}
button,select,summary{cursor:pointer}
button:hover,summary:hover{background:var(--surface-2)}
button:focus-visible,:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button:disabled{opacity:.48;cursor:default}
header,nav,.row,.bar,footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,.bar{justify-content:space-between}
header{position:sticky;top:0;z-index:10;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--line);margin:0 -4% 18px;padding:12px 4%}
.brand{display:flex;align-items:center;gap:10px}
h1{font-size:20px;letter-spacing:.02em;margin:0}
.tag{font:600 11px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;padding:5px 8px;border:1px solid var(--line);border-radius:999px;color:var(--muted)}
nav{background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:3px;gap:2px}
nav button{border:none;border-radius:999px;padding:6px 14px;min-height:38px;background:transparent;font-weight:600;color:var(--muted)}
nav button[aria-pressed=true]{background:var(--primary);color:var(--primary-ink)}
.theme-btn{border-radius:999px;min-height:38px;padding:6px 12px;font:600 12px/1 var(--mono)}
h2{font-size:26px;margin:0;letter-spacing:-.01em}
h3{font-size:16px;margin:22px 0 8px;display:flex;align-items:center;gap:8px}
small,.muted,footer{font-size:13px;color:var(--muted)}
strong,.warn{color:var(--accent)}
.plain{border-color:transparent;background:transparent}
.switch{display:flex;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:3px;gap:4px;margin-bottom:14px}
.switch button{flex:1;border:none;border-radius:9px;min-height:40px;font-weight:700;color:var(--muted);background:transparent}
.switch .on{background:var(--primary);color:var(--primary-ink)}
.week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:10px 0 18px}
.week button{border-radius:12px;font-size:16px;line-height:1.25;padding:8px 0;background:var(--surface)}
.week span{display:block;font-size:12px;color:var(--muted)}
.week b{display:block;height:5px;width:5px;margin:4px auto 0;border-radius:50%}
.marked b{background:var(--accent)}
.week .sel{background:var(--primary);color:var(--primary-ink);border-color:var(--primary)}
.week .sel span{color:color-mix(in srgb,var(--primary-ink) 75%,transparent)}
.main{background:var(--primary);color:var(--primary-ink);border-color:var(--primary);flex:1;font-weight:700}
.main:hover{opacity:.9;background:var(--primary)}
.look{display:grid;grid-template-columns:46% 1fr;gap:28px;align-items:start;margin:14px 0 26px}
.stage{position:relative;display:flex;align-items:center;justify-content:center;touch-action:pan-y;background:var(--studio);border:1px solid var(--line);border-radius:20px;padding:20px 16px;box-shadow:var(--shadow);overflow:hidden;min-height:420px;background-image:radial-gradient(#d5d0c5 1px,transparent 1px);background-size:18px 18px}
.stage::before{content:attr(data-mark);position:absolute;inset:auto 0 18%;text-align:center;font:800 clamp(44px,7vw,86px)/.95 var(--mono);letter-spacing:.06em;color:#141619;opacity:.045;pointer-events:none;white-space:nowrap;overflow:hidden}
.stage button{position:absolute;font-size:26px;background:rgba(255,255,255,.92);color:#141619;border:1px solid #d7d3c8;border-radius:999px;width:44px;height:44px;padding:0;line-height:1;box-shadow:0 4px 12px rgba(0,0,0,.08)}
.prev{left:12px}.next{right:12px}
.look-panel{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:var(--shadow)}
.meta-pill{display:inline-flex;align-items:center;gap:6px;font:600 12px/1 var(--mono);color:var(--muted);letter-spacing:.04em;margin-bottom:6px}
.look-panel p{margin:6px 0 14px;color:var(--muted)}
.piece{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);border-radius:0;min-height:58px;padding:8px 4px;background:transparent}
.piece:hover{background:var(--surface-2)}
.piece small{min-width:34px;font-size:12px}
.piece strong{font-size:12px;margin-left:auto;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--accent) 12%,transparent)}
.thumb{width:46px;height:52px;object-fit:contain;background:var(--studio);border-radius:8px;padding:2px;flex-shrink:0}
.actions{display:flex;gap:10px;margin-top:16px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:10px;margin-bottom:18px}
.gallery button{padding:8px 6px;border-radius:14px;font-size:12px;font-weight:600;display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--surface)}
.gallery .flat{height:132px;margin:auto;background-color:var(--studio);border-radius:10px;padding:4px}
.gallery .active{border:2px solid var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 18%,transparent)}
.line,summary{padding:12px 0;border-bottom:1px solid var(--line)}
.line{display:flex;align-items:center;gap:12px}.line>div{flex:1;overflow-wrap:anywhere;min-width:0}
.pic{border:0;padding:0;background:var(--studio);border-radius:12px}
.pic img{height:66px;width:60px;object-fit:contain}
.spotlight{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:12px 16px;margin-bottom:14px}
.closet-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0 6px}
.closet-bar .chips{display:flex;flex-wrap:wrap;gap:6px;flex:1}
.closet-bar .chips button{border-radius:999px;min-height:38px;padding:4px 12px;font-size:13px}
.closet-bar .chips .on{background:var(--primary);color:var(--primary-ink);border-color:var(--primary)}
.closet-bar input{min-width:190px;flex:0 1 240px;border-radius:999px}
.closet-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(195px,1fr));gap:12px;margin-bottom:10px}
.closet-card{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:14px 12px 12px;display:flex;flex-direction:column;gap:8px;box-shadow:var(--shadow)}
.closet-card::before{content:"";position:absolute;top:0;left:18%;right:18%;height:3px;border-radius:0 0 3px 3px;background:var(--line)}
.closet-card .pic{width:100%;height:126px;display:flex;align-items:center;justify-content:center;border-radius:12px;padding:6px}
.closet-card .pic img{width:100%;height:112px;object-fit:contain}
.closet-card b{font-size:14px;line-height:1.35}
.closet-card small{display:block;min-height:18px}
.closet-card select{width:100%;min-height:40px;padding:4px 8px;font-size:13px;border-radius:10px;margin-top:auto}
.jlog{display:flex;align-items:center;gap:12px;padding:12px;background:var(--surface);border:1px solid var(--line);border-radius:16px;margin-bottom:10px}
.jlog .flat{height:76px;width:54px;background:var(--studio);border-radius:10px;padding:4px;flex-shrink:0}
.jlog .extras{display:none}
.jlog>div:nth-child(2){flex:1;min-width:0}
.jlog .row{flex-shrink:0}
footer{border-top:1px solid var(--line);margin-top:34px;padding-top:14px}
input[type=checkbox]{min-height:auto;width:19px;height:19px;accent-color:var(--accent)}
label{display:flex;gap:10px;align-items:center;min-height:44px}
textarea{width:100%}
dialog{width:min(540px,95vw);max-height:90dvh;border:1px solid var(--line);border-radius:18px;background:var(--surface);color:var(--ink);padding:0;box-shadow:0 24px 60px rgba(0,0,0,.35)}
dialog::backdrop{background:rgba(14,16,20,.65);backdrop-filter:blur(4px)}
form{padding:18px}
form .actions{position:sticky;bottom:0;background:var(--surface);padding:10px 0 2px}
#msg{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--primary);color:var(--primary-ink);border-radius:999px;padding:10px 18px;z-index:20;width:max-content;max-width:90%;box-shadow:0 10px 25px rgba(0,0,0,.22)}
#msg:empty{display:none}
@media(max-width:760px){.look{display:block}.stage{min-height:300px;margin-bottom:14px;padding:12px 8px}.look-panel{padding:16px}h2{font-size:21px}header{padding:8px 3%;gap:6px}header .row{gap:6px}.brand .tag{display:none}h1{font-size:17px}nav{padding:2px}nav button{padding:4px 8px;min-height:34px;font-size:13px}.theme-btn{padding:4px 8px;min-height:34px;font-size:11px}.closet-grid{grid-template-columns:repeat(2,1fr);gap:10px}.closet-card .pic{height:98px}.closet-card .pic img{height:88px}.look .actions{position:sticky;bottom:0;background:var(--surface);padding:8px 0 0;margin-top:10px}.gallery{grid-template-columns:repeat(3,1fr)}.jlog{flex-wrap:wrap}}
</style>
<header><div class=brand><h1>穿搭日記</h1><span class=tag>CLOSET TEMPLATE</span></div><div class=row><nav id="tabs"></nav><button type=button class=theme-btn onclick="toggleTheme()" id="tbtn"></button></div></header><main id="app"></main><dialog id="pop"></dialog><div id="msg" role=status></div>
<script>
const $=s=>document.getElementById(s), esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const themeKey='wearThemeV1';let dark=false;try{dark=localStorage.getItem(themeKey)==='dark'}catch{}
const applyTheme=()=>{document.documentElement.classList.toggle('dark',dark);if($('tbtn'))$('tbtn').textContent=dark?'淺色衣櫃':'深色衣櫃'}
function toggleTheme(){dark=!dark;try{localStorage.setItem(themeKey,dark?'dark':'light')}catch{};applyTheme()}
applyTheme()

const demoNames='白色寬版短T|黑色重磅帽T|深藍工裝襯衫|軍綠工裝夾克|水洗寬版牛仔褲|黑色工裝長褲|經典低筒帆布鞋|黑色斜背包'.split('|')
const types=['上衣','外套','下身','鞋子','配件'],states=['可穿','待到貨','想買','暫停穿'],demoKind=i=>i===3?1:i===4||i===5?2:i===6?3:i===7?4:0
const key='wearDiaryTemplateV1',fresh=()=>({v:2,demo:true,items:demoNames.map((n,i)=>({n,k:demoKind(i),s:0,u:i===0,ico:String(i)})),logs:{},saved:[],skip:[true,true,true,false,false],strict:false})
let db=fresh(),raw=null
try{raw=localStorage.getItem(key);if(raw)db=JSON.parse(raw)}catch{alert('無法讀取紀錄，請檢查瀏覽器儲存權限。')}
if(!Array.isArray(db.saved))db.saved=[]

const looks=[[0,4,6,7],[2,0,5,6],[3,0,4,6,7]]
const titles=['簡約日常','工裝層次','街頭夾克']
const tips=['素白寬版短T配寬版牛仔褲，靠黑色斜背包收斂比例。','襯衫敞開內搭白T，下方配黑色工裝褲與低筒帆布鞋。','軍綠夾克內搭白T露出一點下襬，經典街頭輪廓。']
const marks={'簡約日常':'DAILY','工裝層次':'WORKWEAR','街頭夾克':'STREET'}

const item=i=>db.items[i],list=a=>a.filter(i=>item(i)).map(i=>esc(item(i).n)).join('、'),ids=()=>db.items.map((_,i)=>i)
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),today=()=>date(new Date()),move=(d,n)=>{let a=new Date(d+'T12:00');a.setDate(a.getDate()+n);return date(a)},mon=d=>move(d,-((new Date(d+'T12:00').getDay()+6)%7))
let day=today(),page=0,idx=0,tm,wFilter=-1,wQuery=''
const records=d=>db.logs[d]||[],worn=d=>records(d).flatMap(r=>r.a),week=d=>Object.keys(db.logs).filter(x=>x>=mon(d)&&x<=d).flatMap(worn)
function status(i){return item(i).s?states[item(i).s]:worn(day).includes(i)?'當天已穿':worn(move(day,-1)).includes(i)?'前一天穿過':week(day).includes(i)?'本週穿過':''}
function pool(){let used=week(day),prev=worn(move(day,-1)),now=worn(day),score=a=>a.filter(i=>used.includes(i)&&db.skip[item(i).k]).length,ok=a=>a.every(i=>item(i)&&!item(i).s&&(!db.skip[item(i).k]||!prev.includes(i)&&!now.includes(i)&&(!db.strict||!used.includes(i))))
let out=[]
if(db.demo)looks.forEach((a,j)=>{if(ok(a))out.push({a,j})})
db.saved.forEach((p,sv)=>{if(p.a.length&&ok(p.a))out.push({a:p.a,sv})})
return out.sort((a,b)=>score(a.a)-score(b.a))}
function say(t){clearTimeout(tm);$('msg').textContent=t;tm=setTimeout(()=>$('msg').textContent='',3200)}
function save(fn){let old=JSON.stringify(db);try{if(localStorage.getItem(key)!==raw)return alert('另一個分頁已更新，請重新整理後再記。');fn();let next=JSON.stringify(db);localStorage.setItem(key,next);raw=next}catch{db=JSON.parse(old);alert('儲存失敗，請檢查瀏覽器空間或權限。');return}
$('pop').close();idx=0;render();say('已儲存在這個瀏覽器')}
const btn=(t,cmd,c='')=>'<button type="button" class="'+c+'" onclick="'+cmd+'">'+t+'</button>',bar=s=>'<div class="bar">'+s+'</div>'
function pick(d){day=d;idx=0;render()}
function calendar(){return bar(btn('‹','pick(move(day,-7))')+'<input aria-label="選日期" type=date value="'+day+'" onchange="if(this.value)pick(this.value)">'+btn('今天','pick(today())','plain')+btn('›','pick(move(day,7))'))+'<div class=week>'+Array.from({length:7},(_,n)=>{let d=move(mon(day),n);return btn('<span>'+(d==today()?'今':'一二三四五六日'[n])+'</span>'+Number(d.slice(-2))+'<b></b>',"pick('"+d+"')",(day==d?'sel ':'')+(records(d).length?'marked':''))}).join('')+'</div>'}
function logs(){return records(day).map((r,n)=>'<div class=jlog>'+flat(r.a,!!r.open)+'<div><b>'+esc(r.t)+'</b><br>'+list(r.a)+(r.note?'<small>'+esc(r.note)+'</small>':'')+'</div><div class=row>'+btn('重配','fromLog('+n+')')+btn('修改','edit('+n+')')+'</div></div>').join('')}
function home(){
let options=pool(),o=options[idx%options.length],past=day<=today(),stamp=day==today()?'今天':day==move(today(),1)?'明天':day.slice(5).replace('-','/')
let oTitle=o?(o.sv!=null?db.saved[o.sv].t:titles[o.j]):'',oTip=o?(o.sv!=null?'個人收藏搭配':tips[o.j]):''
return calendar()+(logs()?'<h3>'+stamp+'已穿</h3>'+logs():'')+(o?'<div class=look>'+stage(o)+'<div class=look-panel><div class=meta-pill>'+stamp+(logs()?'換穿':'推薦')+' · '+String(idx%options.length+1).padStart(2,'0')+' / '+String(options.length).padStart(2,'0')+'</div><h2>'+esc(oTitle)+'</h2><p>'+esc(oTip)+'</p>'+o.a.map(i=>'<button class=piece onclick="detail('+i+')">'+thumb(i)+'<small>'+types[item(i).k]+'</small><span>'+esc(item(i).n)+'</span>'+(status(i)?'<strong>'+status(i)+'</strong>':'')+'</button>').join('')+'<div class=actions>'+(options.length>1?btn('換一套','idx++;render()'):'')+(past?btn('記下這套',o.sv!=null?'recSaved('+o.sv+')':'record('+o.j+')','main'):'')+'</div>'+'<div class=row style="margin-top:10px">'+(o.sv!=null?btn('拿這套重配','loadPreset('+o.sv+')','plain'):btn('拿這套重配','useLook('+o.j+')','plain'))+(past?btn('調整單品','edit()','plain'):'')+'</div></div></div>':'<p>'+(db.items.length?'尚未建立推薦搭配，可先到「配衣」搭好後點「存成收藏」，或點下方自己搭一套。':'衣櫃目前是空的，請先到「衣櫃」新增自己的單品並上傳照片。')+'</p>')+(options.length?'<div class=gallery>'+options.map((op,n)=>{let t=op.sv!=null?db.saved[op.sv].t:titles[op.j],opn=op.sv!=null?!!db.saved[op.sv].open:op.j>0;return '<button class="'+(n===idx%options.length?'active':'')+'" onclick="idx='+n+';render();window.scrollTo(0,0)">'+flat(op.a,opn)+'<span>'+esc(t)+'</span></button>'}).join('')+'</div>':'')+(past?btn('自己搭一套','page=1;draft=[];opened=false;render();window.scrollTo(0,0)','main'):'<p>預覽搭配，當天再記錄。</p>')+'<h3>這週穿過</h3><p>'+(list([...new Set(week(day))])||'截至這天還沒有紀錄')+'</p>'}
function record(j){let a=looks[j];if(!pool().some(o=>o.j===j)||day>today())return render();save(()=>{(db.logs[day]??=[]).push({a,t:titles[j],note:'',open:j>0})})}
function recSaved(sv){let p=db.saved[sv];if(!p||day>today())return render();save(()=>{(db.logs[day]??=[]).push({a:[...p.a],t:p.t,note:'',open:!!p.open})})}

const thumb=i=>art(i)
function shrinkImg(file){return new Promise((ok,no)=>{let u=URL.createObjectURL(file),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);let m=Math.max(im.width,im.height),s=m>320?320/m:1,c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);let d=c.toDataURL('image/webp',0.82);ok(d.startsWith('data:image/webp')?d:c.toDataURL('image/jpeg',0.82))};im.onerror=()=>{URL.revokeObjectURL(u);no()};im.src=u})}
function detail(i){let custom=item(i).img;
$('pop').innerHTML='<form method=dialog>'+bar('<b>'+esc(item(i).n)+'</b><button>關閉</button>')+(custom?'<img style="max-width:100%;max-height:280px;display:block;margin:10px auto;object-fit:contain" src="'+custom+'" alt="'+esc(item(i).n)+'"><p>自訂單品圖片</p>':art(i)+'<p>可上傳你自己的實品照片。</p>')+'<div class=actions><button type=button class=main onclick="$(\'upimg\').click()">'+(custom?'更換圖片':'上傳圖片')+'</button>'+(custom?btn('移除圖片','save(()=>{delete db.items['+i+'].img})','plain'):'')+'</div><input hidden id=upimg type=file accept="image/*"></form>';
let up=$('upimg');if(up)up.onchange=async()=>{let f=up.files[0];if(!f)return;try{let d=await shrinkImg(f);save(()=>db.items[i].img=d)}catch{alert('無法讀取圖片。')}};
$('pop').showModal()}
const tabs=['穿搭','配衣','衣櫃','紀錄']
function change(n){idx=(idx+n+pool().length)%pool().length;render()}
function stage(o){let mark=o.sv!=null?'SAVED':(marks[titles[o.j]]||'CLOSET'),opn=o.sv!=null?!!db.saved[o.sv].open:o.j>0;return '<div class=stage data-mark="'+mark+'">'+btn('‹','change(-1)','prev')+flat(o.a,opn)+btn('›','change(1)','next')+'</div>'}
function closetList(){let q=wQuery.trim().toLowerCase();return types.map((t,k)=>{let arr=ids().filter(i=>item(i).k===k&&(wFilter<0||item(i).s===wFilter)&&(!q||item(i).n.toLowerCase().includes(q)));return arr.length?'<h3>'+t+' <small>'+arr.length+'</small></h3><div class=closet-grid>'+arr.map(i=>'<div class=closet-card><button class=pic onclick="detail('+i+')">'+thumb(i)+'</button><b>'+esc(item(i).n)+'</b><small>'+[status(i),item(i).u?'可當內搭':''].filter(Boolean).join(' · ')+'</small><select aria-label="'+esc(item(i).n)+' 狀態" onchange="save(()=>db.items['+i+'].s=+this.value)">'+states.map((s,v)=>'<option value='+v+(item(i).s===v?' selected':'')+'>'+s+'</option>').join('')+'</select></div>').join('')+'</div>':''}).join('')||'<p>找不到符合條件的單品。</p>'}
function renderCloset(){let el=$('closet-items');if(el)el.innerHTML=closetList()}
function clearDemo(){if(confirm('確定清空所有範例單品與紀錄，建立你自己的空白衣櫃？'))save(()=>{db={v:2,demo:false,items:[],logs:{},saved:[],skip:[true,true,true,false,false],strict:false};draft=[]})}
function wardrobe(){return '<div class=spotlight><div>'+(db.demo?btn('清空範例，建立我的衣櫃','clearDemo()'):'<b>我的專屬衣櫃</b>')+'<small>　可上傳自己衣服照片並自訂分類</small></div>'+btn('新增單品','add()','main')+'</div>'+'<details><summary>輪替規則</summary><p>勾選的類別當天與隔天不重複，本週穿過的排後面。每週一重新計算，週日穿過的隔天仍會避開。</p>'+types.map((t,k)=>'<label><input type=checkbox '+(db.skip[k]?'checked':'')+' onchange="save(()=>db.skip['+k+']=this.checked)">'+t+'</label>').join('')+'<label><input type=checkbox '+(db.strict?'checked':'')+' onchange="save(()=>db.strict=this.checked)">整週不重複勾選的類別</label></details>'+bar('<h2>我的衣櫃</h2><span class=tag>'+db.items.length+' PIECES</span>')+'<div class=closet-bar><div class=chips>'+btn('全部 ('+db.items.length+')','wFilter=-1;render()',wFilter<0?'on':'')+states.map((s,v)=>btn(s+' ('+db.items.filter(x=>x.s===v).length+')','wFilter='+v+';render()',wFilter===v?'on':'')).join('')+'</div><input type=search value="'+esc(wQuery)+'" placeholder="搜尋衣櫃單品…" oninput="wQuery=this.value;renderCloset()"></div><div id=closet-items>'+closetList()+'</div>'}
function add(){$('pop').innerHTML='<form id=newitem><h2>新增單品</h2><p><input id=nn required maxlength=48 placeholder="顏色與品名"> <select id=kk>'+types.map((t,k)=>'<option value='+k+'>'+t+'</option>').join('')+'</select></p><label id=uwrap><input type=checkbox id=uu> 可當內搭（短T／打底）</label><p><label>單品圖片（選填）<input id=imgf type=file accept="image/*"></label></p><small>新增後可在「自己搭一套」選用，存成收藏後會自動加入每日穿搭推薦。</small><div class=actions>'+btn('取消','pop.close()')+'<button class=main>加入衣櫃</button></div></form>';$('kk').onchange=()=>{$('uwrap').style.display=$('kk').value==='0'?'flex':'none'};$('newitem').onsubmit=async e=>{e.preventDefault();let n=$('nn').value.trim();if(!n)return;let k=+$('kk').value,u=k===0&&$('uu').checked,f=$('imgf').files[0],img='';if(f){try{img=await shrinkImg(f)}catch{}}save(()=>{let o={n,k,s:0};if(u)o.u=true;if(img)o.img=img;db.items.push(o)})};$('pop').showModal()}
function edit(n=-1,x=-1,blank=false){
let old=records(day)[n],o=pool()[idx%pool().length],a=old?.a||(blank?[]:o?.a||[])
$('pop').innerHTML='<form id=choose>'+bar('<h2>'+day+'</h2>'+btn('取消','pop.close()'))+'<textarea id=note rows=2 placeholder="備註（選填）">'+esc(old?.note||'')+'</textarea>'+types.map((t,k)=>'<h3>'+t+'</h3>'+ids().filter(i=>item(i).k===k&&(!item(i).s||item(i).s===3||old?.a.includes(i))).map(i=>'<label class=line><input type=checkbox value='+i+(a.includes(i)?' checked':'')+'>'+thumb(i)+esc(item(i).n)+' <small>'+status(i)+'</small></label>').join('')).join('')+'<div class=actions>'+(old?btn('刪除','removeLog('+n+')'):'')+'<button class=main>儲存穿搭</button></div></form>'
$('choose').onsubmit=e=>{e.preventDefault();let b=[...e.target.querySelectorAll(':checked')].map(el=>+el.value);if(!b.length)return alert('請至少選一件。')
let repeats=b.filter(i=>db.skip[item(i).k]&&(worn(move(day,-1)).includes(i)||records(day).some((r,h)=>h!=n&&r.a.includes(i))||db.strict&&week(day).includes(i)&&!old?.a.includes(i)))
if(repeats.length&&!confirm(list(repeats)+' 已穿過，仍要記錄實際穿搭嗎？'))return
let match=db.demo?looks.findIndex(l=>l.length===b.length&&l.every(i=>b.includes(i))):-1,r={a:b,open:old?.open??(match>0),t:titles[match]||'自由搭配',note:$('note').value,j:match}
save(()=>{let arr=db.logs[day]??=[];arr[n<0?arr.length:n]=r})};$('pop').showModal();$('pop').scrollTop=0}
function removeLog(n){if(confirm('刪除這筆穿搭？'))save(()=>{db.logs[day].splice(n,1)})}
function historyView(){return calendar()+logs()+(logs()?'':'<p>這天沒有紀錄。</p>')+(day<=today()?btn('補記穿搭','edit(-1,-1,true)'):'')+'<h3>所有紀錄</h3>'+Object.keys(db.logs).sort().reverse().map(d=>records(d).map(r=>'<div class=jlog>'+flat(r.a,!!r.open)+'<div>'+btn(d,"pick('"+d+"');page=0;render();window.scrollTo(0,0)",'plain')+'<br>'+list(r.a)+'</div></div>').join('')).join('')}
function backup(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='穿搭日記-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
async function restore(file){if(!file)return;try{let v=JSON.parse(await file.text());if(!Array.isArray(v.items)||!v.items.every(i=>typeof i.n=='string'&&types[i.k]&&states[i.s]&&Number.isInteger(i.k)&&Number.isInteger(i.s)&&(i.u===undefined||typeof i.u=='boolean')&&(i.img===undefined||typeof i.img=='string'))||!Array.isArray(v.skip)||v.skip.length!==5||!Object.entries(v.logs).every(([d,rs])=>/^\d{4}-\d\d-\d\d$/.test(d)&&rs.every(r=>Array.isArray(r.a)&&r.a.every(i=>Number.isInteger(i)&&v.items[i])))||(v.saved!==undefined&&(!Array.isArray(v.saved)||!v.saved.every(s=>s&&typeof s.t=='string'&&Array.isArray(s.a)&&s.a.every(i=>Number.isInteger(i)&&v.items[i])))))throw Error();if(confirm('使用備份取代本機衣櫃及紀錄？'))save(()=>{v.saved??=[];v.v=2;db=v})}catch{alert('無法讀取，請選擇穿搭日記匯出的 JSON 備份。')}}
function render(){
$('tabs').innerHTML=tabs.map((t,n)=>'<button aria-pressed="'+(n===page)+'" onclick="page='+n+';render()">'+t+'</button>').join('')
$('app').innerHTML=[home,mix,wardrobe,historyView][page]()+'<footer>只存此瀏覽器 '+btn('匯出備份','backup()','plain')+btn('還原備份',"document.getElementById(\'file\').click()", 'plain')+'<input hidden id=file type=file accept=".json" onchange="restore(this.files[0])"></footer>'
applyTheme()
let el=document.querySelector('.stage');if(el){let x;el.ontouchstart=e=>x=e.touches[0].clientX;el.ontouchend=e=>{let z=x-e.changedTouches[0].clientX;if(Math.abs(z)>48)change(Math.sign(z))}}}
document.addEventListener('keydown',e=>{if(!page&&!$('pop').open&&e.target.tagName!='INPUT'&&pool().length&&['ArrowLeft','ArrowRight'].includes(e.key))change(e.key=='ArrowLeft'?-1:1)})
if(location.protocol.startsWith('http')&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})
let current=today();setInterval(()=>{if(current!==today()&&!$('pop').open){if(day===current)day=today();current=today();idx=0;render()}},15000)
