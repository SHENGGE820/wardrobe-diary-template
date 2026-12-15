// Whole-head cut-outs, shared by the app (photos) and measure-faces.cjs
// (painted heads). Browser only: uses canvas.
export const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
// Saved head: upright, eye midpoint and chin on fixed points.
export const frame={w:320,h:400,eye:[160,150],chin:[160,250]};
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
export const median=values=>values.length?values.sort((a,b)=>a-b)[values.length>>1]:0;
export function canvasOf(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w));canvas.height=Math.max(1,Math.round(h));
  return canvas;
}
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const gam=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
const fLab=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;
const fInv=t=>t**3>.008856?t**3:(t-16/116)/7.787;
export function toLab(r,g,b){
  const R=lin(r),G=lin(g),B=lin(b);
  const x=fLab((R*.4124+G*.3576+B*.1805)/.95047),y=fLab(R*.2126+G*.7152+B*.0722),z=fLab((R*.0193+G*.1192+B*.9505)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
export function fromLab(L,A,B){
  const y=(L+16)/116,x=A/500+y,z=y-B/200,X=fInv(x)*.95047,Y=fInv(y),Z=fInv(z)*1.08883;
  return [gam(X*3.2406+Y*-1.5372+Z*-.4986),gam(X*-.9689+Y*1.8758+Z*.0415),gam(X*.0557+Y*-.204+Z*1.057)]
    .map(v=>clamp(Math.round(v),0,255));
}
export function blur(values,w,h,r){
  if(r<1)return values;
  const tmp=new Float32Array(values.length),out=new Float32Array(values.length),span=2*r+1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0;for(let k=-r;k<=r;k++)s+=values[y*w+clamp(x+k,0,w-1)];tmp[y*w+x]=s/span;}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0;for(let k=-r;k<=r;k++)s+=tmp[clamp(y+k,0,h-1)*w+x];out[y*w+x]=s/span;}
  return out;
}
export function dilate(values,w,h,r){
  if(r<1)return values;
  const tmp=new Float32Array(values.length),out=new Float32Array(values.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0;for(let k=-r;k<=r;k++)m=Math.max(m,values[y*w+clamp(x+k,0,w-1)]);tmp[y*w+x]=m;}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0;for(let k=-r;k<=r;k++)m=Math.max(m,tmp[clamp(y+k,0,h-1)*w+x]);out[y*w+x]=m;}
  return out;
}
export function fillPolygon(w,h,points,scaleX=1,scaleY=1){
  const canvas=canvasOf(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const cx=points.reduce((s,p)=>s+p[0],0)/points.length,cy=points.reduce((s,p)=>s+p[1],0)/points.length;
  ctx.beginPath();
  points.forEach(([x,y],i)=>{const X=cx+(x-cx)*scaleX,Y=cy+(y-cy)*scaleY;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);});
  ctx.closePath();ctx.fill();
  const data=ctx.getImageData(0,0,w,h).data,out=new Float32Array(w*h);
  for(let i=0;i<out.length;i++)out[i]=data[i*4+3]/255;
  return out;
}
export function alphaCanvas(values,w,h){
  const canvas=canvasOf(w,h),ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
  for(let i=0;i<values.length;i++){image.data[i*4+3]=Math.round(clamp(values[i],0,1)*255);}
  ctx.putImageData(image,0,0);
  return canvas;
}

