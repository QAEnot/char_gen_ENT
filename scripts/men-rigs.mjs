import assert from 'node:assert/strict'
export default async function(p){
  const report=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {malePreset,initial,suits,styles}=await import('/src/data.js')
    const {sampleMotion,motions}=await import('/src/motion.js')
    const {grip,supportGrip}=await import('/src/weapons.js')
    const c=new Character()
    let poses=0,maxError=0
    const check=()=>{
      c.root.updateMatrixWorld(true)
      c.root.traverse(o=>{
        if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Nonfinite transform '+o.name)
      })
      const attr=c.rig.body.children[0].geometry.attributes
      if(!attr.position.array.every(Number.isFinite))throw Error('Nonfinite geometry')
      poses++
    }
    for(const base of [5,6,7,8,9]){
      const s=malePreset(base)
      await c.set(s)
      const mesh=c.rig.body.children[0]
      const {skinWeight,skinIndex}=mesh.geometry.attributes
      const {bones}=mesh.skeleton
      const used=new Set()
      for(let i=0;i<skinWeight.count;i++){
        let sum=0
        for(let j=4*i;j<4*i+4;j++){
          const w=skinWeight.array[j]
          if(w)used.add(bones[skinIndex.array[j]].name)
          sum+=w
        }
        if(Math.abs(sum-1)>.001)throw Error('Invalid skin weights '+sum)
      }
      if(s.outfit>=22)for(const side of ['L','R'])if(!used.has('J_Sec_'+side+'_Bust2'))throw Error('Unbound pectoral '+base)
      for(const id of motions.map(m=>m.id)){
        for(const t of [0,.28,.59,1]){
          sampleMotion(c,s,id,t)
          check()
        }
      }
      if(base>6)continue
      for(let weapon=1;weapon<=10;weapon++){
        const armed={...s,weapon}
        await c.set(armed)
        check()
        for(const t of [0,.25,.58]){
          sampleMotion(c,armed,'run',t)
          check()
          const {b}=c.rig.motion
          const prop=c.props[0]
          if(prop.parent!==b.R_Hand)throw Error('Detached weapon '+weapon)
          if(weapon>=8){
            const second=grip(-1).set(0,0,supportGrip(weapon)).applyMatrix4(prop.matrixWorld)
            maxError=Math.max(maxError,second.distanceTo(grip(-1).applyMatrix4(b.L_Hand.matrixWorld)))
          }
        }
      }
      for(let outfit=0;outfit<suits.length;outfit++){
        await c.set({...s,outfit,bottom:outfit>=5&&outfit<22?outfit-5:0,hair:outfit%styles.length})
        check()
      }
      await c.set({...initial,hair:s.hair,outfit:s.outfit})
      check()
    }
    return {poses,maxError}
  })
  console.log(report)
  assert.ok(report.maxError<.01)
}
