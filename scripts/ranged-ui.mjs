import assert from 'node:assert/strict'
export default async function(p,fs){
 p.setDefaultTimeout(12500)
 const click=q=>p.click(q)
 const seek=n=>p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n)
 const download=async key=>{
   await click('#export')
   const [file]=await Promise.all([p.waitForEvent('download',{timeout:30000}),click(key)])
   return fs.readFileSync(await file.path())
 }
 await click('#animations')
 await click('[data-group="armed"]')
 await click('[data-family=parry]')
 await click('[data-append=inside]')
 const queues={}
 for(const [i,prefix] of ['star','pistol','carbine','rifle','launcher'].entries()){
   const weapon=String(i+6)
   await p.selectOption('#motionWeapon',weapon)
   await p.waitForFunction(()=>[...document.querySelectorAll('[data-clip] img')].every(el=>el.naturalWidth>0))
   assert.equal(await p.locator('[data-family]').count(),2)
   assert.equal(await p.locator('[data-family=parry]').count(),0)
   assert.equal(await p.locator('[data-moves]:visible').count(),1)
   assert.equal(await p.locator('[data-append]').count(),8)
   assert.equal(await p.locator('[data-remove]').count(),0)
   const queue=queues[prefix+'Series']=[]
   for(const action of ['Guard0','Shot3','Guard2','Shot0']){
     await click('[data-family='+(action.startsWith('G')?'guard':'attack')+']')
     await click('[data-append='+prefix+action+']')
     queue.push(prefix+action)
   }
   await click('#sequence')
   await seek(645)
   if(i===2){
     await click('[data-family=guard]')
     await p.screenshot({path:'/tmp/ranged-defense.png'})
   }
   const json=JSON.parse(await download('#json'))
   assert.equal(json.playback.id,queue.join('+'))
   assert.deepEqual(json.series,['inside'])
   for(const [key,value] of Object.entries(queues))assert.deepEqual(json[key],value)
 }
 await p.selectOption('#motionWeapon','9')
 await click('[data-family=attack]')
 await click('[data-clip=rifleShot0]')
 await seek(550)
 await p.screenshot({path:'/tmp/ranged-ui.png'})
 await click('#sequence')
 await seek(648)
 const json=await download('#json')
 await p.selectOption('#motionWeapon','1')
 assert.equal(await p.locator('[data-family]').count(),3)
 await click('#open')
 await p.setInputFiles('#file',{name:'combo.json',mimeType:'application/json',buffer:json})
 await p.waitForSelector('dialog',{state:'hidden'})
 assert.equal(await p.inputValue('#motionWeapon'),'9')
 assert.equal(await p.inputValue('#seek'),'648')
 const blob=await download('#animated')
 const glb=JSON.parse(blob.slice(20,20+blob.readUInt32LE(12)))
 assert.equal(glb.animations[0].name,queues.rifleSeries.join('+'))
 await click('#studio')
 assert.equal(await p.inputValue('#baseClip'),queues.rifleSeries.join('+'))
 await click('#library')
 for(const width of [840,390,320]){
   await p.setViewportSize({width,height:844})
   assert.equal(await p.locator('#panel').evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
 }
 console.log('Ranged library, queues, JSON, animated GLB, studio and narrow panels OK')
}
