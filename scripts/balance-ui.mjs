import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export default async function(p,fs){
  p.setDefaultTimeout(11000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const click=q=>p.click(q)
  const load=async file=>{
    await click('#open')
    await p.setInputFiles('#file',file)
    await p.waitForSelector('dialog',{state:'hidden'})
    await p.waitForSelector('#studioPlay')
  }
  const download=async key=>{
    await click('#export')
    const [file]=await Promise.all([p.waitForEvent('download',{timeout:25000}),click(key)])
    return fs.readFileSync(await file.path())
  }
  const dir=process.argv[4]
  if(dir){
    await p.context().setOffline(true)
    await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
    await p.waitForSelector('#stage.ready')
  }
  await load(resolve(dir||'.','NOVA-balance.json'))
  await p.selectOption('#track','C_Support')
  await click('#rigToggle')
  await click('#right')
  await click('#right')
  await p.waitForTimeout(360)
  assert.equal(await p.textContent('#supportMap strong'),'Обе стопы')
  assert.equal(await p.isVisible('[data-layer=travel]'),false)
  const before=await p.inputValue('[data-axis="2"]')
  await p.screenshot({path:'/tmp/balance.png'})
  await p.locator('[data-axis="2"]').press('ArrowRight')
  assert.equal(+await p.inputValue('[data-axis="2"]'),+before+1)
  await click('#undo')
  assert.equal(await p.inputValue('[data-axis="2"]'),before)
  await click('#redo')
  const json=await download('#json')
  assert.ok(JSON.parse(json).score.lines.C_Support.length>1)
  await click('#clearClip')
  await load({name:'roundtrip.json',mimeType:'application/json',buffer:json})
  await p.selectOption('#track','C_Support')
  assert.equal(+await p.inputValue('[data-axis="2"]'),+before+1)
  const glb=await download('#animated')
  const model=JSON.parse(glb.slice(20,20+glb.readUInt32LE(12)))
  assert.equal(model.animations[0].name,'custom')
  assert.ok(!model.nodes.some(n=>n.name==='rigOverlay'))
  await p.setViewportSize({width:390,height:844})
  await p.waitForTimeout(200)
  assert.ok(await p.evaluate(()=>document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth+1))
  assert.deepEqual(errors,[])
  console.log('Balance · contact, keys, undo, redo, import, animated GLB and mobile layout OK')
}
