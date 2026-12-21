import assert from 'node:assert/strict'
export default async function(p){
  const stats=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {sampleMotion,library}=await import('/src/motion.js')
    const {makeScore,readScore}=await import('/src/keyframes.js')
    const {initial}=await import('/src/data.js')
    const {balanceFrame,hull,supportMargin}=await import('/src/balance.js')
    const {footMatrix,footHeights}=await import('/src/support.js')
    const points=[[-1,-1],[1,-1],[.5,.5],[1,1],[-1,1],[1,1]].map(([x,z])=>({x,z}))
    const shape=hull(points)
    if(shape.length!==4||supportMargin(shape,{x:0,z:0})!==1||supportMargin(shape,{x:1.2,z:0})>-.199||supportMargin([],{x:0,z:0})!==null)throw Error('Support hull')
    const c=new Character(),rows=[]
    const key=(f,v)=>({f,v,e:0})
    for(const legs of [-25,56,125]){
      const score=makeScore()
      score.lines.C_Support=[key(0,[100,100,0,0]),key(90,[100,100,26,0])]
      score.lines.C_Hips=[key(0,[0,0,0,0,0,0]),key(90,[0,0,0,16,0,2])]
      const s={...initial,legs,score:readScore(score,library),fatAmount:80,arms:legs,hair:9}
      await c.set(s)
      const motion=c.rig.motion
      let min=0,drift=0,high=0,origin,base,drop,lean,returning
      for(let i=0;i<=60;i++){
        sampleMotion(c,s,'custom',i/60)
        c.root.updateMatrixWorld(true)
        const now=motion.toes.map(({foot})=>footMatrix(foot).elements)
        if(!i){origin=now;base=motion.b.C_Hips.position.y}
        for(const [j,m] of now.entries())drift=Math.max(drift,Math.hypot(m[12]-origin[j][12],m[14]-origin[j][14]))
        min=Math.min(min,...footHeights(motion))
        high=Math.max(high,...footHeights(motion))
        if(i===30){
          drop=(base-motion.b.C_Hips.position.y)*c.root.scale.y
          lean=balanceFrame(motion,s).margin
        }
      }
      const corrected={...s,score:{...score,lines:{...score.lines,C_Support:[key(0,[100,100,26,100])]}}}
      sampleMotion(c,corrected,'custom',.5)
      c.root.updateMatrixWorld(true)
      returning=balanceFrame(motion,s).margin
      c.root.rotation.y+=1.38
      sampleMotion(c,corrected,'custom',.5)
      c.root.updateMatrixWorld(true)
      if(Math.abs(returning-balanceFrame(motion,s).margin)>1e-6)throw Error('Camera dependent')
      const flight={...s,score:{...corrected.score,base:'levitate',lines:{C_Support:[key(0,[100,100,32,100])]}}}
      sampleMotion(c,flight,'custom',.5)
      if(Math.min(...footHeights(motion))<.19)throw Error('Pinned mid-air')
      rows.push({legs,min,high,drift,drop,lean,returning})
    }
    return rows
  })
  console.table(stats)
  for(const r of stats)assert.ok(r.min>-.001&&r.high<.001&&r.drift<.001&&Math.abs(r.drop-.26)<.006&&r.returning>r.lean+.025,JSON.stringify(r))
}
