import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {updateJoints}=await import('/src/joints.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.17,.17,.17,-.17,.01,5)
  scene.background=new T.Color('#292740')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xfffcfa,1.3)
  light.position.set(1,2,-2)
  scene.add(light)
  renderer.setSize(300,300)
  const shots=[]
  for(const [outfit,yaw,roll,bulk] of [[0,0,84,0],[7,0,84,0],[7,.95,84,0],[7,0,0,0],[7,0,84,100]]){
    const s={...initial,outfit,bottom:2,turn:0,pose:2,muscleVolume:bulk,fatAmount:bulk}
    await c.set(s)
    const b=c.rig.motion.b
    for(const angle of [0,45,85,110,130,145]){
      b.R_UpperArm.rotation.set(0,0,-.32)
      b.R_LowerArm.rotation.set(roll*Math.PI/180,0,angle*Math.PI/180,'ZYX')
      updateJoints(b,s)
      c.root.updateMatrixWorld(true)
      const center=b.R_LowerArm.getWorldPosition(new T.Vector3())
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
  .composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%6*300,top:Math.floor(i/6)*300}))).png().toFile('/tmp/flex.png')
}
