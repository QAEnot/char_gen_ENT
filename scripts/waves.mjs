import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.34,.34,.405,-.405,.01,5)
  scene.background=new T.Color('#39344a')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(340,405)
  const shots=[]
  for(const [i,[yaw,turn,nod,length,motion]] of [
    [0,0,0,50],[1.57,0,0,50],[2.65,0,0,50],
    [3.14,0,0,50],[1.57,30,25,125],[3.14,-55,25,125],
    [2.55,13,0,50,'run'],[1.4,0,0,-25,'wave'],[3.14,0,0,125,'dance']
  ].entries()){
    const s={...initial,hair:9,base:i%5,pose:0,outfit:i%5,turn,tilt:0,nod,length,hairMotion:100,volume:i===4?0:i===5?160:50}
    await c.set(s)
    if(motion)sampleMotion(c,s,motion,.37)
    c.root.updateMatrixWorld(true)
    const hair=c.root.getObjectByName('HairLocks')
    const pt=new T.Vector3()
    for(let k=0;k<hair.geometry.attributes.position.count;k+=11){
      hair.getVertexPosition(k,pt)
      if(!Number.isFinite(pt.lengthSq()))throw Error('Invalid wave geometry in shot '+i)
    }
    const center=c.rig.head.getWorldPosition(new T.Vector3())
    const scale=length>100?1.32:1
    camera.zoom=1/scale
    camera.updateProjectionMatrix()
    center.y-=.134+(scale-1)*.31
    camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))
    camera.lookAt(center)
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
  }
  return shots
 })
 const parts=shots.map((s,i)=>({input:Buffer.from(s,'base64'),top:Math.floor(i/3)*405,left:i%3*340}))
 await sharp({create:{width:1020,height:1215,channels:3,background:'#39344a'}}).composite(parts).png().toFile('/tmp/waves.png')
}
