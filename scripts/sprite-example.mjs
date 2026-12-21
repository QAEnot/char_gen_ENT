import {unzipSync} from 'three/addons/libs/fflate.module.js'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {gif} from '../src/sprites/gif.js'
import {defaults,maps} from '../src/sprites/recipe.js'
export default async function(p,fs){
  const dir=process.argv[4],errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(20000)
  if(process.argv[3]==='portable')await p.context().setOffline(true)
  if(dir)await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  await p.waitForSelector('#stage.ready')
  const project=JSON.parse(fs.readFileSync(dir?resolve(dir,'NOVA-sprites.json'):'NOVA-wardrobe.json'))
  if(!dir)Object.assign(project,{hair:5,turn:0,tilt:0,sprites:{...defaults,clips:['walk','Neutral'],maps:Object.keys(maps),directions:4,headScale:132,handScale:116,texture:512,limit:40}})
  await p.click('#open')
  await p.setInputFiles('#file',{name:'sprites.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))})
  await p.waitForSelector('dialog',{state:'hidden'})
  await p.waitForTimeout(500)
  await p.click('#spriteMode')
  await p.waitForSelector('#spCanvas[data-key]',{timeout:80000})
  const save=async ext=>{
    if(ext==='json')await p.click('#export')
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#'+ext)])
    return fs.readFileSync(await download.path())
  }
  await p.click('#spPlay')
  await p.waitForFunction(()=>Number(document.querySelector('#spCanvas').dataset.frame)>2)
  await p.click('#spPlay')
  await p.click('[data-sprite-tab="3"]')
  await p.waitForTimeout(150)
  await p.screenshot({path:'/tmp/sp-demo.png'})
  await p.click('[data-sprite-tab="6"]')
  const animation=await save('clipGif')
  assert.equal((await sharp(animation,{animated:true}).metadata()).pages,14)
  const saved=await save('json')
  assert.deepEqual(JSON.parse(saved).sprites,project.sprites)
  fs.writeFileSync('/tmp/NOVA-sprite-demo.json',saved)
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-sprite-demo.zip',zip)
  const files=unzipSync(zip)
  const meta=JSON.parse(new TextDecoder().decode(files['sprites.json']))
  assert.equal(meta.frames.length,60)
  for(let i=0;i<4;i++){
    const walk=meta.frames.slice(i*14,i*14+14)
    const changes=new Set(walk.map(f=>Buffer.from(files[f.path]).toString('base64')))
    assert.ok(changes.size>=10,'Walk should move at '+walk[0].direction_deg+'°')
  }
  const decoded=await sharp(animation,{animated:true}).ensureAlpha().raw().toBuffer()
  const frames=[],delay=[]
  for(let f=0;f<14;f++){
    const parts=[]
    for(let i=0;i<4;i++){
      const index=i*14+f
      const frame=meta.frames[index]
      const left=i*90
      if(i===0){
        const original=await sharp(files[frame.path]).ensureAlpha().raw().toBuffer()
        const got=decoded.subarray(f*original.length,(f+1)*original.length)
        for(let j=0;j<original.length;j+=4){
          assert.equal(got[j+3],original[j+3])
          if(got[j+3])assert.equal(got.readUInt32LE(j),original.readUInt32LE(j))
        }
      }
      for(const path of [frame.maps.shadow,frame.path]){
        const image=await sharp(files[path]).extract({left:3,top:0,width:90,height:96}).ensureAlpha().raw().toBuffer()
        if(path===frame.maps.shadow)for(let k=3;k<image.length;k+=4)image[k]=Math.round(image[k]*.48)
        const input=await sharp(image,{raw:{width:90,height:96,channels:4}}).png().toBuffer()
        parts.push({input,top:0,left})
      }
    }
    const sheet=await sharp({create:{width:360,height:96,channels:3,background:'#52486d'}}).composite(parts).png().toBuffer()
    frames.push(await sharp(sheet).resize(1080,288,{kernel:'nearest'}).ensureAlpha().raw().toBuffer())
    delay.push(Math.round(meta.frames[f].duration_ms))
  }
  fs.writeFileSync('/tmp/sp-walk.gif',Buffer.from(await gif(1080,288,frames,delay).arrayBuffer()))
  assert.equal((await sharp('/tmp/sp-walk.gif',{animated:true}).metadata()).pages,14)
  assert.deepEqual(errors,[])
  console.log('Demo',meta.frames.length,'frames',meta.pages.length,'pages',zip.length,'bytes')
}
