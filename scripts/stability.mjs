import assert from 'node:assert/strict'

// Cross-mode stress and cancellation in the same browser session.
export default async function(p,fs){
  p.setDefaultTimeout(25000)
  const click=q=>p.click(q)
  const ready=selector=>p.waitForSelector(selector)
  const idle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const value=async(k,x)=>p.locator('[data-slider="'+k+'"]').evaluate((el,x)=>{
    el.value=x
    for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))
  },x)
  const save=async id=>{
    await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const open=async data=>{
    await click('#open')
    await p.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
    await idle()
  }
  const active=async id=>{
    assert.equal(await p.locator('#modes [aria-selected=true]').count(),1)
    assert.equal(await p.getAttribute('#'+id,'aria-selected'),'true')
    assert.equal(await p.locator('main:visible,#shoot:visible,#sprites:visible,#sceneStudio:visible').count(),1)
    assert.equal(await p.locator('#stage canvas').evaluate(c=>c.getContext('webgl2').isContextLost()),false)
  }
  await click('[data-tab="1"]')
  await value('smile',81)
  await value('lookX',29)
  await value('eyeTilt',67)
  const before=JSON.parse(await save('json'))
  const image=await save('png')
  await value('smile',12)
  assert.ok(!image.equals(await save('png')))
  await click('#undo')
  assert.ok(image.equals(await save('png')))
  await click('[data-tab="0"]')
  await value('height',195)
  await open(before)
  await click('[data-tab="1"]')
  assert.ok(image.equals(await save('png')),'Fast face update differs from complete rebuild')
  const scene=JSON.parse(fs.readFileSync('NOVA-scene.json'))
  scene.actors[2].from.x=9999
  for(const invalid of [scene,{...before,base:999},{...before,sprites:{width:9999}},{...before,photo:{scene:0}}]){
    await open(invalid)
    await active('editor')
    assert.deepEqual(JSON.parse(await save('json')),before)
  }
  for(let i=0;i<3;i++){
    await click('#animations')
    await click('[data-clip=run]')
    await click('#photoMode')
    await ready('#shotCanvas[data-ready]')
    await active('photoMode')
    await click('#spriteMode')
    await active('spriteMode')
    await ready('#spBuild:enabled')
    if(i===2)await ready('#spCanvas[data-key]')
    await click('#sceneMode')
    await active('sceneMode')
    await ready('#scCanvas[data-ready]')
    await click('#scPlay')
    await idle()
    await click('#editor')
    await idle()
    await active('editor')
  }
  await click('#reset')
  await idle()
  await active('editor')
  const after=JSON.parse(await save('json'))
  assert.equal(after.height,168)
  assert.equal(after.playback,undefined)
  assert.equal(after.sprites,undefined)
  console.log('Expression equivalence, malformed projects and rapid mode changes OK')
}
