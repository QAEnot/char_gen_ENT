export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {library,sampleMotion}=await import('/src/motion.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.14,1.14,1.87,-.05,.1,10)
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(380,320)
  const c=new Character()
  scene.add(c.root)
  const out={}
  await c.set(initial)
  for(const [i,{id}] of library.filter(m=>!m.weapon).entries()){
    c.root.rotation.y=Math.PI+[-.95,-.91,-.21,.13,-.32,-.87,-.71,-.32][i]
    camera.top=id==='levitate'?2.08:1.87
    camera.right=(camera.top-camera.bottom)*190/320
    camera.left=-camera.right
    camera.updateProjectionMatrix()
    sampleMotion(c,initial,id,[.015,.036,.59,.56,.24,.63,.54,.5][i])
    renderer.render(scene,camera)
    out[id]=renderer.domElement.toDataURL('image/webp',.94).split(',')[1]
  }
  return out
 })
 for(const [key,val] of Object.entries(data))fs.writeFileSync('public/thumbs/'+key+'.webp',Buffer.from(val,'base64'))
}
