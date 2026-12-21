import assert from 'node:assert/strict'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
export default async function(p,fs){
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(18000)
  if(process.argv[3]==='portable')await p.context().setOffline(true)
  const open=async(name,sprites,fields={})=>{
    const data={...JSON.parse(fs.readFileSync(name+'.json')),...fields,sprites}
    await p.click('#open')
    await p.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
    await p.waitForTimeout(380)
    await p.click('#spriteMode')
  }
  async function ready(){
    await p.waitForSelector('#spCanvas[data-key]',{timeout:45000})
  }
  const exportZip=async()=>{
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:65000}),p.click('#spExport')])
    const zip=fs.readFileSync(await download.path())
    const files=unzipSync(zip)
    return {zip,files,meta:JSON.parse(new TextDecoder().decode(files['sprites.json']))}
  }
  await open('NOVA-montage',{clips:['montage'],fps:3,style:'pbr',start:20,end:40})
  await ready()
  const full=await exportZip()
  assert.equal(full.meta.frames.length,6)
  assert.equal(full.meta.frames[0].clip,'montage')
  assert.ok(full.meta.frames[0].sample_time_seconds>1)
  await p.click('#animations')
  await p.waitForSelector('#timeline')
  assert.equal(await p.inputValue('#frame'),'0')
  await open('NOVA-wardrobe',{clips:['lunge'],fps:4,directions:8,mode:'fixed',handScale:116,hipScale:108,headScale:119,ramps:{skin:[4,5,6,7],hair:[0,1,2],clothing:[0,7,9,10]},maps:['surface_id'],width:80,height:80},{weapon:1})
  await p.click('#spBuild:enabled')
  await p.waitForFunction(()=>document.querySelector('#spBuild').textContent==='Отменить')
  await p.click('#spBuild')
  assert.equal(await p.textContent('#spStatus'),'Остановлено')
  await p.click('#spBuild')
  await ready()
  const armed=await exportZip()
  assert.equal(armed.meta.frames.length,56)
  assert.equal(armed.meta.metadata.palette.colors.length,12)
  const weapons=new Set(armed.meta.metadata.rasterizer.regions.filter(r=>r.region==='weapon').map(r=>r.id))
  const side=armed.meta.frames.find(f=>f.direction_deg===270&&f.frame_index===2)
  const ids=await sharp(armed.files[side.maps.surface_id]).raw().toBuffer()
  const columns=new Set()
  for(let i=0;i<80*80;i++)if(weapons.has(ids.readUInt16LE(i*4)))columns.add(i%80)
  assert.ok(columns.size>=16)
  assert.equal(columns.size,Math.max(...columns)-Math.min(...columns)+1,'Gap in the rapier silhouette')
  fs.writeFileSync('/tmp/NOVA-armed.zip',armed.zip)
  await p.click('[data-direction="6"]')
  await p.click('#spNext')
  await p.click('#spNext')
  await p.screenshot({path:'/tmp/sp-lunge.png'})
  await p.click('#editor')
  await p.click('[data-tab="8"]')
  assert.equal(await p.getAttribute('[data-key=weapon][data-value="1"]','aria-pressed'),'true')
  await open('NOVA-portrait',{clips:['Neutral'],mode:'limited',angle:45,limit:18,colors:['#ffdabb','#000000'],locked:[0],layout:'sequence'})
  await ready()
  const limited=await exportZip()
  assert.equal(limited.meta.metadata.palette.colors[0].rgb,'#ffdabb')
  assert.equal(limited.meta.metadata.palette.colors.length,18)
  assert.equal(limited.meta.frames[0].direction_deg,45)
  assert.equal((await sharp(limited.files['frame_0000.png']).metadata()).width,96)
  assert.deepEqual(errors,[])
  console.log('Montage range · 8-angle armed clip · cancel · fixed/limited · full color OK')
}
