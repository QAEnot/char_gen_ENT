import sharp from 'sharp'
export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {rangedMoves}=await import('/src/ranged.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const shots=[],thumbs={},roll=[]
  renderer.setSize(380,320)
  function render(yaw,card=false,flip=false){
    c.root.rotation.y=Math.PI+yaw
    c.root.updateMatrixWorld(true)
    const box=new T.Box3(new T.Vector3(-.44,card?.4:0,0),new T.Vector3(.44,card?1.69:1.75,0)).expandByObject(c.props[0],true)
    if(flip)box.max.y=1.27
    const width=Math.max(box.max.x-box.min.x+.2,380/320*(box.max.y-box.min.y+.12))
    camera.position.set((box.max.x+box.min.x)/2,(box.max.y+box.min.y)/2,4)
    camera.left=-width/2;camera.right=width/2;camera.top=width/2*320/380;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL('image/webp',.97).split(',')[1]
  }
  for(let weapon=6;weapon<=10;weapon++){
    const s={...initial,weapon}
    await c.set(s)
    for(const a of rangedMoves.filter(m=>m.weapon===weapon)){
      const flip=a.rollGuard
      const attack=a.family==='attack'
      const yaw=[1.05,-.97,.91,-1.03,-1.08][weapon-6]
      sampleMotion(c,s,a.id,(a.hit+(attack?(weapon===6?3:2):0))/a.frames)
      shots.push(render(yaw))
      if(weapon===6&&attack&&a.variant!==2)sampleMotion(c,s,a.id,(a.hit-12)/a.frames)
      if(flip)sampleMotion(c,s,a.id,51/a.frames)
      const angle=Math.sign(yaw)*(attack?[1.02,.68,.93,1.19][a.variant]:[.76,.23,1.11,1.21][a.variant])
      thumbs[a.id+'-'+weapon]=render(angle,attack,flip)
      if(flip)for(let f=8;f<=112;f+=8){
        sampleMotion(c,s,a.id,f/a.frames)
        roll.push(render(1.13))
      }
    }
  }
  return {shots,thumbs,roll}
 })
 for(const [id,str] of Object.entries(data.thumbs))fs.writeFileSync('public/thumbs/'+id+'.webp',Buffer.from(str,'base64'))
 async function sheet(frames,cols,name){
   const layers=await Promise.all(frames.map(async(v,i)=>({input:await sharp(Buffer.from(v,'base64')).resize(190,160).png().toBuffer(),top:Math.floor(i/cols)*160,left:i%cols*190})))
   await sharp({create:{width:190*cols,height:160*frames.length/cols,channels:3,background:'#37334d'}}).composite(layers).png().toFile('/tmp/'+name+'.png')
 }
 await sheet(data.shots,8,'ranged')
 await sheet(data.roll,7,'roll')
}
