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
    [0,0,0,50],[1.57,0,0,50],[3.14,0,0,50],
    [2.83,55,0,50],[1.57,30,25,125],[3.14,-55,25,125],
    [2.55,13,0,50,'run'],[1.4,0,0,-25,'wave'],[3.14,0,0,125,'dance']
  ].entries()){
    const s={...initial,hair:8,base:i%5,pose:0,outfit:i%5,turn,tilt:0,nod,length,hairMotion:100}
    await c.set(s)
    if(motion)sampleMotion(c,s,motion,.37)
    c.root.updateMatrixWorld(true)
    const bands=c.root.getObjectByName('HairBands')
    const chest=c.rig.motion.b.C_UpperChest
    const v=new T.Vector3()
    for(let k=0;k<bands.geometry.attributes.position.count;k++){
      bands.getVertexPosition(k,v).applyMatrix4(bands.matrixWorld)
      if(chest.worldToLocal(v).z<=0)throw Error('Braid ends in front of torso in shot '+i)
    }
    const center=c.rig.head.getWorldPosition(new T.Vector3())
    center.y-=.11
    camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))
    camera.lookAt(center)
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
  }
  return shots
 })
 const parts=shots.map((s,i)=>({input:Buffer.from(s,'base64'),top:Math.floor(i/3)*405,left:i%3*340}))
 await sharp({create:{width:1020,height:1215,channels:3,background:'#39344a'}}).composite(parts).png().toFile('/tmp/braids.png')
}
