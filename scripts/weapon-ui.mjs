import assert from 'node:assert/strict'
export default async function(p,fs){
 const click=q=>p.click(q,{timeout:5000})
 const weapon=i=>'[data-key="weapon"][data-value="'+i+'"]'
 const wait=()=>p.waitForTimeout(200)
 await click('[data-tab="8"]')
 assert.equal(await p.locator('.tiles.weapon button').count(),10)
 for(const i of [1,2,3,4,5,6,7,9,10,8]){
   await click(weapon(i))
   await wait()
   assert.equal(await p.getAttribute(weapon(i),'aria-pressed'),'true')
   if(i===8||i===10||i===1){
     await p.evaluate(()=>document.querySelector('#panel').scrollTop=0)
     await p.screenshot({path:'/tmp/weapon-'+i+'.png'})
   }
 }
 await click('[data-tab="5"]')
 await click(weapon(9))
 await click('[data-tab="8"]')
 await click(weapon(0))
 await click('#undo')
 assert.equal(await p.getAttribute(weapon(9),'aria-pressed'),'true')
 await click('.weaponColor button:nth-child(3)')
 await wait()
 let project
 for(const ext of ['json','glb']){
   await click('#export')
   const [dl]=await Promise.all([p.waitForEvent('download'),click('#'+ext)])
   const f=fs.readFileSync(await dl.path())
   if(ext==='json'){
     project=JSON.parse(f)
     assert.equal(project.weapon,9)
     assert.equal(project.weaponColor,'#ff709d')
   }else{
     const g=JSON.parse(f.subarray(20,20+f.readUInt32LE(12)))
     assert.ok(g.meshes.length>40)
   }
 }
 await click('[data-tab="5"]')
 await click('[data-key="pose"][data-value="0"]')
 await click('#open')
 await p.setInputFiles('#file',{name:'gear.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))})
 await wait()
 assert.equal(await p.getAttribute(weapon(9),'aria-pressed'),'true')
 await click('[data-tab="8"]')
 for(const width of [390,320]){
   await p.setViewportSize({width,height:844})
   await wait()
   await p.screenshot({path:'/tmp/weapon-m'+width+'.png'})
   assert.ok(await p.evaluate(()=>document.querySelector('#tabs').getBoundingClientRect().right<=innerWidth+1))
 }
 console.log('Weapon controls and export OK')
}
