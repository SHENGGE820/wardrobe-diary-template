// Measures the painted head of every illustrated outfit once, with MediaPipe
// face landmarks and hair segmentation, and writes mirror/face-anchors.json:
// face points, the neck colour and a mask that removes the painted hair,
// face and ears. Run again whenever an outfit illustration changes:
//   node mirror/measure-faces.cjs
const {readFile,writeFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {build}=require('esbuild');
const {chromium}=require('playwright');

const root=resolve(__dirname,'..');
const origin='http://measure.test/';
const files={
  'vendor/vision_bundle.mjs':['node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','text/javascript'],
  'vendor/face_landmarker.task':['vendor/face_landmarker.task','application/octet-stream'],
  'vendor/hair_segmenter.tflite':['vendor/hair_segmenter.tflite','application/octet-stream'],
};
for(const name of ['vision_wasm_internal','vision_wasm_nosimd_internal']){
  files['vendor/wasm/'+name+'.js']=['vendor/wasm/'+name+'.js','text/javascript'];
  files['vendor/wasm/'+name+'.wasm']=['vendor/wasm/'+name+'.wasm','application/wasm'];
}
for(let i=0;i<8;i++)files['look/'+i+'.webp']=['mirror/assets/looks/'+i+'.webp','image/webp'];
// Layered mannequins sit at index 8 + line*3 + type (see body-fit.mjs).
const mannequins=require('./mannequins.json'),mannequinList=[];
for(const line of ['m','f'])for(const type of ['lean','regular','full']){
  const entry=mannequins.types[type]?.[line];
  mannequinList.push(entry?{src:'mannequin/'+type+'/'+line+'.webp',box:entry.layers.base}:null);
  if(entry)files['mannequin/'+type+'/'+line+'.webp']=['mirror/assets/layers/'+type+'/'+line+'/base.webp','image/webp'];
}
const frameScale=340/mannequins.frame[0];
const box={x:85,y:0,w:170,h:170},zoom=6;

(async()=>{
  const lib=(await build({entryPoints:[resolve(__dirname,'head-mask.mjs')],bundle:true,format:'iife',
    globalName:'HeadMask',write:false,platform:'browser',target:'es2022'})).outputFiles[0].text;
  const page=`<!doctype html><script>${lib}</script><script type=module>
const box=${JSON.stringify(box)},zoom=${zoom},mannequinList=${JSON.stringify(mannequinList)},frameScale=${frameScale};
const vision=await HeadMask.loadVision('${origin}vendor/');
const round=p=>p.map(v=>+v.toFixed(2));
window.result=[];
async function source(i){
  if(i<8){const image=new Image();image.src='look/'+i+'.webp';await image.decode();return image;}
  const entry=mannequinList[i-8];if(!entry)return null;
  const image=new Image();image.src=entry.src;await image.decode();
  const canvas=HeadMask.canvasOf(340,680),ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,entry.box[0]*frameScale,entry.box[1]*frameScale,entry.box[2]*frameScale,entry.box[3]*frameScale);
  return canvas;
}
for(let i=0;i<8+mannequinList.length;i++){
  const image=await source(i);
  if(!image){window.result.push(null);continue;}
  const painted=HeadMask.paintedRemoval(vision,image,box,zoom);
  if(!painted){window.result.push(null);continue;}
  const back=p=>round([box.x+p[0]/zoom,box.y+p[1]/zoom]),f=painted.face;
  const face={eyes:f.eyes.map(back),brow:f.brow.map(back),mouth:back(f.mouth),lips:back(f.lips),chin:back(f.chin),oval:f.oval.map(back)};
  const copy=HeadMask.canvasOf(image.naturalWidth||image.width,image.naturalHeight||image.height),ctx=copy.getContext('2d');ctx.drawImage(image,0,0);
  const x0=Math.round(face.chin[0]-3),y0=Math.round(face.chin[1]+7),data=ctx.getImageData(x0,y0,7,7).data,neck=[[],[],[]];
  for(let k=0;k<data.length;k+=4)if(data[k+3]>200)for(let c=0;c<3;c++)neck[c].push(data[k+c]);
  window.result.push({...face,neck:neck.map(HeadMask.median),removal:{box:[box.x,box.y,box.w,box.h],mask:painted.mask.toDataURL('image/png')}});
}
window.done=true;
</script>`;
  const browser=await chromium.launch({channel:'msedge'});
  try{
    const tab=await browser.newPage();
    await tab.route(origin+'**',async route=>{
      const name=new URL(route.request().url()).pathname.slice(1);
      if(name==='')return route.fulfill({contentType:'text/html',body:page});
      const file=files[name];
      if(!file)return route.fulfill({status:404,body:''});
      route.fulfill({contentType:file[1],body:await readFile(resolve(root,file[0]))});
    });
    tab.on('pageerror',error=>console.error(error));
    await tab.goto(origin);
    await tab.waitForFunction(()=>window.done,null,{timeout:180000});
    const result=await tab.evaluate(()=>window.result);
    result.forEach((face,i)=>{if(!face&&(i<8||mannequinList[i-8]))throw new Error('No painted face found in figure '+i);});
    await writeFile(resolve(__dirname,'face-anchors.json'),JSON.stringify(result)+'\n');
    for(const [i,face] of result.entries())if(face)console.log(i,'chin',face.chin.join(','),'neck',face.neck.join(','),'mask',face.removal.mask.length);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
