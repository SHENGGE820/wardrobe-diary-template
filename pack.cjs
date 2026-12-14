const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8')
let s=read('app.tpl').replace('</style>',()=>read('mix.css')+'</style>')+read('mix.js')+'\nconst icons='+read('icons.json')+',catalog={};render()</script></html>'
new Function(s.split('<script>')[1].split('</script>')[0])
fs.writeFileSync('index.html',s)
