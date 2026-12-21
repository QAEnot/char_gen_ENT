import fs from 'node:fs'
import {join} from 'node:path'
const dist=process.argv[2]||'dist'
const read=file=>fs.readFileSync(file,'utf8')
function data(file,mime){
  return 'data:'+mime+';base64,'+fs.readFileSync(join(dist,file)).toString('base64')
}
const files={}
for(const folder of ['models','thumbs']){
  for(const name of fs.readdirSync(join(dist,folder))){
    const path=folder+'/'+name
    files[path]=data(path,folder==='models'?'model/gltf-binary':'image/webp')
  }
}
for(const name of ['sky','forest','beach'])files[name+'.png']=data(name+'.png','image/png')
const licenses=read(join(dist,'credits.txt'))
const html=read(join(dist,'index.html'))
  .replaceAll('./nova.svg',data('nova.svg','image/svg+xml'))
  .replace(/<link rel="stylesheet".+?href="\.\/(.*?)">/,(_,file)=>{
    const css=read(join(dist,file))
      .replace(/url\(\.\.\/(sky|forest|beach)\.png\)/g,(_,name)=>'var(--nova-'+name+')')
      .replace(/\.\/([\w-]+\.woff2)/g,(_,name)=>data('assets/'+name,'font/woff2'))
    return '<style>'+css+'</style>'
  })
  .replace(/<script type="module".+?src="\.\/(.*?)"><\/script>/,(_,file)=>{
    const js=read(join(dist,file)).replaceAll('</script','<\\/script')
    return '<script type="module">window.novaAssets='+JSON.stringify(files)+';\n'+js+'</script>'
  })
  .replace('</body>',()=>'<script type="text/plain" id="credits">'+licenses+'</script></body>')
fs.writeFileSync(join(dist,'NOVA.html'),html)
console.log('Portable build',join(dist,'NOVA.html'))
