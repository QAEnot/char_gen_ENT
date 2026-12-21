import sharp from 'sharp'
export default async function(p){
 await p.setViewportSize({width:1060,height:840})
 const arr=[]
 for(const [row,s] of ['min','max'].entries()){
 for(let i=0;i<5;i++){
 await p.click('[data-key="base"][data-value="'+i+'"]')
 await p.click('[data-key="skin"][data-value="#89533d"]')
 await p.evaluate(s=>{for(const r of document.querySelectorAll('input[type=range]')){r.value=r[s];r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}))}},s)
 await p.waitForTimeout(150)
 arr.push({input:await sharp(await p.locator('#stage > canvas').screenshot()).extract({left:145,top:0,width:350,height:680}).resize(237).toBuffer(),top:row*462,left:i*237})
 }
 }
 await sharp({create:{width:1185,height:924,channels:3,background:'#44405b'}}).composite(arr).png().toFile('/tmp/extreme.png')
}
