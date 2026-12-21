import assert from 'node:assert/strict'
export default async function(p,fs){
 const defense=process.argv.includes('defense')
 const spear=process.argv.includes('spear')
 const boxing=process.argv.includes('boxing')
 const claws=process.argv.includes('claws')
 const knives=process.argv.includes('knives')
 const extended=spear||boxing||claws||knives,weapon=knives?'5':claws?'4':boxing?'3':'2'
 const shots=knives?'knives':claws?'claws':boxing?'boxing':spear?'spear':defense?'defense':'attack'
 p.setDefaultTimeout(7500)
 const click=q=>p.click(q)
 const seek=n=>p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n)
 const frame=()=>p.locator('#stage > canvas').evaluate(el=>el.toDataURL())
 const download=async key=>{
   await click('#export')
   const [file]=await Promise.all([p.waitForEvent('download',{timeout:25000}),click(key)])
   return fs.readFileSync(await file.path())
 }
 await click('#animations')
 await click('[data-group="armed"]')
 if(extended){
   await click('[data-append=lunge]')
   await p.selectOption('#motionWeapon',weapon)
   assert.equal(await p.locator('[data-remove]').count(),0)
 }
 await p.waitForFunction(()=>[...document.querySelectorAll('[data-clip] img')].every(el=>el.naturalWidth>0))
 const series=knives?['knifeSlip','knifeRight','knifeSlice','knifeDrop']:claws?['clawSlip','clawLeft','clawSlash','clawRise']:boxing?['boxRoll','beatRight','jab','cross']:spear?['spearWindow','spearLeft','spearThrust','spearLunge']:defense?['highGuard','inside','thrust','circle']:['thrust','disengage','feint','lunge']
 const moves=knives?['knifeDrop','knifeSlice','knifeBackhand','knifeDouble','knifeHigh','knifeGate','knifeSlip','knifeRetreat','knifeLeft','knifeRight','knifeDown','knifeLift']:claws?['clawSlash','clawRise','clawLunge','clawTwin','clawHigh','clawLow','clawSlip','clawBack','clawLeft','clawRight','clawSink','clawOpen']:boxing?['jab','cross','hook','uppercut','boxHigh','boxBody','boxSlip','boxRoll','beatLeft','beatRight','beatDown','beatOut']:spear?['spearThrust','spearLunge','spearRise','spearDrop','spearGate','spearWindow','spearSlip','spearRetreat','spearLeft','spearRight','spearLow','spearPass']:defense?['highGuard','lowGuard','slip','withdraw','inside','outside','lowParry','circle']:series
 for(const id of moves){
    const type=await p.locator('[data-clip='+id+']').evaluate(el=>el.closest('[data-moves]').dataset.moves)
    await click('[data-family='+type+']')
    await click('[data-clip='+id+']')
    await seek(0)
    const guard=await frame()
    await seek(385)
    assert.notEqual(guard===await frame(),true)
    await seek(1000)
    assert.equal(guard===await frame(),true)
    if(defense&&id==='highGuard'){await seek(350);await p.screenshot({path:'/tmp/guard-ui.png'})}
 }
 for(const id of series){
   const type=await p.locator('[data-clip='+id+']').evaluate(el=>el.closest('[data-moves]').dataset.moves)
   await click('[data-family='+type+']')
   await click('[data-append='+id+']')
 }
 await click(knives?'[data-append=knifeDouble]':claws?'[data-append=clawTwin]':boxing?'[data-append=hook]':spear?'[data-append=spearDrop]':defense?'[data-append=inside]':'[data-append=feint]')
 await click('[data-remove="4"]')
 await click('#undo')
 assert.equal(await p.locator('[data-remove]').count(),5)
 await click('#redo')
 assert.equal(await p.locator('[data-remove]').count(),4)
 if(extended){
   await p.selectOption('#motionWeapon','1')
   assert.equal(await p.locator('[data-remove]').count(),1)
   await p.selectOption('#motionWeapon',weapon)
   assert.equal(await p.locator('[data-remove]').count(),4)
 }
 await click('#sequence')
 await seek(knives?766:840)
 await p.screenshot({path:'/tmp/'+shots+'-ui.png'})
 await click('#face')
 await p.screenshot({path:'/tmp/'+shots+'-face.png'})
 await click('#full')
 const json=await download('#json')
 const id=series.join('+')
 assert.equal(JSON.parse(json).playback.id,id)
 if(extended){
   assert.deepEqual(JSON.parse(json).series,['lunge'])
   assert.deepEqual(JSON.parse(json)[knives?'knifeSeries':claws?'clawSeries':boxing?'boxingSeries':'spearSeries'],series)
 }
 await p.selectOption('#motionWeapon','6')
 assert.equal(await p.locator('[data-family=parry]').count(),0)
 assert.equal(await p.locator('[data-append]').count(),8)
 assert.equal(await p.isDisabled('#stop'),true)
 await click('#open')
 await p.setInputFiles('#file',{name:'combo.json',mimeType:'application/json',buffer:json})
 await p.waitForSelector('dialog',{state:'hidden'})
 assert.equal(await p.inputValue('#seek'),knives?'766':'840')
 if(extended)assert.equal(await p.inputValue('#motionWeapon'),weapon)
 assert.equal(await p.locator('.queue [aria-current=true]').count(),1)
 const blob=await download('#animated')
 const glb=JSON.parse(blob.slice(20,20+blob.readUInt32LE(12)))
 assert.equal(glb.animations[0].name,id)
 assert.ok(glb.animations[0].channels.some(c=>c.target.path==='weights'))
 await click('#studio')
 assert.equal(await p.inputValue('#baseClip'),id)
 await click('#library')
 if(extended){
   await p.selectOption('#motionWeapon','1')
   assert.equal(await p.locator('[data-remove]').count(),1)
   await p.selectOption('#motionWeapon',weapon)
   assert.equal(await p.locator('[data-remove]').count(),4)
 }
 await click('#sequence')
 await seek(840)
 for(const width of [840,390,320]){
   await p.setViewportSize({width,height:844})
   assert.equal(await p.locator('#panel').evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
   await p.screenshot({path:'/tmp/'+shots+'-'+width+'.png'})
 }
 console.log(shots,'Actions, queue, loop, preview, export, reimport, studio and layout OK')
}
