// Puts a photo head on the layered mannequin with the app's whole-head code.
//   node head-test.cjs <out dir> <male photo> <female photo>
// Measures the mannequin's painted head (layers/<g>/full-340.png) like
// mirror/measure-faces.cjs does, then composites at full size.
const {readFile,writeFile,mkdir}=require('node:fs/promises');
const {resolve}=require('node:path');
const {build}=require('esbuild');
const {chromium}=require('playwright');

const root=resolve(__dirname,'../..'),origin='http://layered.test/';
const [out,male,female]=process.argv.slice(2);
const files={
  'vendor/vision_bundle.mjs':[root+'/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','text/javascript'],
  'vendor/face_landmarker.task':[root+'/vendor/face_landmarker.task','application/octet-stream'],
  'vendor/hair_segmenter.tflite':[root+'/vendor/hair_segmenter.tflite','application/octet-stream'],
  'photo/m.jpg':[male,'image/jpeg'],'photo/f.jpg':[female,'image/jpeg'],
};
for(const name of ['vision_wasm_internal','vision_wasm_nosimd_internal']){
  files['vendor/wasm/'+name+'.js']=[root+'/vendor/wasm/'+name+'.js','text/javascript'];
  files['vendor/wasm/'+name+'.wasm']=[root+'/vendor/wasm/'+name+'.wasm','application/wasm'];
}
for(const g of ['m','f'])for(const n of ['full','full-340'])files[`${g}/${n}.png`]=[resolve(__dirname,`layers/${g}/${n}.png`),'image/png'];

(async()=>{
  const entry=`export * from ${JSON.stringify(root+'/mirror/head-fit.mjs')};export {paintedRemoval,canvasOf,median} from ${JSON.stringify(root+'/mirror/head-mask.mjs')};`;
  const lib=(await build({stdin:{contents:entry,resolveDir:root,loader:'js'},bundle:true,format:'iife',globalName:'Fit',write:false,platform:'browser',target:'es2022'})).outputFiles[0].text;
  const page=`<!doctype html><script>${lib}</script><script type=module>
const load=async src=>{const i=new Image();i.src=src;await i.decode();return i;};
const vision=await Fit.loadVision('${origin}vendor/');
const box={x:95,y:0,w:150,h:150},zoom=6,round=p=>p.map(v=>+v.toFixed(2));
window.outputs={};window.info={};
for(const g of ['m','f']){
  const small=await load(g+'/full-340.png'),full=await load(g+'/full.png');
  const painted=Fit.paintedRemoval(vision,small,box,zoom);
  if(!painted){window.info[g]='no painted face';continue;}
  const back=p=>round([box.x+p[0]/zoom,box.y+p[1]/zoom]),f=painted.face;
  const face={eyes:f.eyes.map(back),brow:f.brow.map(back),mouth:back(f.mouth),lips:back(f.lips),chin:back(f.chin),oval:f.oval.map(back)};
  const copy=Fit.canvasOf(340,510),ctx=copy.getContext('2d');ctx.drawImage(small,0,0);
  const data=ctx.getImageData(Math.round(face.chin[0]-3),Math.round(face.chin[1]+7),7,7).data,neck=[[],[],[]];
  for(let k=0;k<data.length;k+=4)if(data[k+3]>200)for(let c=0;c<3;c++)neck[c].push(data[k+c]);
  const index=Fit.anchors.length;
  Fit.anchors.push({...face,neck:neck.map(Fit.median),removal:{box:[box.x,box.y,box.w,box.h]}});
  const head=Fit.photoHead(vision,await load('photo/'+g+'.jpg'));
  if(!head){window.info[g]='no photo face';continue;}
  const result=Fit.composite(full,painted.mask,index,head.canvas,{tone:Fit.defaultTone,skin:head.skin});
  window.info[g]={chin:face.chin,eyes:face.eyes};
  window.outputs[g+'-headswap']=result.toDataURL('image/png');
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
      route.fulfill({contentType:file[1],body:await readFile(file[0])});
    });
    tab.on('pageerror',error=>console.error('ERR',error.message));
    await tab.goto(origin);
    await tab.waitForFunction(()=>window.done,null,{timeout:240000});
    console.log(JSON.stringify(await tab.evaluate(()=>window.info)));
    await mkdir(out,{recursive:true});
    for(const [name,data] of Object.entries(await tab.evaluate(()=>window.outputs)))await writeFile(resolve(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
