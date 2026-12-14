const canOpen=i=>i!=null&&item(i)?.ico!=null&&Boolean(icons[item(i).ico+'o'])
const art=(i,cls='thumb',opened=false)=>{
  if(i==null||!item(i))return ''
  let u=item(i).img
  if(u)return '<img class="'+cls+'" alt="'+esc(item(i).n)+'" src="'+u+'">'
  let k=item(i).ico,src=k!=null?((opened?icons[k+'o']:null)||icons[k]):null
  return src?'<img class="'+cls+'" alt="'+esc(item(i).n)+'" src="'+src+'">':'<span class="'+cls+' noimg">'+esc(item(i).n.slice(0,4))+'</span>'
}
let draft=[],opened=false,cat=0
function flat(a,op){
  let valid=a.filter(i=>item(i))
  let outer=valid.find(i=>slot(i)===0),inner=valid.find(i=>slot(i)===1),leg=valid.find(i=>item(i).k==2),feet=valid.find(i=>item(i).k==3)
  return '<div class=flat><div class=stack>'+art(leg,'legs')+art(inner,'inner'+(outer==null?' solo':''))+art(outer,'outer',op&&canOpen(outer))+art(feet,'feet')+'</div><div class=extras>'+valid.filter(i=>item(i).k==4).map(i=>art(i)).join('')+'</div></div>'
}
function useLook(j){draft=db.demo&&looks[j]?[...looks[j]]:[];opened=j>0;page=1;cat=0;render();window.scrollTo(0,0)}
const slot=i=>item(i)?.u?1:item(i).k<2?0:item(i).k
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
  draft=draft.filter(i=>item(i))
  let main=draft.find(i=>slot(i)===0),notYet=draft.filter(i=>[1,2].includes(item(i).s))
  return '<section class=studio><div>'+flat(draft,opened)+'</div><div>'+bar('<h2>自由配衣</h2>'+(draft.length?'<div class=row>'+btn('存成收藏','savePreset()')+btn('清空搭配','draft=[];opened=false;render()','plain')+'</div>':''))+
  (canOpen(main)?'<div class=switch>'+btn('扣起','opened=false;render()',opened?'':'on')+btn('敞開','opened=true;render()',opened?'on':'')+'</div>':'')+
  '<div class=row>'+draft.map(i=>btn(esc(item(i).n)+' ×','choosePiece('+i+')','chip')).join('')+'</div>'+
  '<div class=actions><input aria-label="穿搭日期" type=date value="'+day+'" onchange="if(this.value)pick(this.value)"><button class=main onclick="wornDraft()" '+(!draft.length||day>today()||notYet.length?'disabled':'')+'>記下這套</button></div>'+
  (notYet.length?'<small class=warn>'+list(notYet)+' 尚未入櫃，僅供試搭。</small>':day>today()?'<small>當天再記錄。</small>':'')+
  '<small style="display:block">平鋪示意，存成收藏後會自動加入「穿搭」每日輪替推薦。</small></div></section>'+
  '<div class=switch>'+['上身','內搭','下身','鞋','配件'].map((t,k)=>btn(t,'cat='+k+';render()',k===cat?'on':'')).join('')+'</div><div class=tiles>'+ids().filter(i=>slot(i)===cat).map(i=>btn(art(i)+'<span>'+esc(item(i).n)+'</span><small>'+status(i)+'</small>','choosePiece('+i+')',draft.includes(i)?'chosen':'')).join('')+'</div>'+
  (db.saved.length?'<h3>已收藏搭配</h3><div class=saved>'+db.saved.map((p,n)=>'<div class=scard><button type=button class=sopen onclick="loadPreset('+n+')">'+flat(p.a,p.open)+'<b>'+esc(p.t)+'</b><small>'+list(p.a)+'</small></button>'+btn('刪除','removePreset('+n+')','plain')+'</div>').join('')+'</div>':'')
}
function fromLog(n){let r=records(day)[n];draft=[...r.a];opened=!!r.open;page=1;cat=0;day=today();render();window.scrollTo(0,0)}
