import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=dirname(fileURLToPath(import.meta.url))
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {variants} from './styles.mjs'

const sizes=[16,24,32,48,64,96,128,192,256]
const rows=[]
const csv=['clip,size,frames,height_min,height_max,opaque,changed_A_vs_B,percent_A_vs_B,changed_C_vs_B,opaque_D,eyes_min,eyes_max,frames_without_eye_id_3x,frames_without_eye_id_4x,frames_without_eye_id_3x_head160']
const range=a=>[Math.min(...a),Math.max(...a)]
function decode(s){
 for(const f of s.frames){
  for(const k of ['ids','base','none','raw'])f[k]=Buffer.from(f[k],'base64')
  f.ids=new Uint16Array(f.ids.buffer,f.ids.byteOffset,s.n*s.n)
 }
 return s
}
const counts=(s,kind)=>s.frames.map(f=>f.ids.filter(i=>s.regions[i-1]===kind).length)
const stats=a=>[a.filter(x=>x===0).length,a.reduce((x,y)=>x+y,0)/a.length,...range(a)]
async function compare(s,factors){
 const {key,n,frames}=s
 variants(s)
 let changed=0,all=0,alternative=0,expanded=0
 const heights=[],data=[]
 for(const f of frames){
  heights.push(Math.floor(f.ids.findLastIndex(i=>i>0)/n)-Math.floor(f.ids.findIndex(i=>i>0)/n)+1)
  for(let i=0;i<n*n;i++){
   const k=i*4
   assert.equal(f.none[k+3],f.base[k+3])
   assert.equal(f.none[k+3],f.c[k+3])
   if(f.none[k+3])all++
   if(f.base.readUInt32LE(k)!==f.none.readUInt32LE(k))changed++
   if(f.c.readUInt32LE(k)!==f.none.readUInt32LE(k))alternative++
   if(f.d[k+3])expanded++
  }
  data.push(f.base,f.none,f.c,f.d)
 }
 const sheet=await sharp(Buffer.concat(data),{raw:{width:n,height:n*data.length,channels:4}}).png({compressionLevel:9}).toBuffer()
 const h=range(heights),eye=range(counts(s,'eyes')),pct=Math.round(1000*changed/all)/10
 rows.push({key,n,count:frames.length,h,eye,features:range(counts(s,'features')),all,changed,pct,alternative,expanded,
    data:sheet.toString('base64'),times:frames.map(f=>f.ms),factors})
 csv.push([key,n,frames.length,...h,all,changed,pct,alternative,expanded,...eye,...(factors?.map(a=>a[0])||['','',''])].join(','))
 console.log(key,n,frames.length,pct+'%')
}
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
 window.changeModel=async key=>{
   await view.update(key==='run'?{...initial,weapon:0}:{...initial,...sora,weapon:key==='rapier'?1:0})
 }
 window.collect=async (key,n,oversample,headScale)=>{
   const cfg={...defaults,...sprites,oversample,headScale,width:n,height:n,clips:[key==='rapier'?'Neutral':key],angle:key==='walk'?0:key==='run'?55:30,directions:1,maps:['surface_id']}
   const meta=plan(cfg,availableClips(view))
   const c=capture(view,cfg,meta)
   try{
    for(const f of meta.frames)c.measure(f)
    const tables=rasterTables(cfg,c.regions)
    const frames=meta.frames.map(f=>raster(c.render(f),cfg,c.regions,tables))
    const both=[]
    for(const outline of [1,0]){
      const r=await finish(frames.map(f=>({...f})),{...cfg,outline},meta,c.regions)
      both.push(r)
    }
    if(both[0].colors.join()!==both[1].colors.join())throw Error('Different palettes')
    const names=c.regions.map(r=>r.region)
    return {key,n,cfg,palette:both[0].colors,regions:names,frames:frames.map((f,i)=>({
      ids:b64(new Uint8Array(f.ids.buffer)),raw:b64(f.raw),base:b64(both[0].frames[i].data),none:b64(both[1].frames[i].data),ms:meta.frames[i].duration_ms
    }))}
   }finally{c.restore();c.dispose()}
 }
},JSON.parse(fs.readFileSync('NOVA-sprites.json')))
for(const key of ['walk','run','rapier']){
 await p.evaluate(k=>window.changeModel(k),key)
 for(const n of sizes){
   const get=async(q,head)=>decode(await p.evaluate(args=>window.collect(...args),[key,n,q,head]))
   const s=await get(3,132)
   let factors
   if(key!=='rapier'&&n<=96){
     factors=[s,await get(4,132),await get(3,160)].map(v=>stats(counts(v,'eyes')))
   }
   await compare(s,factors)
 }
}
}finally{await browser.close();await server.close()}
// Preserve the offline viewer markup. Only replace its embedded measurement data.
const file=dir+'/index.html'
const template=fs.readFileSync(file,'utf8')
const left=template.indexOf('const data=['),right=template.indexOf('\nconst $=id=>',left)
assert.ok(left>0&&right>left)
fs.writeFileSync(file,template.slice(0,left)+'const data='+JSON.stringify(rows)+template.slice(right))
fs.writeFileSync(dir+'/measurements.csv',csv.join('\n')+'\n')
