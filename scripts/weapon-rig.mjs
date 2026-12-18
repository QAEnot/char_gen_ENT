export default async function(p){
 const logs=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {grip,paired,freeLeft,supportGrip}=await import('/src/weapons.js')
  const {sampleMotion,motions}=await import('/src/motion.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const c=new Character(),logs=[]
  const v=()=>new T.Vector3()
  for(let id=1;id<=10;id++){
   let height=0,error=0,wrist=0
   for(const k of [0,1,-1]){
    const s={...initial,weapon:id,outfit:k===0?0:k===1?7:3,arms:50+75*k,legs:50+75*k,shoulders:50-75*k,stance:k===0?4:k>0?0:18}
    await c.set(s)
    const {b,toes}=c.rig.motion
    const prop=c.props[0]
    if(c.props.length!==(paired(id)?2:1)||prop.parent!==b.R_Hand)throw Error('Missing prop '+id)
    const measure=()=>{
      c.root.updateMatrixWorld(true)
      if(!prop.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid pose '+id)
      if(id>=8){
        const second=v().set(0,0,supportGrip(id)).applyMatrix4(prop.matrixWorld)
        error=Math.max(error,second.distanceTo(grip(-1).applyMatrix4(b.L_Hand.matrixWorld)))
      }
      wrist=Math.max(wrist,...['R','L'].map(side=>b[side+'_Hand'].quaternion.angleTo(new T.Quaternion())*180/Math.PI))
    }
    measure()
    for(const {foot,points} of toes){
      const low=Math.min(...points.map(pt=>pt.clone().applyMatrix4(foot.matrixWorld).y))
      height=Math.max(height,Math.abs(low))
    }
    for(const {id:clip} of motions){
      for(const t of [0,.28,.59,1]){
        sampleMotion(c,s,clip,t)
        measure()
        if(clip==='wave'&&t===.59&&freeLeft(id)){
          if(b.L_Hand.getWorldPosition(v()).y<b.L_UpperArm.getWorldPosition(v()).y)throw Error('No greeting '+id)
        }
      }
    }
   }
   if(!(height<.001&&error<.001&&wrist<75))throw Error('Pose '+[id,height,error,wrist])
   logs.push([id,Math.round(height*1000),Math.round(error*1000),Math.round(wrist)])
  }
  for(const id of [1,2,5,6,9,10]){
    const s={...initial,weapon:id,shoulders:5}
    await c.set(s)
    c.root.rotation.y=Math.PI
    const blob=await exportMotion(c,s,motions[1],1)
    const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
    const mixer=new T.AnimationMixer(scene)
    mixer.clipAction(animations[0]).play()
    const prop=scene.getObjectByName('NOVA_Weapon_'+id+'_R')
    if(!prop||prop.parent.name!=='J_Bip_R_Hand')throw Error('Missing prop in export')
    const parts=[prop.name,'J_Bip_C_Head']
    if(id===1)parts.push('RapierCup','RapierBow','RapierBlade','RapierPoint')
    if(id===2)parts.push('SpearFoot','SpearHead')
    if(id===5)parts.push('NOVA_Weapon_5_L','J_Bip_R_Thumb3','J_Bip_L_Index3')
    if(id===9)parts.push('RifleStock')
    for(let i=0;i<47;i+=3){
      mixer.setTime(i/47*motions[1].duration)
      sampleMotion(c,s,'run',i/47)
      for(const name of parts){
        const tip=new T.Vector3(0,.075,.74)
        const delta=scene.getObjectByName(name).localToWorld(tip.clone()).distanceTo(c.root.getObjectByName(name).localToWorld(tip))
        if(!(delta<.0001))throw Error('GLB desync '+name+' '+delta)
      }
    }
  }
  return logs
 })
 console.log('ID / sole offset mm / support grip error mm / max wrist angle',logs)
}
