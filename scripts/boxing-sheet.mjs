import sharp from 'sharp'
export default async function(p,fs){
 const claws=process.argv[3]==='claws',knives=process.argv[3]==='knives'
 const data=await p.evaluate(async({claws,knives})=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const moves=knives?(await import('/src/knives.js')).knifeMoves:claws?(await import('/src/claws.js')).clawMoves:(await import('/src/boxing.js')).boxingMoves
  const c=new Character(),s={...initial,weapon:knives?5:claws?4:3}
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
    const box=new T.Box3(new T.Vector3(-.48,0,0),new T.Vector3(.48,1.77,0)).expandByObject(c.props[0],true).expandByObject(c.props[1],true)
    const aspect=thumb?380/320:1.55
    const width=thumb?claws||knives?Math.max(knives?1.56:1.7,(box.max.y-.58)*aspect,box.max.x-box.min.x+.12):1.42:Math.max(box.max.x-box.min.x+.12,aspect*(box.max.y-box.min.y+.12))
    camera.position.set((box.max.x+box.min.x)/2,(box.max.y+box.min.y)/2,4)
    if(thumb&&(claws||knives))camera.position.y=Math.max(1.21,box.max.y+.05-width/2/aspect)
    if(thumb&&!claws&&!knives){camera.position.y=1.23;camera.position.x+=.12*Math.sin(yaw)}
    camera.left=-width/2;camera.right=width/2;camera.top=width/2/aspect;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    renderer.setSize(thumb?380:620,thumb?320:400)
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL(thumb?'image/webp':'image/png',.96).split(',')[1]
  }
  for(const [i,a] of moves.entries()){
    sampleMotion(c,s,a.id,a.hit/a.frames)
    shots.push(render(.97),render(-.4))
    if(knives&&a.id==='knifeDouble')sampleMotion(c,s,a.id,48/a.frames)
    if(claws)sampleMotion(c,s,a.id,(a.hit+[-6,3,0,-4,0,0,0,0,0,0,0,0][i])/a.frames)
    thumbs[a.id]=render(knives?[-.82,.48,-.41,.04,.13,.43,.21,.97,.45,-.5,.62,-.52][i]:claws?[.67,-.82,.93,.16,.03,-.44,.08,1.15,.42,-.45,-.82,.04][i]:[.97,-.89,.44,-.87,.56,-.35,.17,.87,.2,-.33,-.74,.36][i],true)
  }
  return {shots,thumbs}
 },{claws,knives})
 for(const [id,str] of Object.entries(data.thumbs))fs.writeFileSync('public/thumbs/'+id+(knives?'-5.webp':claws?'-4.webp':'-3.webp'),Buffer.from(str,'base64'))
 const layers=await Promise.all(data.shots.map(async(v,i)=>({input:await sharp(Buffer.from(v,'base64')).resize(310,200).png().toBuffer(),top:Math.floor(i/4)*200,left:i%4*310})))
 await sharp({create:{width:1240,height:1200,channels:3,background:'#37334d'}}).composite(layers).png().toFile(knives?'/tmp/knives-sheet.png':claws?'/tmp/claws-sheet.png':'/tmp/boxing-sheet.png')
}
