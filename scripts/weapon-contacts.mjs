export default async function(p){
 const logs=await p.evaluate(async full=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const c=new Character(),logs=[]
  const v=()=>new T.Vector3()
  const cases=[[50,50,50,0,0],[-25,50,50,0,0],[125,50,50,0,0],[125,-25,125,0,0],[-25,125,-25,1,0],[0,-25,-25,2,100],[125,125,125,3,100],[125,-25,125,4,100],[50,50,50,7,0]]
  if(full)for(const outfit of [0,1,2,3,4,7])for(const arms of [-25,50,125])for(const shoulders of [-25,50,125])for(const bulk of [0,100])cases.push([shoulders,arms,50,outfit,bulk])
  for(const id of [1,2,6,9,10]){
   for(const [shoulders,arms,legs,outfit,bulk] of cases){
    const s={...initial,weapon:id,outfit,arms,legs,shoulders,muscleVolume:bulk,fatAmount:bulk}
    await c.set(s)
    const {b}=c.rig.motion,prop=c.props[0]
    c.root.updateMatrixWorld(true)
    const inv=prop.matrixWorld.clone().invert()
    const rel=o=>v().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv)
    const vec=obj=>new T.Vector3(0,1,0).transformDirection(obj.matrixWorld)
    const shoulder=rel(b.R_UpperArm)
    const mm=x=>Math.round(x*1000)
    if(id===1||id===6){
      const dir=vec(id===1?prop:b.R_Hand)
      // Keep the rapier on a shallow forward line, with the point above the guard.
      if(id===1?!(dir.z<-.77&&dir.y>.30&&dir.y<.64):dir.z<.96)throw Error('Direction '+[id,shoulders,arms,outfit,dir.y,dir.z])
      continue
    }
    if(id===2){
      const box=new T.Box3().setFromObject(prop,true)
      if(Math.abs(box.min.y)>.0001||box.max.y<1.96)throw Error('Spear '+[id,shoulders,arms,outfit,box.min.y,box.max.y])
      continue
    }
    const mesh=c.rig.body.children[0]
    const pt=v()
    let max=-Infinity,n=0
    const toLocal=inv.clone().multiply(mesh.matrixWorld)
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      const pos=mesh.geometry.attributes.position
      if(pos.getY(i)<1.17||pos.getX(i)<0||pos.getX(i)>.28)continue
      mesh.getVertexPosition(i,pt).applyMatrix4(toLocal)
      const {x,y,z}=pt
      if(pt.distanceTo(shoulder)>.137)continue
      if(id===9){
        if(Math.abs(x)>.033||y<.011||y>.089)continue
        max=Math.max(max,z)
      }else{
        if(z<-.247||z>-.032||Math.abs(x)>.061)continue
        max=Math.max(max,y+Math.sqrt(.061**2-x*x)-.136)
      }
      n++
    }
    let margin=100
    const face=c.face.face.children[0]
    const toProp=inv.clone().multiply(face.matrixWorld)
    if(id===10){
      const tilt=b.C_Neck.rotation.z
      if(shoulders>=92?Math.abs(tilt)>1e-6:tilt<=0)throw Error('Launcher neck '+shoulders)
    }
    if(id===10)for(let i=0;i<face.geometry.attributes.position.count;i++){
      face.getVertexPosition(i,pt).applyMatrix4(toProp)
      const {x,y,z}=pt
      if(z<-.35||z>.4)continue
      margin=Math.min(margin,Math.hypot(x,y-.136)-(z<-.26?.104:z>-.02?.09:.061))
    }

    const rear=prop.getObjectByName('RifleStock')
    const gap=id===9?max-(-.2055*rear.scale.z+rear.position.z):max
    if(!n||Math.abs(gap)>.001||margin<-.001)logs.push([id,shoulders,arms,outfit,bulk,n,mm(gap),mm(margin)])
   }
  }
  return logs
 },process.argv[3]==='full')
 if(logs.length)throw Error('Contact failures '+JSON.stringify(logs.slice(0,12)))
 console.log('Rapier, spear, shuriken, stock and shoulder contacts OK')
}
