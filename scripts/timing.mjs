export default async function(p){
 await p.click('#animations')
 await p.click('[data-clip="run"]')
 await p.waitForTimeout(500)
 const times=await p.evaluate(async()=>{
   const ts=[]
   await new Promise(resolve=>{
     const tick=t=>{ts.push(t);if(ts.length<32)requestAnimationFrame(tick);else resolve()}
     requestAnimationFrame(tick)
   })
   const canvas=document.querySelector('canvas')
   return [canvas.width,canvas.height,ts.slice(1).map((v,i)=>Math.round(v-ts[i]))]
 })
 console.log(times)
}
