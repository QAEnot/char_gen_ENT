import assert from 'node:assert/strict'
export default async function(p,fs){
 p.setDefaultTimeout(5000)
 const tab=i=>p.click('[data-tab="'+i+'"]')
 const expected={}
 const slider=k=>'[data-slider="'+k+'"]'
 for(const [i,keys] of [
  [0,{height:205,head:-25,shoulders:125,bustSize:-25,bustVolume:125,waist:-25,hips:125,gluteSize:125,gluteVolume:-25,legs:125,arms:-25}],
  [1,{eyes:115,eyeSpace:-15,jaw:115}],
  [2,{length:125,volume:160,hairMotion:150}],
  [4,{offset:-25,size:125}],
  [5,{turn:55,tilt:-25,nod:25,armsAngle:-30,stance:18,rollL:-110,rollR:110,bendL:-60,bendR:70,fan:135}]
 ]){
  await tab(i)
  if(i===4)await p.click('[data-key="item"][data-value="2"]')
  for(const [key,value] of Object.entries(keys)){
   const input=p.locator(slider(key))
   await input.press(value<0?'Home':'End')
   assert.equal(+(await input.inputValue()),value,key)
   expected[key]=value
  }
 }
 await p.click('#export')
 const [file]=await Promise.all([p.waitForEvent('download'),p.click('#json')])
 const project=JSON.parse(fs.readFileSync(await file.path()))
 for(const key in expected)assert.equal(project[key],expected[key])
 await p.click('#reset')
 await p.click('#open')
 await p.setInputFiles('#file',await file.path())
 await p.waitForSelector('dialog',{state:'hidden'})
 await tab(0)
 assert.equal(await p.inputValue(slider('head')),'-25')
 await p.dblclick('#out-head')
 assert.equal(await p.inputValue(slider('head')),'50')
 for(const [width,height] of [[1440,900],[390,844]]){
   await p.setViewportSize({width,height})
   const sizes=await p.locator('[data-slider]').evaluateAll(els=>els.map(e=>e.clientWidth))
   assert.ok(Math.min(...sizes)>300&&Math.max(...sizes)===Math.min(...sizes))
   console.log(width,Math.min(...sizes))
 }
 console.log('Extended values and JSON OK')
}
