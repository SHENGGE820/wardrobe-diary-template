const canOpen=i=>i!=null&&Boolean(icons[i+'o'])
const art=(i,cls='thumb',opened=false)=>{
  if(i==null||!item(i))return ''
  let u=item(i).img
  if(u)return '<img class="'+cls+'" alt="'+esc(item(i).n)+'" src="'+u+'">'
  let k=i,src=(opened?icons[k+'o']:null)||icons[k]
  return src?'<img class="'+cls+'" alt="'+esc(item(i).n)+'" src="'+src+'">':'<span class="'+cls+' noimg">'+esc(item(i).n.slice(0,4))+'</span>'
}

let draft=[...showcases.find(x=>x.line===db.series).ids],opened=false,cat=0,scene='全部',mixView='flat';
const scenarios=showcases.map(x=>({line:x.line,g:x.g,s:x.s,t:x.title,a:x.ids,open:false,tip:x.tip})).concat(rainLooks);
function useScene(n){let x=scenarios[n];if(!x)return;draft=[...x.a];opened=!!x.open;page=1;cat=0;render();window.scrollTo(0,0)}
function flat(a,op){
  let outer=a.find(i=>slot(i)===0),inner=a.find(i=>slot(i)===1),leg=a.find(i=>item(i).k==2),feet=a.find(i=>item(i).k==3)
  const unbuttoned=op&&canOpen(outer);
  const shorter=['short','cargoShort','skirt','skort'].includes(item(leg)?.cut);
  return '<div class=flat><div class=stack>'+art(leg,'legs'+(shorter?' shorts':''))+
    art(inner,'inner'+(outer==null?' solo':''))+art(outer,'outer',unbuttoned)+
    (unbuttoned?art(inner,'inner inner-front'):'')+art(feet,'feet')+
    '</div><div class=extras>'+a.filter(i=>item(i).k==4).map(i=>art(i)).join('')+'</div></div>'
}

