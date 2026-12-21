import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
export default async function(p,fs){
  const dir=process.argv[4]||'.'
  if(process.argv[3]==='portable'){
    await p.context().setOffline(true)
    if(dir!=='.')await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  }
  await p.waitForSelector('#stage.ready')
  await p.click('#open')
  await p.setInputFiles('#file',resolve(dir,'NOVA-scene.json'))
  await p.waitForSelector('#scCanvas[data-ready]',{timeout:30000})
  await p.click('#export')
  const [download]=await Promise.all([p.waitForEvent('download',{timeout:150000}),p.click('#scenezip')])
  const archive=fs.readFileSync(await download.path())
  fs.writeFileSync('/tmp/NOVA-frames.zip',archive)
  const files=unzipSync(archive)
  const {fps,count,width,height}=JSON.parse(new TextDecoder().decode(files['frames.json']))
  assert.equal(count,96)
  const frames=[],sample=[]
  for(let i=0;i<count;i++){
    const image=files['frame_'+String(i).padStart(4,'0')+'.png']
    const frame=await sharp(image).resize(640,360).removeAlpha().raw().toBuffer()
    assert.equal(frame.length,640*360*3)
    if(i>0)assert.ok(!frame.equals(frames.at(-1)))
    frames.push(frame)
    if(i%12===0||i===count-1){
      const n=sample.length
      sample.push({input:await sharp(image).resize(320,180).png().toBuffer(),top:Math.floor(n/3)*180,left:n%3*320})
    }

  }
  await sharp({create:{width:960,height:540,channels:3,background:'#191526'}}).composite(sample).png().toFile('/tmp/sc-sheet.png')
  await p.click('#export')
  const [webp]=await Promise.all([p.waitForEvent('download',{timeout:240000}),p.click('#scenewebp')])
  const file=fs.readFileSync(await webp.path())
  fs.writeFileSync('/tmp/sc-scene.webp',file)
  const meta=await sharp(file,{animated:true}).metadata()
  assert.equal(meta.pages,count*2)
  assert.equal(meta.pageHeight,height)
  assert.equal(meta.delay.reduce((a,b)=>a+b),8000)
  assert.equal(meta.loop,0)
  console.log(count,width,height,'PNG frames verified',archive.length,meta.pages,'WebP frames',file.length)
}
