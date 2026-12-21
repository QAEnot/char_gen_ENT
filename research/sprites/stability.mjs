import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
import sharp from 'sharp'
const sizes=[48,96,160],rows=[]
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
 const {lookup,transitionStats}=await import('/src/sprites/temporal.js')
 window.model=async weapon=>view.update({...initial,...sora,weapon}).then(()=>true)
 window.collect=async (key,n)=>{
   const angle={walk:0,run:60,dance:15,lunge:-90}[key]
   const cfg={...defaults,...sprites,width:n,height:n,clips:[key],angle,maps:[],tracking:2}
   const meta=plan(cfg,availableClips(view))
   const c=capture(view,cfg,meta)
   try{
     for(const f of meta.frames)c.measure(f)
     const tables=rasterTables(cfg,c.regions)
     const frames=meta.frames.map(f=>raster(c.render(f),cfg,c.regions,tables))
     const layers=[],stats=[],images=[],count=frames.length
     const points=frames.map(f=>lookup(f,n,n))
     for(const tracking of [-1,0,1,2]){
       const input=structuredClone(frames)
       const {frames:output}=await finish(input,{...cfg,tracking:Math.max(tracking,0),stabilize:tracking>=0},meta,c.regions)
       const words=output.map(f=>new Uint32Array(f.data.buffer))
       let bounce=0,matched=0,corrected=0,trimmed=0
       for(let t=0;t<count;t++){
         const {ids,anchors}=frames[t]
         const a=(t+count-1)%count,b=(t+1)%count
         for(let i=0;i<ids.length;i++){
           if(!ids[i])continue
           const r=c.regions[ids[i]-1]
           if(layers.length&&words[t][i]!==layers[0][t][i]){
             if(!words[t][i]){
               if(!r.stroke||tracking!==2)throw Error('Unexpected silhouette change')
               trimmed++
             }else corrected++
             if(r.side)throw Error('Eye changed')
           }
           if(!meta.clips[0].loop&&(!t||t===count-1))continue
           const j=points[a](ids[i],anchors[i],i),k=points[b](ids[i],anchors[i],i)
           if(j<0||k<0||r.stroke)continue
           matched++
           if(words[a][j]===words[b][k]&&words[t][i]!==words[a][j])bounce++
         }
       }
       stats.push({bounce,matched,corrected,trimmed,...transitionStats(output.map(f=>f.data))})
       layers.push(words)
     }
     for(let i=0;i<count;i++)for(const words of layers)images.push(b64(new Uint8Array(words[i].buffer)))
     return {key,n,count,stats,angle,times:meta.frames.map(f=>f.duration_ms),images}
   }finally{c.restore();c.dispose()}
 }
},JSON.parse(fs.readFileSync('NOVA-anime.json')))
for(const key of ['walk','run','dance','lunge']){
 await p.evaluate(id=>window.model(id),key==='lunge'?1:0)
 for(const n of sizes){
   const row=await p.evaluate(args=>window.collect(...args),[key,n])
   const data=Buffer.concat(row.images.map(b=>Buffer.from(b,'base64')))
   const sheet=await sharp(data,{raw:{width:n,height:n*row.images.length,channels:4}}).png().toBuffer()
   delete row.images
   rows.push({...row,data:sheet.toString('base64')})
   console.log(key,n,row.stats.map(s=>s.bounce),row.stats[3].corrected,row.stats[3].trimmed)
 }
}
}finally{await browser.close();await server.close()}
fs.mkdirSync('dist',{recursive:true})
const tmpl=fs.readFileSync(dir+'/stability.html','utf8')
fs.writeFileSync('dist/NOVA-1.3.0-compare.html',tmpl.replace('DATASET',()=>JSON.stringify(rows)))
fs.writeFileSync(dir+'/stability.json',JSON.stringify(rows.map(({data,times,...row})=>row),null,2)+'\n')
