import {resolve} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'

export default async function(p,fs){
  p.setDefaultTimeout(30000)
  const click=q=>p.click(q)
  const tab=i=>click('[data-sprite-tab="'+i+'"]')
  const ready=async()=>{
    await p.waitForSelector('#spCanvas[data-key]')
    return p.getAttribute('#spCanvas','data-key')
  }
  async function save(id){
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const project=resolve(process.argv[4]||'.','NOVA-anime.json')
  const {sprites}=JSON.parse(fs.readFileSync(project))
  await click('#open')
  await p.setInputFiles('#file',project)
  await p.waitForSelector('dialog',{state:'hidden'})
  await click('#spriteMode')
  const original=await ready()
  await tab(2)
  for(const k of ['face','hair'])assert.equal(await p.getAttribute('[data-sp-choice='+k+'][data-val="2"]','aria-pressed'),'true')
  await p.screenshot({path:'/tmp/NOVA-anime-ui.png'})
  await tab(6)
  const gif=await save('clipGif')
  assert.equal((await sharp(gif,{animated:true}).metadata()).pages,24)
  fs.writeFileSync('/tmp/NOVA-anime.gif',gif)
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-anime.zip',zip)
  const files=unzipSync(zip)
  const {metadata,frames}=JSON.parse(new TextDecoder().decode(files['sprites.json']))
  assert.deepEqual(metadata.nova.art,sprites.art)
  assert.deepEqual(JSON.parse(await save('spWritePreset')).settings.art,sprites.art)
  assert.equal(frames.length,24)
  const parts=metadata.rasterizer.regions
  async function visible(i){
    const raw=await sharp(files[frames[i].maps.surface_id]).ensureAlpha().raw().toBuffer()
    const sides=new Set()
    for(let k=0;k<raw.length;k+=4){
      const region=parts[raw.readUInt16LE(k)-1]
      if(region?.side)sides.add(region.side)
    }
    return [...sides].sort()
  }
  assert.deepEqual(await visible(0),['left','right'])
  assert.deepEqual(await visible(5),[])
  assert.deepEqual(await visible(14),['left'])
  assert.deepEqual(await visible(21),['left','right'])
  await tab(2)
  for(const k of ['face','hair']){
    await click('[data-sp-choice='+k+'][data-val="1"]')
    assert.notEqual(await ready(),original)
    await click('#undo')
    assert.equal(await ready(),original)
  }
  await tab(4)
  for(const name of ['depth','normal','material_id','emission','shadow'])await click('[data-flag="'+name+'"]')
  await ready()
  fs.writeFileSync('/tmp/NOVA-anime-maps.zip',await save('spExport'))
  console.log('Drawn head, blink, wink, hair, undo, GIF and maps OK')
}
