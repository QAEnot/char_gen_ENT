export default async function(p){
 await p.evaluate(async men=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial,malePreset}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {fencingMoves,attacks,parries,seriesClip}=await import('/src/fencing.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const c=new Character(),combo=seriesClip(['withdraw','circle','lunge','inside','thrust','highGuard'])
  const replies=parries.flatMap(a=>attacks.map(b=>seriesClip([a.id,b.id])))
  const looks=men?[5,6,7,8,9].map(malePreset):[-25,125,56].map(legs=>({...initial,legs,arms:legs}))
  for(const look of looks){
   const s={...look,weapon:1,expression:2}
   const {legs}=s
   await c.set(s)
   const {b}=c.rig.motion
   c.root.rotation.y=Math.PI
   const v=()=>new T.Vector3(),prop=c.props[0]
   const bones=Object.entries(b).filter(([k])=>/Arm|Hand|Leg|Foot|Head|Chest|Hips|Neck/.test(k))
   for(const a of [...fencingMoves.filter(move=>move.weapon===s.weapon),combo,...replies]){
    let max=0,which,prev,anchor,slide=0,tip=0,first
    for(let i=0;i<=a.frames;i++){
     sampleMotion(c,s,a.id,i/a.frames)
     c.root.updateMatrixWorld(true)
     const now=bones.map(([,bone])=>bone.quaternion.clone())
     const back=b.L_Foot.getWorldPosition(v())
     const point=prop.localToWorld(v().set(0,1.151,0))
     const y=point.y
     tip=Math.max(tip,point.z)
     if(!prev){first=now;anchor=back}
     if(prev)now.forEach((q,j)=>{
       const angle=q.angleTo(prev[j])*180/Math.PI
       if(!Number.isFinite(angle))throw Error('NaN')
       if(angle>max){max=angle;which=bones[j][0]+' '+i}
       if(i===a.frames&&q.angleTo(first[j])>1e-5)throw Error('Seam')
     })
     slide=Math.max(slide,back.distanceTo(anchor))
     if(i===a.hit&&legs===56)console.log(a.id,'tip XYZ',point.toArray().map(n=>n.toFixed(2)).join(),'grip',prop.getWorldPosition(v()).toArray().map(n=>n.toFixed(2)).join())
     prev=now
    }
    if(max>13||slide>.006)throw Error('Joint discontinuity or foot drift '+[legs,a.id,max,slide,which].join(' '))
    if(legs===56&&!a.parts)console.log(legs,a.id,'max degrees/frame',max.toFixed(1),which,'rear foot drift mm',(slide*1000).toFixed(2))
   }
   if(!men&&legs!==56)continue
   const blob=await exportMotion(c,s,combo,1)
   const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
   const mixer=new T.AnimationMixer(scene)
   mixer.clipAction(animations[0]).play()
   const face=scene.getObjectByName('NOVA_Face_0')
   for(let i=0;i<combo.frames;i+=7){
    sampleMotion(c,s,combo.id,i/combo.frames)
    c.root.updateMatrixWorld(true)
    mixer.setTime(i/60)
    scene.updateMatrixWorld(true)
    const actual=scene.getObjectByName(prop.name).localToWorld(v().set(0,1.151,0))
    if(actual.distanceTo(prop.localToWorld(v().set(0,1.151,0)))>.0001)throw Error('Blade mismatch')
    const preview=c.face.face.children[0]
    for(let j=0;j<preview.geometry.attributes.position.count;j+=51){
     if(face.getVertexPosition(j,v()).distanceTo(preview.getVertexPosition(j,v()))>.0001)throw Error('Expression mismatch')
    }
   }
   console.log(s.name,'GLB face and blade match')
  }
 },process.argv.includes('--men'))
}
