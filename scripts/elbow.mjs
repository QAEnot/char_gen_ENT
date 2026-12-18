import sharp from 'sharp'

export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {updateJoints}=await import('/src/joints.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.132,.132,.132,-.132,.01,5)
  scene.background=new T.Color('#39344a')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xfffcfa,1.3)
  light.position.set(1,2,-2)
  scene.add(light)
  renderer.setSize(350,350)
  const shots=[]
  for(const outfit of [0,1,2,3,4,7]){
    const s={...initial,outfit,bottom:2,turn:0,pose:2}
    await c.set(s)
    const mesh=c.rig.body.children[0]
    const {position,normal,skinIndex,skinWeight}=mesh.geometry.attributes
    const test=[]
    for(let i=0;i<position.count;i++){
      const bone=mesh.skeleton.bones[skinIndex.getZ(i)]
      if(!bone.name.includes('_Elbow'))continue
      const w=new T.Vector4().fromBufferAttribute(skinWeight,i).toArray()
      if(w.some(v=>v<0)||Math.abs(w.reduce((a,b)=>a+b)-1)>1e-5)throw Error('Invalid elbow weights')
      if(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)>.001)throw Error('Elbow normal')
      test.push(i)
    }
    const read=()=>{
      c.root.updateMatrixWorld(true)
      return test.map(i=>mesh.getVertexPosition(i,new T.Vector3()))
    }
    const rest=read()
    const {b}=c.rig.motion
    // Sweep the full range in two planes, including simultaneous pronation.
    for(const plane of ['y','z']){
      let previous
      for(let deg=0;deg<=145;deg++){
        const angle=deg*Math.PI/180
        for(const [side,k] of [['L',-1],['R',1]]){
          const forearm=b[side+'_LowerArm']
          forearm.rotation.set(0,0,0)
          forearm.rotation[plane]=k*angle
          forearm.rotateX(k*(angle-1.1))
        }
        updateJoints(b,s)
        const points=read()
        if(previous&&points.some((v,i)=>!(v.distanceTo(previous[i])<.006)))throw Error('Jump at '+deg+' '+plane)
        previous=points
      }
    }
    for(const k of [-1,1]){
      c.apply({...s,arms:50+75*k,rollL:110*k,rollR:110*k,muscleVolume:100,fatAmount:100})
      if(read().some(pt=>!Number.isFinite(pt.lengthSq())))throw Error('Invalid extreme')
    }
    c.apply(s)
    let last
    for(let i=0;i<=96;i++){
      sampleMotion(c,s,'wave',i/96)
      const current=read()
      if(last&&current.some((v,j)=>!(v.distanceTo(last[j])<.045)))throw Error('Elbow jump '+outfit+' '+i)
      last=current
    }
    c.apply(s)
    if(read().some((v,j)=>v.distanceTo(rest[j])>1e-6))throw Error('Pose reset')
    console.log('Outfit',outfit,'arm vertices',test.length,'total',position.count)
  }
  for(const [outfit,t] of [[7,0],[7,.44],[0,.44],[10,.44]]){
    const s={...initial,outfit,bottom:Math.max(0,outfit-5),turn:0,pose:2}
    await c.set(s)
    if(t)sampleMotion(c,s,'wave',t)
    c.root.updateMatrixWorld(true)
    const center=c.rig.motion.b.R_LowerArm.getWorldPosition(new T.Vector3())
    for(const yaw of [0,.9,1.65,Math.PI]){
      camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))
      camera.lookAt(center)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
  }
  renderer.dispose()
  return shots
 })
 await sharp({create:{width:1400,height:350*shots.length/4,channels:3,background:'black'}})
  .composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%4*350,top:Math.floor(i/4)*350}))).png().toFile('/tmp/elbows.png')
}