// MediaPipe, loaded on demand from the vendor folder (HTTP or HTTPS only).
let visionPromise;
export function loadVision(base){
  visionPromise??=(async()=>{
    const url=String(base);
    const {FaceLandmarker,ImageSegmenter,FilesetResolver}=await import(url+'vision_bundle.mjs');
    const fileset=await FilesetResolver.forVisionTasks(url+'wasm');
    const [landmarker,segmenter]=await Promise.all([
      FaceLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:url+'face_landmarker.task',delegate:'CPU'},runningMode:'IMAGE',numFaces:3}),
      ImageSegmenter.createFromOptions(fileset,{baseOptions:{modelAssetPath:url+'hair_segmenter.tflite',delegate:'CPU'},
        runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true}),
    ]);
    return {landmarker,segmenter};
  })().catch(error=>{visionPromise=undefined;throw error;});
  return visionPromise;
}
export function landmarks(vision,canvas){
  const w=canvas.width,h=canvas.height;
  const faces=vision.landmarker.detect(canvas).faceLandmarks.map(marks=>{
    const p=n=>[marks[n].x*w,marks[n].y*h];
    return {eyes:[p(33),p(263)].sort((a,b)=>a[0]-b[0]),brow:[p(105),p(334)],mouth:p(13),lips:p(14),chin:p(152),oval:OVAL.map(p)};
  });
  // The largest face is the subject.
  return faces.sort((a,b)=>Math.hypot(b.chin[0]-b.eyes[0][0],b.chin[1]-b.eyes[0][1])-Math.hypot(a.chin[0]-a.eyes[0][0],a.chin[1]-a.eyes[0][1]))[0]||null;
}
export function hairOf(vision,canvas){
  let hair=null;
  vision.segmenter.segment(canvas,result=>{
    const mask=result.confidenceMasks.at(-1);
    hair={data:new Float32Array(mask.getAsFloat32Array()),w:mask.width,h:mask.height};
  });
  const {width:w,height:h}=canvas,out=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    out[y*w+x]=hair.data[Math.floor(y*hair.h/h)*hair.w+Math.floor(x*hair.w/w)];
  }
  return out;
}
// Hair connected to the hairline only, so dark clothing or background is
// not mistaken for hair; long hair fades out below the shoulders.
function connectedHair(hair,w,h,face){
  const keep=new Uint8Array(w*h),stack=[],[cx,chinY]=face.chin;
  const ys=face.oval.map(p=>p[1]),xs=face.oval.map(p=>p[0]);
  const top=Math.min(...ys),faceH=Math.max(...ys)-top,faceW=Math.max(...xs)-Math.min(...xs);
  const x0=Math.max(0,Math.floor(Math.min(...xs)-faceW*.1)),x1=Math.min(w,Math.ceil(Math.max(...xs)+faceW*.1));
  for(let y=Math.max(0,Math.floor(top-faceH*.6));y<Math.min(h,top+faceH*.5);y++)for(let x=x0;x<x1;x++){
    const i=y*w+x;if(hair[i]>.5&&!keep[i]){keep[i]=1;stack.push(i);}
  }
  const maxY=chinY+faceH*.9;
  while(stack.length){
    const i=stack.pop(),x=i%w,y=(i-x)/w;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const X=x+dx,Y=y+dy;
      if(X<0||Y<0||X>=w||Y>=h||Y>maxY||Math.abs(X-cx)>faceW*1.3)continue;
      const j=Y*w+X;
      if(!keep[j]&&hair[j]>.35){keep[j]=1;stack.push(j);}
    }
  }
  const out=new Float32Array(w*h);
  for(let i=0;i<out.length;i++)if(keep[i])out[i]=smooth(.45,.85,hair[i])*(1-smooth(chinY+faceH*.55,maxY,Math.floor(i/w)));
  return out;
}
// Whole head: connected hair, face, forehead up to the hairline, ears whose
// colour matches the skin (photos) and an optional fading neck.
export function headMask(face,hair,w,h,{widen=1.05,neck=0,pixels=null,earWiden=0}={}){
  const ys=face.oval.map(p=>p[1]),xs=face.oval.map(p=>p[0]);
  const faceH=Math.max(...ys)-Math.min(...ys),faceW=Math.max(...xs)-Math.min(...xs);
  const skin=fillPolygon(w,h,face.oval,widen,1);
  const eyeY=(face.eyes[0][1]+face.eyes[1][1])/2,mouthY=face.mouth[1];
  let tone=null;
  if(pixels){
    const sample=[[],[],[]];
    for(let y=Math.floor(eyeY+faceH*.04);y<mouthY;y++)for(let x=0;x<w;x++){
      const i=y*w+x;if(skin[i]>.9&&hair[i]<.2)for(let k=0;k<3;k++)sample[k].push(pixels[i*4+k]);
    }
    tone=sample.map(median);
    const toneLab=toLab(...tone),wide=fillPolygon(w,h,face.oval,1.2,1);
    for(let y=Math.max(0,Math.floor(eyeY-faceH*.12));y<Math.min(h,mouthY+faceH*.05);y++)for(let x=0;x<w;x++){
      const i=y*w+x;
      if(wide[i]>.5&&skin[i]<.5){
        const lab=toLab(pixels[i*4],pixels[i*4+1],pixels[i*4+2]);
        if(Math.hypot((lab[0]-toneLab[0])*.5,lab[1]-toneLab[1],lab[2]-toneLab[2])<18)skin[i]=1;
      }
    }
  }
  if(earWiden){
    const ear=fillPolygon(w,h,face.oval,earWiden,1);
    for(let y=Math.max(0,Math.floor(eyeY-faceH*.25));y<Math.min(h,mouthY+faceH*.12);y++)for(let x=0;x<w;x++){
      const i=y*w+x;if(ear[i]>.5)skin[i]=1;
    }
  }
  const kept=connectedHair(hair,w,h,face);
  // Forehead: from the hairline down to the face outline, column by column.
  for(let x=Math.max(0,Math.floor(Math.min(...xs)));x<=Math.min(w-1,Math.ceil(Math.max(...xs)));x++){
    let yFace=-1;for(let y=0;y<h;y++)if(skin[y*w+x]>.5){yFace=y;break;}
    if(yFace<0)continue;
    let yHair=-1;for(let y=Math.max(0,Math.floor(yFace-faceH*.8));y<yFace;y++)if(kept[y*w+x]>.5){yHair=y;break;}
    if(yHair>=0)for(let y=yHair;y<yFace;y++)skin[y*w+x]=1;
  }
  const mask=new Float32Array(w*h),[cx,cy]=face.chin;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let n=0;
    if(neck&&y>cy-faceH*.15){
      n=(1-smooth(.6,1,Math.abs(x-cx)/(faceW*.48)))*(1-smooth(0,faceH*neck,y-cy));
      // Only skin-coloured neck: collars and clothing stay out.
      if(n>0&&tone){
        const i=(y*w+x)*4,lab=toLab(pixels[i],pixels[i+1],pixels[i+2]),t=toLab(...tone);
        n*=1-smooth(16,30,Math.hypot((lab[0]-t[0])*.4,lab[1]-t[1],lab[2]-t[2]));
      }
    }
    mask[y*w+x]=Math.max(kept[y*w+x],skin[y*w+x],n);
  }
  return {mask,tone,skin,hair:kept};
}
// Similarity transform taking a1→b1 and a2→b2, as a canvas matrix.
export function similarityMatrix(a1,a2,b1,b2){
  const ax=a2[0]-a1[0],ay=a2[1]-a1[1],bx=b2[0]-b1[0],by=b2[1]-b1[1],d=ax*ax+ay*ay;
  const c=(ax*bx+ay*by)/d,s=(ax*by-ay*bx)/d;
  return [c,s,-s,c,b1[0]-(c*a1[0]-s*a1[1]),b1[1]-(s*a1[0]+c*a1[1])];
}
export const applyMatrix=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f];

