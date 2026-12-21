import assert from 'node:assert/strict'
import {detailDefaults,presets} from '../src/details.js'
import {initial} from '../src/data.js'
export default async function(p,fs){
  p.setDefaultTimeout(7500)
  const click=q=>p.click(q)
  const pick=(key,value)=>click(`[data-key="${key}"][data-value="${value}"]`)
  const slider=k=>'[data-slider="'+k+'"]'
  const value=async k=>Number(await p.inputValue(slider(k)))
  const set=async (k,v)=>p.locator(slider(k)).evaluate((el,val)=>{
    el.value=val
    for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))
  },v)
  const open=async data=>{
    await click('#open')
    await p.setInputFiles('#file',{name:'portrait.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
  }
  const save=async ext=>{
    await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:20000}),click('#'+ext)])
    return fs.readFileSync(await download.path())
  }
  const block=async i=>{
    await click('[data-jump="'+i+'"]')
    await p.waitForSelector('[data-jump="'+i+'"][aria-pressed=true]')
  }
  const snap=async name=>{
    await p.waitForTimeout(320)
    await p.screenshot({path:'/tmp/'+name+'.png'})
  }
  await pick('base',3)
  await click('[data-shape=figure][data-index="1"]')
  await block(1)
  await set('neckLength',66)
  await set('ribWidth',44)
  await block(2)
  await set('calf',54)
  await click('[data-tab="2"]')
  await pick('hair',0)
  await pick('hairColor','#b8a1f5')
  await click('[data-tab="1"]')
  await click('[data-shape=portrait][data-index="2"]')
  assert.equal(await value('jaw'),presets.portrait[2].patch.jaw)
  await click('#undo')
  assert.equal(await value('jaw'),50)
  await click('#redo')
  await block(1)
  await pick('splitIris',1)
  await pick('iris','#ffdaad')
  await pick('irisRight','#78f5cc')
  await set('lookX',-7)
  await set('lookY',4)
  await block(2)
  await click('[data-block="2"] [data-angle="90"]')
  await snap('portrait-profile')
  await block(3)
  await set('freckles',51)
  await set('lipTint',57)
  await set('blush',60)
  await block(4)
  await set('smile',54)
  await block(0)
  await click('[data-angle="0"]')
  await click('#plus')
  await click('#plus')
  await click('#rename')
  await p.fill('form input','Сора')
  await click('form button')
  await snap('portrait')
  const json=JSON.parse(await save('json'))
  assert.equal(json.splitIris,1)
  assert.equal(json.irisRight,'#78f5cc')
  assert.equal(json.iris,'#ffdaad')
  assert.equal(json.neckLength,66)
  assert.equal(json.calf,54)
  assert.equal(json.hair,0)
  assert.equal(json.outfit,3)
  assert.equal(json.blush,60)
  fs.writeFileSync('/tmp/NOVA-portrait.json',JSON.stringify(json,null,2)+'\n')
  const legacy={...initial}
  for(const k in detailDefaults)delete legacy[k]
  await open(legacy)
  assert.equal(await value('cheeks'),50)
  assert.equal(await value('freckles'),0)
  await open(json)
  const restored=JSON.parse(await save('json'))
  for(const k in detailDefaults)assert.equal(restored[k],json[k],k)
  await p.setViewportSize({width:390,height:844})
  for(const n of [1,2,3,4,0]){
    await block(n)
    assert.equal(await p.locator('#panel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
    if(!n)await snap('portrait-phone')
  }
  await p.setViewportSize({width:1440,height:900})
  await open({...json,chinWidth:116})
  assert.equal(await value('chinWidth'),json.chinWidth)
  for(const ext of ['glb','animated']){
    if(ext==='animated'){
      await click('#animations')
      await click('[data-clip="wave"]')
      await p.waitForTimeout(450)
      await click('#quickPlay')
    }
    const b=await save(ext)
    const glb=JSON.parse(b.slice(20,20+b.readUInt32LE(12)))
    assert.ok(glb.materials.some(m=>m.name?.includes('EyeIris')&&m.pbrMetallicRoughness.baseColorTexture))
    if(ext==='animated')assert.ok(glb.animations[0].channels.some(ch=>ch.target.path==='weights'))
  }
  console.log('Portrait presets, angles, undo, legacy import, validation, JSON round trip, mobile + GLB passed')
}
