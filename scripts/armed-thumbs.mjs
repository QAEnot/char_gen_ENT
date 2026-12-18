export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const {arsenal,weaponYaw}=await import('/src/weapons.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const key=new T.DirectionalLight(0xffddda,1.9)
  key.position.set(-2,3,4)
  const c=new Character(),out={}
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  renderer.setSize(380,320)
  for(let weapon=1;weapon<arsenal.length;weapon++){
    const s={...initial,weapon}
    await c.set(s)
    for(const [i,{id}] of motions.entries()){
      const yaw=i<2?(weapon===8||weapon===9?.96:-.84):weaponYaw[weapon]
      c.root.rotation.y=Math.PI+yaw
      sampleMotion(c,s,id,[.015,.036,.59,.56][i])
      c.root.updateMatrixWorld(true)
      const box=new T.Box3(new T.Vector3(-.43,0,0),new T.Vector3(.43,1.77,0))
      for(const prop of c.props)box.expandByObject(prop,true)
      const span=Math.max(1.91,box.max.y+.14,box.max.x-box.min.x+.16)
      const shift=T.MathUtils.clamp(0,box.max.x-span*.48,box.min.x+span*.48)
      camera.position.set(shift,0,4)
      camera.top=span-.05
      camera.bottom=-.05
      camera.right=span*190/320
      camera.left=-camera.right
      camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      out[id+'-'+weapon]=renderer.domElement.toDataURL('image/webp',.94).split(',')[1]
    }
  }
  renderer.dispose()
  return out
 })
 for(const [key,val] of Object.entries(data))fs.writeFileSync('public/thumbs/'+key+'.webp',Buffer.from(val,'base64'))
 console.log(Object.keys(data).length,'armed thumbnails')
}
