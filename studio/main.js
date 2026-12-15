import {baseOutfit,catalog,categories,styleNames} from './catalog.js';
import {bodyDefaults,headShapes,measures} from './avatar.js';
import {createAvatar} from './illustration.js';
import {detectCrop,initialCrop,paintCrop,readPhoto} from './portrait.js';
import {thumbnail} from './thumbnail.js';

const byId=id=>document.getElementById(id);
const dialog=byId('modal');
const views=['studio','closet','saved','log'];
const lines={m:'男裝',f:'女裝',all:'全部',own:'我的單品'};
const profiles={m:'男生人台',f:'女生人台'};
const shapes={lean:'纖細',regular:'標準',athletic:'肩背較寬',soft:'腰腹較寬'};
const hairNames={crop:'短髮',bob:'及肩髮'};
const cuts={
  top:{tee:'素 T',crop:'短版 T',box:'寬 T',shirt:'長袖襯衫',camp:'短袖襯衫',work:'工作外套',hood:'連帽上衣',long:'長袖上衣',cardigan:'針織開襟',polo:'Polo 衫',pocket:'口袋 T',stripe:'條紋上衣',zip:'半拉鍊上衣'},
  bottom:{straight:'直筒褲',denim:'寬版牛仔褲',taper:'錐形褲',cargo:'工裝褲',balloon:'氣球褲',pleat:'打褶寬褲',short:'短褲',cargoShort:'工裝短褲',skirt:'短裙',midi:'長裙',pleatSkirt:'百褶長裙',skort:'裙褲',flare:'喇叭褲',culotte:'膝下寬褲',ankle:'九分褲',jog:'束口褲'},
  shoes:{canvas:'帆布鞋',court:'厚底球鞋',samba:'薄底休閒鞋',runner:'復古跑鞋'},
};
const strokes={
  studio:'<path d="M6 20V9a6 6 0 0 1 12 0v11z"/><path d="m9 14 5-5m-3 7 3-3"/>',
  closet:'<path d="M9 7a3 3 0 1 1 5 2.2L12 11v2l8.2 4.2a1 1 0 0 1-.5 1.8H4.3a1 1 0 0 1-.5-1.8L12 13"/>',
  saved:'<path d="M6 4h12v17l-6-4-6 4z"/>',
  log:'<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 10h16m-9 4h5m-5 3h3"/>',
  settings:'<circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/>',
  body:'<path d="M4 16l12-12 4 4-12 12zM9 11l2 2m1-5 2 2m1-5 2 2"/>',
  portrait:'<path d="M5 8V5h3m8 0h3v3m0 8v3h-3m-8 0H5v-3"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17c1-2 2.5-3 4.5-3s3.5 1 4.5 3"/>',
  photo:'<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m4 16 4-3 3 2 3-4 6 6"/>',
  left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
};
const icon=name=>'<i aria-hidden="true" data-icon="'+name+'"><svg viewBox="0 0 24 24">'+strokes[name]+'</svg></i>';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const photoPattern=/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/;
const cleanPhoto=value=>typeof value==='string'&&value.length<850000&&photoPattern.test(value)?value:'';
const kinds=new Set(Object.keys(categories));
const uuid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const STORAGE='wardrobeFriendsStudioV1';
const initial=()=>({kind:STORAGE,profile:'m',bodies:{m:{...bodyDefaults.m},f:{...bodyDefaults.f}},outfit:{},portraits:{},custom:[],saved:[],log:[],theme:'light'});
function validNumber(value,minimum,maximum,fallback) {
  const n=Number(value);
  return Number.isFinite(n)&&n>=minimum&&n<=maximum?n:fallback;
}
function validateBody(value, line) {
  const defaults=bodyDefaults[line], body={...defaults};
  if(!value) return body;
  body.height=validNumber(value.height,120,220,defaults.height);
  body.weight=validNumber(value.weight,32,200,defaults.weight);
  if(Object.hasOwn(shapes,value.shape)) body.shape=value.shape;
  if(Object.hasOwn(headShapes,value.face)) body.face=value.face;
  if(Object.hasOwn(hairNames,value.hair)) body.hair=value.hair;
  if(/^#[0-9a-f]{6}$/i.test(value.skin)) body.skin=value.skin;
  for(const [key,[,min,max]] of Object.entries(measures)) {
    const n=validNumber(value[key],min,max,null);
    if(n!==null) body[key]=n;
  }
  return body;
}
function readState(input) {
  if(input?.kind!==STORAGE) throw new Error('這份備份不屬於朋友版試衣間。');
  const next=initial();
  next.profile=input.profile==='f'?'f':'m';
  next.theme=input.theme==='dark'?'dark':'light';
  for(const line of ['m','f']) {
    next.bodies[line]=validateBody(input.bodies?.[line],line);
    next.portraits[line]=cleanPhoto(input.portraits?.[line]);
  }
  if(Array.isArray(input.custom)) {
    next.custom=input.custom.slice(0,350).filter(item=>item && kinds.has(item.category) &&
      Object.hasOwn(cuts[item.category],item.cut) && /^own-[\w-]+$/.test(item.id) &&
      /^#[0-9a-f]{6}$/i.test(item.color)).map(item=>({
        id:item.id, category:item.category, cut:item.cut, color:item.color, line:'own',
        name:String(item.name).slice(0,64), photo:cleanPhoto(item.photo), brand:'我的單品',
      }));
  }
  const allowed=new Map([...catalog,...next.custom].map(item=>[item.id,item.category]));
  function cleanOutfit(value) {
    return Object.fromEntries([...kinds].filter(k=>allowed.get(value?.[k])===k).map(k=>[k,value[k]]));
  }
  next.outfit=cleanOutfit(input.outfit);
  function cleanLooks(collection) {
    if(!Array.isArray(collection)) return [];
    return collection.slice(0,750).filter(row=>row&&typeof row==='object').map(row=>({
      id:typeof row.id==='string'&&/^[\w-]{1,65}$/.test(row.id)?row.id:uuid(),
      profile:row.profile==='f'?'f':'m',outfit:cleanOutfit(row.outfit),
      name:String(row.name??'穿搭').slice(0,64),
      date:/^\d{4}-\d{2}-\d{2}$/.test(row.date)?row.date:'',
      note:String(row.note??'').slice(0,240),
    }));
  }
  next.saved=cleanLooks(input.saved);next.log=cleanLooks(input.log);
  return next;
}

