import {FaceLandmarker,ImageSegmenter,FilesetResolver} from './vision.mjs';
const fileset=await FilesetResolver.forVisionTasks(location.origin+'/wasm');
const landmarker=await FaceLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:'/face.task',delegate:'CPU'},runningMode:'IMAGE',numFaces:1});
const segmenter=await ImageSegmenter.createFromOptions(fileset,{baseOptions:{modelAssetPath:'/hair.tflite',delegate:'CPU'},runningMode:'IMAGE',outputCategoryMask:false,outputConfidenceMasks:true});
const OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const load=async src=>{const i=new Image();i.src=src;await i.decode();return i};
const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function analyze(canvas){
  const w=canvas.width,h=canvas.height,marks=landmarker.detect(canvas).faceLandmarks[0];
  if(!marks)throw Error('no face');
  const p=n=>[marks[n].x*w,marks[n].y*h];
  let hair;
  segmenter.segment(canvas,result=>{const m=result.confidenceMasks.at(-1);hair={data:new Float32Array(m.getAsFloat32Array()),w:m.width,h:m.height};});
  return {w,h,eyes:[p(33),p(263)],chin:p(152),mouth:p(13),oval:OVAL.map(p),hair};
}
function fillPoly(w,h,points,scaleX=1,scaleY=1){
  const c=canvasOf(w,h),x=c.getContext('2d'),cx=points.reduce((s,p)=>s+p[0],0)/points.length,cy=points.reduce((s,p)=>s+p[1],0)/points.length;
  x.beginPath();points.forEach(([a,b],i)=>{const X=cx+(a-cx)*scaleX,Y=cy+(b-cy)*scaleY;i?x.lineTo(X,Y):x.moveTo(X,Y)});x.closePath();x.fill();
  const d=x.getImageData(0,0,w,h).data,o=new Float32Array(w*h);for(let i=0;i<o.length;i++)o[i]=d[i*4+3]/255;return o;
}
function blur(v,w,h,r){if(r<1)return v;const t=new Float32Array(v.length),o=new Float32Array(v.length),s=2*r+1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let k=-r;k<=r;k++)a+=v[y*w+clamp(x+k,0,w-1)];t[y*w+x]=a/s}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let k=-r;k<=r;k++)a+=t[clamp(y+k,0,h-1)*w+x];o[y*w+x]=a/s}return o}
function dilate(v,w,h,r){const t=new Float32Array(v.length),o=new Float32Array(v.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0;for(let k=-r;k<=r;k++)m=Math.max(m,v[y*w+clamp(x+k,0,w-1)]);t[y*w+x]=m}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=0;for(let k=-r;k<=r;k++)m=Math.max(m,t[clamp(y+k,0,h-1)*w+x]);o[y*w+x]=m}return o}
// Keeps hair connected to the hairline, so dark clothing or background is not taken for hair.
function connectedHair(hair,w,h,face,info,faceH,faceW){
  const keep=new Uint8Array(w*h),queue=[],[cx]=info.chin,top=Math.min(...info.oval.map(p=>p[1]));
  const xs=info.oval.map(p=>p[0]),x0=Math.min(...xs)-faceW*.1,x1=Math.max(...xs)+faceW*.1;
  for(let y=Math.max(0,Math.floor(top-faceH*.6));y<top+faceH*.5;y++)for(let x=Math.max(0,Math.floor(x0));x<Math.min(w,x1);x++){const i=y*w+x;if(hair[i]>.5&&!keep[i]){keep[i]=1;queue.push(i)}}
  const maxY=info.chin[1]+faceH*.9;
  while(queue.length){const i=queue.pop(),x=i%w,y=(i-x)/w;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h||Y>maxY||Math.abs(X-cx)>faceW*1.3)continue;const j=Y*w+X;if(!keep[j]&&hair[j]>.35){keep[j]=1;queue.push(j)}}}
  const out=new Float32Array(w*h);for(let i=0;i<out.length;i++)out[i]=keep[i]?hair[i]*(1-smooth(info.chin[1]+faceH*.55,maxY,(i-i%w)/w)):0;
  return dilate(out,w,h,0);
}
// Whole-head mask: hair ∪ face oval ∪ forehead between hairline and oval (∪ neck fade for photos).
function headMask(info,{widen=1.04,neck=0,feather=1,grow=0,hard=false,pixels=null}={}){
  const {w,h}=info,hair=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const hx=Math.floor(x*info.hair.w/w),hy=Math.floor(y*info.hair.h/h);hair[y*w+x]=smooth(.45,.85,info.hair.data[hy*info.hair.w+hx])}
  const face=fillPoly(w,h,info.oval,widen,1);
  const ys=info.oval.map(p=>p[1]),faceH=Math.max(...ys)-Math.min(...ys),xs=info.oval.map(p=>p[0]);
  if(pixels){
    const wide=fillPoly(w,h,info.oval,1.2,1),ey=(info.eyes[0][1]+info.eyes[1][1])/2,my=info.mouth[1],sk=[[],[],[]];
    for(let y=Math.floor(ey);y<my;y++)for(let x=0;x<w;x++){const i=y*w+x;if(face[i]>.9)for(let k=0;k<3;k++)sk[k].push(pixels[i*4+k])}
    const tone=toLab(...sk.map(median));
    for(let y=Math.floor(ey-faceH*.12);y<my+faceH*.05;y++)for(let x=0;x<w;x++){const i=y*w+x;if(wide[i]>.5&&face[i]<.5){
      const lab=toLab(pixels[i*4],pixels[i*4+1],pixels[i*4+2]);if(Math.hypot((lab[0]-tone[0])*.5,lab[1]-tone[1],lab[2]-tone[2])<18)face[i]=1}}
  }
  const hairKept=connectedHair(hair,w,h,face,info,faceH,Math.max(...xs)-Math.min(...xs));hair.set(hairKept);
  for(let x=Math.floor(Math.min(...xs));x<=Math.ceil(Math.max(...xs));x++){
    if(x<0||x>=w)continue;
    let yFace=-1;for(let y=0;y<h;y++)if(face[y*w+x]>.5){yFace=y;break}
    if(yFace<0)continue;
    let yHair=-1;for(let y=Math.max(0,Math.floor(yFace-faceH*.8));y<yFace;y++)if(hair[y*w+x]>.5){yHair=y;break}
    if(yHair>=0)for(let y=yHair;y<yFace;y++)face[y*w+x]=1;
  }
  const mask=new Float32Array(w*h);
  const [cx,cy]=info.chin,faceW=Math.max(...xs)-Math.min(...xs);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let n=0;
    if(neck&&y>cy-faceH*.15){const dx=(x-cx)/(faceW*.36);n=(1-smooth(.6,1,Math.abs(dx)))*(1-smooth(0,faceH*neck,y-cy));}
    mask[y*w+x]=Math.max(hair[y*w+x],face[y*w+x],n);
  }
  let m=mask;if(hard)for(let i=0;i<m.length;i++)m[i]=m[i]>.2?1:0;if(grow)m=dilate(m,w,h,grow);
  return {mask:blur(m,w,h,feather),face,hair};
}
const lin=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4,gam=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);
const fL=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,fI=t=>t**3>.008856?t**3:(t-16/116)/7.787;
const toLab=(r,g,b)=>{const R=lin(r),G=lin(g),B=lin(b),x=fL((R*.4124+G*.3576+B*.1805)/.95047),y=fL(R*.2126+G*.7152+B*.0722),z=fL((R*.0193+G*.1192+B*.9505)/1.08883);return[116*y-16,500*(x-y),200*(y-z)]};
const fromLab=(L,A,B)=>{const y=(L+16)/116,x=A/500+y,z=y-B/200,X=fI(x)*.95047,Y=fI(y),Z=fI(z)*1.08883;return[gam(X*3.2406+Y*-1.5372+Z*-.4986),gam(X*-.9689+Y*1.8758+Z*.0415),gam(X*.0557+Y*-.204+Z*1.057)].map(v=>clamp(Math.round(v),0,255))};
const median=a=>a.sort((x,y)=>x-y)[a.length>>1];

