import assert from 'node:assert/strict'
export default async function(p,fs){
 const result=await p.evaluate(async(hair)=>{
  const {Character}=await import('/src/model.js')
  const {initial,styles}=await import('/src/data.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const T=await import('/node_modules/three/build/three.module.js')
  const c=new Character(),logs=[]
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.8,.8,1.96,-.04,.1,10)
  scene.background=new T.Color('#595977')
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(400,500)
  for(let i=0;i<styles.length;i++){
    const s={...initial,base:i%5,hair:i,outfit:i===5?5:i%5,pose:0}
    await c.set(s)
    const {b}=c.rig.motion
    const mesh=c.rig.body.children[0]
    const {skinIndex,skinWeight}=mesh.geometry.attributes
    for(const side of ['L','R']){
      const bone=mesh.skeleton.bones.indexOf(b[side+'_Glute'])
      const weights=skinWeight.array.filter((v,k)=>skinIndex.array[k]===bone&&v>0)
      if(!weights.length)throw Error('Missing corrective weights '+i)
    }
    const test=()=>{
      for(const bone of Object.values(b)){
        if(Math.abs(bone.quaternion.length()-1)>.00001||!bone.quaternion.toArray().every(Number.isFinite))throw Error('Invalid joint '+bone.name)
      }
    }
    const joints=Object.values(b)
    const read=()=>joints.flatMap(j=>j.quaternion.toArray())
    const rest=read()
    for(const {id} of motions){
      sampleMotion(c,s,id,0)
      const first=read()
      for(let j=1;j<=10;j++){sampleMotion(c,s,id,j/10);test()}
      if(read().some((v,k)=>Math.abs(v-first[k])>1e-5))throw Error('loop '+id)
    }
    c.apply(s)
    if(read().some((v,k)=>Math.abs(v-rest[k])>1e-5))throw Error('reset '+i)
    logs.push(joints.length)
  }
  const state={...initial,base:1,hair,outfit:5,bottom:0,turn:hair===8||hair===9?35:0}
  await c.set(state)
  c.root.rotation.y=Math.PI
  const blob=await exportMotion(c,state,motions[3],1)
  const {scene:loaded,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
  const mixer=new T.AnimationMixer(loaded)
  mixer.clipAction(animations[0]).play()
  const shots=[],errors=[]
  for(const t of [.35,.51,.65]){
    sampleMotion(c,state,'wave',t)
    mixer.setTime(t*motions[3].duration)
    for(const root of [c.root,loaded]){
      scene.add(root)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
      scene.remove(root)
    }
    const source=c.rig.body.children[0],target=loaded.getObjectByName('Body').children[0]
    const {skinIndex}=source.geometry.attributes
    for(const side of ['L','R']){
      const elbow='NOVA_'+side+'_Elbow'
      const index=source.skeleton.bones.findIndex(j=>j.name===elbow)
      const exported=loaded.getObjectByName(elbow)
      if(!exported||index<0||!animations[0].tracks.some(track=>track.name===elbow+'.quaternion'))throw Error('Missing '+elbow)
      let count=0
      for(let i=0;i<skinIndex.count;i++){
        if(!source.skeleton.bones[skinIndex.getZ(i)].name.startsWith(elbow))continue
        const world=mesh=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld)
        errors.push(world(source).distanceTo(world(target)))
        count++
      }
      if(count<50)throw Error('Missing elbow weights '+side)
    }
    for(const name of ['HairLocks','J_Bip_R_Index2','NOVA_L_Glute','J_Sec_L_Bust2']){
      const a=c.root.getObjectByName(name),b=loaded.getObjectByName(name)
      const pos=(node,i)=>node.getVertexPosition(i,new T.Vector3()).applyMatrix4(node.matrixWorld)
      if(a.isMesh){
        for(let i=0;i<a.geometry.attributes.position.count;i+=19)errors.push(pos(a,i).distanceTo(pos(b,i)))
      }else errors.push(a.getWorldPosition(new T.Vector3()).distanceTo(b.getWorldPosition(new T.Vector3())))
    }
  }
  return {logs,shots,tracks:animations[0].tracks.length,maxError:Math.max(...errors)}
 },{braids:8,waves:9}[process.argv[3]]??5)
 const {default:sharp}=await import('sharp')
 const set=result.shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:Math.floor(i/2)*400,top:i%2*500}))
 await sharp({create:{width:1200,height:1000,channels:3,background:'#595977'}}).composite(set).png().toFile('/tmp/wave-rig.png')
 console.log(result.logs,result.tracks,result.maxError)
 assert.ok(result.tracks>65&&result.maxError<.002)
}
