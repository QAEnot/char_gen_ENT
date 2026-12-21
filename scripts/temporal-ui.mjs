import {resolve} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readPreset} from '../src/sprites/preset.js'

export default async function(p,fs){
  p.setDefaultTimeout(45000)
  const click=q=>p.click(q)
  const tab=i=>click('[data-sprite-tab="'+i+'"]')
  const ready=async()=>{
    try{await p.waitForSelector('#spCanvas[data-key]')}
    catch(e){console.error(await p.textContent('#spStatus'));throw e}
    return p.getAttribute('#spCanvas','data-key')
  }
  async function save(id){
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const project=JSON.parse(fs.readFileSync(resolve(process.argv[4]||'.','NOVA-motion.json')))
  async function open(data){
    await click('#open')
    await p.setInputFiles('#file',{name:'temporal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
    await p.waitForTimeout(300)
    await click('#spriteMode')
    return ready()
  }
  await open(project)
  await tab(1)
  assert.match(await p.textContent('#spSeamInfo'),/Цикл.*%/)
  await p.selectOption('#spClip','1')
  await click('#spSeam')
  await p.waitForFunction(()=>document.querySelector('#spCanvas').dataset.frame==='14')
  await p.selectOption('#spClip','2')
  await tab(2)
  assert.equal(await p.getAttribute('[data-sp-choice=tracking][data-val="2"]','aria-pressed'),'true')
  await p.screenshot({path:'/tmp/NOVA-motion-ui.png'})
  await tab(6)
  const gif=await save('clipGif')
  assert.equal((await sharp(gif,{animated:true}).metadata()).pages,39)
  fs.writeFileSync('/tmp/NOVA-motion.gif',gif)
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-motion.zip',zip)
  const meta=JSON.parse(new TextDecoder().decode(unzipSync(zip)['sprites.json']))
  assert.equal(meta.metadata.pixel_finish.temporal,'surface_and_ink')
  assert.equal(readPreset(meta,project.sprites.clips.map(id=>({id})),project.sprites).tracking,2)
  assert.equal(JSON.parse(await save('spWritePreset')).settings.tracking,2)
  await click('#editor')
  const maps=['surface_id','material_id','depth','normal','emission','shadow']
  const armed={...project,weapon:1,sprites:{...project.sprites,clips:['lunge'],angle:-90,maps}}
  const original=await open(armed)
  await tab(1)
  assert.match(await p.textContent('#spSeamInfo'),/Разовый/)
  const blade=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-motion-maps.zip',blade)
  const files=unzipSync(blade)
  const {frames,metadata}=JSON.parse(new TextDecoder().decode(files['sprites.json']))
  const regions=metadata.rasterizer.regions
  let longest=0
  for(const entry of frames){
    const decode=name=>sharp(files[entry.maps[name]]).ensureAlpha().raw().toBuffer()
    const ids=await decode('surface_id'),materials=await decode('material_id')
    const columns=new Set()
    for(let i=0;i<ids.length;i+=4){
      const region=regions[ids.readUInt16LE(i)-1]
      assert.equal(materials.readUInt16LE(i),region?.material||0)
      if(region?.stroke==='blade')columns.add((i/4)%armed.sprites.width)
    }
    longest=Math.max(longest,columns.size)
    if(columns.size)assert.equal(columns.size,Math.max(...columns)-Math.min(...columns)+1)
  }
  assert.ok(longest>=14)
  await tab(2)
  await click('[data-sp-choice=tracking][data-val="1"]')
  await ready()
  const untrimmed=unzipSync(await save('spExport'))
  assert.ok(frames.some(f=>!Buffer.from(untrimmed[f.path]).equals(files[f.path])))
  await click('#undo')
  assert.equal(await ready(),original)
  await click('[data-sp-choice=tracking][data-val="0"]')
  await ready()
  const legacy=unzipSync(await save('spExport'))
  for(const f of frames){
    const read=async zip=>sharp(zip[f.maps.material_id]).ensureAlpha().raw().toBuffer()
    const a=await read(files),b=await read(legacy)
    for(let i=0;i<a.length;i+=4)if(a[i+3])assert.equal(a.readUInt16LE(i),b.readUInt16LE(i))
  }
  await p.setViewportSize({width:360,height:740})
  await tab(1)
  assert.equal(await p.locator('#spPanel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
  console.log('Motion modes, seam, moving blade, material IDs, preset, GIF and ZIP OK')
}
