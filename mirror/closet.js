const paths=[
'M12 7c0-2 3-1 3-3a3 3 0 0 0-6 0M12 7 2 15q-1 2 2 2h16q3 0 2-2L12 7Z',
'M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3a4 4 0 0 1-8 0Z',
'M3 3h18v17H3zM12 3v17M9 10v3m6-3v3M5 20v2m14-2v2',
'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5']
const glyph=n=>'<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24"><path d="'+paths[n]+'"/></svg>'
function bay(arr,slots,hasFit=false){
  const shelves=arr.map(i=>'<button class="shelf '+(item(i).k<3?'hang':item(i).k===3?'shoes':'accessory')+'" aria-label="查看'+esc(item(i).n)+'" onclick="detail('+i+')">'+art(i)+'</button>');
  if(hasFit&&shelves.length<slots)shelves.push('<button class="shelf fit-shelf" onclick="openBodyEditor()" aria-label="調整身形">'+
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16 16 3l5 5L8 21zM10 9l2 2m1-5 2 2m-8 4 2 2"/></svg>'+
    '<span>身形</span></button>');
  if(hasFit&&shelves.length<slots)shelves.push('<button class="shelf fit-shelf face-shelf" onclick="openFaceEditor()" aria-label="更換頭像">'+
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'+
    '<span>頭像</span></button>');
  while(shelves.length<slots)shelves.push('<div class="shelf vacant" aria-hidden="true"></div>');
  return '<div class="bay">'+shelves.join('')+'</div>'
}
function fitting(o){
  const pieces=[...o.a].sort((a,b)=>item(a).k-item(b).k)
  const clothing=pieces.filter(i=>item(i).k!==4), accessories=pieces.filter(i=>item(i).k===4);
  return '<div class="cabinet">'+bay(clothing,3)+stage(o)+bay(accessories,2,true)+'</div>'
}
function showDates(){
  $('pop').innerHTML='<div class="bar"><h2>選擇日期</h2>'+btn('關閉','pop.close()')+'</div>'+calendar()
  $('pop').showModal()
}
let section=-1,expanded=false
function rackTabs(){
  return '<div class="rackTabs">'+['全櫃',...types].map((t,i)=>btn(t,'section='+(i-1)+';render()',section===i-1?'on':'')).join('')+'</div>'
}
function decorate(){
  document.body.dataset.page=page
  document.querySelectorAll('#tabs button').forEach((b,i)=>b.insertAdjacentHTML('afterbegin',glyph(i)))
  const stageEl=document.querySelector('.stage')
  if(stageEl){
    stageEl.querySelector('.prev').setAttribute('aria-label','上一套')
    stageEl.querySelector('.next').setAttribute('aria-label','下一套')
  }
  const active=document.querySelector('.gallery .active')
  if(active)active.parentNode.scrollLeft=active.offsetLeft-active.parentNode.offsetLeft-(active.parentNode.clientWidth-active.clientWidth)/2
  if(page===2){
    const app=$('app'),top=app.querySelector('.bar')
    top.lastChild.remove()
    top.append(app.querySelector('.spotlight .main'))
    app.prepend(top)
    const foot=app.querySelector('footer')
    foot.before(app.querySelector('details'),app.querySelector('.spotlight'))
    app.querySelector('#closet-items').before(document.createRange().createContextualFragment(rackTabs()))
  }
  if(page===3)$('app').insertAdjacentHTML('afterbegin','<h2>穿搭紀錄</h2>')
}
