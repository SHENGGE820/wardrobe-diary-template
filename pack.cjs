const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8')
let s=read('app.tpl').replace('</style>',()=>read('mix.css')+'</style>')+read('mix.js')+'\nconst icons='+read('icons.json')+',catalog={};render()</script></html>'
new Function(s.split('<script>')[1].split('</script>')[0])
fs.writeFileSync('classic.html',s)
fs.copyFileSync('studio/shell.html','index.html')
require('esbuild').buildSync({
  entryPoints:['studio/main.js'],
  outfile:'studio/studio.bundle.js',
  bundle:true,
  minify:true,
  target:['es2022'],
  legalComments:'eof',
})
fs.mkdirSync('vendor/wasm',{recursive:true})
for(const name of fs.readdirSync('node_modules/@mediapipe/tasks-vision/wasm')) {
  if(/\.(js|wasm)$/.test(name)) {
    fs.copyFileSync('node_modules/@mediapipe/tasks-vision/wasm/'+name,'vendor/wasm/'+name)
  }
}
for(const file of [
  'index.html','classic.html','manifest.webmanifest','sw.js','icon-192.png','icon-512.png',
  'studio/studio.bundle.js','studio/studio.css','serve.cjs','開啟朋友版.cmd','README.md',
  'vendor/face_landmarker.task','vendor/MediaPipe-License.txt',
  ...fs.readdirSync('vendor/wasm').map(name=>'vendor/wasm/'+name),
]) {
  fs.mkdirSync(require('node:path').dirname('dist/'+file),{recursive:true})
  fs.copyFileSync(file,'dist/'+file)
}
