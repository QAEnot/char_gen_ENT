export default async function(p){
 await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {seriesClip}=await import('/src/fencing.js')
  const {rangedMoves}=await import('/src/ranged.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const c=new Character()
  for(let weapon=6;weapon<=10;weapon++){
    const moves=rangedMoves.filter(m=>m.weapon===weapon)
    const combo=seriesClip([moves[0],moves[6],moves[2]].map(a=>a.id))
    const s={...initial,weapon}
    await c.set(s)
    c.root.rotation.y=Math.PI
    sampleMotion(c,s,combo.id,.39)
    const blob=await exportMotion(c,s,combo,1)
    const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
    const mixer=new T.AnimationMixer(scene)
    mixer.clipAction(animations[0]).play()
    const prop=c.props[0]
    const pt=(o)=>o.localToWorld(new T.Vector3(0,.1,.3))
    let max=0,effect=false,at
    for(let i=0;i<combo.frames;i++){
      sampleMotion(c,s,combo.id,i/combo.frames)
      c.root.updateMatrixWorld(true)
      mixer.setTime(i/60)
      scene.updateMatrixWorld(true)
      const fx=weapon===6?prop:prop.getObjectByName('NOVA_Flash')
      if(weapon===6?fx.position.length()>.28:fx.scale.x>.3)effect=true
      for(const obj of [prop,fx,c.rig.motion.b.C_Hips,c.rig.motion.b.C_Head,c.rig.motion.b.L_Hand]){
        const err=pt(scene.getObjectByName(obj.name)).distanceTo(pt(obj))
        if(err>max){max=err;at=obj.name+' '+i}
      }
    }
    console.log(weapon,'export',max,at,effect)
    if(!effect||max>.001)throw Error('GLB mismatch')
  }
 })
}
