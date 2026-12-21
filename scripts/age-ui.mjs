import assert from 'node:assert/strict'
import {ageChannels,ageSettings} from '../src/age.js'
import {inspectGLB} from '../src/glb.js'
export default async function(p,fs){
  p.setDefaultTimeout(20000)
  const click=q=>p.click(q)
  const input=k=>p.locator('[data-slider="'+k+'"]')
  const settings=async()=>{
    const result={}
    for(const k of ['age',...ageChannels])result[k]=Number(await input(k).inputValue())
    return result
  }
  const pixels=()=>p.locator('#stage>canvas').evaluate(el=>el.toDataURL())
  const save=async id=>{
    await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download'),click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  const open=async data=>{
    await click('#open')
    await p.setInputFiles('#file',{name:'ages.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
  }
  const jump=async()=>{
    await click('[data-jump="4"]')
    await p.waitForSelector('[data-jump="4"][aria-pressed=true]')
  }
  await jump()
  assert.deepEqual(await settings(),ageSettings())
  await click('[data-age-view=face]')
  const original=await pixels()
  for(const [key,value] of [['faceAge',18],['wrinkles',100],['grayHair',100],['stoop',100]]){
    await input(key).fill(String(value))
    await p.waitForTimeout(140)
    assert.ok(original!==await pixels(),key+' has no effect')
    await click('#undo')
    await p.waitForTimeout(120)
    assert.ok(original===await pixels(),key+' reset mismatch')
  }
  await click('[data-age="60"]')
  assert.deepEqual(await settings(),ageSettings(60))
  await input('age').fill('81')
  assert.equal(await p.textContent('#out-age'),'81 год')
  assert.deepEqual(await settings(),ageSettings(81))
  await click('#undo')
  assert.deepEqual(await settings(),ageSettings(60))
  await click('#redo')
  assert.deepEqual(await settings(),ageSettings(81))
  await input('grayHair').fill('34')
  await input('wrinkles').fill('70')
  const custom=await settings()
  await click('[data-jump="0"]')
  await click('[data-model-family="1"]')
  await jump()
  assert.deepEqual(await settings(),custom)
  await click('[data-age="60"]')
  await click('[data-age-view=face]')
  await p.waitForTimeout(350)
  await p.screenshot({path:'/tmp/age-editor.png'})
  await click('[data-age-view=profile]')
  await p.screenshot({path:'/tmp/age-profile.png'})
  await input('faceAge').fill('52')
  const json=JSON.parse(await save('json'))
  assert.equal(json.faceAge,52)
  assert.equal(json.age,60)
  await click('[data-reset^="age "]')
  assert.deepEqual(await settings(),ageSettings())
  const legacy={...json}
  for(const key in ageSettings())delete legacy[key]
  await open(legacy)
  assert.deepEqual(await settings(),ageSettings())
  await open(json)
  assert.deepEqual(JSON.parse(await save('json')),json)
  await open({...json,age:86})
  assert.equal(await input('age').inputValue(),'60')
  await open({...json,grayHair:-1})
  assert.equal(await input('grayHair').inputValue(),String(json.grayHair))
  const binary=await save('projectGLB')
  const {project}=inspectGLB(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength))
  assert.deepEqual(project.settings,json)
  await click('#animations')
  await click('[data-clip=wave]')
  await p.locator('#seek').fill('560')
  const motion=await save('animated')
  const glb=JSON.parse(motion.subarray(20,20+motion.readUInt32LE(12)))
  assert.ok(glb.animations[0].channels.some(c=>c.target.path==='weights'))
  await click('#editor')
  await click('#spriteMode')
  await p.waitForSelector('#spCanvas[data-key]')
  await click('#editor')
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:810})
    await jump()
    assert.equal(await p.locator('#panel').evaluate(el=>el.scrollWidth-el.clientWidth),0)
    if(width===390)await p.screenshot({path:'/tmp/age-mobile.png'})
  }
  console.log('Age channels, original pixels, undo, old projects, GLB and mobile OK')
}
