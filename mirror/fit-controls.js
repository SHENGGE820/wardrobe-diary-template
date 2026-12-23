// Garments that are drawn to size. fit-engine.mjs works out the picture and the verdict
// from height, weight and the garment's centimetres; everything here is the choosing.
const fitRound=['pants','pants-f','skirt'];
// Chart numbers as people read them: bottoms are measured all the way around.
function fitChart(i,name){
  const {key}=fitItems[i],size=FitEngine.data.garments[key].sizes[name];
  return Object.fromEntries(Object.entries(size).map(([part,cm])=>[part,fitRound.includes(key)&&(part==='waist'||part==='hip')?cm*2:cm]));
}
const fitNames=i=>Object.keys(FitEngine.data.garments[fitItems[i].key].sizes);
// The size an item is drawn in: {name (null for typed numbers), cm}, or null when the
// numbers are missing or belong to a garment too unlike the drawing.
function fitSize(i){
  const fit=fitItems[i];
  if(!fit||!item(i))return null;
  const chart=itemSpec(i).chart,sizes=Object.values(FitEngine.data.garments[fit.key].sizes),cm={};
  for(const [part] of fit.fields){
    if(chart[part]===undefined){if(fit.optional?.includes(part))continue;return null;}
    if(sizes[0][part]===undefined)continue;
    cm[part]=chart[part]/(fitRound.includes(fit.key)&&(part==='waist'||part==='hip')?2:1);
    const all=sizes.map(size=>size[part]);
    if(cm[part]<Math.min(...all)*.72||cm[part]>Math.max(...all)*1.4)return null;
  }
  const name=fitNames(i).find(n=>Object.entries(fitChart(i,n)).every(([part,value])=>chart[part]===value))??null;
  return {name,cm};
}
function fitWho(line,body){
  const profile=BodyFit.profileOf(body,line);
  return FitEngine.person(line,profile,BodyFit.shapes[profile.shape].width.slice(1,4));
}
const ownFigure=line=>Boolean(BodyFit.mannequins.types.me?.[line]);
// A plan that draws at least one garment to size, or null for the ready-made figure.
function fittedPlan(layers,line,body){
  if(ownFigure(line))return null;
  const sized=layers.map(l=>{
    const fit=fitItems[parseInt(l.name)];
    // the jacket is measured hanging open; buttoned up it stays the ready-made drawing
    if(!fit||(fit.key==='jacket')!==l.name.endsWith('o'))return null;
    const size=fitSize(parseInt(l.name));
    return size&&{item:fit.key,cm:size.cm};
  });
  const who=sized.some(Boolean)?fitWho(line,body):null;
  if(!who)return null;
  const type=FitEngine.kindFor(line,who.mass),art=BodyFit.mannequins.types[type]?.[line];
  if(!art||!layers.every((l,n)=>sized[n]||art.layers[l.name]))return null;
  const parts=layers.map((l,n)=>({...sized[n],name:l.name,
    role:l.name==='base'?'base':item(parseInt(l.name)).k===3?'shoes':item(parseInt(l.name)).k===2?'legs':l.clip||slot(parseInt(l.name))===1?'inner':'outer'}));
  const profile=BodyFit.profileOf(body,line),girths=[who.chest,who.waist,who.hips].map(v=>v.toFixed(1));
  return {type,index:BodyFit.mannequinIndex(line,type),line,layers,profile,fitted:true,who,parts,
    key:'fit|'+[line,type,profile.height,who.mass.toFixed(2),...girths].join('|')+'|'+parts.map(p=>p.name+(p.cm?JSON.stringify(p.cm):'')).join(',')};
}
const fitPixels=new Map(),fitCloth=new Map();
async function fitPixelsOf(type,line,name){
  const box=BodyFit.mannequins.types[type][line].layers[name],key=type+line+name;
  if(!box||!mannequinArt[type][line][name])return null;
  if(!fitPixels.has(key)){
    if(fitPixels.size>16)fitPixels.clear();
    fitPixels.set(key,layerImage(type,line,name).then(image=>readPixels(image,...box)).catch(error=>{fitPixels.delete(key);throw error;}));
  }
  return fitPixels.get(key);
}
function readPixels(image,x,y,w,h){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
  return FitEngine.fromPixels(x,y,w,h,ctx.getImageData(0,0,w,h).data);
}
function fitClothOf(key,type,line){
  const id=key+type;
  if(!fitCloth.has(id)){
    const [ox,oy]=FitEngine.data.figures[line].kinds[type].offset,boxes=Object.entries(FitEngine.data.garments[key].kinds[type].boxes);
    fitCloth.set(id,Promise.all(boxes.map(async([name,[x,y,w,h]])=>{
      const image=new Image();image.src=fitArt[key+'-'+type+'-'+name];await image.decode();
      return [name,readPixels(image,x+ox,y+oy,w,h)];
    })).then(Object.fromEntries).catch(error=>{fitCloth.delete(id);throw error;}));
  }
  return fitCloth.get(id);
}
async function fittedBase(plan,keepHead){
  const {type,line,who}=plan;
  const parts=await Promise.all(plan.parts.map(async part=>part.item?
    {role:part.role,item:part.item,size:FitEngine.scaled(part.cm,who.scale),art:await fitClothOf(part.item,type,line)}:
    {role:part.role,image:await fitPixelsOf(type,line,part.name),cut:part.role==='base'?null:await fitPixelsOf(type,line,part.name+'c')}));
  const {pic}=FitEngine.drawFigure({sex:line,mass:who.mass,body:who.body,parts,keepHead});
  const canvas=document.createElement('canvas');canvas.width=pic.w;canvas.height=pic.h;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(pic.w,pic.h);
  FitEngine.toPixels(pic,image.data);ctx.putImageData(image,0,0);
  return canvas;
}

