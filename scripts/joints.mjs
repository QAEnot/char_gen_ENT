export default async function(p){
 const result=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {updateJoints}=await import('/src/joints.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const c=new Character(),logs=[]
  const sides=['L','R']
  const point=(mesh,i)=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld)
  for(const outfit of [1,2,3,4,7,0]){
    const s={...initial,outfit,bottom:2,turn:0,pose:5,stance:0}
    await c.set(s)
    const {b}=c.rig.motion
    const mesh=c.rig.body.children[0]
    const {skinIndex,skinWeight}=mesh.geometry.attributes
    const vertices=[],counts={},parents=[]
    for(let i=0;i<skinIndex.count;i++){
      let total=0,key
      for(let j=i*4;j<i*4+4;j++){
        const w=skinWeight.array[j]
        const name=mesh.skeleton.bones[skinIndex.array[j]].name
        if(w>0)key=name.match(/^NOVA_([LR]_(?:Knee|Wrist|Ankle))/)?.[1]||key
        if(w<0)throw Error('Negative skin weight '+i)
        total+=w
      }
      if(!key)continue
      if(!(Math.abs(1-total)<1e-5))throw Error('Skin weights '+i)
      counts[key]=(counts[key]||0)+1
      vertices.push(i)
      const [side,joint]=key.split('_')
      parents.push(b[side+'_'+({Knee:'UpperLeg',Ankle:'LowerLeg',Wrist:'LowerArm'}[joint])])
    }
    if(Object.keys(counts).length!==6||Object.values(counts).some(n=>n<12))throw Error(outfit+' '+JSON.stringify(counts))
    const read=()=>{
      c.root.updateMatrixWorld(true)
      return vertices.map(i=>point(mesh,i))
    }
    const rest=read()
    let maxStep=0
    for(const k of [-1,0,1]){
      const state={...s,legs:50+75*k,arms:50-75*k,muscleVolume:k===1?100:0,fatAmount:k===1?100:0}
      c.apply(state)
      let last
      for(let deg=0;deg<=145;deg++){
        const rad=Math.PI/180
        for(const side of sides){
          b[side+'_LowerLeg'].rotation.set(-deg*rad,0,0)
          b[side+'_Foot'].rotation.set((deg/145*100-50)*rad,0,0)
          b[side+'_Hand'].rotation.set((deg-70)*rad,0,(deg/145*130-60)*rad*(side==='L'?-1:1))
        }
        updateJoints(b,state)
        const now=read()
        // Measure the bend locally, excluding the arc of the entire lower leg.
        const inverse=new Map()
        for(let i=0;i<now.length;i++){
          const parent=parents[i]
          if(!inverse.has(parent))inverse.set(parent,parent.matrixWorld.clone().invert())
          now[i].applyMatrix4(inverse.get(parent))
        }
        if(last)for(let i=0;i<now.length;i++)maxStep=Math.max(maxStep,last[i].distanceTo(now[i]))
        if(!(maxStep<.008))throw Error('Joint discontinuity '+[outfit,deg,k,maxStep])
        last=now
      }
    }
    c.apply(s)
    if(read().some((v,i)=>!(v.distanceTo(rest[i])<1e-6)))throw Error('Pose reset')
    logs.push({outfit,vertices:vertices.length,maxStep})
    if(outfit!==0)continue
    const run=motions.find(m=>m.id==='run')
    const state={...s,legs:110,muscleVolume:75,fatAmount:55}
    c.apply(state)
    c.root.rotation.y=Math.PI
    const blob=await exportMotion(c,state,run,1)
    const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
    const mixer=new T.AnimationMixer(scene)
    mixer.clipAction(animations[0]).play()
    const target=scene.getObjectByName('Body').children[0]
    let maxError=0
    const n=Math.ceil(run.duration*60)
    for(let j=0;j<=n;j++){
      sampleMotion(c,state,'run',j/n)
      mixer.setTime(run.duration*j/n)
      scene.updateMatrixWorld(true)
      const now=read()
      for(let i=0;i<vertices.length;i++)maxError=Math.max(maxError,now[i].distanceTo(point(target,vertices[i])))
    }
    if(!(maxError<.0001))throw Error('Run export error '+maxError)
    logs.push({maxError})
  }
  return logs
 })
 console.log(result)
}
