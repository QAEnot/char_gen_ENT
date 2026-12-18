import fs from 'node:fs'
const read=file=>fs.readFileSync(file,'utf8')
function data(file,mime){
  return 'data:'+mime+';base64,'+fs.readFileSync('dist/'+file).toString('base64')
}
const files={}
for(const folder of ['models','thumbs']){
  for(const name of fs.readdirSync('dist/'+folder)){
    const path=folder+'/'+name
    files[path]=data(path,folder==='models'?'model/gltf-binary':'image/webp')
  }
}
const licenses=read('dist/credits.txt')
const html=read('dist/index.html')
  .replaceAll('./nova.svg',data('nova.svg','image/svg+xml'))
  .replace(/<link rel="stylesheet".+?href="\.\/(.*?)">/,(_,file)=>{
    const css=read('dist/'+file)
      .replace(/\.\.\/(sky|forest|beach)\.png/g,(_,name)=>data(name+'.png','image/png'))
      .replace(/\.\/([\w-]+\.woff2)/g,(_,name)=>data('assets/'+name,'font/woff2'))
    return '<style>'+css+'</style>'
  })
  .replace(/<script type="module".+?src="\.\/(.*?)"><\/script>/,(_,file)=>{
    const js=read('dist/'+file).replaceAll('</script','<\\/script')
    return '<script type="module">window.novaAssets='+JSON.stringify(files)+';\n'+js+'</script>'
  })
  .replace('</body>',()=>'<script type="text/plain" id="credits">'+licenses+'</script></body>')
fs.writeFileSync('dist/NOVA.html',html)
console.log('Portable build: dist/NOVA.html')