// ---- choosing a size -------------------------------------------------------
function fitVerdict(i,cm,line=item(i).p,body=db.bodies?.[line]){
  const who=fitWho(line,body);
  return who&&FitEngine.verdict(fitItems[i].key,who,cm);
}
function pickSize(i,name){
  const chosen=fitSize(i),typed=Object.keys(itemSpec(i).chart).length>0&&!chosen?.name,inPop=$('pop').open;
  if(chosen?.name!==name&&typed&&!confirm('「'+item(i).n+'」已經有你填的尺寸，要換成參考尺寸表的 '+name+' 嗎？'))return;
  if(page===1&&!inPop)mixView='body';
  save(()=>{
    const spec={...item(i).spec};
    if(chosen?.name===name){delete spec.size;delete spec.chart;}
    else{spec.size=name;spec.chart=fitChart(i,name);}
    if(Object.keys(spec).length)db.items[i].spec=spec;else delete db.items[i].spec;
  },{keepLook:true});
  if(inPop)detail(i);
}
function sizeChips(i){
  const chosen=fitSize(i),sizes=fitNames(i).map(name=>({name,cm:FitEngine.data.garments[fitItems[i].key].sizes[name],on:chosen?.name===name}));
  if(chosen&&!chosen.name)sizes.push({name:itemSpec(i).size||'自填',cm:chosen.cm,on:true,own:true});
  return '<div class=size-chips role=group aria-label="'+esc(item(i).n)+' 尺碼">'+sizes.map(({name,cm,on,own})=>{
    const verdict=fitVerdict(i,cm);
    return '<button type=button aria-pressed='+on+' class="'+(on?'on':'')+(verdict?.tight?' tight':'')+'"'+(own?' disabled':' onclick="pickSize('+i+',\''+name+'\')"')+'><b>'+esc(name)+'</b>'+(verdict?'<small>'+verdict.tag+'</small>':'')+'</button>';
  }).join('')+'</div>';
}
function rangeNote(line,body){
  const {height}=BodyFit.profileOf(body,line),[low,high]=FitEngine.weightRange(line,height);
  return height+' 公分目前能照尺碼畫 '+low+'–'+high+' 公斤，超出時先用原本的示意圖。';
}
// Clothes that would not close are still drawn, closed; say so next to the picture.
function fitWarning(outfit){
  if(!figurePlan(outfit,currentBody(outfit.line))?.fitted)return '';
  const list=outfit.a.filter(i=>fitItems[i]&&fitSize(i)).map(i=>[i,fitVerdict(i,fitSize(i).cm)]).filter(([,verdict])=>/穿不下|扣不/.test(verdict.tag));
  return list.length?'<p class=size-warn>'+list.map(([i,verdict])=>esc(item(i).n)+' '+esc(itemSpec(i).size||'')+' '+verdict.tag).join('、')+'，圖上只是示意</p>':'';
}
// The size row of the mixing page, for every garment in the outfit that can be fitted.
function fitPanel(outfit){
  const list=outfit.a.filter(i=>fitItems[i]&&item(i).p===outfit.line);
  if(!list.length)return '';
  const line=outfit.line,body=currentBody(line),inRange=fitWho(line,body);
  const rows=list.map(i=>{
    const chosen=fitSize(i),verdict=chosen&&fitVerdict(i,chosen.cm);
    let note=verdict?'和你比：'+[verdict.text,verdict.length].filter(Boolean).join('；'):chosen||!inRange?'':'選一個尺碼，看穿起來的樣子。';
    if(chosen&&fitItems[i].key==='jacket'&&!(outfit.open&&outfit.a.some(n=>slot(n)===1)))note+=(note?'。':'')+(outfit.a.some(n=>slot(n)===1)?'按「敞開」':'加一件內搭再按「敞開」')+'，才看得到尺碼差別';
    return '<div class=size-row><span>'+esc(item(i).n)+'</span>'+sizeChips(i)+(note?'<small>'+note+'</small>':'')+'</div>';
  }).join('');
  return '<section class=size-panel aria-label="試尺碼"><div class=size-body><span><b>試尺碼</b> '+body.height+' cm · '+body.weight+' kg'+(db.bodies?.[line]?'':'（預設）')+'</span>'+
    btn(db.bodies?.[line]?'改身形':'輸入身高體重','openBodyEditor()')+'</div>'+
    (inRange?'':'<small class=warn>'+rangeNote(line,body)+'</small>')+
    (ownFigure(line)?'<small>你的專屬人台不會跟著尺碼變形，這裡只比對尺寸。</small>':'')+rows+'<small>尺碼數字借用同類商品的官方尺寸表。點衣櫃裡的單品，可以改成你吊牌上的數字。</small></section>';
}
