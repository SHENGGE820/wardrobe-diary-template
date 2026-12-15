// Serves MediaPipe + looks + photos to a page running proto.js; saves PNG outputs.
const {readFile,writeFile}=require('fs/promises');const {resolve}=require('path');const {chromium}=require('playwright');
const root=require('path').resolve(__dirname,'../..'),origin='http://proto.test/',out=process.argv[2],photos=process.argv.slice(3);
const files={'vision.mjs':[root+'/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','text/javascript'],
 'face.task':[root+'/vendor/face_landmarker.task','application/octet-stream'],'hair.tflite':[root+'/vendor/hair_segmenter.tflite','application/octet-stream'],
 'proto.js':[__dirname+'/proto.js','text/javascript']};
for(const n of ['vision_wasm_internal.js','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'])files['wasm/'+n]=[root+'/vendor/wasm/'+n,n.endsWith('wasm')?'application/wasm':'text/javascript'];
for(let i=0;i<8;i++)files['look/'+i+'.webp']=[root+'/mirror/assets/looks/'+i+'.webp','image/webp'];
photos.forEach((p,i)=>files['photo/'+i+'.jpg']=[p,'image/jpeg']);
(async()=>{const b=await chromium.launch({channel:'msedge'});try{const t=await b.newPage();
 await t.route(origin+'**',async r=>{const n=new URL(r.request().url()).pathname.slice(1);
  if(!n)return r.fulfill({contentType:'text/html',body:'<!doctype html><script type=module src="proto.js"></script>'});
  const f=files[n];if(!f)return r.fulfill({status:404,body:''});r.fulfill({contentType:f[1],body:await readFile(f[0])});});
 t.on('pageerror',e=>console.error('ERR',e.message));t.on('console',m=>console.log(m.text()));
 await t.goto(origin);await t.waitForFunction(()=>window.done,null,{timeout:180000});
 for(const [name,data] of Object.entries(await t.evaluate(()=>window.outputs)))await writeFile(out+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