const looks=await Promise.all([0,1,2,3,4,5,6,7].map(i=>load('/look/'+i+'.webp')));
// Painted heads: analyse an enlarged crop, keep a removal mask in look coordinates.
const BOX={x:85,y:0,w:170,h:170},Z=6,painted=looks.map(img=>{
  const c=canvasOf(BOX.w*Z,BOX.h*Z),x=c.getContext('2d');x.fillStyle='#e8e4dc';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';
  x.drawImage(img,BOX.x,BOX.y,BOX.w,BOX.h,0,0,c.width,c.height);
  const info=analyze(c),{mask}=headMask(info,{widen:1.13,feather:4,grow:18,hard:true});
  // painted ears and earrings: widen the removal in the ear band
  const ear=fillPoly(c.width,c.height,info.oval,1.62,1),ey=(info.eyes[0][1]+info.eyes[1][1])/2,ysO=info.oval.map(p=>p[1]),fh=Math.max(...ysO)-Math.min(...ysO);
  for(let y=Math.floor(ey-fh*.25);y<info.mouth[1]+fh*.12;y++)for(let x=0;x<c.width;x++){const i=y*c.width+x;if(ear[i]>.5)mask[i]=1}
  const ovalMask=fillPoly(c.width,c.height,info.oval,1.13,1);
  const ov=canvasOf(c.width,c.height),ox=ov.getContext('2d'),oid=ox.createImageData(c.width,c.height);for(let i=0;i<ovalMask.length;i++)oid.data[i*4+3]=Math.round(ovalMask[i]*255);ox.putImageData(oid,0,0);
  const m=canvasOf(c.width,c.height),mx=m.getContext('2d'),id=mx.createImageData(c.width,c.height);
  for(let i=0;i<mask.length;i++){id.data[i*4+3]=Math.round(mask[i]*255)}mx.putImageData(id,0,0);
  const back=p=>[BOX.x+p[0]/Z,BOX.y+p[1]/Z];
  return {mask:m,oval:ov,eyes:info.eyes.map(back),chin:back(info.chin)};
});
function cutout(photo){
  const info=analyze(photo),{mask,face,hair}=headMask(info,{widen:1.05,neck:.28,feather:3,pixels:photo.getContext('2d').getImageData(0,0,photo.width,photo.height).data});
  const ctx=photo.getContext('2d'),img=ctx.getImageData(0,0,photo.width,photo.height),d=img.data;
  // photo skin sample: oval pixels between eye line and mouth, not hair
  const ey=(info.eyes[0][1]+info.eyes[1][1])/2,my=info.mouth[1],skin=[[],[],[]];
  for(let y=Math.floor(ey+5);y<my;y++)for(let x=0;x<photo.width;x++){const i=y*photo.width+x;if(face[i]>.9&&hair[i]<.2)for(let k=0;k<3;k++)skin[k].push(d[i*4+k])}
  for(let i=0;i<mask.length;i++)d[i*4+3]=Math.round(mask[i]*255);
  const out=canvasOf(photo.width,photo.height);out.getContext('2d').putImageData(img,0,0);
  return {canvas:out,info,face,hair,skin:skin.map(median)};
}
function place(lookIndex,head,{tone=.6}={}){
  const look=looks[lookIndex],P=painted[lookIndex],W=340,H=680,out=canvasOf(W,H),o=out.getContext('2d');
  o.drawImage(look,0,0);
  o.globalCompositeOperation='destination-out';o.drawImage(P.mask,BOX.x,BOX.y,BOX.w,BOX.h);o.globalCompositeOperation='source-over';
  // neck tone below the painted chin
  const s=o.getImageData(Math.round(P.chin[0]-3),Math.round(P.chin[1]+7),7,6).data,neck=[[],[],[]];
  const full=canvasOf(W,H).getContext('2d');full.drawImage(look,0,0);const nd=full.getImageData(Math.round(P.chin[0]-3),Math.round(P.chin[1]+7),7,6).data;
  for(let i=0;i<nd.length;i+=4)if(nd[i+3]>200)for(let k=0;k<3;k++)neck[k].push(nd[i+k]);
  const target=toLab(...neck.map(median)),source=toLab(...head.skin),shift=[0,1,2].map(k=>(target[k]-source[k])*tone);
  // similarity: photo eye-mid→eye-mid, chin→chin
  const mid=e=>[(e[0][0]+e[1][0])/2,(e[0][1]+e[1][1])/2];
  const a1=mid(head.info.eyes),a2=head.info.chin,b1=mid(P.eyes),b2=P.chin;
  const ax=a2[0]-a1[0],ay=a2[1]-a1[1],bx=b2[0]-b1[0],by=b2[1]-b1[1],dd=ax*ax+ay*ay,c=(ax*bx+ay*by)/dd,sn=(ax*by-ay*bx)/dd;
  // step-down resize for quality
  let src=head.canvas,scale=Math.hypot(c,sn),f=1;
  while(scale*f<.5){const n=canvasOf(Math.ceil(src.width/2),Math.ceil(src.height/2)),x=n.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,n.width,n.height);src=n;f*=2}
  const layer=canvasOf(W,H),lx=layer.getContext('2d');lx.imageSmoothingQuality='high';
  lx.setTransform(c*f,sn*f,-sn*f,c*f,b1[0]-(c*a1[0]-sn*a1[1]),b1[1]-(sn*a1[0]+c*a1[1]));lx.drawImage(src,0,0);lx.setTransform(1,0,0,1,0,0);
  // tone: apply to non-hair skin areas (approx: pixels that are near photo skin colour)
  const L=lx.getImageData(0,0,W,H),ld=L.data,sk=toLab(...head.skin);
  for(let i=0;i<ld.length;i+=4){if(!ld[i+3])continue;const lab=toLab(ld[i],ld[i+1],ld[i+2]);
    const dist=Math.hypot((lab[0]-sk[0])*.5,lab[1]-sk[1],lab[2]-sk[2]),w=1-smooth(12,30,dist);
    if(w>0){const rgb=fromLab(lab[0]+shift[0]*w,lab[1]+shift[1]*w,lab[2]+shift[2]*w);ld[i]=rgb[0];ld[i+1]=rgb[1];ld[i+2]=rgb[2]}}
  // light unsharp mask so the photo holds up next to painted line work
  const soft=new Float32Array(W*H*3);for(let k=0;k<3;k++){const ch=new Float32Array(W*H);for(let i=0;i<W*H;i++)ch[i]=ld[i*4+k];const b=blur(ch,W,H,1);for(let i=0;i<W*H;i++)soft[i*3+k]=b[i]}
  for(let i=0;i<W*H;i++)if(ld[i*4+3])for(let k=0;k<3;k++)ld[i*4+k]=clamp(Math.round(ld[i*4+k]+.7*(ld[i*4+k]-soft[i*3+k])),0,255);
  lx.putImageData(L,0,0);
  o.drawImage(layer,0,0);
  // Fill gaps left inside the painted lower face (between photo jaw and painted neck) with neck tone.
  const ovc=canvasOf(W,H),ovx=ovc.getContext('2d');ovx.drawImage(P.oval,BOX.x,BOX.y,BOX.w,BOX.h);
  const ovd=ovx.getImageData(0,0,W,H).data,od=o.getImageData(0,0,W,H),dd2=od.data,base=full.getImageData(0,0,W,H).data;
  const eyeY=(P.eyes[0][1]+P.eyes[1][1])/2,neckRGB=neck.map(median),gap=new Float32Array(W*H);
  for(let y=Math.floor(eyeY);y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(ovd[i*4+3]>128&&base[i*4+3]>128&&dd2[i*4+3]<250)gap[i]=1}
  const gapSoft=blur(gap,W,H,1);
  for(let i=0;i<W*H;i++)if(gapSoft[i]>0){const a=dd2[i*4+3]/255,t=Math.max(gapSoft[i],1-a)*(1-a);const shade=.88;
    for(let k=0;k<3;k++)dd2[i*4+k]=Math.round(dd2[i*4+k]*(a)+(neckRGB[k]*shade)*(1-a));dd2[i*4+3]=Math.max(dd2[i*4+3],Math.round(255*Math.min(1,gapSoft[i]*1.5)));}
  // close horizontal notches between photo jaw and painted neck
  const faceW=Math.abs(P.eyes[1][0]-P.eyes[0][0])*2.2,cx0=P.chin[0];
  for(let y=Math.floor(eyeY+(P.chin[1]-eyeY)*.5);y<P.chin[1]+26;y++){
    let L=-1,R=-1;for(let x=Math.floor(cx0-faceW);x<cx0+faceW;x++)if(dd2[(y*W+x)*4+3]>200){if(L<0)L=x;R=x}
    if(L<0)continue;
    for(let x=L+1;x<R;x++){const i=y*W+x;const a=dd2[i*4+3]/255;if(a<.95&&base[i*4+3]>128){for(let k=0;k<3;k++)dd2[i*4+k]=Math.round(dd2[i*4+k]*a+neckRGB[k]*.86*(1-a));dd2[i*4+3]=255}}
  }
  o.putImageData(od,0,0);
  return out;
}
window.outputs={};
for(const [n,line] of [[0,[0,1,2,3]],[1,[4,5,6,7]]]){
  let photo;try{const img=await load('/photo/'+n+'.jpg');photo=canvasOf(img.width,img.height);photo.getContext('2d').drawImage(img,0,0);}catch{continue}
  const head=cutout(photo);
  const sheet=canvasOf(4*(170*2+100),220),sx=sheet.getContext('2d');sx.fillStyle='#f1ede4';sx.fillRect(0,0,sheet.width,sheet.height);sx.imageSmoothingQuality='high';
  line.forEach((li,k)=>{
    const fig=place(li,head),P=painted[li],cx=(P.eyes[0][0]+P.eyes[1][0])/2,cy=P.eyes[0][1]+8,X=k*440;
    sx.drawImage(looks[li],cx-45,cy-48,90,110,X,0,170,208);sx.drawImage(fig,cx-45,cy-48,90,110,X+172,0,170,208);
    sx.drawImage(fig,0,0,340,680,X+345,5,100,200);
  });
  const cut=canvasOf(300,300);cut.getContext('2d').drawImage(head.canvas,head.info.chin[0]-300,head.info.chin[1]-420,600,600,0,0,300,300);
  window.outputs['proto-'+n]=sheet.toDataURL();window.outputs['cut-'+n]=cut.toDataURL();
}

