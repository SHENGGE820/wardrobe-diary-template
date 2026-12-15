// Puts a saved photo head on an outfit illustration: removes the painted
// head (kept neck), places the photo head eye-to-eye and chin-to-chin, moves
// its skin toward the painted neck and closes gaps at the jaw.
import anchors from './face-anchors.json';
import {frame,manualGuide,clamp,smooth,mid,canvasOf,blur,toLab,fromLab,similarityMatrix,
  loadVision,photoHead,manualHead,applyMatrix} from './head-mask.mjs';

export {anchors,frame,manualGuide,loadVision,photoHead,manualHead,similarityMatrix};
export const defaultTone=60;
export const ranges={size:[85,115],x:[-15,15],y:[-15,15],angle:[-15,15]};
export const defaultAdjust={size:100,x:0,y:0,angle:0};
const goodNumber=(value,[min,max])=>Number.isFinite(value)&&value>=min&&value<=max;
export function headIsValid(value){
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    typeof value.img==='string'&&value.img.length<900000&&
    /^data:image\/(webp|png);base64,[A-Za-z0-9+/]+=*$/.test(value.img)&&
    Array.isArray(value.skin)&&value.skin.length===3&&value.skin.every(v=>Number.isInteger(v)&&v>=0&&v<=255)&&
    goodNumber(value.tone,[0,100])&&typeof value.auto==='boolean'&&
    !!value.adjust&&typeof value.adjust==='object'&&
    Object.keys(value.adjust).length===4&&Object.entries(ranges).every(([key,range])=>goodNumber(value.adjust[key],range));
}
// Matrix taking the saved frame onto outfit `index`, with the user's size,
// angle (about the chin) and offset (in eye-to-chin units).
export function placement(index,adjust=defaultAdjust,scale=1){
  const face=anchors[index],eye=mid(...face.eyes).map(v=>v*scale),chin=face.chin.map(v=>v*scale);
  const base=similarityMatrix(frame.eye,frame.chin,eye,chin);
  const unit=Math.hypot(chin[0]-eye[0],chin[1]-eye[1]);
  const r=adjust.angle*Math.PI/180,k=adjust.size/100,c=Math.cos(r)*k,s=Math.sin(r)*k;
  const tx=chin[0]+adjust.x/100*unit,ty=chin[1]+adjust.y/100*unit;
  // M = T(t)·R·S·T(-chin)·base
  const [a,b,cc,d,e,f]=base;
  const ra=c*a-s*b,rb=s*a+c*b,rc=c*cc-s*d,rd=s*cc+c*d;
  const re=c*(e-chin[0])-s*(f-chin[1])+tx,rf=s*(e-chin[0])+c*(f-chin[1])+ty;
  return [ra,rb,rc,rd,re,rf];
}
// Halve the head until a single smoothed draw shrinks it at most 2×.
function shrinkFor(head,scale){
  let source=head,factor=1;
  while(scale*factor<.5){
    const next=canvasOf(Math.ceil(source.width/2),Math.ceil(source.height/2)),ctx=next.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,next.width,next.height);
    source=next;factor*=2;
  }
  return {source,factor};
}
export function composite(base,removal,index,head,options={}){
  const face=anchors[index];
  if(!face)throw new RangeError('Unknown illustrated outfit.');
  const W=base.naturalWidth||base.width,H=base.naturalHeight||base.height,scale=W/340;
  const out=canvasOf(W,H),ctx=out.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(base,0,0,W,H);
  const original=ctx.getImageData(0,0,W,H).data;
  const [bx,by,bw,bh]=face.removal.box;
  ctx.globalCompositeOperation='destination-out';
  ctx.drawImage(removal,bx*scale,by*scale,bw*scale,bh*scale);
  ctx.globalCompositeOperation='source-over';

  const matrix=placement(index,{...defaultAdjust,...options.adjust},scale);
  const {source,factor}=shrinkFor(head,Math.hypot(matrix[0],matrix[1]));
  const layer=canvasOf(W,H),lctx=layer.getContext('2d',{willReadFrequently:true});
  lctx.imageSmoothingEnabled=true;lctx.imageSmoothingQuality='high';
  lctx.setTransform(matrix[0]*factor,matrix[1]*factor,matrix[2]*factor,matrix[3]*factor,matrix[4],matrix[5]);
  lctx.drawImage(source,0,0);
  lctx.setTransform(1,0,0,1,0,0);
  // Skin toward the painted neck tone; hair keeps its own colour.
  const pixels=lctx.getImageData(0,0,W,H),data=pixels.data;
  const strength=clamp((options.tone??defaultTone)/100,0,1);
  const skin=toLab(...(options.skin||face.neck)),target=toLab(...face.neck);
  const shift=target.map((v,k)=>(v-skin[k])*strength);
  const channels=[0,1,2].map(()=>new Float32Array(W*H));
  // The photo neck fades out just below the chin into the painted neck.
  const headChin=applyMatrix(matrix,frame.chin),unit=Math.hypot(matrix[0],matrix[1])*(frame.chin[1]-frame.eye[1]);
  for(let i=0;i<W*H;i++){
    if(!data[i*4+3])continue;
    const y=Math.floor(i/W),lab=toLab(data[i*4],data[i*4+1],data[i*4+2]);
    const near=1-smooth(12,30,Math.hypot((lab[0]-skin[0])*.5,lab[1]-skin[1],lab[2]-skin[2]));
    // Skin only: long hair keeps hanging past the chin.
    if(y>headChin[1])data[i*4+3]=Math.round(data[i*4+3]*(1-near*smooth(headChin[1]+unit*.08,headChin[1]+unit*.42,y)));
    if(near>0&&strength>0){
      const rgb=fromLab(lab[0]+shift[0]*near,lab[1]+shift[1]*near,lab[2]+shift[2]*near);
      data[i*4]=rgb[0];data[i*4+1]=rgb[1];data[i*4+2]=rgb[2];
    }
  }
  // Light unsharp mask so the photo holds up beside painted line work.
  for(let k=0;k<3;k++)for(let i=0;i<W*H;i++)channels[k][i]=data[i*4+k];
  const soft=channels.map(channel=>blur(channel,W,H,Math.max(1,Math.round(scale))));
  for(let i=0;i<W*H;i++)if(data[i*4+3])for(let k=0;k<3;k++)data[i*4+k]=clamp(Math.round(data[i*4+k]+.7*(data[i*4+k]-soft[k][i])),0,255);
  lctx.putImageData(pixels,0,0);
  ctx.drawImage(layer,0,0);

  // Beside the jaw, notches between the photo head and the painted neck
  // close with neck colour. Only pixels that were painted skin are touched,
  // so removed painted hair stays removed.
  const result=ctx.getImageData(0,0,W,H),px=result.data,neckLab=toLab(...face.neck);
  const paintedSkin=i=>original[i*4+3]>128&&
    Math.hypot((toLab(original[i*4],original[i*4+1],original[i*4+2])[0]-neckLab[0])*.5,
      toLab(original[i*4],original[i*4+1],original[i*4+2])[1]-neckLab[1],toLab(original[i*4],original[i*4+1],original[i*4+2])[2]-neckLab[2])<26;
  const eyeY=(face.eyes[0][1]+face.eyes[1][1])/2*scale,chinX=face.chin[0]*scale,chinY=face.chin[1]*scale;
  const reach=Math.abs(face.eyes[1][0]-face.eyes[0][0])*2.2*scale;
  for(let y=Math.floor(eyeY+(chinY-eyeY)*.5);y<Math.min(H,chinY+26*scale);y++){
    let left=-1,right=-1;
    for(let x=Math.max(0,Math.floor(chinX-reach));x<Math.min(W,chinX+reach);x++)if(px[(y*W+x)*4+3]>200){if(left<0)left=x;right=x;}
    for(let x=left+1;x<right;x++){
      const i=y*W+x,a=px[i*4+3]/255;
      if(a<.95&&paintedSkin(i)){
        for(let k=0;k<3;k++)px[i*4+k]=Math.round(px[i*4+k]*a+face.neck[k]*.86*(1-a));
        px[i*4+3]=255;
      }
    }
  }
  ctx.putImageData(result,0,0);
  return out;
}
