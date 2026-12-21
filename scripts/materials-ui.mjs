import {resolve} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readPreset} from '../src/sprites/preset.js'
import {materialCodes,zoneColors} from '../src/sprites/materials.js'

export default async function(p,fs){
  p.setDefaultTimeout(30000)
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
  const project=resolve(process.argv[4]||'.','NOVA-materials.json')
  const {sprites}=JSON.parse(fs.readFileSync(project))
  await click('#open')
  await p.setInputFiles('#file',project)
  await p.waitForSelector('dialog',{state:'hidden'})
  await click('#spriteMode')
  const original=await ready()
  await tab(2)
  await p.locator('#spZones').scrollIntoViewIfNeeded()
  await p.screenshot({path:'/tmp/NOVA-materials-ui.png'})
  await click('#spZones')
  assert.equal(await p.inputValue('#spLayer'),'zones')
  await p.screenshot({path:'/tmp/NOVA-zones-ui.png'})
  await tab(6)
  const zones=await save('currentPng')
  const png=await sharp(zones).ensureAlpha().raw().toBuffer()
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-materials.zip',zip)
  const files=unzipSync(zip)
  const meta=JSON.parse(new TextDecoder().decode(files['sprites.json']))
  const {metadata,frames}=meta
  const side=await sharp(files[frames[0].maps.surface_id]).ensureAlpha().raw().toBuffer()
  const actual=await sharp(files[frames[0].path]).ensureAlpha().raw().toBuffer()
  const regions=metadata.rasterizer.regions
  const counts=[0,0,0,0]
  for(let i=0;i<side.length;i+=4){
    assert.equal(side[i+3],png[i+3])
    if(!side[i+3])continue
    const r=regions[side.readUInt16LE(i)-1]
    const code=materialCodes[r.paint]||0
    assert.equal(png.readUIntBE(i,3),zoneColors[code])
    counts[code]++
    if(r.side||r.region==='features')assert.equal(code,0)
  }
  console.log('Other / cloth / metal / skin',counts)
  assert.ok(counts.every(n=>n>0))
  assert.ok(!actual.equals(png))
  assert.equal(frames.length,14)
  assert.deepEqual(metadata.nova.art,sprites.art)
  assert.deepEqual(readPreset(meta,[{id:'walk'}],sprites).art,sprites.art)
  assert.deepEqual(JSON.parse(await save('spWritePreset')).settings.art,sprites.art)
  const gif=await save('clipGif')
  assert.equal((await sharp(gif,{animated:true}).metadata()).pages,14)
  fs.writeFileSync('/tmp/NOVA-materials.gif',gif)
  await tab(2)
  await click('#spZones')
  assert.equal(await p.inputValue('#spLayer'),'color')
  assert.equal(await ready(),original)
  for(const key of ['fabric','skin','metal']){
    await click('[data-sp-choice='+key+'][data-val="1"]')
    assert.notEqual(await ready(),original)
    await click('#undo')
    assert.equal(await ready(),original)
  }
  await tab(3)
  await click('[data-sp-choice=mode][data-val=fixed]')
  await click('[data-zone=metal]')
  for(const i of [1,8])await click('[data-ramp="'+i+'"]')
  await ready()
  await tab(4)
  for(const k of ['material_id','normal','emission','depth','shadow'])await click('[data-flag="'+k+'"]')
  await ready()
  const fixed=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-materials-maps.zip',fixed)
  const archive=unzipSync(fixed),manifest=JSON.parse(new TextDecoder().decode(archive['sprites.json']))
  assert.deepEqual(readPreset(manifest,[{id:'walk'}],sprites).ramps.metal,[1,8])
  let metal=0
  for(const f of manifest.frames){
    const pixels=await sharp(archive[f.path]).ensureAlpha().raw().toBuffer()
    const ids=await sharp(archive[f.maps.surface_id]).ensureAlpha().raw().toBuffer()
    for(let i=0;i<ids.length;i+=4){
      if(manifest.metadata.rasterizer.regions[ids.readUInt16LE(i)-1]?.paint!=='metal')continue
      assert.ok([1,8].some(k=>pixels.readUIntBE(i,3)===parseInt(sprites.colors[k].slice(1),16)))
      metal++
    }
  }
  assert.ok(metal>0)
  await p.setViewportSize({width:360,height:740})
  await tab(2)
  await click('#spZones')
  await p.waitForTimeout(200)
  assert.equal(await p.locator('#spPanel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
  await p.screenshot({path:'/tmp/NOVA-materials-mobile.png'})
  console.log('Independent styles, diagnostic layer, undo, metal ramp, GIF, atlas and maps OK')
}
