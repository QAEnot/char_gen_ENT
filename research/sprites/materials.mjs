import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
import sharp from 'sharp'
const sizes=[64,96,144,192],rows=[]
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
 const {zoneColors}=await import('/src/sprites/materials.js')
 const {put}=await import('/src/sprites/color.js')
 window.model=async weapon=>{
   await view.update({...initial,...sora,weapon})
 }
 window.collect=async (key,n)=>{
   const angle={walk:sprites.angle,dance:0,spearRise:-55}[key]
   const cfg={...defaults,...sprites,width:n,height:n,clips:[key],fps:key==='dance'?10:12,angle,maps:[]}
   const meta=plan(cfg,availableClips(view))
   const c=capture(view,cfg,meta)
   try{
     for(const f of meta.frames)c.measure(f)
     const tables=rasterTables(cfg,c.regions)
     const frames=meta.frames.map(f=>raster(c.render(f),cfg,c.regions,tables))
     const layers=[],images=[],count=frames.length
     for(const level of [0,1,2]){
       const art={...cfg.art,fabric:level,metal:level,skin:level}
       const {frames:output,colors}=await finish(structuredClone(frames),{...cfg,art},meta,c.regions)
       if(colors.length>cfg.limit)throw Error('Palette overflow')
       layers.push(output)
     }
     for(let i=0;i<count;i++){
       const {data,zones}=layers[2][i]
       const mask=new Uint8Array(data.length)
       for(let j=0;j<zones.length;j++){
         const k=j*4
         if(layers.some(layer=>layer[i].data[k+3]!==data[k+3]))throw Error('Silhouette changed')
         if(data[k+3])put(mask,k,zoneColors[zones[j]])
       }
       for(const output of layers)images.push(b64(output[i].data))
       images.push(b64(mask))
     }
     return {key,n,count,angle,fps:cfg.fps,times:meta.frames.map(f=>f.duration_ms),images}
   }finally{c.restore();c.dispose()}
 }
},JSON.parse(fs.readFileSync('NOVA-materials.json')))
for(const [key,weapon] of [['walk',1],['dance',0],['spearRise',2]]){
 await p.evaluate(id=>window.model(id),weapon)
 for(const n of sizes){
   const row=await p.evaluate(args=>window.collect(...args),[key,n])
   const data=Buffer.concat(row.images.map(b=>Buffer.from(b,'base64')))
   const sheet=await sharp(data,{raw:{width:n,height:n*row.images.length,channels:4}}).png().toBuffer()
   delete row.images
   rows.push({...row,data:sheet.toString('base64')})
   console.log(key,n,row.count,'frames, all three silhouettes match')
 }
}
}finally{await browser.close();await server.close()}
fs.mkdirSync('dist',{recursive:true})
const tmpl=fs.readFileSync(dir+'/materials.html','utf8')
fs.writeFileSync('dist/NOVA-1.4.0-compare.html',tmpl.replace('DATASET',()=>JSON.stringify(rows)))
