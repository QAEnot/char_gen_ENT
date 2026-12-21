import assert from 'node:assert/strict'
export default async function(p,fs){
 p.setDefaultTimeout(7500)
 const click=q=>p.click(q)
 const category=g=>click('[data-group="'+g+'"]')
 const seek=n=>p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n)
 const frame=()=>p.locator('#stage > canvas').evaluate(el=>el.toDataURL())
 const download=async key=>{
   await click('#export')
   const [file]=await Promise.all([p.waitForEvent('download',{timeout:20000}),click(key)])
   return fs.readFileSync(await file.path())
 }
 const snap=async name=>{
   await p.waitForTimeout(140)
   await p.screenshot({path:'/tmp/groups-'+name+'.png'})
 }
 await click('[data-tab="2"]')
 await click('header #animations')
 assert.equal(await p.locator('[data-tab]').count(),0)
 assert.deepEqual(await p.locator('[data-group]').allTextContents(),['Базовые','Оружейные','Состояния персонажа','Магия'])
 await click('[data-clip=run]')
 await seek(204)
 await snap('basic')
 await category('armed')
 await p.selectOption('#motionWeapon','9')
 await click('[data-clip=walk]')
 await seek(445)
 await snap('armed')
 const data=JSON.parse(await download('#json'))
 assert.equal(data.weapon,0)
 assert.equal(data.playback.weapon,9)
 await click('#editor')
 assert.equal(await p.getAttribute('[data-tab="2"]','aria-pressed'),'true')
 await click('#open')
 await p.setInputFiles('#file',{name:'preview.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await p.waitForSelector('dialog',{state:'hidden'})
 assert.equal(await p.inputValue('#motionWeapon'),'9')
 assert.equal(await p.inputValue('#seek'),'445')
 for(const g of ['states','magic']){
   await category(g)
   const clips=await p.locator('[data-clip]').evaluateAll(nodes=>nodes.map(el=>el.dataset.clip))
   assert.equal(clips.length,2)
   for(const id of clips){
     await click('[data-clip='+id+']')
     await seek(10)
     const a=await frame()
     await seek(535)
     assert.notEqual(a===await frame(),true)
     await seek(10)
     assert.equal(a===await frame(),true)
     await seek(535)
     await snap(id)
   }
 }
 const blob=await download('#animated')
 const glb=JSON.parse(blob.slice(20,20+blob.readUInt32LE(12)))
 assert.equal(glb.animations[0].name,'levitate')
 await click('#studio')
 assert.equal(await p.inputValue('#baseClip'),'levitate')
 await click('#library')
 await category('basic')
 for(const width of [1440,1024,944,850,761,690,636,620,390,320]){
   await p.setViewportSize({width,height:844})
   const overflow=await p.evaluate(()=>['header','#tabs','#panel'].filter(q=>{
      const e=document.querySelector(q)
      return e.scrollWidth>e.clientWidth+1
   }))
   assert.deepEqual(overflow,[],String(width)+'px')
   if(width===390||width===320)await snap(width)
 }
 await category('armed')
 await snap('armed-phone')
 await click('#editor')
 await click('[data-tab="8"]')
 assert.ok(await p.isDisabled('[data-key="weapon"][data-value="0"]'))
 console.log('Mode navigation, preview equipment, gestures, studio, reloading, GLB and responsive layout OK')
}
