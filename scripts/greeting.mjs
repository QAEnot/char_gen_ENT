import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.22,.22,.29,-.15,.01,5)
  scene.background=new T.Color('#262652')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xffddda,2.1)
  light.position.set(-2,3,4)
  scene.add(light)
  renderer.setSize(480,480)
  const shots=[]
  for(const outfit of [0,7,3]){
    for(const [yaw,t] of [[-.32,0],[.4,0],[.1,.44]]){
      const s={...initial,outfit,bottom:2,pose:2}
      await c.set(s)
      if(t)sampleMotion(c,s,'wave',t)
      c.root.rotation.y=Math.PI+yaw
      c.root.updateMatrixWorld(true)
      const center=c.rig.motion.b.R_LowerArm.getWorldPosition(new T.Vector3())
      camera.position.copy(center).add(new T.Vector3(0,0,1))
      camera.lookAt(center)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
  }
  renderer.dispose()
  return shots
 })
 await sharp({create:{width:1440,height:1440,channels:3,background:'black'}})
  .composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%3*480,top:Math.floor(i/3)*480}))).png().toFile('/tmp/greet.png')
}