function useLook(j){if(!looks[j])return;draft=[...looks[j]];opened=false;page=1;cat=0;render();window.scrollTo(0,0)}
const slot=i=>!!item(i)?.u?1:item(i).k<2?0:item(i).k;
function choosePiece(i){
  if(draft.includes(i))draft=draft.filter(x=>x!==i)
  else{draft=draft.filter(x=>slot(i)===4||slot(x)!==slot(i));draft.push(i)}
  if(!draft.some(x=>canOpen(x)))opened=false
  render();window.scrollTo(0,0)
}
function wornDraft(){
  let out=draft.find(i=>canOpen(i)),label=out!=null?(opened?'敞開':'扣起'):''
  if(!draft.length||day>today()||draft.some(i=>[1,2].includes(item(i).s)))return
  let clash=draft.filter(i=>db.skip[item(i).k]&&status(i)&&(!['本週穿過','暫停穿'].includes(status(i))||db.strict&&week(day).includes(i)))
  if(clash.length&&!confirm(list(clash)+' 已穿過，仍要記下嗎？'))return
  save(()=>{(db.logs[day]??=[]).push({a:[...draft],t:'自由搭配 '+label,note:'',open:opened});page=3})
}
function savePreset(){
  if(!draft.length)return
  $('pop').innerHTML='<form id=preset>'+bar('<h2>存成收藏</h2>'+btn('取消','pop.close()'))+'<p><input id=pt required maxlength=32 value="搭配 '+(db.saved.length+1)+'" placeholder="搭配名稱"></p><div class=actions>'+btn('取消','pop.close()')+'<button class=main>儲存收藏</button></div></form>'
  $('preset').onsubmit=e=>{e.preventDefault();let t=$('pt').value.trim();if(t)save(()=>{db.saved.push({t,a:[...draft],open:opened});page=1})}
  $('pop').showModal();$('pt').select()
}
function loadPreset(n){let p=db.saved[n];if(!p)return;draft=[...p.a];opened=!!p.open;page=1;render();window.scrollTo(0,0)}
function removePreset(n){if(confirm('刪除收藏「'+db.saved[n].t+'」？'))save(()=>{db.saved.splice(n,1);page=1})}
function mix(){
  let main=draft.find(i=>slot(i)===0),inner=draft.find(i=>slot(i)===1),notYet=draft.filter(i=>[1,2].includes(item(i).s))
  let sc=scenarios.find(x=>x.a.length===draft.length&&x.a.every(i=>draft.includes(i)))
  const outfit={a:draft,open:opened,line:db.series,title:'自由搭配'};
  const canWear=draft.length&&figurePlan(outfit,currentBody(db.series))?.type;
  const view=canWear&&mixView==='body'?person(outfit):flat(draft,opened);
  const toggle=canWear?'<div class="switch mix-view">'+btn('平鋪',"mixView='flat';render()",mixView==='body'?'':'on')+btn('穿上',"mixView='body';render()",mixView==='body'?'on':'')+'</div>':'';
  const sizes=fitPanel(outfit);
  return '<section class="studio'+(sizes&&view.includes('<canvas')?' sizing':'')+'"><div>'+toggle+view+(mixView==='body'?fitWarning(outfit):'')+'</div><div>'+bar('<h2>自由配衣</h2>'+(draft.length?'<div class=row>'+btn('存成收藏','savePreset()')+btn('清空搭配','draft=[];opened=false;render()','plain')+'</div>':''))+
  (canOpen(main)?'<div class=switch>'+btn('扣起','opened=false;render()',opened?'':'on')+btn('敞開','opened=true;render()',opened?'on':'')+'</div>':'')+
  sizes+
  (draft.length?'<details class=chosenItems '+(expanded?'open':'')+' ontoggle="if(this.isConnected)expanded=this.open"><summary>已選 '+draft.length+' 件</summary><div class=row>'+draft.map(i=>btn(esc(item(i).n)+' ×','choosePiece('+i+')','chip')).join('')+'</div></details>':'')+
  (sc?'<p>'+esc(sc.tip)+'</p>':'')+
  '<div class=actions><input aria-label="穿搭日期" type=date value="'+day+'" onchange="if(this.value)pick(this.value)"><button class=main onclick="wornDraft()" '+(!draft.length||day>today()||notYet.length?'disabled':'')+'>記下這套</button></div>'+
  (notYet.length?'<small class=warn>'+list(notYet)+' 尚未入櫃，僅供試搭。</small>':day>today()?'<small>當天再記錄。</small>':'')+
  '<small style="display:block">'+(canWear&&mixView==='body'?(figurePlan(outfit,currentBody(db.series)).fitted?'依身高、體重和尺寸表算出來的示意圖，布料垂墜和實際試穿會有出入。':'穿上示意依目前身形，開襟外套會疊在內搭外面。'):'平鋪示意，實際下襬長度依外衣而定。')+'</small></div></section>'+
  '<div class=switch>'+['上身','內搭','下身','鞋','配件'].map((t,k)=>btn(t,'cat='+k+';render()',k===cat?'on':'')).join('')+'</div><div class=tiles>'+ids().filter(i=>inSeries(i)&&slot(i)===cat).map(i=>btn(art(i)+'<span>'+esc(item(i).n)+'</span><small>'+status(i)+'</small>','choosePiece('+i+')',draft.includes(i)?'chosen':'')).join('')+'</div>'+
  (db.saved.length?'<h3>已收藏搭配</h3><div class=saved>'+db.saved.map((p,n)=>({p,n})).filter(({p})=>p.a.every(inSeries)).map(({p,n})=>'<div class=scard><button type=button class=sopen onclick="loadPreset('+n+')">'+flat(p.a,p.open)+'<b>'+esc(p.t)+'</b><small>'+list(p.a)+'</small></button>'+btn('刪除','removePreset('+n+')','plain')+'</div>').join('')+'</div>':'')+
  '<h3>情境推薦（上班／外出／雨天）</h3><div class=closet-bar><div class=chips>'+['全部','上班','外出','雨天'].map(g=>btn(g,'scene=\''+g+'\';render()',scene===g?'on':'')).join('')+'</div></div><div class=saved>'+scenarios.map((x,n)=>({x,n})).filter(({x})=>x.line===db.series&&(scene==='全部'||x.g===scene)).map(({x,n})=>'<div class=scard><button type=button class=sopen onclick="useScene('+n+')">'+flat(x.a,x.open)+'<span class=meta-pill>'+x.g+' · '+x.s+'</span><b>'+esc(x.t)+'</b><small>'+esc(x.tip)+'</small></button></div>').join('')+'</div>'
}
function fromLog(n){let r=records(day)[n];draft=[...r.a];opened=!!r.open;page=1;cat=0;day=today();render();window.scrollTo(0,0)}
