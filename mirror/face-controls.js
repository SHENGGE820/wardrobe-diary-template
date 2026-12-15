// Photo head: upload a front-facing photo; on a web address the face and
// hair are cut out automatically, opened as a file the head is lined up by
// hand. Only the cut-out head is stored, per series.
const headImageCache=new Map(),figureCache=new Map(),removalCache=new Map();
const lineLooks=line=>showcases.map((look,index)=>({look,index})).filter(({look})=>look.line===line);
const canDetect=()=>/^https?:$/.test(location.protocol);
function currentFace(line=db.series){
  const face=db.faces?.[line];
  return HeadFit.headIsValid(face)?face:null;
}
function loadImage(cache,src){
  if(!cache.has(src)){
    const image=new Image();
    image.src=src;
    cache.set(src,image.decode().then(()=>image).catch(error=>{cache.delete(src);throw error;}));
  }
  return cache.get(src);
}
const loadRemoval=index=>loadImage(removalCache,HeadFit.anchors[index].removal.mask);
function faceKey(face){
  return face.img.length+':'+face.img.slice(-48)+':'+face.tone+':'+JSON.stringify(face.adjust)+':'+face.skin;
}
// The figure for one plan (see figure-controls.js), with the saved head in
// place if any. A draft head (a canvas) is used directly by the editor preview.
async function loadFigure(plan,face){
  const base=await figureBase(plan);
  // the own figure already has the owner's face
  if(!face||plan.type==='me')return base;
  const draw=head=>loadRemoval(plan.index).then(removal=>
    HeadFit.composite(base,removal,plan.index,head,{tone:face.tone,adjust:face.adjust,skin:face.skin}));
  if(face.canvas)return draw(face.canvas);
  const key=plan.key+'|'+faceKey(face);
  if(!figureCache.has(key)){
    if(figureCache.size>24)figureCache.clear();
    figureCache.set(key,loadImage(headImageCache,face.img).then(draw));
  }
  return figureCache.get(key).catch(error=>{figureCache.delete(key);throw error;});
}
async function readFacePhoto(file){
  if(!file||!/^image\//.test(file.type))throw new Error('請選擇照片檔，例如 JPG、PNG 或 WebP。');
  if(file.size>30*1024*1024)throw new Error('照片超過 30 MB，請先縮小再選。');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
  }catch{
    throw new Error('這張照片無法讀取，請換一張 JPG 或 PNG。');
  }finally{
    URL.revokeObjectURL(url);
  }
}
function faceRange(name,label,[min,max],value,unit){
  return '<label class=face-range><span>'+label+'<output id=face-'+name+'-out>'+value+unit+'</output></span>'+
    '<input type=range name='+name+' aria-label="'+label+'" min='+min+' max='+max+' step=1 value='+value+'></label>';
}
function openFaceEditor(){
  const line=db.series,available=lineLooks(line),saved=currentFace(line),frame=HeadFit.frame;
  const shown=page===0&&pool().length?pool()[idx%pool().length]:null;
  let position=Math.max(0,available.findIndex(({index})=>index===shown?.j));
  const adjust={...HeadFit.defaultAdjust,...saved?.adjust};
  const dialog=$('pop');
  dialog.innerHTML='<form id=face-form class="fit-form face-form">'+
    '<div class="bar fit-head"><div><h2>更換頭像</h2><p>'+seriesLabel()+' · 照片只在本機處理</p></div>'+
    btn('取消','pop.close()')+'</div><div class="fit-content face-content">'+
    '<div class=face-crop><div class=face-crop-box><canvas id=face-crop width='+frame.w+' height='+frame.h+' role=img aria-label="頭像裁切"></canvas>'+
    '<button type=button id=face-pick class=face-pick>選擇正面照</button></div>'+
    '<p id=face-hint class=face-hint aria-live=polite></p>'+
    '<div class=face-tools><button type=button id=face-change>換一張照片</button><button type=button id=face-mode hidden></button></div>'+
    '<input hidden id=face-file type=file accept="image/*"></div>'+
    '<div class=face-side><div class=face-result>'+
    '<div class=face-zoom><canvas id=face-close width=220 height=240 role=img aria-label="頭像近看"></canvas></div>'+
    '<div class="fit-window face-window"><canvas id=face-preview width=340 height='+BodyFit.canvasHeight+' role=img aria-label="換頭全身預覽"></canvas>'+
    '<button type=button class=fit-prev aria-label="預覽上一套">‹</button><button type=button class=fit-next aria-label="預覽下一套">›</button></div></div>'+
    '<p id=face-caption class=face-caption></p><p id=face-error class=face-error aria-live=polite></p>'+
    '<div class=face-options>'+
    faceRange('size','大小',HeadFit.ranges.size,adjust.size,'%')+faceRange('x','左右',HeadFit.ranges.x,adjust.x,'')+
    faceRange('y','上下',HeadFit.ranges.y,adjust.y,'')+faceRange('angle','旋轉',HeadFit.ranges.angle,adjust.angle,'°')+
    faceRange('tone','膚色貼近插畫',[0,100],saved?.tone??HeadFit.defaultTone,'%')+
    '</div></div></div>'+
    '<div class=fit-actions><button type=button id=face-default>換回預設臉</button><button class=main id=face-apply>套用頭像</button></div></form>';
  dialog.dataset.panel='face';
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  dialog.addEventListener('close',()=>{delete dialog.dataset.panel;},{once:true});
  const form=$('face-form'),cropCanvas=$('face-crop'),fileInput=$('face-file'),hint=$('face-hint'),modeButton=$('face-mode');
  // mode: null (painted face), 'saved', 'auto' or 'manual'.
  let mode=saved?'saved':null,photo=null,autoHead=null,savedHead=null,crop=null,manual=null,frameRequest=0,busy=0;
  const setHint=text=>{hint.textContent=text;};
  const autoHint='已自動去背。頭的位置或大小不對時，用下方滑桿微調。';
  setHint(saved?(saved.auto?'目前的頭像。可用下方滑桿微調，或換一張照片。':'目前的頭像（手動裁切）。可微調或換一張照片。'):
    '選一張正面、光線均勻、頭髮完整入鏡的照片。只保存去背後的頭像。');
  if(saved)loadImage(headImageCache,saved.img).then(image=>{
    if(!form.isConnected||mode!=='saved')return;
    const canvas=document.createElement('canvas');
    canvas.width=frame.w;canvas.height=frame.h;
    canvas.getContext('2d').drawImage(image,0,0,frame.w,frame.h);
    savedHead={canvas,skin:saved.skin};
    schedule();
  }).catch(()=>{});
  function cropMatrix(){
    const r=crop.angle*Math.PI/180,c=Math.cos(r)*crop.zoom,s=Math.sin(r)*crop.zoom;
    return [c,s,-s,c,160-c*crop.cx+s*crop.cy,200-s*crop.cx-c*crop.cy];
  }
  function draftHead(){
    if(mode==='auto')return autoHead;
    if(mode==='manual'){manual??=HeadFit.manualHead(photo,cropMatrix());return manual;}
    if(mode==='saved')return savedHead;
    return null;
  }
  function settings(){
    const value={};
    for(const key of Object.keys(HeadFit.ranges))value[key]=form.elements[key].valueAsNumber;
    return {tone:form.elements.tone.valueAsNumber,adjust:value};
  }
  function paintCrop(){
    const ctx=cropCanvas.getContext('2d');
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,frame.w,frame.h);
    const head=draftHead();
    if(mode==='manual'){
      ctx.fillStyle='#24211e';ctx.fillRect(0,0,frame.w,frame.h);
      ctx.imageSmoothingQuality='high';
      ctx.globalAlpha=.4;ctx.setTransform(...cropMatrix());ctx.drawImage(photo,0,0);
      ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
      ctx.drawImage(head.canvas,0,0);
      const g=HeadFit.manualGuide;
      ctx.strokeStyle='#fff4d8';ctx.lineWidth=2;ctx.setLineDash([6,4]);
      ctx.beginPath();ctx.ellipse(g.head.cx,g.head.cy,g.head.rx,g.head.ry,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle='#ffcf5a';ctx.lineWidth=2.5;
      for(const [x,y] of g.eyes){ctx.beginPath();ctx.moveTo(x-11,y);ctx.lineTo(x+11,y);ctx.moveTo(x,y-11);ctx.lineTo(x,y+11);ctx.stroke();}
      ctx.beginPath();ctx.moveTo(130,g.chin);ctx.lineTo(190,g.chin);ctx.stroke();
    }else if(head){
      ctx.drawImage(head.canvas,0,0,frame.w,frame.h);
    }
  }
  function schedule(){
    if(frameRequest)return;
    frameRequest=requestAnimationFrame(async()=>{
      frameRequest=0;
      if(!form.isConnected||!dialog.open)return;
      for(const key of [...Object.keys(HeadFit.ranges),'tone'])
        $('face-'+key+'-out').textContent=form.elements[key].value+({size:'%',tone:'%',angle:'°'}[key]||'');
      form.classList.toggle('has-photo',!!mode||busy>0);
      form.classList.toggle('manual',mode==='manual');
      $('face-default').disabled=!mode;
      $('face-apply').disabled=busy>0||(!mode&&!saved);
      paintCrop();
      const {look,index}=available[position],head=draftHead();
      $('face-caption').textContent=look.title+(head?' · 換頭預覽':' · 預設臉');
      try{
        const plan=figurePlan(outfitOfLook(index),currentBody(line));
        if(!plan)throw new Error('No figure art.');
        const figure=await loadFigure(plan,head?{canvas:head.canvas,skin:head.skin,...settings()}:null);
        if(!form.isConnected)return;
        BodyFit.draw($('face-preview'),figure,line,plan.index,plan.profile);
        const close=$('face-close'),cctx=close.getContext('2d'),a=HeadFit.anchors[plan.index];
        const scale=(figure.naturalWidth||figure.width)/340,eye=[(a.eyes[0][0]+a.eyes[1][0])/2,(a.eyes[0][1]+a.eyes[1][1])/2];
        const unit=Math.hypot(a.chin[0]-eye[0],a.chin[1]-eye[1]);
        const cx=(eye[0]+a.chin[0])/2*scale,cy=((eye[1]+a.chin[1])/2+unit*.25)*scale,half=unit*1.55*scale;
        cctx.clearRect(0,0,close.width,close.height);
        cctx.imageSmoothingQuality='high';
        cctx.drawImage(figure,cx-half,cy-half*1.09,half*2,half*2.18,0,0,close.width,close.height);
        $('face-preview').dataset.painted='true';
        $('face-error').textContent='';
      }catch{
        if(form.isConnected)$('face-error').textContent='這套穿搭暫時無法預覽。';
      }
    });
  }
  function startManual(message){
    crop={cx:photo.width/2,cy:photo.height*.4,zoom:256/(.6*Math.min(photo.width,photo.height)),angle:0};
    manual=null;mode='manual';
    modeButton.hidden=!autoHead;modeButton.textContent='改回自動去背';
    setHint(message||'拖曳照片，讓雙眼對準兩個十字、下巴對準短線；雙指或滾輪縮放。');
    schedule();
  }
  async function usePhoto(canvas){
    photo=canvas;autoHead=null;manual=null;
    if(!canDetect()){
      startManual('直接開檔時無法自動去背，請手動對齊：雙眼對準十字、下巴對準短線。用網址開啟可自動去背。');
      return;
    }
    busy++;mode=null;modeButton.hidden=true;
    setHint('正在辨識臉和頭髮…第一次需要載入辨識模型。');
    schedule();
    try{
      const vision=await HeadFit.loadVision(new URL('vendor/',document.baseURI).href);
      const head=HeadFit.photoHead(vision,canvas);
      if(!form.isConnected||photo!==canvas)return;
      if(!head){startManual('照片裡找不到正面的臉，請手動對齊，或換一張更清楚的正面照。');return;}
      autoHead=head;mode='auto';
      modeButton.hidden=false;modeButton.textContent='改用手動裁切';
      setHint(autoHint);
    }catch{
      if(form.isConnected&&photo===canvas)startManual('辨識模型無法載入，請手動對齊：雙眼對準十字、下巴對準短線。');
    }finally{
      busy--;schedule();
    }
  }
  const choose=()=>fileInput.click();
  $('face-pick').onclick=choose;
  $('face-change').onclick=choose;
  modeButton.onclick=()=>{
    if(mode==='auto')startManual();
    else if(autoHead){mode='auto';modeButton.textContent='改用手動裁切';setHint(autoHint);schedule();}
  };
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];
    fileInput.value='';
    if(!file)return;
    try{await usePhoto(await readFacePhoto(file));}
    catch(error){$('face-error').textContent=error.message;}
  };
  for(const [css,step] of [['.fit-prev',-1],['.fit-next',1]]){
    form.querySelector(css).onclick=()=>{position=(position+step+available.length)%available.length;schedule();};
  }
  form.oninput=()=>schedule();
  // Manual crop: drag to move; two fingers or the wheel to zoom.
  const pointers=new Map();
  let pinch=null;
  const toFrame=event=>{
    const box=cropCanvas.getBoundingClientRect();
    return [(event.clientX-box.left)*frame.w/box.width,(event.clientY-box.top)*frame.h/box.height];
  };
  const setZoom=value=>{crop.zoom=Math.min(20,Math.max(.02,value));manual=null;};
  cropCanvas.onpointerdown=event=>{
    if(mode!=='manual')return;
    cropCanvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,toFrame(event));
    if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={distance:Math.hypot(a[0]-b[0],a[1]-b[1]),zoom:crop.zoom};}
  };
  cropCanvas.onpointermove=event=>{
    if(mode!=='manual'||!pointers.has(event.pointerId))return;
    const last=pointers.get(event.pointerId),now=toFrame(event);
    pointers.set(event.pointerId,now);
    if(pointers.size===2&&pinch){
      const [a,b]=[...pointers.values()];
      setZoom(pinch.zoom*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.distance);
    }else if(pointers.size===1){
      const r=crop.angle*Math.PI/180,dx=now[0]-last[0],dy=now[1]-last[1];
      crop.cx-=(Math.cos(r)*dx+Math.sin(r)*dy)/crop.zoom;
      crop.cy-=(-Math.sin(r)*dx+Math.cos(r)*dy)/crop.zoom;
      manual=null;
    }
    schedule();
  };
  cropCanvas.onpointerup=cropCanvas.onpointercancel=event=>{
    pointers.delete(event.pointerId);
    if(pointers.size<2)pinch=null;
  };
  cropCanvas.onwheel=event=>{
    if(mode!=='manual')return;
    event.preventDefault();
    setZoom(crop.zoom*Math.exp(-event.deltaY*.0015));
    schedule();
  };
  $('face-default').onclick=()=>{
    mode=null;photo=null;autoHead=null;manual=null;
    modeButton.hidden=true;
    setHint('套用後換回插畫原本的臉。也可以再選一張照片。');
    schedule();
  };
  form.onsubmit=event=>{
    event.preventDefault();
    if(busy)return;
    if(!mode){
      save(()=>{if(db.faces)delete db.faces[line];},{keepLook:true});
      say('已換回預設臉');
      return;
    }
    const head=draftHead();
    if(!head)return;
    let img=head.canvas.toDataURL('image/webp',.9);
    if(!img.startsWith('data:image/webp'))img=head.canvas.toDataURL('image/png');
    const face={img,skin:head.skin.map(v=>Math.round(v)),...settings(),auto:mode==='auto'||(mode==='saved'&&!!saved?.auto)};
    if(!HeadFit.headIsValid(face)){$('face-error').textContent='頭像無法儲存，請換一張照片。';return;}
    save(()=>{db.faces={...db.faces,[line]:face};},{keepLook:true});
  };
  schedule();
}
