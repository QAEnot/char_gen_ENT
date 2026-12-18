import assert from 'node:assert/strict'
export default async function(p){
 const rows=await p.evaluate(async()=>{
  const {Character}=await import('/src/model.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const {initial}=await import('/src/data.js')
  const c=new Character(),logs=[]
  for(let i=0;i<5;i++){
    const s={...initial,outfit:i,legs:[50,0,100,60,30][i],arms:[50,100,75,0,85][i]}
    await c.set(s)
    const {b}=c.rig.motion
    for(const motion of motions){
      const samples=[],n=Math.ceil(motion.duration*60)
      for(let j=0;j<=n;j++){
        sampleMotion(c,s,motion.id,j/n)
        c.root.updateMatrixWorld(true)
        const read=name=>b[name].matrixWorld.elements
        samples.push([b.C_Hips.position.y,read('C_Head')[13],read('R_Hand')[13],read('L_Foot')[13],read('R_Foot')[13]])
      }
      const y=samples.map(f=>Math.round(f[0]*100))
      const delta=Math.max(...samples.slice(1).map((f,j)=>Math.abs(f[0]-samples[j][0])))
      logs.push({i,id:motion.id,delta,height:Math.max(...samples.flat()),seam:Math.max(...samples[0].map((x,k)=>Math.abs(x-samples[n][k]))),path:i===0?y:null})
    }
  }
  return logs
 })
 for(const r of rows){
   console.log(r.i,r.id,r.delta.toFixed(3),r.height.toFixed(3),r.path?.slice(0,70).join(',')||'')
   assert.ok(Number.isFinite(r.height)&&r.seam<.0001)
 }
}
