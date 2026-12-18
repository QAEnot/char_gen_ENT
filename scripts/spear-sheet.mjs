import sharp from 'sharp'
export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {spearMoves}=await import('/src/spear.js')
  const c=new Character(),s={...initial,weapon:2}
  await c.set(s)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const shots=[],thumbs={}
  function render(yaw,thumb=false){
    c.root.rotation.y=Math.PI+yaw
    c.root.updateMatrixWorld(true)
    const box=new T.Box3(new T.Vector3(-.48,0,0),new T.Vector3(.48,1.77,0)).expandByObject(c.props[0],true)
    const aspect=thumb?380/320:1.55
    const width=Math.max(box.max.x-box.min.x+.12,aspect*(box.max.y-box.min.y+.12))
    camera.position.set((box.max.x+box.min.x)/2,(box.max.y+box.min.y)/2,4)
    camera.left=-width/2;camera.right=width/2;camera.top=width/2/aspect;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    renderer.setSize(thumb?380:620,thumb?320:400)
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL(thumb?'image/webp':'image/png',.96).split(',')[1]
  }
  for(const [i,a] of spearMoves.entries()){
    sampleMotion(c,s,a.id,a.hit/a.frames)
    shots.push(render(-1.07),render(.33))
    thumbs[a.id]=render([-.8,-.98,-.7,-.91,-.6,-.87,-.31,-.85,.56,-.63,-.44,.5][i],true)
  }
  return {shots,thumbs}
 })
 for(const [id,str] of Object.entries(data.thumbs))fs.writeFileSync('public/thumbs/'+id+'-2.webp',Buffer.from(str,'base64'))
 const layers=await Promise.all(data.shots.map(async(v,i)=>({input:await sharp(Buffer.from(v,'base64')).resize(310,200).png().toBuffer(),top:Math.floor(i/4)*200,left:i%4*310})))
 await sharp({create:{width:1240,height:1200,channels:3,background:'#37334d'}}).composite(layers).png().toFile('/tmp/spear-sheet.png')
}
