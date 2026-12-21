import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
import sharp from 'sharp'
const sizes=[24,32,48,64,96,128,160,192,256],rows=[]
const server=await createServer({server:{port:0,host:"127.0.0.1",hmr:false,watch:null},logLevel:"error"});await server.listen()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
const p=await browser.newPage()
p.on('pageerror',err=>console.error(err.message))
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
 window.collect=async (key,n)=>{
   const angle={walk:0,run:65,back:180}[key]
   const cfg={...defaults,...sprites,width:n,height:n,clips:[key==='run'?'run':'custom'],angle,maps:[]}
   const meta=plan(cfg,availableClips(view))
   const options=[[0,0],[1,0],[2,1],[2,2]],layers=[],centers=[],eyes=[]
   // The old shader and the detail pass share motion, projection and palette budget.
   for(const index of [0,3]){
     const [face,hair]=options[index]
     const settings={...cfg,art:{...cfg.art,face,hair}}
     const c=capture(view,settings,meta)
     try{
       for(const f of meta.frames)c.measure(f)
       const tables=rasterTables(settings,c.regions)
       const frames=meta.frames.map(f=>raster(c.render(f),settings,c.regions,tables))
       if(index===3)for(const {guide,ids} of frames){
         centers.push([guide[0],guide[1]-guide[2]*.072,guide[2]])
         let count=0
         for(const id of ids)if(id&&c.regions[id-1].side)count++
         eyes.push(count)
       }
       for(const [face,hair] of index?options.slice(1):options.slice(0,1)){
         const input=frames.map(f=>({...f,raw:f.raw.slice()}))
         const result=await finish(input,{...cfg,art:{...cfg.art,face,hair}},meta,c.regions)
         layers.push(result.frames)
       }
     }finally{c.restore();c.dispose()}
   }
   const images=[]
   for(let i=0;i<meta.frames.length;i++)for(const list of layers){
     const data=list[i].data
     for(let j=3;j<data.length;j+=4)if(data[j]!==layers[0][i].data[j])throw Error('Silhouette changed')
     images.push(b64(data))
   }
   return {key,n,count:meta.frames.length,times:meta.frames.map(f=>f.duration_ms),images,centers,eyes}
 }
 await view.update({...initial,...sora})
},JSON.parse(fs.readFileSync('NOVA-anime.json')))
for(const key of ['walk','run','back']){
 for(const n of sizes){
   const row=await p.evaluate(args=>window.collect(...args),[key,n])
   const data=Buffer.concat(row.images.map(b=>Buffer.from(b,'base64')))
   const sheet=await sharp(data,{raw:{width:n,height:n*row.images.length,channels:4}}).png().toBuffer()
   delete row.images
   rows.push({...row,data:sheet.toString('base64')})
   console.log(key,n,'eye px',Math.min(...row.eyes),Math.max(...row.eyes))
 }
}
}finally{await browser.close();await server.close()}
fs.mkdirSync('dist',{recursive:true})
const tmpl=fs.readFileSync(dir+'/portrait.html','utf8')
fs.writeFileSync('dist/NOVA-1.2.0-compare.html',tmpl.replace('DATASET',()=>JSON.stringify(rows)))
