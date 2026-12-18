import assert from 'node:assert/strict'
export default async function(p,fs){
 const click=q=>p.click(q,{timeout:5000})
 const seek=n=>p.locator('#seek').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))},n)
 for(const weapon of [1,2,6,8,9,10]){
   await click('[data-tab="8"]')
   await click('[data-key="weapon"][data-value="'+weapon+'"]')
   await click('#animations')
   await p.waitForFunction(()=>[...document.querySelectorAll('[data-clip] img')].every(el=>el.naturalWidth>0))
   await click('[data-clip="'+(weapon===1?'wave':weapon===2?'dance':'run')+'"]')
   await p.waitForTimeout(360)
   await seek(365)
   const frame=()=>p.locator('#stage canvas').evaluate(el=>el.toDataURL())
   const last=await frame()
   await seek(750)
   assert.notEqual(last===await frame(),true)
   await seek(365)
   assert.equal(last===await frame(),true)
   if(weapon===1||weapon===9)await p.screenshot({path:'/tmp/armed-ui'+weapon+'.png'})
   if(weapon===8){
     await click('#export')
     const [d]=await Promise.all([p.waitForEvent('download'),click('#animated')])
     const buf=fs.readFileSync(await d.path())
     const g=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)))
     assert.ok(g.nodes.find(n=>n.name==='NOVA_Weapon_8_R'))
     assert.ok(g.animations.length)
   }
   await click('#stop')
   await click('#editor')
 }
 console.log('Armed playback, seeking, thumbnails and export OK')
}