// Photo → saved head. Works in an upright frame 1.6× the saved one so the
// segmenter sees a face of ordinary size, then shrinks.
export function photoHead(vision,photo){
  const found=landmarks(vision,photo);
  if(!found)return null;
  const work=1.6,W=frame.w*work,H=frame.h*work;
  const eye=frame.eye.map(v=>v*work),chin=frame.chin.map(v=>v*work);
  const matrix=similarityMatrix(mid(...found.eyes),found.chin,eye,chin);
  const canvas=canvasOf(W,H),ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.setTransform(...matrix);ctx.drawImage(photo,0,0);ctx.setTransform(1,0,0,1,0,0);
  const map=p=>applyMatrix(matrix,p);
  const face={eyes:found.eyes.map(map),mouth:map(found.mouth),chin:map(found.chin),oval:found.oval.map(map)};
  const image=ctx.getImageData(0,0,W,H);
  // Areas outside the photo are empty; hair there is not real.
  const hair=hairOf(vision,canvas);
  for(let i=0;i<hair.length;i++)if(image.data[i*4+3]<250)hair[i]=0;
  const {mask,tone}=headMask(face,hair,W,H,{widen:1.05,neck:.28,pixels:image.data});
  const soft=blur(mask,W,H,3);
  for(let i=0;i<soft.length;i++)image.data[i*4+3]=Math.round(soft[i]*image.data[i*4+3]);
  ctx.putImageData(image,0,0);
  const out=canvasOf(frame.w,frame.h),octx=out.getContext('2d');
  octx.imageSmoothingQuality='high';octx.drawImage(canvas,0,0,frame.w,frame.h);
  return {canvas:out,skin:tone};
}
// Manual guide in the saved frame: eye marks, chin line and a soft head
// outline. Used when the detector is unavailable (opened as a file).
export const manualGuide={eyes:[[124,150],[196,150]],chin:250,head:{cx:160,cy:168,rx:100,ry:128}};
export function manualHead(photo,matrix){
  const out=canvasOf(frame.w,frame.h),ctx=out.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.setTransform(...matrix);ctx.drawImage(photo,0,0);ctx.setTransform(1,0,0,1,0,0);
  const image=ctx.getImageData(0,0,frame.w,frame.h),{cx,cy,rx,ry}=manualGuide.head,sample=[[],[],[]];
  for(let y=0;y<frame.h;y++)for(let x=0;x<frame.w;x++){
    const i=y*frame.w+x,d=Math.hypot((x-cx)/rx,(y-cy)/ry);
    const neck=y>manualGuide.chin?1-smooth(0,30,y-manualGuide.chin):1;
    image.data[i*4+3]=Math.round(image.data[i*4+3]*(1-smooth(.9,1,d))*neck);
    if(y>165&&y<225&&Math.abs(x-160)<28)for(let k=0;k<3;k++)sample[k].push(image.data[i*4+k]);
  }
  ctx.putImageData(image,0,0);
  return {canvas:out,skin:sample.map(median)};
}
// Painted head → removal mask (hair, face, ears, earrings; not the neck),
// measured on an enlarged crop of the outfit illustration.
export function paintedRemoval(vision,image,box,zoom){
  const canvas=canvasOf(box.w*zoom,box.h*zoom),ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#e8e4dc';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,box.x,box.y,box.w,box.h,0,0,canvas.width,canvas.height);
  const face=landmarks(vision,canvas);
  if(!face)return null;
  const W=canvas.width,H=canvas.height,hair=hairOf(vision,canvas);
  let {mask}=headMask(face,hair,W,H,{widen:1.13,earWiden:1.62});
  for(let i=0;i<mask.length;i++)mask[i]=mask[i]>.2?1:0;
  mask=blur(dilate(mask,W,H,18),W,H,4);
  const full=alphaCanvas(mask,W,H),small=canvasOf(box.w,box.h),sctx=small.getContext('2d');
  sctx.imageSmoothingQuality='high';sctx.drawImage(full,0,0,box.w,box.h);
  return {mask:small,face};
}
