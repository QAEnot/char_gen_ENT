import assert from 'node:assert/strict'
export default async function(p){
 p.setDefaultTimeout(5000)
 const slider=key=>p.locator('[data-slider="'+key+'"]')
 const click=q=>p.click(q)
 await click('[data-tab="5"]')
 await click('[data-key="pose"][data-value="2"]')
 const keyList=['rollL','bendL','gripL','rollR','bendR','gripR','fan']
 for(const k of keyList){
   await slider(k).press('ArrowRight')
 }
 assert.equal(await slider('gripR').inputValue(),'16')
 await click('#undo')
 assert.equal(await slider('fan').inputValue(),'12')
 await click('#redo')
 await click('[data-tab="2"]')
 await slider('hairMotion').press('Home')
 await click('#animations')
 await click('[data-clip="wave"]')
 await p.waitForTimeout(380)
 await p.locator('#seek').evaluate(el=>{el.value=460;el.dispatchEvent(new Event('input',{bubbles:true}))})
 await p.screenshot({path:'/tmp/wave-current.png'})
 await click('#stop')
 await click('#editor')
 await click('[data-tab="5"]')
 assert.equal(await slider('fan').inputValue(),'13')
 await click('[data-tab="2"]')
 assert.equal(await slider('hairMotion').inputValue(),'0')
 await click('#reset')
 assert.equal(await slider('hairMotion').inputValue(),'72')
 console.log('Hand controls OK')
}