{ // debug: look 0 and 4 head at 5x on magenta
  for(const [n,li] of [[0,0],[1,4]]){const img=await load('/photo/'+n+'.jpg'),ph=canvasOf(img.width,img.height);ph.getContext('2d').drawImage(img,0,0);
  const fig=place(li,cutout(ph)),P=painted[li],c=canvasOf(450,500),x=c.getContext('2d');x.fillStyle='#f0f';x.fillRect(0,0,450,500);x.imageSmoothingEnabled=false;
  x.drawImage(fig,P.chin[0]-50,P.chin[1]-75,90,100,0,0,450,500);window.outputs['dbg-'+n]=c.toDataURL();}
}
window.done=true;
{ // phone stage size: figure ~350px tall, original vs whole head, two looks per photo
  const sheet=canvasOf(4*2*180,370),sx=sheet.getContext('2d');sx.fillStyle='#f7f3ea';sx.fillRect(0,0,sheet.width,sheet.height);sx.imageSmoothingQuality='high';
  let k=0;for(const [n,lis] of [[0,[0,3]],[1,[4,7]]]){const img=await load('/photo/'+n+'.jpg'),ph=canvasOf(img.width,img.height);ph.getContext('2d').drawImage(img,0,0);const head=cutout(ph);
    for(const li of lis){sx.drawImage(looks[li],k*360+5,10,175,350);sx.drawImage(place(li,head),k*360+185,10,175,350);k++}}
  window.outputs['stage']=sheet.toDataURL();
}
window.done=true;
