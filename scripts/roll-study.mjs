import sharp from 'sharp'
export default async function(p,fs){
 const data=await p.evaluate(async ({weapon,angle,config})=>{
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
  const s={...initial,weapon,...config}
  await c.set(s)
  const a=rangedMoves.find(a=>a.rollGuard&&a.weapon===weapon)
  const {b}=c.rig.motion
  const rest=Object.fromEntries(Object.entries(b).filter(([k])=>/^C_|^L_(Upper|Lower|Hand|Foot|Shoulder)/.test(k)).map(([k,o])=>[k,[o.parent.name,...o.position.toArray().map(x=>Math.round(x*1000))]]))
  function low(group){
    let bottom=Infinity
    const v=new T.Vector3()
    group.traverseVisible(o=>{
      if(!o.isMesh||!o.material.visible)return
      const {index,attributes}=o.geometry
      for(let j=0;j<(index?.count||attributes.position.count);j+=2){
        o.getVertexPosition(index?index.getX(j):j,v).applyMatrix4(o.matrixWorld)
        if(v.y<bottom)bottom=v.y
      }
    })
    return Math.round(bottom*1000)
  }
  const shots=[],stats=[]
  renderer.setSize(400,340)
  camera.position.set(0,.71,4)
  const choices=[0,12,20,24,28,32,36,39,42,45,48,51,54,57,60,63,66,69,72,75,78,82,87,94,105]
  for(let f=0;f<=a.frames;f++){
    c.root.rotation.y=0
    sampleMotion(c,s,a.id,f/a.frames)
    c.root.updateMatrixWorld(true)
    const coords={}
    for(const k of Object.keys(b).filter(k=>/UpperArm|LowerArm|Hand|UpperLeg|LowerLeg|Foot|Hips|Spine|Chest|Head|Neck/.test(k))){
      const j=b[k]
      coords[k]=new T.Vector3(0,k==='C_Head'?.085:0,0).applyMatrix4(j.matrixWorld).toArray().map(x=>Math.round(x*1000))
    }
    for(const k of ['C_Hips','C_UpperChest','C_Head']){
      const e=b[k].matrixWorld.elements
      coords[k+'Up']=[e[1],e[5],e[9]].map(x=>Math.round(x*100))
    }
    const min=g=>Math.round(new T.Box3().setFromObject(g,true).min.y*1000)
    let y=Infinity
    c.props[0].traverse(o=>{
      if(!o.isMesh)return
      const v=new T.Vector3(),a=o.geometry.attributes.position
      for(let j=0;j<a.count;j++){
        v.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld)
        if(v.y<y){
          y=v.y
          coords.lowGun=c.props[0].worldToLocal(v).toArray().map(x=>Math.round(x*1000))
        }
      }
    })
    stats.push({...coords,gun:min(c.props[0]),hair:low(c.mount),body:low(c.rig.body),legs:['L','R'].map(side=>['UpperLeg','LowerLeg','Foot'].map(j=>Math.round(b[side+'_'+j].rotation.x*57.3)))})
    if(choices.includes(f)){
      c.root.rotation.y=Math.PI+angle
      camera.left=-1.05;camera.right=1.05;camera.top=1.05*.85;camera.bottom=-camera.top
      camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL('image/webp',.94).split(',')[1])
    }
  }
  return {shots,stats,rest}
 },{weapon:+process.argv[3]||7,angle:+process.argv[4]||1.56,config:JSON.parse(process.argv[5]||'{}')})
 const name='/tmp/study'+(process.argv[3]||'7')
 fs.writeFileSync(name+'.json',JSON.stringify({rest:data.rest,stats:data.stats}))
 const layers=await Promise.all(data.shots.map(async(v,i)=>({input:await sharp(Buffer.from(v,'base64')).resize(245).png().toBuffer(),top:Math.floor(i/5)*209,left:i%5*245})))
 await sharp({create:{width:245*5,height:209*5,channels:3,background:'#37334d'}}).composite(layers).png().toFile(name+'.png')
}
