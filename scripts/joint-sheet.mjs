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
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,5)
  scene.background=new T.Color('#302e4b')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xffddda,1.9)
  light.position.set(1,2,-2)
  scene.add(light)
  renderer.setSize(300,300)
  const shots=[]
  for(const [joint,outfit,yaw,bulk=0] of [['run',0,1.33],['LowerLeg',0,1.57],['LowerLeg',1,1.57],['LowerLeg',7,1],['LowerLeg',7,1.57,100],['Foot',0,1.57],['Foot',1,1.57],['Hand',7,0]]){
    const s={...initial,outfit,bottom:2,turn:0,pose:5,stance:0,muscleVolume:bulk,fatAmount:bulk}
    await c.set(s)
    const b=c.rig.motion.b
    const radius={run:.38,LowerLeg:.21,Foot:.154,Hand:.106}[joint]
    camera.left=camera.bottom=-radius
    camera.right=camera.top=radius
    // Hide the far leg only in strict profile.
    camera.far=joint==='LowerLeg'&&yaw===1.57?1.07:5
    camera.updateProjectionMatrix()
    for(const angle of ({run:[0,.09,.19,.3,.44,.55],LowerLeg:[0,35,65,90,115,145],Hand:[-60,-30,0,35,55,70],Foot:[-50,-30,0,20,35,50]})[joint]){
      const target=joint==='run'?b.R_LowerLeg:b['R_'+joint]
      if(joint==='run')sampleMotion(c,s,'run',angle)
      else{
        b.L_UpperLeg.rotation.z=-.8
        target.rotation.set(0,0,0)
        if(joint==='Hand')target.rotateZ(angle*Math.PI/180)
        else target.rotateX(-angle*Math.PI/180)
        updateJoints(b,s)
      }
      c.root.updateMatrixWorld(true)
      const center=target.getWorldPosition(new T.Vector3())
      if(joint==='run')center.lerp(b.L_LowerLeg.getWorldPosition(new T.Vector3()),.5)
      camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))
      camera.lookAt(center)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
  }
  renderer.dispose()
  return shots
 })
 await sharp({create:{width:1800,height:300*shots.length/6,channels:3,background:'black'}})
  .composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%6*300,top:Math.floor(i/6)*300}))).png().toFile('/tmp/joints.png')
}
