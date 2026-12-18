import sharp from 'sharp'

// Close views of both sides of the guard, plus the default camera's sweep.
export default async function(p){
  const shots=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {weaponYaw}=await import('/src/weapons.js')
    const {motions,sampleMotion}=await import('/src/motion.js')
    const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8)
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    const key=new T.DirectionalLight(0xffddda,2.1)
    scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
    const s={...initial,weapon:1}
    await c.set(s)
    const sword=c.props[0],shots=[]
    for(const [yaw,half,offset] of [[weaponYaw[1],.93,.36],[-1.42,.216,0],[-.65,.203,.06]]){
      const full=half>.5
      c.root.rotation.y=Math.PI+yaw
      c.root.updateMatrixWorld(true)
      const focus=full?new T.Vector3(-.27,.85,0):sword.localToWorld(new T.Vector3(0,offset,0))
      camera.position.copy(focus).add(new T.Vector3(0,0,4))
      const aspect=full?1:1.55
      camera.left=-half*aspect
      camera.right=half*aspect
      camera.bottom=-half
      camera.top=half
      camera.updateProjectionMatrix()
      key.position.set(-2,3,4)
      renderer.setSize(full?1360:1023,full?1360:660)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
    renderer.dispose()
    c.root.rotation.y=Math.PI+weaponYaw[1]
    for(const {id,duration} of motions){
      const bounds=new T.Box3()
      for(let j=0;j<duration*60;j++){
        sampleMotion(c,s,id,j/(duration*60))
        c.root.updateMatrixWorld(true)
        bounds.expandByObject(sword,true)
      }
      console.log(id,JSON.stringify([bounds.min,bounds.max]))
    }
    return shots
  })
  const svg=Buffer.from(`<svg width="1240" height="720" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sky" x2=".28" y2="1"><stop stop-color="#27233e"/><stop offset=".7" stop-color="#544074"/><stop offset="1" stop-color="#242339"/></linearGradient></defs>
    <rect width="1240" height="720" fill="#161527"/>
    <g rx="18" fill="url(#sky)"><rect x="16" y="16" width="688" height="688" rx="18"/>
    <rect x="720" y="16" width="504" height="336" rx="18"/><rect x="720" y="368" width="504" height="336" rx="18"/></g>
    <ellipse cx="437" cy="652" rx="211" ry="19" stroke="#bea7f2" stroke-opacity=".6" fill="#171429" fill-opacity=".26"/>
    <text x="50" y="664" font-family="Arial" font-size="32" fill="#fff" font-weight="bold">Рапира</text>
  </svg>`)
  const mask=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="504" height="336"><rect width="504" height="336" rx="18"/></svg>')
  const layers=await Promise.all(shots.map(async(v,i)=>({
    input:await sharp(Buffer.from(v,'base64')).resize(i?504:680,i?336:680)
      .composite(i?[{input:mask,blend:'dest-in'}]:[]).png().toBuffer(),
    left:i?720:20,top:i===2?368:i?16:20
  })))
  await sharp(svg).composite(layers).png().toFile('preview-rapier.png')
}
