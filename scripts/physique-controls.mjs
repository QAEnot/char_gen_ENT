import assert from 'node:assert/strict'
import {physiqueDefaults} from '../src/data.js'
export default async function(p,fs){
 p.setDefaultTimeout(6000)
 const click=q=>p.click(q)
 const slider=key=>p.locator('[data-slider="'+key+'"]')
 const value=async k=>Number(await slider(k).inputValue())
 const save=async ext=>{
   await click('#export')
   const [file]=await Promise.all([p.waitForEvent('download',{timeout:15000}),click('#'+ext)])
   return fs.readFileSync(await file.path())
 }
 const open=async data=>{
   await click('#open')
   await p.setInputFiles('#file',{name:'model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   await p.waitForSelector('dialog',{state:'hidden'})
 }
 const snap=async name=>{
   await p.waitForTimeout(150)
   await p.screenshot({path:'/tmp/'+name+'.png'})
 }
 await click('[data-tab="3"]')
 await click('[data-key="outfit"][data-value="7"]')
 await click('[data-tab="0"]')
 await click('#toPhysique')
 for(const [key,def] of Object.entries(physiqueDefaults)){
   assert.equal(await value(key),def)
   await slider(key).press('End')
 }
 await click('#undo')
 assert.equal(await value('fatDistribution'),50)
 await click('#redo')
 assert.equal(await value('fatDistribution'),100)
 await snap('physique-ui')
 const json=JSON.parse(await save('json'))
 for(const key of Object.keys(physiqueDefaults))assert.equal(json[key],100)
 await click('[data-reset="muscleVolume muscleLength"]')
 assert.equal(await value('muscleVolume'),0)
 assert.equal(await value('muscleLength'),50)
 assert.equal(await value('fatAmount'),100)
 await click('[data-reset="fatAmount fatDistribution"]')
 assert.equal(await value('fatAmount'),0)
 assert.equal(await value('fatDistribution'),50)
 const legacy={...json}
 for(const key in physiqueDefaults)delete legacy[key]
 await open(legacy)
 for(const [key,def] of Object.entries(physiqueDefaults))assert.equal(await value(key),def)
 await open(json)
 for(const key of Object.keys(physiqueDefaults))assert.equal(await value(key),100)
 for(const ext of ['glb','animated']){
   if(ext==='animated'){
     await click('#animations')
     await click('[data-clip="walk"]')
     await p.waitForTimeout(440)
     await click('#quickPlay')
   }
   const b=await save(ext)
   const file=JSON.parse(b.slice(20,20+b.readUInt32LE(12)))
   assert.ok(file.meshes.length>10)
   if(ext==='animated')assert.ok(file.animations.length)
 }
 await click('#stop')
 await click('#editor')
 await click('[data-tab="0"]')
 await p.setViewportSize({width:390,height:844})
 await click('#toPhysique')
 await slider('fatDistribution').press('Home')
 await snap('physique-phone')
 assert.equal(await value('fatDistribution'),0)
 assert.equal(await p.evaluate(()=>document.querySelector('#panel').scrollWidth-document.querySelector('#panel').clientWidth),0)
 console.log('Physique UI, legacy saves and GLB OK')
}
