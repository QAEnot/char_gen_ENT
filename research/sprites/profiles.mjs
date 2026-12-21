import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
import sharp from 'sharp'
const thumbs=process.argv.includes("--thumbs"),sizes=thumbs?[128]:[32,48,64,96,128,192],rows=[]
const server=await createServer({server:{port:0,host:"127.0.0.1",hmr:false,watch:null},logLevel:"error"});await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage()
p.on("console",m=>{if(m.type()==="error")console.error(m.text())})
await p.goto(server.resolvedUrls.local[0])
await p.waitForSelector('#stage.ready')
await p.evaluate(async (s)=>{
 const {Viewer}=await import('/src/view.js'),{initial}=await import('/src/data.js')
 const {capture,availableClips}=await import('/src/sprites/capture.js')
 const {plan,defaults}=await import('/src/sprites/recipe.js')
 const {raster,finish,rasterTables}=await import('/src/sprites/pixels.js')
 const parent=document.createElement('div')
 parent.innerHTML='<canvas></canvas><span id="zoomValue"></span>'
 const view=new Viewer(parent)
 const b64=bytes=>{
   let text=''
   for(let i=0;i<bytes.length;i+=16000)text+=String.fromCharCode(...bytes.subarray(i,i+16000))
   return btoa(text)
 }
 const {sprites,...sora}=s
 const {profiles}=await import('/src/sprites/profiles.js')
 window.model=async weapon=>{await view.update({...initial,...sora,weapon})}
 window.collect=async (key,n)=>{
   const angle={walk:sprites.angle,dance:0,lunge:-80}[key]
   const cfg={...defaults,...sprites,width:n,height:n,clips:[key],fps:key==='dance'?9:12,angle,maps:[]}
   const meta=plan(cfg,availableClips(view))
   const c=capture(view,cfg,meta)
   try{
     for(const f of meta.frames)c.measure(f)
     const tables=rasterTables(cfg,c.regions)
     const frames=meta.frames.map(f=>raster(c.render(f),cfg,c.regions,tables))
     const layers=[],count=frames.length
     for(const profile of ['base',...Object.keys(profiles)]){
       const art={...cfg.art,profile}
       if(profile==='base'){delete art.profile;delete art.strength}
       const {frames:output,colors}=await finish(structuredClone(frames),{...cfg,art},meta,c.regions)
       if(colors.length>cfg.limit)throw Error('Palette overflow')
       const images=output.map(({data},i)=>{
         for(let j=3;j<data.length;j+=4)if(data[j]!==frames[i].raw[j]&&key==='dance')throw Error('Silhouette changed')
         return b64(data)
       })
       layers.push({id:profile,name:profiles[profile]?.name||'Без пресета',colors,images})
     }
     return {key,n,count,angle,fps:cfg.fps,times:meta.frames.map(f=>f.duration_ms),layers}
   }finally{c.restore();c.dispose()}
 }
},JSON.parse(fs.readFileSync('NOVA-styles.json')))
for(const [key,weapon] of (thumbs?[['walk',1]]:[['walk',1],['dance',0],['lunge',1]])){
 await p.evaluate(id=>window.model(id),weapon)
 for(const n of sizes){
   const row=await p.evaluate(args=>window.collect(...args),[key,n])
   let reference=null
   for(const layer of row.layers){
     const data=Buffer.concat(layer.images.map(b=>Buffer.from(b,'base64')))
     if(reference)for(let i=3;i<data.length;i+=4){
       if(data[i]!==reference[i])throw Error('Silhouette mismatch')
     }
     reference??=data
     const sheet=sharp(data,{raw:{width:n,height:n*row.count,channels:4}})
     if(thumbs)await sheet.extract({left:42,top:8,width:44,height:44}).png().toFile('src/sprites/thumbs/'+layer.id+'.png')
     else layer.data=(await sheet.png().toBuffer()).toString('base64')
     delete layer.images
   }
   rows.push(row)
   console.log(key,n,row.count,row.layers.map(l=>l.colors.length))
 }
}
}finally{await browser.close();await server.close()}
if(!thumbs){
 fs.mkdirSync('dist',{recursive:true})
 const tmpl=fs.readFileSync(dir+'/profiles.html','utf8')
 fs.writeFileSync('dist/NOVA-1.5.0-compare.html',tmpl.replace('DATASET',()=>JSON.stringify(rows)))
}
