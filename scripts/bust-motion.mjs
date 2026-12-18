import assert from 'node:assert/strict'
export default async function(p){
 const rows=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),rows=[]
  const point=new T.Vector3(),inv=new T.Matrix4()
  for(const outfit of [0,1,2,3,4,7,12]){
    const s={...initial,outfit,bottom:Math.max(0,outfit-5)}
    await c.set(s)
    const {b}=c.rig.motion
    const origins=['L_Bust1','L_Bust2','R_Bust1','R_Bust2'].map(key=>b[key])
    const check=c.rig.body.children.slice(0,2).map(mesh=>{
      const {skinIndex,skinWeight}=mesh.geometry.attributes
      const targets=new Set([b.R_Bust1,b.R_Bust2].map(j=>mesh.skeleton.bones.indexOf(j)))
      const ids=[...new Set(mesh.geometry.index.array)].filter(i=>{
        let total=0
        for(let j=i*4;j<i*4+4;j++)if(targets.has(skinIndex.array[j]))total+=skinWeight.array[j]
        return total>.62
      })
      return {mesh,ids}
    }).filter(row=>row.ids.length)
    const read=()=>{
      c.root.updateMatrixWorld(true)
      inv.copy(b.C_UpperChest.matrixWorld).invert()
      return check.map(({mesh,ids})=>{
        const mean=new T.Vector3()
        for(const i of ids)mean.add(mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv))
        return mean.multiplyScalar(1000/ids.length)
      })
    }
    const measure=(id,patch={})=>{
      const state={...s,...patch}
      c.apply(state)
      const rest=read()
      const frames=Array.from({length:61},(_,i)=>{
        sampleMotion(c,state,id,i/60)
        return read()
      })
      sampleMotion(c,state,id,.4)
      if(read().some((pt,j)=>pt.distanceTo(frames[24][j])>.0001))throw Error('Seek')
      c.apply(s)
      if(origins.some(j=>j.position.distanceTo(j.userData.rest)>1e-8))throw Error('Reset')
      return rest.map((pt,j)=>{
        const ys=frames.map(f=>f[j].y)
        if(frames[0][j].distanceTo(frames[60][j])>.0001||!ys.every(Number.isFinite))throw Error('Loop')
        return +(Math.max(...ys)-Math.min(...ys)).toFixed(3)
      })
    }
    const result={outfit}
    for(const id of ['walk','run','dance','wave'])result[id]=measure(id)
    for(const [key,patch] of Object.entries({off:{bustMotion:0},max:{bustMotion:150},small:{bustSize:-25,bustVolume:-25},large:{bustSize:125,bustVolume:125},damped:{damping:100}}))result[key]=measure('run',patch)
    rows.push(result)
  }
  return rows
 })
 console.log(JSON.stringify(rows))
 if(process.argv[3]==='baseline')return
 for(const row of rows){
   assert.ok(row.off[0]<.1&&row.max[0]>row.run[0]&&row.run[0]>row.walk[0])
   assert.ok(row.large[0]>row.small[0]&&row.damped[0]<row.run[0])
   if(row.run.length>1)assert.ok(Math.abs(row.run[0]-row.run[1])<4)
 }
}
