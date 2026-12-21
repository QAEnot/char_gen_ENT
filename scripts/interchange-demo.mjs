import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {gif} from '../src/sprites/gif.js'

export default async function(p,fs){
  const dir=process.argv[4]||'.'
  if(process.argv[3]==='portable'){
    await p.context().setOffline(true)
    if(dir!=='.')await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  }
  await p.waitForSelector('#stage.ready')
  await p.click('#open')
  await p.setInputFiles('#glbFile',resolve(dir,'NOVA-run.glb'))
  await p.waitForSelector('dialog',{state:'hidden'})
  await p.click('[data-sprite-tab="6"]')
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('#spReadPreset')])
  await picker.setFiles(resolve(dir,'NOVA-run-preset.json'))
  await p.waitForFunction(()=>document.querySelector('#spCanvas').width===128)
  await p.waitForSelector('#spCanvas[data-key]',{timeout:80000})
  const save=async(id,file)=>{
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#'+id)])
    const data=fs.readFileSync(await download.path())
    fs.writeFileSync('/tmp/'+file,data)
    return data
  }
  const clip=await save('clipGif','NOVA-run.gif')
  assert.equal((await sharp(clip,{animated:true}).metadata()).pages,51)
  const zip=unzipSync(await save('spExport','NOVA-run-sprites.zip'))
  const desc=JSON.parse(new TextDecoder().decode(zip['sprites.json']))
  assert.equal(desc.frames.length,51)
  assert.equal(desc.frames[0].direction_deg,55)
  await save('save','NOVA-run-sprites.glb')
  await p.click('[data-sprite-tab="1"]')
  await p.click('#spPlay')
  await p.waitForFunction(()=>+document.querySelector('#spCanvas').dataset.frame>=5)
  await p.click('#spPlay')
  await p.screenshot({path:'/tmp/sp-external.png'})
  const frames=[]
  for(const entry of desc.frames){
    const rgba=await sharp(zip[entry.path]).resize(512,512,{kernel:'nearest'}).ensureAlpha().raw().toBuffer()
    frames.push(rgba)
  }
  const preview=gif(512,512,frames,desc.frames.map(f=>f.duration_ms))
  fs.writeFileSync('/tmp/glb-preview.gif',Buffer.from(await preview.arrayBuffer()))
  console.log('Offline GLB → preset → GIF + map bundle + saved source OK')
}
