import {resolve} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import {readPreset} from '../src/sprites/preset.js'

export default async function(p,fs){
  p.setDefaultTimeout(20000)
  const click=q=>p.click(q)
  const tab=i=>click('[data-sprite-tab="'+i+'"]')
  const ready=async()=>{
    try{await p.waitForSelector('#spCanvas[data-key]')}
    catch(e){console.error(await p.textContent('#spStatus'));throw e}
    return p.getAttribute('#spCanvas','data-key')
  }
  const choose=async(k,v)=>{
    await click('[data-sp-choice="'+k+'"][data-val="'+v+'"]')
    return ready()
  }
  const save=async id=>{
    if(id==='json')await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const project=resolve(process.argv[4]||'.','NOVA-drawn.json')
  const settings=JSON.parse(fs.readFileSync(project)).sprites
  await click('#open')
  await p.setInputFiles('#file',project)
  await p.waitForSelector('dialog',{state:'hidden'})
  await click('#spriteMode')
  const original=await ready()
  await tab(2)
  assert.equal(await p.getAttribute('[data-val=art]','aria-pressed'),'true')
  await p.screenshot({path:'/tmp/NOVA-drawn-ui.png'})
  await click('[data-paper="1"]')
  await click('#spSize')
  assert.equal(await p.locator('#spPaper').evaluate(el=>el.clientWidth),64)
  assert.equal(await ready(),original)
  await click('#spSize')
  await tab(6)
  const gif=await save('clipGif')
  assert.equal((await sharp(gif,{animated:true}).metadata()).pages,14)
  fs.writeFileSync('/tmp/NOVA-drawn.gif',gif)
  const preset=await save('spWritePreset')
  assert.deepEqual(JSON.parse(preset).settings.art,settings.art)
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-drawn.zip',zip)
  const entries=unzipSync(zip)
  const meta=JSON.parse(new TextDecoder().decode(entries['sprites.json']))
  assert.deepEqual(meta.metadata.nova.art,settings.art)
  assert.equal(meta.metadata.pixel_finish.outline_rgb,null)
  assert.ok(meta.metadata.palette.colors.length<=settings.limit)
  assert.deepEqual(readPreset(meta,[{id:'walk'}],settings).art,settings.art)
  await tab(2)
  const sunset=await choose('tone','sunset')
  assert.notEqual(sunset,original)
  await click('#undo')
  assert.equal(await ready(),original)
  await click('#redo')
  assert.equal(await ready(),sunset)
  assert.notEqual(await choose('blocks',2),sunset)
  await choose('tone','moon')
  await choose('edge','outside')
  assert.equal(JSON.parse(await save('json')).sprites.art.edge,'outside')
  await tab(4)
  for(const name of ['surface_id','depth','normal','material_id','emission','shadow'])await click('[data-flag="'+name+'"]')
  await ready()
  const mapped=JSON.parse(await save('json')).sprites
  assert.deepEqual(mapped.art,{edge:'inside',tone:'moon',blocks:2})
  assert.equal(mapped.maps.length,6)
  const maps=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-drawn-maps.zip',maps)
  await tab(2)
  await choose('style','pixel')
  assert.equal(JSON.parse(await save('json')).sprites.art,undefined)
  await tab(6)
  const [file]=await Promise.all([p.waitForEvent('filechooser'),click('#spReadPreset')])
  await file.setFiles({name:'ink.json',mimeType:'application/json',buffer:preset})
  await p.waitForSelector('#spCanvas[data-key="'+original+'"]')
  await tab(2)
  await p.setViewportSize({width:360,height:740})
  await p.waitForTimeout(250)
  assert.equal(await p.locator('#spPanel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
  assert.equal(await p.evaluate(()=>document.body.scrollWidth-innerWidth),0)
  await p.screenshot({path:'/tmp/NOVA-drawn-mobile.png'})
  await choose('style','pixel')
  await choose('style','art')
  await choose('style','pbr')
  assert.equal(JSON.parse(await save('json')).sprites.art,undefined)
  console.log('Drawn style, material palettes, maps, history, preset, GIF and ZIP OK')
}