let data=initial(), raw=null, storeNotice='';
try {
  raw=localStorage.getItem(STORAGE);
  if(raw) data=readState(JSON.parse(raw));
} catch {
  storeNotice='暫時無法讀取本機資料，請檢查瀏覽器儲存權限。';
}
let view='studio', filters={line:data.profile, category:'top',style:'',q:''};
let toastTimer, avatar, miniAvatar, editBody, cropSession,presetIndex=-1;
const canvas=byId('avatar');
const media=window.matchMedia('(prefers-reduced-motion: reduce)');
const presets={
  m:[[11,11,1],[6,7,2],[4,16,3],[13,3,4],[16,17,1],[8,9,2],[1,6,3],[17,20,4]],
  f:[[11,11,1],[6,6,3],[1,9,4],[12,13,2],[7,5,1],[16,17,3],[5,15,2],[9,2,4]],
};
function note(message) {
  byId('status').textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{ byId('status').textContent=''; },3600);
}
function save(next) {
  try {
    if(localStorage.getItem(STORAGE)!==raw) throw new Error('另一個分頁已更新，請重新整理後再儲存。');
    const json=JSON.stringify(next);
    localStorage.setItem(STORAGE,json);
    raw=json;
    data=next;
    return true;
  } catch(error) {
    note(error.name==='Error'?error.message:'儲存失敗，請確認本機空間與瀏覽器權限。');
    return false;
  }
}
const get=id=>catalog.find(item=>item.id===id)||data.custom.find(item=>item.id===id);
const isSet=key=>Boolean(get(data.outfit[key]));
const activeProfile=()=>data.bodies[data.profile];
const outfitOf=outfit=>Object.fromEntries([...kinds].map(key=>[key,get(outfit[key])||baseOutfit[key]]));
const picture=item=>'<img src="'+thumbnail(item)+'" alt="" decoding="async">';
const flat=outfit=>'<div class="flat-fit">'+Object.values(outfitOf(outfit)).map(picture).join('')+'</div>';
const option=(value,name,selected)=>'<option value="'+escape(value)+'"'+(value===selected?' selected':'')+'>'+escape(name)+'</option>';
const options=(entries,selected)=>Object.entries(entries).map(([key,name])=>option(key,name,selected)).join('');
const btn=(label,action,klass='outline',other='')=>'<button type="button" class="'+klass+'" data-action="'+action+'" '+other+'>'+label+'</button>';
const today=()=>{const now=new Date();return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');};

function renderAvatar() {
  const body=activeProfile(), outfit=outfitOf(data.outfit);
  const profileText=[profiles[data.profile],body.height+' cm',body.weight+' kg',shapes[body.shape]].join(' · ');
  byId('body-caption').textContent=profileText;
  canvas.setAttribute('aria-label',profileText+'，穿著'+Object.values(outfit).map(item=>item.name).join('、'));
  if(avatar) {
    avatar.update(data.profile,body,outfit,data.portraits[data.profile]);
  } else {
    const fallback=byId('avatar-fallback');
    fallback.hidden=false;
    fallback.innerHTML='<p>這台裝置目前無法顯示插畫。仍可用單品圖搭配。</p>'+flat(data.outfit);
    byId('fit-hint').hidden=true;
  }
  byId('outfit-shelves').innerHTML=[...kinds].map(key=>btn(
    picture(outfit[key])+'<span>'+categories[key]+'</span>','focus-category','shelf '+(key==='top'?'hanging':''),
    'data-key="'+key+'" aria-label="更換'+categories[key]+'"')).join('');
  byId('wearing').innerHTML=[...kinds].map(key=>'<div class="wear">'+btn(
    picture(outfit[key])+'<span class="wear-label"><small>'+categories[key]+'</small><span>'+escape(outfit[key].name)+'</span></span>',
    'focus-category','unstyled','data-key="'+key+'"')+
    (isSet(key)?btn('×','take-off','remove','data-key="'+key+'" aria-label="換回預設'+categories[key]+'"'):'')+'</div>').join('');
}
function renderTools(target) {
  const controls=Object.entries(categories).map(([key,name])=>btn(name,'category','',
    'data-key="'+key+'" aria-pressed="'+(filters.category===key)+'"')).join('');
  const holder=byId(target+'-tools');
  holder.innerHTML='<div class="set" aria-label="單品種類">'+controls+'</div><div class="selects">'+
    '<label><select aria-label="衣櫥系列" data-filter="line">'+options(lines,filters.line)+'</select></label>'+
    '<label><select aria-label="風格" data-filter="style">'+option('','全部風格',filters.style)+
    styleNames.map(name=>option(name,name,filters.style)).join('')+'</select></label></div>'+
    '<input type="search" aria-label="搜尋單品" placeholder="搜尋單品、品牌" data-filter="q" value="'+escape(filters.q)+'">';
}
function renderCatalog() {
  const target=view==='closet'?'closet':'rack';
  const items=[...catalog,...data.custom].filter(item=>
    item.category===filters.category&&(filters.line==='all'||filters.line===item.line)&&
    (!filters.style||filters.style===item.style)&&
    [item.name,item.brand,item.style].join(' ').toLowerCase().includes(filters.q.trim().toLowerCase()));
  byId('rack-summary').textContent=lines[filters.line]+' · '+items.length+' 件'+categories[filters.category];
  byId(target+'-items').innerHTML=items.map(item=>{
    const picked=data.outfit[item.category]===item.id;
    const label=escape(item.name);
    return '<article class="piece"><button type="button" data-action="wear" data-id="'+item.id+'" aria-pressed="'+picked+'">'+
      '<span class="swatch">'+picture(item)+'</span><strong>'+label+'</strong><small>'+escape(item.brand)+
      (item.style?' · '+escape(item.style):'')+'</small></button>'+
      (picked?'<span class="item-check">已穿</span>':'')+
      btn('· · ·','details','item-info','data-id="'+item.id+'" aria-label="查看 '+label+'"')+'</article>';
  }).join('')||'<p class="empty">找不到符合條件的單品。</p>';
}
function renderRows(key) {
  const rows=key==='log'?[...data.log].sort((a,b)=>b.date.localeCompare(a.date)):data.saved;
  byId(key+'-items').innerHTML=rows.map(row=>
    '<article class="look-row">'+flat(row.outfit)+'<div><h3>'+escape(row.name)+'</h3><p>'+
    (key==='log'?escape(row.date)+' · ':'')+profiles[row.profile]+(row.note?' · '+escape(row.note):'')+'</p></div>'+
    '<div class="row-buttons">'+btn('重穿','load','text-button','data-key="'+key+'" data-id="'+row.id+'"')+
    btn('刪除','remove-look','text-button','data-key="'+key+'" data-id="'+row.id+'"')+'</div></article>'
  ).join('')||(key==='saved'?'<p class="empty">還沒有收藏的穿搭。</p>':'<p class="empty">還沒有穿搭紀錄。</p>');
}
function setView(next,scroll=true) {
  if(!views.includes(next)) return;
  view=next;
  for(const key of views) byId(key).hidden=key!==next;
  for(const button of document.querySelectorAll('.tabs button')) {
    if(button.dataset.tab===next) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  if(next==='studio'){
    renderAvatar();renderTools('rack');renderCatalog();
  } else if(next==='closet'){
    renderTools('closet');renderCatalog();
  } else renderRows(next);
  if(scroll) window.scrollTo(0,0);
}

function modal(title,content) {
  if(miniAvatar){miniAvatar.dispose();miniAvatar=undefined;}
  cropSession=undefined;
  dialog.innerHTML='<div class="dialog-head"><h2 id="dialog-title">'+title+'</h2>'+
    '<button type="button" class="utility" aria-label="關閉" data-action="dismiss">'+icon('close')+'</button></div>'+
    '<div class="dialog-content">'+content+'</div>';
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
function field(label,control) {
  const accessible=control.includes('aria-label=')?control:control.replace(/^<(\w+)/,'<$1 aria-label="'+escape(label)+'"');
  return '<label class="field"><span>'+label+'</span>'+accessible+'</label>';
}
function number(key,value,min,max,fallback='') {
  return '<input type="number" name="'+key+'" min="'+min+'" max="'+max+'" value="'+(value??'')+
    '" placeholder="'+fallback+'" step="'+(['height','weight'].includes(key)?'.1':'.5')+'">';
}
function bodyPanel(line, draft, advanced=false) {
  editBody={line,draft:{...draft}};
  const extra=Object.entries(measures).map(([key,[name,min,max]])=>field(name+'（cm）',number(key,draft[key],min,max,'未填自動估算'))).join('');
  modal('調整人台','<form id="body-form"><div class="mini-stage"><canvas id="mini-avatar" role="img" aria-label="身形變動預覽"></canvas></div>'+
    '<div class="fields">'+field('預設人台','<select id="body-line" aria-label="預設人台">'+options(profiles,line)+'</select>')+
    field('身形','<select name="shape">'+options(shapes,draft.shape)+'</select>')+
    field('身高（cm）',number('height',draft.height,120,220))+
    field('體重（kg）',number('weight',draft.weight,32,200))+'</div>'+
    '<p class="details-copy">依比例呈現。身高、體重和身形用於試穿示意。</p>'+
    '<details '+(advanced?'open':'')+'><summary>選填更多身體尺寸</summary><div class="fields">'+extra+'</div></details>'+
    '<details><summary>臉型、髮型與膚色</summary><div class="fields">'+
    field('臉型','<select name="face">'+options(Object.fromEntries(Object.entries(headShapes).map(([key,shape])=>[key,shape.label])),draft.face)+'</select>')+
    field('髮型','<select name="hair">'+options(hairNames,draft.hair)+'</select>')+
    field('膚色','<input name="skin" type="color" value="'+draft.skin+'">')+'</div></details>'+
    '<div class="form-controls">'+btn('編輯頭像照片','portrait')+'<button class="solid">套用人台</button></div></form>');
  if(avatar) {
    try{miniAvatar=createAvatar(byId('mini-avatar'));}catch{byId('mini-avatar').parentElement.hidden=true;}
  } else byId('mini-avatar').parentElement.hidden=true;
  updateMini();
}
function updateMini() {
  if(!miniAvatar||!editBody) return;
  miniAvatar.update(editBody.line,editBody.draft,outfitOf(data.outfit),data.portraits[editBody.line]);
}
function readBodyForm() {
  if(!dialog.open||!byId('body-form')) return editBody.draft;
  const answers=Object.fromEntries(new FormData(byId('body-form')));
  return validateBody(answers,editBody.line);
}
function persistBody(portrait,hasPortrait=false) {
  const {line,draft}=editBody;
  const next={...data,profile:line,bodies:{...data.bodies,[line]:draft}};
  if(hasPortrait) next.portraits={...data.portraits,[line]:portrait};
  if(!save(next)) return false;
  if(filters.line==='m'||filters.line==='f') filters.line=line;
  setView('studio',false);
  return true;
}
function portraitPanel() {
  const form=dialog.open?byId('body-form'):null;
  if(form&&!form.reportValidity()) return;
  editBody.draft=readBodyForm();
  const current=data.portraits[editBody.line];
  modal('編輯頭像照片','<p>選一張正面照。自動定位後可調整，照片只在這台裝置處理。</p>'+
    '<input id="portrait-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" hidden>'+
    '<div class="form-controls">'+btn('選擇照片','pick-photo','solid')+
    (current?btn('使用預設臉模','clear-portrait'):'')+'</div>'+
    (current?'<img class="dialog-art" src="'+current+'" alt="目前頭像">':'')+
    '<p class="divider details-copy" id="photo-help" aria-live="polite">建議用光線充足、單人正面的照片。</p>'+
    '<div id="crop-editor" hidden><canvas id="crop" width="320" height="320" aria-label="裁切預覽"></canvas>'+
    '<div class="crop-options">'+field('裁切臉型','<select id="mask-shape">'+
    options(Object.fromEntries(Object.entries(headShapes).map(([key,shape])=>[key,shape.label])),editBody.draft.face)+'</select>')+
    field('大小','<input id="zoom" type="range" min="48" max="230" value="100">')+
    field('左右','<input id="x" type="range" min="-190" max="190" value="0">')+
    field('上下','<input id="y" type="range" min="-190" max="190" value="0">')+
    field('角度','<input id="angle" type="range" min="-42" max="42" value="0">')+'</div>'+
    '<div class="form-controls">'+btn('重新自動定位','auto-crop')+btn('套用頭像','apply-crop','solid')+'</div></div>'+
    '<div class="form-controls">'+btn('回到尺寸','body-from-crop','text-button')+'</div>');
}
function cropSettings() {
  return Object.fromEntries(['x','y','zoom','angle'].map(id=>[id,Number(byId(id).value)]));
}
function drawCrop(preview=true) {
  const target=preview?byId('crop'):document.createElement('canvas');
  if(!preview) target.width=target.height=320;
  paintCrop(target,cropSession.photo,cropSession.fit,byId('mask-shape').value,cropSettings(),preview);
  return target;
}
async function loadPortrait(file) {
  const help=byId('photo-help');
  try{
    const photo=await readPhoto(file);
    if(!help.isConnected) return;
    cropSession={photo,fit:initialCrop(photo)};
    byId('crop-editor').hidden=false;
    drawCrop();
    const crop=byId('crop');
    let drag;
    crop.onpointerdown=event=>{
      crop.setPointerCapture(event.pointerId);
      drag={x:event.clientX,y:event.clientY,initial:cropSettings(),scale:320/crop.clientWidth};
    };
    crop.onpointermove=event=>{
      if(!drag) return;
      byId('x').value=drag.initial.x+(event.clientX-drag.x)*drag.scale;
      byId('y').value=drag.initial.y+(event.clientY-drag.y)*drag.scale;
      drawCrop();
    };
    crop.onlostpointercapture=()=>{drag=undefined;};
    await autoCrop();
  } catch(error) {
    if(help.isConnected) help.textContent=error.message||'無法讀取這張圖片，請試用 JPG 或 PNG。';
  }
}
async function autoCrop() {
  if(!cropSession||cropSession.busy) return;
  const session=cropSession,help=byId('photo-help');
  session.busy=true;
  help.textContent='正在這台裝置上定位臉部…';
  try{
    const fit=await detectCrop(session.photo);
    if(cropSession!==session) return;
    if(!fit) {
      help.textContent='找不到清楚的人臉。可以拖曳照片、調整大小，或換一張正面照。';
      return;
    }
    session.fit=fit;
    for(const id of ['x','y','angle']) byId(id).value=0;
    byId('zoom').value=100;
    drawCrop();
    help.textContent='已定位人臉。可選臉型、拖曳或微調後再套用。';
  }catch(error) {
    if(cropSession!==session) return;
    help.textContent=location.protocol==='file:'?error.message:'自動定位暫時無法使用。你仍可以手動裁切。';
  }finally {session.busy=false;}
}
function openDetails(id) {
  const item=get(id);
  modal(escape(item.name),'<img class="dialog-art" src="'+thumbnail(item)+'" alt="'+escape(item.name)+'">'+
    '<p>'+escape([item.brand,item.style].filter(Boolean).join(' · '))+'</p>'+
    (item.source?'<p class="details-copy">依品牌版型製作的試穿示意。</p><p><a target="_blank" rel="noopener noreferrer" href="'+item.source+'">查看官網款式參考 ↗</a></p>':'')+
    '<div class="form-controls">'+btn('穿這件','wear','solid','data-id="'+id+'"')+'</div>');
}
function openCustom() {
  modal('新增單品','<form id="custom-form">'+field('品名','<input required maxlength="48" name="name" placeholder="例如，白色工作襯衫">')+
    '<div class="fields">'+field('類別','<select name="category" id="custom-category">'+options(categories,filters.category)+'</select>')+
    field('試穿版型','<select name="cut" id="custom-cut">'+options(cuts[filters.category],'')+'</select>')+
    field('試穿顏色','<input name="color" type="color" value="#577285">')+
    field('衣櫥照片（選填）','<input name="photo" type="file" accept="image/*">')+'</div>'+
    '<p class="details-copy">照片會顯示在衣櫥。人台使用你選的版型與顏色。</p><div class="form-controls"><button class="solid">加入衣櫥</button></div></form>');
}
function lookForm(key) {
  const record=key==='log';
  modal(record?'記下穿搭':'收藏這套','<form id="look-form" data-key="'+key+'">'+
    flat(data.outfit)+
    '<div class="fields">'+field('穿搭名稱','<input name="name" maxlength="48" placeholder="例如，週末出門">')+
    (record?field('日期','<input name="date" type="date" required max="'+today()+'" value="'+today()+'">'):'')+'</div>'+
    (record?field('備註','<textarea name="note" maxlength="200" rows="2"></textarea>'):'')+
    '<div class="form-controls"><button class="solid">'+(record?'儲存紀錄':'加入收藏')+'</button></div></form>');
}
function settings() {
  const theme=data.theme==='light'?'深色模式':'淺色模式';
  modal('設定與備份','<p>身形、頭像、衣櫥和穿搭紀錄都存在此瀏覽器。</p>'+
    '<div class="form-controls">'+btn(theme,'theme')+btn('匯出備份','export')+btn('還原備份','import')+'</div>'+
    '<input id="backup-file" type="file" accept=".json,application/json" hidden>'+
    '<p class="divider"><a href="./classic.html">開啟原版衣櫃功能</a></p>');
}
function wear(id) {
  const item=get(id);
  if(!item)return;
  if(save({...data,outfit:{...data.outfit,[item.category]:id}})) {
    if(dialog.open) dialog.close();
    if(view==='closet') {
      note('已穿上 '+item.name+'。回試衣間看效果。');
      renderCatalog();
    } else {
      renderAvatar();renderCatalog();
      if(!media.matches) canvas.animate([{opacity:.78},{opacity:1}],{duration:180,easing:'ease-out'});
    }
  }
}
function swap(step) {
  const choices=presets[data.profile];
  if(presetIndex<0) presetIndex=step<0?0:-1;
  const nextIndex=(presetIndex+step+choices.length)%choices.length;
  const outfit=Object.fromEntries([...kinds].map((key,i)=>[key,data.profile+'-'+key+'-'+choices[nextIndex][i]]));
  if(save({...data,outfit})){
    presetIndex=nextIndex;
    renderAvatar();renderCatalog();
  }
}

function click(event) {
  const target=event.target.closest('button[data-action]');
  if(!target)return;
  const {action,id,key,tab,turn}=target.dataset;
  switch(action){
    case 'tab':setView(tab);break;
    case 'body':bodyPanel(data.profile,activeProfile());break;
    case 'direct-portrait':
      editBody={line:data.profile,draft:{...activeProfile()}};
      portraitPanel();
      break;
    case 'body-from-crop':bodyPanel(editBody.line,editBody.draft);break;
    case 'portrait':portraitPanel();break;
    case 'pick-photo':byId('portrait-file').click();break;
    case 'auto-crop':void autoCrop();break;
    case 'apply-crop':{
      editBody.draft.face=byId('mask-shape').value;
      const image=drawCrop(false).toDataURL('image/webp',.89);
      if(persistBody(image,true)){dialog.close();note('已套用頭像');}
      break;
    }
    case 'clear-portrait':if(persistBody('',true)){dialog.close();note('已換回預設臉模');}break;
    case 'swap':swap(Number(turn));break;
    case 'zoom':{
      const closeup=target.getAttribute('aria-pressed')!=='true';
      target.setAttribute('aria-pressed',String(closeup));
      target.querySelector('span').textContent=closeup?'看全身':'看臉';
      avatar?.zoom(closeup);
      break;
    }
    case 'category':case 'focus-category':
      filters.category=key;
      renderTools(view==='closet'?'closet':'rack');renderCatalog();
      if(action==='focus-category') byId('rack-title').scrollIntoView({block:'nearest'});
      break;
    case 'details':openDetails(id);break;
    case 'wear':wear(id);break;
    case 'take-off':{
      const outfit={...data.outfit};delete outfit[key];
      if(save({...data,outfit})){renderAvatar();renderCatalog();}
      break;
    }
    case 'custom':openCustom();break;
    case 'save':lookForm('saved');break;
    case 'record':lookForm('log');break;
    case 'load':{
      const row=data[key].find(entry=>entry.id===id);
      if(row&&save({...data,profile:row.profile,outfit:{...row.outfit}})){
        filters.line=row.profile;setView('studio');note('已載入 '+row.name);
      }
      break;
    }
    case 'remove-look':
      modal('刪除穿搭','<p>確定刪除這筆穿搭？</p><div class="form-controls">'+btn('取消','dismiss')+
        btn('刪除','confirm-remove','solid','data-key="'+key+'" data-id="'+id+'"')+'</div>');break;
    case 'confirm-remove':
      if(save({...data,[key]:data[key].filter(entry=>entry.id!==id)})){dialog.close();renderRows(key);}
      break;
    case 'settings':settings();break;
    case 'theme':
      if(save({...data,theme:data.theme==='light'?'dark':'light'})){
        document.documentElement.dataset.theme=data.theme;
        settings();
      }
      break;
    case 'export':{
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url;link.download='穿搭日記朋友版-'+today()+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      break;
    }
    case 'import':byId('backup-file').click();break;
    case 'confirm-import':
      if(pendingBackup&&save(pendingBackup)){
        pendingBackup=null;document.documentElement.dataset.theme=data.theme;
        filters={line:data.profile,category:'top',style:'',q:''};
        dialog.close();setView('studio');note('已還原備份');
      }
      break;
    case 'dismiss':dialog.close();break;
  }
}
let pendingBackup;
document.addEventListener('click',click);
document.addEventListener('input',event=>{
  const input=event.target;
  if(input.dataset.filter==='q'){filters.q=input.value;renderCatalog();}
  if(['x','y','zoom','angle','mask-shape'].includes(input.id)&&cropSession) drawCrop();
  if(input.form?.id==='body-form' && input.id!=='body-line') {
    if(input.validity.valid) {
      editBody.draft=readBodyForm();
      updateMini();
    }
  }
});
document.addEventListener('change',async event=>{
  const input=event.target;
  if(['line','style'].includes(input.dataset.filter)) {
    filters[input.dataset.filter]=input.value;renderCatalog();
  }
  if(input.id==='body-line') bodyPanel(input.value,data.bodies[input.value]);
  if(input.id==='custom-category') byId('custom-cut').innerHTML=options(cuts[input.value],'');
  if(input.id==='portrait-file'&&input.files[0]) await loadPortrait(input.files[0]);
  if(input.id==='backup-file'&&input.files[0]) {
    try{
      pendingBackup=readState(JSON.parse(await input.files[0].text()));
      modal('還原備份','<p>這會取代此瀏覽器裡的朋友版身形、頭像、衣櫥與紀錄。</p>'+
        '<div class="form-controls">'+btn('取消','dismiss')+btn('取代並還原','confirm-import','solid')+'</div>');
    }catch(error){note(error instanceof SyntaxError?'無法讀取備份檔。':error.message);}
  }
});
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target,fields=new FormData(form);
  if(form.id==='body-form') {
    editBody.draft=readBodyForm();
    if(persistBody()){dialog.close();note('已套用人台');}
  }
  if(form.id==='look-form') {
    const key=form.dataset.key;
    const name=String(fields.get('name')).trim()||'穿搭 '+today().slice(5).replace('-','/');
    const row={id:uuid(),name,profile:data.profile,outfit:{...data.outfit},date:fields.get('date')||'',note:String(fields.get('note')||'').trim()};
    if(save({...data,[key]:[row,...data[key]]})){dialog.close();note(key==='saved'?'已加入收藏':'已記下穿搭');}
  }
  if(form.id==='custom-form') {
    const button=form.querySelector('button[type="submit"],button.solid');
    if(button.disabled)return;
    const name=String(fields.get('name')).trim();
    if(!name){note('請輸入單品名稱。');return;}
    button.disabled=true;
    try{
      const file=fields.get('photo');
      const photo=file?.size ? (await readPhoto(file,420)).toDataURL('image/webp',.85):'';
      if(!form.isConnected||!dialog.open) return;
      const category=fields.get('category');
      const item={id:'own-'+uuid(),name,category,cut:fields.get('cut'),color:fields.get('color'),photo,brand:'我的單品',line:'own'};
      if(save({...data,custom:[...data.custom,item]})){
        filters={line:'own',category,style:'',q:''};dialog.close();setView('closet',false);note('已加入衣櫥');
      }
    }catch(error){note(error.message);}finally{button.disabled=false;}
  }
});
dialog.addEventListener('close',()=>{
  // A click can reopen the dialog before a queued close event arrives.
  if(dialog.open)return;
  miniAvatar?.dispose();miniAvatar=undefined;
  cropSession=undefined;
  pendingBackup=null;
});
let swipe;
canvas.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  swipe={pointer:event.pointerId,x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointerup',event=>{
  if(swipe?.pointer!==event.pointerId)return;
  const dx=event.clientX-swipe.x;
  if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(event.clientY-swipe.y)*1.4)swap(dx<0?1:-1);
  swipe=undefined;
});
canvas.addEventListener('lostpointercapture',()=>{swipe=undefined;});

for(const node of document.querySelectorAll('i[data-icon]')) node.outerHTML=icon(node.dataset.icon);
document.documentElement.dataset.theme=data.theme;
try {avatar=createAvatar(canvas);} catch {canvas.hidden=true;}
setView('studio',false);
if(storeNotice) note(storeNotice);
if(location.protocol.startsWith('http')&&'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
