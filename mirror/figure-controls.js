// Layered outfit figures: a mannequin in underwear plus one layer per
// garment, drawn base → shoes → bottoms → top → open outer layer. The
// mannequin closest to the saved body is used; what remains is row-warped.
// Outfits with a garment that has no layer fall back to the illustration.
const layerImageCache=new Map(),figureBaseCache=new Map();
const FIGURE_W=BodyFit.mannequins.frame[0],FIGURE_H=BodyFit.mannequins.frame[1];
function outfitOfLook(j){return {a:looks[j],open:false,j,line:showcases[j].line,title:titles[j]};}
function outfitOfSaved(n){const s=db.saved[n];return {a:s.a,open:!!s.open,line:item(s.a[0])?.p||db.series,title:s.t};}
// Which layers an outfit needs, in drawing order.
function outfitLayers(outfit){
  const worn=outfit.a.filter(i=>item(i)&&item(i).k!==4),ids=worn.filter(i=>item(i).p===outfit.line);
  if(!ids.length||ids.length!==worn.length)return null;
  const outer=ids.find(i=>slot(i)===0),inner=ids.find(i=>slot(i)===1);
  const legs=ids.find(i=>item(i).k===2),feet=ids.find(i=>item(i).k===3);
  const list=[{name:'base'}];
  if(feet!=null)list.push({name:String(feet)});
  if(legs!=null)list.push({name:String(legs)});
  if(outer!=null&&inner!=null&&outfit.open)list.push({name:String(inner),clip:outer+'o'},{name:outer+'o'});
  else if(outer!=null)list.push({name:String(outer)});
  else if(inner!=null)list.push({name:String(inner)});
  return list;
}
// A plan says which art to draw and with which warp; null means flat-lay.
function figurePlan(outfit,body){
  const layers=outfitLayers(outfit),line=outfit.line;
  if(layers){
    const fitted=fittedPlan(layers,line,body);
    if(fitted)return fitted;
    const ready=type=>{const art=BodyFit.mannequins.types[type]?.[line];return !!art&&layers.every(l=>art.layers[l.name]&&mannequinArt[type]?.[line]?.[l.name]);};
    const pick=BodyFit.mannequinFor(line,body,ready);
    if(pick&&(pick.type==='me'||HeadFit.anchors[pick.index]))return {...pick,line,layers,key:line+'|'+pick.type+'|'+layers.map(l=>l.name+(l.clip?'^':'')).join(',')};
  }
  if(outfit.j!=null&&lookArt[outfit.j])return {line,index:outfit.j,profile:body,look:outfit.j,key:'look'+outfit.j};
  return null;
}
function layerImage(type,line,name){
  const src=mannequinArt[type][line][name];
  if(!layerImageCache.has(src)){
    const image=new Image();image.src=src;
    layerImageCache.set(src,image.decode().then(()=>image).catch(error=>{layerImageCache.delete(src);throw error;}));
  }
  return layerImageCache.get(src);
}
// Hides the parts of an inner top that stick out past the open outer layer.
function clipToOuter(source,outer,ob,ib){
  const work=document.createElement('canvas');work.width=FIGURE_W;work.height=FIGURE_H;
  const wctx=work.getContext('2d',{willReadFrequently:true});
  wctx.drawImage(outer,ob[0],ob[1]);
  const span=wctx.getImageData(0,0,FIGURE_W,FIGURE_H).data;
  wctx.clearRect(0,0,FIGURE_W,FIGURE_H);
  wctx.drawImage(source,ib[0],ib[1]);
  const image=wctx.getImageData(0,0,FIGURE_W,FIGURE_H),data=image.data;
  for(let y=ob[1];y<ob[1]+ob[3];y++){
    let left=-1,right=-1;
    for(let x=ob[0];x<ob[0]+ob[2];x++)if(span[(y*FIGURE_W+x)*4+3]>40){if(left<0)left=x;right=x;}
    if(left<0)continue;
    for(let x=ib[0];x<ib[0]+ib[2];x++)if(x<left||x>right)data[(y*FIGURE_W+x)*4+3]=0;
  }
  wctx.putImageData(image,0,0);
  return work;
}
function figureBase(plan,keepHead=false){
  if(plan.look!=null)return loadBodyImage(plan.look);
  if(plan.fitted){
    const key=plan.key+(keepHead?'|head':'');
    if(!figureBaseCache.has(key)){
      if(figureBaseCache.size>30)figureBaseCache.clear();
      figureBaseCache.set(key,fittedBase(plan,keepHead).catch(error=>{figureBaseCache.delete(key);throw error;}));
    }
    return figureBaseCache.get(key);
  }
  if(!figureBaseCache.has(plan.key)){
    if(figureBaseCache.size>30)figureBaseCache.clear();
    const boxes=BodyFit.mannequins.types[plan.type][plan.line].layers;
    figureBaseCache.set(plan.key,Promise.all(plan.layers.map(l=>layerImage(plan.type,plan.line,l.name))).then(async images=>{
      const canvas=document.createElement('canvas');canvas.width=FIGURE_W;canvas.height=FIGURE_H;
      const ctx=canvas.getContext('2d');
      // cut masks: where a garment is narrower than this mannequin's underwear (or a top
      // hangs over the waistband), everything drawn so far is erased past the garment's
      // edge just before it is drawn, so the outline follows the garment
      const cuts=await Promise.all(plan.layers.map(l=>l.name!=='base'&&boxes[l.name+'c']&&mannequinArt[plan.type][plan.line][l.name+'c']?layerImage(plan.type,plan.line,l.name+'c'):null));
      for(const [n,layer] of plan.layers.entries()){
        const box=boxes[layer.name];
        if(cuts[n]){ctx.globalCompositeOperation='destination-out';
          const cb=boxes[layer.name+'c'];ctx.drawImage(cuts[n],cb[0],cb[1]);
          ctx.globalCompositeOperation='source-over';}
        if(layer.clip){
          const outer=await layerImage(plan.type,plan.line,layer.clip);
          ctx.drawImage(clipToOuter(images[n],outer,boxes[layer.clip],box),0,0);
        }else ctx.drawImage(images[n],box[0],box[1]);
      }
      return canvas;
    }).catch(error=>{figureBaseCache.delete(plan.key);throw error;}));
  }
  return figureBaseCache.get(plan.key);
}
// Puts a finished figure on its canvas. One drawn to size already has its build, so it
// only grows or shrinks with height; the ready-made ones are row-warped.
function paintFigure(canvas,image,plan){
  if(plan.fitted)BodyFit.drawWhole(canvas,image,plan.line,plan.profile);
  else BodyFit.draw(canvas,image,plan.line,plan.index,plan.profile);
}
function outfitData(outfit){
  return 'data-outfit="'+outfit.a.join(',')+'" data-open="'+(outfit.open?1:0)+'" data-line="'+outfit.line+'"'+(outfit.j!=null?' data-look="'+outfit.j+'"':'');
}
function outfitFromCanvas(canvas){
  const look=canvas.dataset.look;
  return {a:canvas.dataset.outfit.split(',').map(Number),open:canvas.dataset.open==='1',line:canvas.dataset.line,j:look==null?null:Number(look)};
}
