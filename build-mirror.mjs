import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {items,looks,rainLooks} from './mirror/wardrobe-data.mjs';

const url=path=>new URL(path,import.meta.url);
const read=path=>readFile(url(path),'utf8');
async function webp(kind,key,required=true){
  try{
    // the owner's own art (me/assets) is looked up after the template's
    const file=await readFile(url('mirror/assets/'+kind+'/'+key+'.webp')).catch(error=>{if(error.code!=='ENOENT')throw error;return readFile(url('me/assets/'+kind+'/'+key+'.webp'));});
    return 'data:image/webp;base64,'+file.toString('base64');
  }catch(error){
    if(!required&&error.code==='ENOENT')return null;
    throw error;
  }
}
const bundle=(file,globalName)=>build({entryPoints:[fileURLToPath(url(file))],
  bundle:true,format:'iife',globalName,write:false,platform:'browser',target:'es2022'});
const mannequins=JSON.parse(await read('mirror/mannequins.json'));
// the owner's own figure, when me/ has one (see AGENTS.md)
const own=await read('me/mannequins.json').then(JSON.parse).catch(()=>null);
if(own?.types?.me&&Object.keys(own.types.me).length)mannequins.types.me=own.types.me;
const [source,mix,closet,css,mixStyle,edition,figureControls,fitControls,specControls,bodyControls,faceControls,specFields,bodyFit,headFit,fitEngine,lookArt]=await Promise.all([
  read('mirror/app.tpl'),read('mirror/mix.js'),read('mirror/closet.js'),
  read('mirror/closet.css'),read('mirror/mix.css'),read('mirror/edition.css'),
  read('mirror/figure-controls.js'),read('mirror/fit-controls.js'),read('mirror/spec-controls.js'),read('mirror/body-controls.js'),read('mirror/face-controls.js'),
  read('mirror/spec-fields.js'),bundle('mirror/body-fit.mjs','BodyFit'),bundle('mirror/head-fit.mjs','HeadFit'),bundle('mirror/fit-engine.mjs','FitEngine'),
  Promise.all(looks.map((_,index)=>webp('looks',index))),
]);
const icons=Object.fromEntries((await Promise.all(items.flatMap((_,id)=>[
  webp('items',id).then(data=>[id,data]),
  webp('items',id+'o',false).then(data=>[id+'o',data]),
]))).filter(([,data])=>data));
const mannequinArt={};
for(const [type,lines] of Object.entries(mannequins.types))for(const [line,entry] of Object.entries(lines))
  for(const name of Object.keys(entry.layers))((mannequinArt[type]??={})[line]??={})[name]=await webp('layers/'+type+'/'+line,name);
// the cut pieces of the garments that are drawn to size
const fitData=JSON.parse(await read('mirror/fit-data.json')),fitArt={};
for(const [item,{kinds}] of Object.entries(fitData.garments))for(const [kind,{boxes}] of Object.entries(kinds))
  for(const piece of Object.keys(boxes)){const name=item+'-'+kind+'-'+piece;fitArt[name]=await webp('fit',name);}
const data=(mannequins.types.me?'BodyFit.useOwnFigure('+JSON.stringify({me:mannequins.types.me})+');\n':'')+'const mannequinArt='+JSON.stringify(mannequinArt)+';\nconst fitArt='+JSON.stringify(fitArt)+';\nconst seed='+JSON.stringify(items)+';\nconst showcases='+JSON.stringify(looks)+';\nconst rainLooks='+JSON.stringify(rainLooks)+';\nconst lookArt='+JSON.stringify(lookArt)+';\n';
const html=source.replace('/* CATALOG */',()=>bodyFit.outputFiles[0].text+'\n'+headFit.outputFiles[0].text+'\n'+fitEngine.outputFiles[0].text+'\n'+specFields+'\n'+data).replace('</style>',()=>mixStyle+css+edition+'</style>')+
  mix+'\n'+closet+'\n'+figureControls+'\n'+fitControls+'\n'+specControls+'\n'+bodyControls+'\n'+faceControls+'\nconst icons='+JSON.stringify(icons)+';render()</script></html>';
const forbidden=/wearLogV1|DEVICE\s|CACO|小新|鳴人|轟焦凍|Palladium|豆豆鞋|SHENGGE820|chatgpt\.site/;
if(forbidden.test(specFields+source+mix+closet+JSON.stringify(items)))throw new Error('Unexpected personal-edition marker in friend build.');
new Script(html.split('<script>')[1].split('</script>')[0]);
await mkdir(url('dist-mirror/'),{recursive:true});
for(const [input,output] of [
  ['mirror/sw.js','sw.js'],['mirror/manifest.webmanifest','manifest.webmanifest'],
  ['mirror/使用說明.md','使用說明.md'],['mirror/開啟朋友版.cmd','開啟朋友版.cmd'],
  ['icon-192.png','icon-192.png'],['icon-512.png','icon-512.png'],
]){
  await copyFile(url(input),url('dist-mirror/'+output));
  if(output==='sw.js'||output==='manifest.webmanifest')await copyFile(url(input),url(output));
}
// Photo head detection runs from these files on a web address only.
await mkdir(url('dist-mirror/vendor/wasm/'),{recursive:true});
for(const [input,output] of [
  ['node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','vision_bundle.mjs'],
  ['vendor/face_landmarker.task','face_landmarker.task'],['vendor/hair_segmenter.tflite','hair_segmenter.tflite'],
  ['vendor/MediaPipe-License.txt','MediaPipe-License.txt'],
  ...['vision_wasm_internal','vision_wasm_nosimd_internal'].flatMap(name=>[
    ['node_modules/@mediapipe/tasks-vision/wasm/'+name+'.js','wasm/'+name+'.js'],['node_modules/@mediapipe/tasks-vision/wasm/'+name+'.wasm','wasm/'+name+'.wasm']]),
])await copyFile(url(input),url('dist-mirror/vendor/'+output));
await writeFile(url('dist-mirror/index.html'),html);
await writeFile(url('index.html'),html);
const layerCount=Object.values(mannequinArt).flatMap(l=>Object.values(l)).reduce((n,l)=>n+Object.keys(l).length,0);
console.log('Built '+items.length+' wardrobe items, '+lookArt.length+' illustrated outfits and '+layerCount+' mannequin layers ('+(html.length/1048576).toFixed(1)+' MB).');
