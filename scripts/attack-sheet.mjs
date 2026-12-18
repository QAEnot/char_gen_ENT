import sharp from 'sharp'
export default async function(p,fs){
 const defense=process.argv[3]==='defense'
 const data=await p.evaluate(async defense=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {attacks,guards,parries}=await import('/src/fencing.js')
  const c=new Character(),s={...initial,weapon:1}
  await c.set(s)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const render=(y,center,h=1.94,w=2.9,thumb=false)=>{
    c.root.rotation.y=Math.PI+y
    camera.position.copy(center).add(new T.Vector3(0,0,4))
    camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2
    camera.updateProjectionMatrix()
    renderer.setSize(thumb?380:640,thumb?320:432)
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL(thumb?'image/webp':'image/png',.96).split(',')[1]
  }
  const shots=[],thumbs={}
  if(defense)for(const [i,a] of [...guards,...parries].entries()){
    const yaw=[-.98,-.85,-.46,-1.32,.41,-.26,-.53,-.68][i]
    const center=[-.28,-.40,-.39,-.35,.49,-.53,-.42,-.43][i]
    for(const angle of [-1.04,0]){
      sampleMotion(c,s,a.id,a.hit/a.frames)
      shots.push(render(angle,new T.Vector3(angle?-.63:0,.93,0),2.13,3.16))
    }
    sampleMotion(c,s,a.id,(a.id==='circle'?16:a.hit)/a.frames)
    thumbs[a.id]=render(yaw,new T.Vector3(center,.91,0),2,2.38,true)
  }
  else for(const [i,a] of attacks.entries()){
    for(const [j,t] of [0,a.hit-10,a.hit,a.hit+11].entries()){
      sampleMotion(c,s,a.id,t/a.frames)
      const yaw=[-1.42,-.75,-1.34,.04][j]
      shots.push(render(yaw,new T.Vector3([-.52,-.47,-.81,0][j],.87,0),1.9,[2.82,2.85,3.28,2.82][j]))
      if(i===1){
        const angle=j===3?-.29:-1.64
        c.root.rotation.y=Math.PI+angle
        const b=c.rig.motion.b,prop=c.props[0]
        c.root.updateMatrixWorld(true)
        const local=key=>prop.worldToLocal(b[key].getWorldPosition(new T.Vector3())).toArray().map(x=>x.toFixed(3))
        console.log(j,local('R_Hand').join(),local('R_LowerArm').join(),b.R_Hand.quaternion.angleTo(new T.Quaternion())*57.3)
        const joint=c.rig.motion.b[j===3?'C_Head':'R_Hand']
        const center=joint.getWorldPosition(new T.Vector3())
        if(j===3)center.y+=.078
        shots.push(render(angle,center,j===3?.34:.32,.49))
      }
    }
    sampleMotion(c,s,a.id,[a.hit,a.hit,a.hit-8,16][i]/a.frames)
    thumbs[a.id]=render([-.75,-.81,-.55,-.99][i],new T.Vector3([-.44,-.64,-.42,-.5][i],.827,0),1.85,2.20,true)
  }
  return {shots,thumbs}
 },defense)
 for(const [id,str] of Object.entries(data.thumbs))fs.writeFileSync('public/thumbs/'+id+'-1.webp',Buffer.from(str,'base64'))
 const layers=await Promise.all(data.shots.map(async(v,i)=>({input:await sharp(Buffer.from(v,'base64')).resize(352,238).png().toBuffer(),top:Math.floor(i/4)*238,left:i%4*352})))
 await sharp({create:{width:1408,height:defense?952:1190,channels:3,background:'#37334d'}}).composite(layers).png().toFile(defense?'/tmp/defense-sheet.png':'/tmp/attack-sheet.png')
}
