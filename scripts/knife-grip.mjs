import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,4)
  const renderer=new T.WebGLRenderer({antialias:true})
  const key=new T.DirectionalLight(0xffddda,1.9)
  scene.background=new T.Color('#302e4b')
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
  renderer.setSize(400,400)
  const shots=[],v=(...x)=>new T.Vector3(...x)
  for(const outfit of [1,0]){
    const s={...initial,weapon:5,outfit}
    await c.set(s)
    const b=c.rig.motion.b
    c.root.updateMatrixWorld(true)
    for(const [index,prop] of c.props.entries()){
      const side=index?'L':'R',k=index?-1:1,hand=b[side+'_Hand']
      // Measure in knife space in mm. The wrapped handle runs along Y.
      const mesh=c.rig.body.children[0]
      const local=prop.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
      const {position,skinIndex,skinWeight}=mesh.geometry.attributes
      const pts={Index:[],Middle:[],Ring:[],Little:[],Thumb:[]}
      const re=new RegExp('^J_Bip_'+side+'_(Index|Middle|Ring|Little|Thumb)')
      for(let i=0;i<position.count;i++){
        let best=0
        for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,best))best=j
        const part=mesh.skeleton.bones[skinIndex.getComponent(i,best)].name.match(re)?.[1]
        if(part)pts[part].push(mesh.getVertexPosition(i,v()).applyMatrix4(local).multiplyScalar(1000))
      }
      const thumbGap=Math.min(...pts.Thumb.map(t=>Math.min(...pts.Index.map(pt=>t.distanceTo(pt)))))
      console.log('Outfit',outfit,side,'thumb/index distance (mm)',thumbGap.toFixed(2))
      if(!(thumbGap<3))throw Error('Open thumb '+side)
      for(const name of ['Index','Middle','Ring','Little']){
        const radius=Math.min(...pts[name].map(pt=>Math.hypot(pt.x,pt.z)))
        const tip=prop.worldToLocal(b[side+'_'+name+3].children[0].getWorldPosition(v()))
        if(!(radius>6&&radius<13&&Math.abs(tip.y)<.04&&tip.z>.006))throw Error('Loose grip '+[side,name,radius,tip.toArray()])
      }
      if(v(0,1,0).transformDirection(prop.matrixWorld).y>-.55)throw Error('Blade angle '+side)
      const focus=v(k*.058,-.017,.006).applyMatrix4(hand.matrixWorld)
      for(const direction of [[0,-1,0],[.9*k,-1,-.28],[k,0,0],[0,1,0],[.2*k,-.12,-1]]){
        const look=v(...direction).transformDirection(hand.matrixWorld)
        const r=.096
        camera.left=camera.bottom=-r
        camera.top=camera.right=r
        camera.up.set(0,0,-1).transformDirection(hand.matrixWorld)
        camera.position.copy(focus).add(look)
        camera.lookAt(focus)
        camera.updateProjectionMatrix()
        key.position.copy(look).add(camera.up).add(v(k,0,0).transformDirection(hand.matrixWorld))
        renderer.render(scene,camera)
        shots.push(renderer.domElement.toDataURL().split(',')[1])
      }
      for(const yaw of [-.41,0,1.15,-1.15,3.14]){
        c.root.rotation.y=Math.PI+k*yaw
        c.root.updateMatrixWorld(true)
        const pt=prop.getWorldPosition(v()).lerp(prop.localToWorld(v(0,.27,0)),.36)
        const r=.224
        camera.left=camera.bottom=-r
        camera.top=camera.right=r
        camera.up.set(0,1,0)
        camera.position.copy(pt).add(v(0,0,1))
        camera.lookAt(pt)
        camera.updateProjectionMatrix()
        key.position.set(-2,3,4)
        renderer.render(scene,camera)
        shots.push(renderer.domElement.toDataURL().split(',')[1])
      }
      c.root.rotation.y=0
      c.root.updateMatrixWorld(true)
    }
  }
  renderer.dispose()
  return shots
 })
 await sharp({create:{width:2000,height:3200,channels:3,background:'#191827'}}).composite(shots.map((v,i)=>({input:Buffer.from(v,'base64'),left:i%5*400,top:Math.floor(i/5)*400}))).png().toFile('/tmp/knife-new.png')
}
