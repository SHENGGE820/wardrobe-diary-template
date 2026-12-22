const bodyImageCache=new Map();
function loadBodyImage(index){
  if(!bodyImageCache.has(index)){
    const image=new Image();
    image.src=lookArt[index];
    bodyImageCache.set(index,image.decode().then(()=>image).catch(error=>{
      bodyImageCache.delete(index);
      throw error;
    }));
  }
  return bodyImageCache.get(index);
}
function renderBodyCanvas(canvas,outfit,profile,face=currentFace(outfit.line)){
  const plan=figurePlan(outfit,profile);
  if(!plan)return Promise.reject(new Error('No figure art for this outfit.'));
  const paint=Symbol(plan.key);
  canvas.bodyPaint=paint;
  return loadFigure(plan,face).then(image=>{
    if(canvas.isConnected&&canvas.bodyPaint===paint){
      paintFigure(canvas,image,plan);
      canvas.dataset.painted='true';
      canvas.dataset.mannequin=plan.type||'look';
      canvas.dataset.fitted=plan.fitted?'true':'false';
      if(canvas.closest('.studio'))mixFigure=canvas;
    }
  });
}
function currentBody(line=db.series){
  return BodyFit.profileOf(db.bodies?.[line],line);
}
// The mixing page redraws on every choice; the last figure stays up until the next is ready.
let mixFigure=null;
function paintBodyFigures(){
  for(const canvas of document.querySelectorAll('canvas[data-outfit]')){
    const outfit=outfitFromCanvas(canvas);
    if(mixFigure&&canvas.closest('.studio')&&mixFigure.dataset.line===canvas.dataset.line)canvas.getContext('2d').drawImage(mixFigure,0,0);
    renderBodyCanvas(canvas,outfit,currentBody(outfit.line)).catch(()=>{
      if(!canvas.isConnected)return;
      const holder=document.createElement('div');
      holder.innerHTML=outfit.j!=null?'<img class="person" alt="'+canvas.getAttribute('aria-label')+'" src="'+lookArt[outfit.j]+'">':flat(outfit.a,outfit.open);
      canvas.replaceWith(holder.firstElementChild);
    });
  }
}
function bodyNumber(key,field,value){
  const unit=field.unit||'cm';
  const optional=!Object.hasOwn(BodyFit.basics,key);
  const label=field.label+'（'+unit+'）';
  const number='<input type=number inputmode=decimal name="'+key+'" aria-label="'+label+'" min="'+field.min+
    '" max="'+field.max+'" step="0.5" '+(optional?'placeholder="自動"':'required')+' value="'+(value??'')+'">';
  const slider=optional?'':'<input type=range aria-label="拖曳調整'+field.label+'" data-slider="'+key+'" min="'+field.min+
    '" max="'+field.max+'" step="0.5" value="'+value+'">';
  return '<div class="fit-field '+(optional?'fit-extra':'fit-basic')+'"><label><span>'+label+'</span>'+number+'</label>'+slider+'</div>';
}
function openBodyEditor(){
  const line=db.series;
  const available=showcases.map((look,index)=>({outfit:outfitOfLook(index),title:look.title,index})).filter(({outfit})=>outfit.line===line);
  const shown=page===0&&pool().length?pool()[idx%pool().length]:null;
  // from the mixing page, start with the outfit being put together
  const mixing={a:[...draft],open:opened,line,title:'目前搭配'};
  if(page===1&&draft.length&&figurePlan(mixing,currentBody(line))?.type)available.unshift({outfit:mixing,title:mixing.title,index:-1});
  let position=Math.max(0,available.findIndex(({index})=>index===shown?.j));
  const body=currentBody(line),dialog=$('pop');
  const options=Object.entries(BodyFit.shapes).map(([value,shape])=>'<option value="'+value+'"'+(body.shape===value?' selected':'')+'>'+shape.label+'</option>').join('');
  dialog.innerHTML='<form id=fit-form class=fit-form>'+
    '<div class="bar fit-head"><div><h2>調整身形</h2><p>'+seriesLabel()+' · 穿搭比例預覽</p></div>'+
    btn('取消','pop.close()')+'</div><div class=fit-content>'+
    '<div class=fit-preview><div class=fit-window><canvas id=fit-preview width=340 height='+BodyFit.canvasHeight+' role=img aria-label="身形變化預覽"></canvas>'+
    '<button type=button class=fit-prev aria-label="預覽上一套">‹</button><button type=button class=fit-next aria-label="預覽下一套">›</button></div>'+
    '<p id=fit-look-caption></p><p id=fit-sizes></p><p id=fit-error aria-live=polite></p></div>'+
    '<div class=fit-options>'+Object.entries(BodyFit.basics).map(([key,field])=>bodyNumber(key,field,body[key])).join('')+
    '<label class=fit-shape>身形<select name=shape aria-label="身形">'+options+'</select></label>'+
    '<details class=fit-details><summary>進階比例（選填）</summary><div class=fit-fields>'+
    Object.entries(BodyFit.measurements).map(([key,field])=>bodyNumber(key,field,body[key])).join('')+'</div><small>照尺碼畫的單品只看身高、體重、胸圍、腰圍和臀圍。</small></details></div></div>'+
    '<div class=fit-actions><button type=button id=fit-reset>恢復預設</button><button class=main>套用身形</button></div></form>';
  dialog.dataset.panel='body';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  const form=$('fit-form'),canvas=$('fit-preview');
  const closePanel=()=>{delete dialog.dataset.panel;};
  dialog.addEventListener('close',closePanel,{once:true});
  let frame,later,last=0;
  function read(){
    const value={shape:form.elements.shape.value};
    for(const key of [...Object.keys(BodyFit.basics),...Object.keys(BodyFit.measurements)]){
      const input=form.elements[key];
      if(input.value!==''&&input.validity.valid)value[key]=input.valueAsNumber;
      else if(Object.hasOwn(BodyFit.basics,key))value[key]=body[key];
    }
    return BodyFit.profileOf(value,line);
  }
  function schedule(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!form.isConnected||!dialog.open)return;
      const {outfit,title}=available[position];
      const draft=read();
      $('fit-look-caption').textContent=title+' · '+draft.height+' cm · '+draft.weight+' kg';
      canvas.setAttribute('aria-label','身形變化預覽，'+title+'，'+draft.height+' 公分，'+draft.weight+' 公斤');
      const sized=outfit.a.filter(i=>fitItems[i]&&fitSize(i));
      $('fit-sizes').textContent=!sized.length?'':fitWho(line,draft)?sized.map(i=>item(i).n+' '+(itemSpec(i).size||'自填尺寸')+'：'+fitVerdict(i,fitSize(i).cm,line,draft).tag).join('、'):rangeNote(line,draft);
      const paint=()=>{
        later=0;
        if(!form.isConnected||!dialog.open)return;
        renderBodyCanvas(canvas,available[position].outfit,read()).then(()=>{last=performance.now();}).catch(()=>{
          if(form.isConnected)$('fit-error').textContent='這張穿搭圖暫時無法預覽。';
        });
      };
      // drawing to size takes a moment, so leave the sliders room to move
      if(!figurePlan(outfit,draft)?.fitted)paint();
      else if(!later)later=setTimeout(paint,Math.max(0,last+120-performance.now()));
    });
  }
  for(const [css,step] of [['.fit-prev',-1],['.fit-next',1]]){
    form.querySelector(css).onclick=()=>{
      position=(position+step+available.length)%available.length;
      schedule();
    };
  }
  form.oninput=event=>{
    const input=event.target;
    if(input.dataset.slider)form.elements[input.dataset.slider].value=input.value;
    else if(Object.hasOwn(BodyFit.basics,input.name)&&input.validity.valid){
      form.querySelector('[data-slider="'+input.name+'"]').value=input.value;
    }
    schedule();
  };
  form.querySelector('#fit-reset').onclick=()=>{
    const base=BodyFit.defaults[line];
    for(const key of Object.keys(BodyFit.measurements))form.elements[key].value='';
    for(const key of Object.keys(BodyFit.basics)){
      form.elements[key].value=base[key];
      form.querySelector('[data-slider="'+key+'"]').value=base[key];
    }
    form.elements.shape.value=base.shape;
    schedule();
  };
  form.onsubmit=event=>{
    event.preventDefault();
    if(!form.reportValidity())return;
    const draft=read();
    save(()=>{db.bodies={...db.bodies,[line]:draft};},{keepLook:true});
  };
  schedule();
}
