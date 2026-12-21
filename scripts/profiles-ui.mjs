import {resolve} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readPreset} from '../src/sprites/preset.js'
import {profiles} from '../src/sprites/profiles.js'

export default async function(p,fs){
  p.setDefaultTimeout(30000)
  const click=q=>p.click(q)
  const tab=i=>click('[data-sprite-tab="'+i+'"]')
  const ready=async()=>{
    try{await p.waitForSelector('#spCanvas[data-key]')}
    catch(e){console.error(await p.textContent('#spStatus'));throw e}
    return p.locator('#spCanvas').evaluate(el=>el.toDataURL())
  }
  async function save(id){
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const project=resolve(process.argv[4]||'.','NOVA-styles.json')
  const {sprites}=JSON.parse(fs.readFileSync(project))
  await click('#open')
  await p.setInputFiles('#file',project)
  await p.waitForSelector('dialog',{state:'hidden'})
  await click('#spriteMode')
  const original=await ready()
  await tab(2)
  const pick=id=>click('[data-sp-choice=profile][data-val="'+id+'"]')
  const same=async image=>assert.ok(await ready()===image,'Unexpected sprite pixels')
  const thumbnails=await p.locator('.sp-looks img').evaluateAll(imgs=>imgs.map(img=>img.naturalWidth))
  assert.deepEqual(thumbnails,[44,44,44,44,44,44])
  await p.screenshot({path:'/tmp/NOVA-styles-ui.png'})
  await pick('base')
  const base=await ready(),seen=new Set([base])
  for(const id of Object.keys(profiles)){
    await pick(id)
    const result=await ready()
    assert.ok(!seen.has(result),id+' has no visual effect')
    seen.add(result)
    if(id===sprites.art.profile)assert.ok(original===result)
  }
  await p.locator('#spStrength').fill('0')
  await same(base)
  await click('#undo')
  assert.equal(await p.inputValue('#spStrength'),'100')
  await click('#redo')
  await same(base)
  await pick('retro')
  await ready()
  await tab(6)
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-styles.zip',zip)
  const manifest=bytes=>JSON.parse(new TextDecoder().decode(unzipSync(bytes)['sprites.json']))
  const meta=manifest(zip)
  const art={...sprites.art,profile:'retro'}
  assert.equal(meta.metadata.palette.colors.length,16)
  assert.equal(meta.frames.length,14)
  assert.deepEqual(meta.metadata.nova.art,art)
  assert.deepEqual(readPreset(meta,[{id:'walk'}],sprites).art,art)
  assert.deepEqual(JSON.parse(await save('spWritePreset')).settings.art,art)
  const gif=await save('clipGif')
  assert.equal((await sharp(gif,{animated:true}).metadata()).pages,14)
  fs.writeFileSync('/tmp/NOVA-styles.gif',gif)
  await tab(4)
  for(const k of ['material_id','normal','emission','depth','shadow'])await click('[data-flag="'+k+'"]')
  await tab(2)
  await pick('cel')
  await p.locator('#spStrength').fill('72')
  await ready()
  const maps=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-styles-maps.zip',maps)
  assert.deepEqual(manifest(maps).metadata.nova.art,{...sprites.art,profile:'cel',strength:72})
  await p.setViewportSize({width:360,height:740})
  await p.waitForTimeout(200)
  assert.equal(await p.locator('#spPanel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
  await p.screenshot({path:'/tmp/NOVA-styles-mobile.png'})
  console.log('Five distinct styles, zero strength, undo, redo, GIF, preset, atlas and maps OK')
}
