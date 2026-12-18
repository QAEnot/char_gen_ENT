import assert from 'node:assert/strict'
export default async function(p){
 const rows=await p.evaluate(async()=>{
  const {Character}=await import('/src/model.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const {initial}=await import('/src/data.js')
  const c=new Character(),logs=[]
  await c.set(initial)
  const {b}=c.rig.motion
  for(const motion of motions){
    const n=Math.ceil(motion.duration*60),frames=[]
    let palm=1
    for(let i=0;i<n;i++){
      const t=i/n
      sampleMotion(c,initial,motion.id,t)
      c.root.updateMatrixWorld(true)
      const point=k=>b[k].matrixWorld.elements.slice(12,15)
      if(motion.id==='wave'&&t>=.28&&t<=.71){
        const m=b.R_Hand.matrixWorld.elements
        palm=Math.min(palm,m[6]/Math.hypot(m[4],m[5],m[6]))
      }
      frames.push([b.C_Hips.position.y,...point('C_Head'),...point('R_Hand'),...point('L_Hand'),...point('R_Foot'),...point('L_Foot')])
    }
    const deltas=frames.map((a,i)=>a.map((v,k)=>(frames[(i+n-1)%n][k]+frames[(i+1)%n][k]-2*v)*1000))
    const peak=(j,k)=>+Math.max(...deltas.map(row=>Math.hypot(...row.slice(j,k)))).toFixed(2)
    logs.push({id:motion.id,hips:peak(0,1),head:peak(1,4),hands:Math.max(peak(4,7),peak(7,10)),feet:Math.max(peak(10,13),peak(13,16)),palm:+palm.toFixed(3)})
  }
  return logs
 })
 console.table(rows)
 if(process.argv[3]!=='baseline'){
  for(const r of rows)assert.ok(r.palm>.8&&r.hips<5,r.id)
 }
}
