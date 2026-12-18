export default async function(page){
 const snap=async id=>{await page.waitForTimeout(280);await page.screenshot({path:'/tmp/'+id+'.png'})}
 for(const [w,h] of [[1440,900],[1280,800],[1366,768],[1280,720],[1024,768],[1536,960],[1600,1000],[1920,1080]]){
 await page.setViewportSize({width:w,height:h})
 console.log(w,h,await page.evaluate(()=>{let p=document.querySelector('#panel');return p.scrollHeight-p.clientHeight}))
 }
 await page.setViewportSize({width:1280,height:800})
 await snap('laptop')
 await page.click('[data-tab="1"]')
 await snap('face')
 await page.click('[data-tab="4"]')
 await page.click('[data-key="item"][data-value="1"]')
 await snap('glasses')
 await page.click('[data-tab="0"]')
 await page.click('[data-key="base"][data-value="1"]')
 await page.click('[data-key="skin"][data-value="#af7456"]')
 await page.evaluate(()=>{for(const r of document.querySelectorAll('input[type=range]')){r.value=r.max;r.dispatchEvent(new Event('input',{bubbles:true}))}})
 await snap('limits')
 await page.setViewportSize({width:390,height:844})
 await snap('mobile')
}
