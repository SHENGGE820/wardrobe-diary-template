const {createServer}=require('node:http');
const {createReadStream,existsSync,statSync}=require('node:fs');
const {resolve,extname,sep}=require('node:path');
const types={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.png':'image/png','.tflite':'application/octet-stream','.wasm':'application/wasm','.task':'application/octet-stream',
  '.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8',
};
const mirror=existsSync(resolve(__dirname,'dist-mirror/index.html'))&&!process.argv.includes('--prototype');
const root=resolve(__dirname,mirror?'dist-mirror':existsSync(resolve(__dirname,'dist/index.html'))?'dist':'.');
const allow=/^(?:index\.html|classic\.html|sw\.js|manifest\.webmanifest|icon-(?:192|512)\.png|studio\/(?:studio\.bundle\.js|studio\.css)|vendor\/(?:face_landmarker\.task|hair_segmenter\.tflite|vision_bundle\.mjs|wasm\/vision_wasm_(?:nosimd_)?internal\.(?:js|wasm)|[A-Za-z-]+\.txt))$/;
function handle(request,response) {
  let name;
  try {name=decodeURIComponent(new URL(request.url,'http://localhost').pathname).replace(/^\//,'')||'index.html';}
  catch {response.writeHead(400).end();return;}
  const file=resolve(root,name);
  if(!file.startsWith(root+sep)||!allow.test(name)||!existsSync(file)||!statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
  if(request.method==='HEAD') response.end();
  else createReadStream(file).pipe(response);
}
const port=Number(process.env.WARDROBE_STUDIO_PORT)||4317;
createServer(handle).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
