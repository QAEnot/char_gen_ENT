import assert from 'node:assert/strict'
export default async function(p){
  const max=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {makeScore,applyKeys}=await import('/src/keyframes.js')
    const {sampleMotion}=await import('/src/motion.js')
    const {initial}=await import('/src/data.js')
    const c=new Character(),s={...initial}
    await c.set(s)
    const b=c.rig.motion.b,score=makeScore()
    const max={Hand:0,LowerArm:0,Foot:0,LowerLeg:0}
    const set=(name,v)=>score.lines[name]=[{f:0,v,e:0}]
    for(const id of ['run','walk','wave','dance']){
      for(let j=0;j<20;j++){
        for(const sign of [-1,1]){
          sampleMotion(c,s,id,j/20)
          for(const prefix of ['L_','R_']){
            set(prefix+'LowerArm',[90,145,145])
            set(prefix+'LowerLeg',[sign*135])
            set(prefix+'Hand',[sign*80,45,80])
            set(prefix+'Foot',[sign*55,55,40])
          }
          applyKeys(b,score,0)
          for(const prefix of ['L_','R_'])for(const key in max){
            const q=b[prefix+key].quaternion
            const angle=key==='LowerLeg'?2*Math.atan2(-q.x*Math.sign(q.w),Math.abs(q.w)):
              2*Math.asin(Math.min(1,Math.hypot(key==='Foot'?q.x:q.y,q.z)))
            if(!Number.isFinite(angle)||angle<-.00001||Math.abs(q.length()-1)>.00001)throw Error(key)
            max[key]=Math.max(max[key],angle*180/Math.PI)
          }
        }
      }
    }
    return max
  })
  console.log(max)
  assert.ok(max.Hand<=72.001&&max.Foot<=62.001&&max.LowerArm<=145.001&&max.LowerLeg<=145.001)
}
