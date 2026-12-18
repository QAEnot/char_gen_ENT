import assert from 'node:assert/strict'
export default async function(p,fs){
 p.setDefaultTimeout(6000)
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 const click=q=>p.click(q)
 const pick=(key,id)=>click(`[data-key="${key}"][data-value="${id}"]`)
 const rack=i=>click('[data-rack="'+i+'"]')
 const tab=i=>click('[data-tab="'+i+'"]')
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
   await p.waitForTimeout(240)
   await p.screenshot({path:'/tmp/'+name+'.png'})
 }
 await tab(5)
 await pick('pose',0)
 await tab(3)
 await rack(3)
 assert.equal(await p.locator('.garment').count(),3)
 assert.ok((await p.locator('.garment').first().boundingBox()).height>65)
 for(let i=13;i<=15;i++){
   await pick('outfit',i)
   await snap('set'+i)
 }
 await pick('top',9)
 await pick('innerTop','#384365')
 await pick('innerBottom','#252c4c')
 await pick('trimColor','#53e0ce')
 await pick('print',2)
 await pick('printArea',2)
 await p.locator('[data-slider="printSize"]').press('End')
 await p.locator('[data-slider="trimWidth"]').press('Home')
 await click('#undo')
 assert.equal(await p.inputValue('[data-slider="trimWidth"]'),'50')
 await click('#redo')
 await snap('fabric')
 const saved=JSON.parse(await save('json'))
 assert.equal(saved.printArea,2)
 assert.deepEqual([saved.outfit,saved.bottom,saved.print,saved.printSize,saved.trimWidth],[14,10,2,160,0])
 assert.deepEqual([saved.innerTop,saved.innerBottom,saved.trimColor],['#384365','#252c4c','#53e0ce'])
 await click('[data-restore-fabric]')
 await click('#reset')
 await open(saved)
 await tab(3)
 await rack(3)
 assert.deepEqual(JSON.parse(await save('json')),saved)
 await rack(2)
 await pick('bottom',6)
 await rack(3)
 assert.ok(await p.isVisible('[data-key="innerTop"]'))
 assert.ok(!await p.isVisible('[data-key="innerBottom"]'))
 await pick('bottom',8)
 for(const ext of ['glb','animated']){
   if(ext==='animated'){
     await click('#animations')
     await click('[data-clip="walk"]')
     await p.waitForTimeout(400)
     await click('#quickPlay')
   }
   const b=await save(ext)
   const file=JSON.parse(b.slice(20,20+b.readUInt32LE(12)))
   assert.ok(file.images.length>8)
   if(ext==='animated')assert.ok(file.animations.length)
   console.log(ext,file.images.length)
 }
 for(const key of ['innerTop','innerBottom','trimColor','print','printArea','printSize','trimWidth'])delete saved[key]
 await open({...saved,outfit:5,bottom:0})
 await tab(3)
 await rack(3)
 await p.setViewportSize({width:390,height:844})
 await pick('outfit',14)
 await snap('layers-mobile')
 assert.equal(await p.evaluate(()=>document.querySelector('#panel').scrollWidth-document.querySelector('#panel').clientWidth),0)
 assert.deepEqual(errors,[])
 console.log('Layer controls OK')
}
