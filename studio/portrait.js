import {FaceLandmarker, FilesetResolver} from '@mediapipe/tasks-vision';

const maxPhotoPixels=1280;
let detectorPromise;

export async function readPhoto(file, limit=maxPhotoPixels) {
  if (!file || !/^image\/(jpeg|png|webp|avif|heic|heif|bmp|gif)$/i.test(file.type)) {
    throw new Error('請選擇可讀取的照片，例如 JPG、PNG 或 WebP。');
  }
  if (file.size>28*1024*1024) throw new Error('照片超過 28 MB，請先縮小。');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    const scale=Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function manualCenter(image) {
  return {x:image.width/2,y:image.height*.42,scale:290/Math.min(image.width,image.height),rotation:0,automatic:false};
}
export function initialCrop(image) {
  return manualCenter(image);
}
export async function detectCrop(image) {
  if (location.protocol==='file:') {
    throw new Error('在本機網頁伺服器開啟可使用自動定位。你仍可手動裁切。');
  }
  detectorPromise ??= FilesetResolver.forVisionTasks(new URL('./vendor/wasm/',document.baseURI).href.replace(/\/$/,''))
    .then(fileset=>FaceLandmarker.createFromOptions(fileset,{
      baseOptions:{modelAssetPath:new URL('./vendor/face_landmarker.task',document.baseURI).href,delegate:'CPU'},
      runningMode:'IMAGE',
      numFaces:3,
    }))
    .catch(error=>{detectorPromise=undefined;throw error;});
  const detector=await detectorPromise;
  const candidates=detector.detect(image).faceLandmarks.map(landmarks=>{
    const point=index=>({x:landmarks[index].x*image.width,y:landmarks[index].y*image.height});
    const eyes=[point(33),point(263)].sort((a,b)=>a.x-b.x);
    const dx=eyes[1].x-eyes[0].x,dy=eyes[1].y-eyes[0].y;
    return {
      x:(eyes[0].x+eyes[1].x)/2,y:(eyes[0].y+eyes[1].y)/2,span:Math.hypot(dx,dy),rotation:-Math.atan2(dy,dx),
    };
  }).filter(face=>face.span>12);
  const face=candidates.sort((a,b)=>b.span-a.span)[0];
  if (!face) return null;
  return {...face,scale:119/face.span,automatic:true};
}
const outline={
  oval:[70,87,119,101,202,240,257,308,257,175,250,64,70,78],
  round:[63,83,110,100,218,230,264,291,264,173,251,54,63,74],
  angular:[64,76,117,102,229,249,252,307,264,199,253,61,64,71],
  heart:[60,74,110,121,202,239,259,310,267,165,256,52,60,71],
};
function facePath(ctx,shape) {
  const [lx,ly,lj,lm,ja,jb,rx,cy,ru,rm,rt,tr,tl,ty]=outline[shape];
  ctx.beginPath();
  ctx.moveTo(lx,ly);
  ctx.bezierCurveTo(tr,25,rt,26,rx,ty);
  ctx.bezierCurveTo(ru,lm+18,ru,rm+30,ja,jb);
  ctx.quadraticCurveTo(160+(ja-160)*.64,cy,160,cy);
  ctx.quadraticCurveTo(160-(ja-160)*.64,cy,320-ja,jb);
  ctx.bezierCurveTo(lj-52,rm+30,lx,lm+18,tl,ly);
  ctx.closePath();
}
export function paintCrop(canvas,image,crop,shape,settings,guide) {
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,320,320);
  const {x=0,y=0,zoom=100,angle=0}=settings;
  function drawImage() {
    ctx.save();
    ctx.translate(160+x,150+y);
    ctx.rotate(crop.rotation+angle*Math.PI/180);
    ctx.scale(crop.scale*zoom/100,crop.scale*zoom/100);
    ctx.drawImage(image,-crop.x,-crop.y);
    ctx.restore();
  }
  if (guide) {
    ctx.fillStyle='#22252a';
    ctx.fillRect(0,0,320,320);
    ctx.globalAlpha=.43;
    drawImage();
    ctx.globalAlpha=1;
  }
  ctx.save();
  facePath(ctx,shape);
  ctx.clip();
  drawImage();
  if (!guide) {
    ctx.globalCompositeOperation='destination-in';
    const blend=ctx.createRadialGradient(160,153,77,160,153,153);
    blend.addColorStop(0,'#fff');
    blend.addColorStop(.64,'rgba(255,255,255,.95)');
    blend.addColorStop(1,'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(160,153);
    ctx.scale(.93,1.12);
    ctx.translate(-160,-153);
    ctx.fillStyle=blend;
    ctx.fillRect(-32,-32,384,384);
    ctx.restore();
  }
  ctx.restore();
  if (guide) {
    facePath(ctx,shape);
    ctx.strokeStyle='#fff5db';
    ctx.lineWidth=2;
    ctx.setLineDash([6,4]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(90,150);
    ctx.lineTo(230,150);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
