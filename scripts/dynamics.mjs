import sharp from 'sharp'
export default async function(p){
 const {shots,log}=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {makeScore,customClip}=await import('/src/keyframes.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.52,.52,1.81,-.03,.01,5)
  camera.position.z=3
  scene.background=new T.Color('#302e43')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xffddda,2.1)
  light.position.set(-2,3,4)
  scene.add(light)
  renderer.setSize(300,530)
  const shots=[],log=[]
  for(const outfit of [0,1,3,7,12]){
    const s={...initial,hair:outfit===1?9:8,outfit,bottom:Math.max(0,outfit-5),fatAmount:outfit===7?100:50}
    await c.set(s)
    const b=c.rig.motion.b
    const mesh=c.rig.body.children[0]
    const {skinIndex,skinWeight}=mesh.geometry.attributes
    for(const bone of Object.values(b).filter(n=>n.name.endsWith('_Soft'))){
      const index=mesh.skeleton.bones.indexOf(bone)
      const w=skinWeight.array.filter((v,j)=>skinIndex.array[j]===index&&v>0)
      if(!w.length)throw Error('Missing influence '+bone.name)
    }
    const read=()=>Object.values(b).flatMap(j=>[...j.quaternion.toArray(),...j.position.toArray()])
    for(const id of ['run','wave','walk','dance']){
      sampleMotion(c,s,id,0)
      const first=read()
      sampleMotion(c,s,id,.4)
      sampleMotion(c,s,id,1)
      if(read().some((x,i)=>!(Math.abs(x-first[i])<1e-6)))throw Error('Seam '+outfit+' '+id)
    }
    for(const [t,yaw] of [[0,-.3],[.13,-1],[.3,-1.55],[.55,.55],[.8,2.3]]){
      c.root.rotation.y=Math.PI+yaw
      sampleMotion(c,s,'run',t)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
    if(outfit===1){
      for(const fatAmount of [0,50,100]){
        let max=0,avg=0
        const options={...s,fatAmount}
        for(let i=0;i<60;i++){
          sampleMotion(c,options,'run',i/60)
          const shift=b.C_Spine_Soft.position.length()*1000
          avg+=shift/60
          max=Math.max(max,shift)
        }
        log.push({fatAmount,max,avg})
      }
      if(log[0].max!==0||log[2].max<log[1].max||log[2].max<1)throw Error('Soft response')
    }
  }
  const score=makeScore()
  score.frames=120
  score.cyclic=false
  score.lines.C_Face=[{f:0,v:[0,0,0,0],e:0},{f:30,v:[100,0,5,15],e:1},{f:120,v:[0,0,40,30],e:0}]
  score.lines.C_Head=[{f:0,v:[0,0,0],e:0},{f:45,v:[5,60,8],e:0},{f:120,v:[0,-30,0],e:1}]
  score.lines.C_Hips=[{f:0,v:[0,0,0,0,0,0],e:0},{f:60,v:[0,-10,0,0,15,0],e:1},{f:120,v:[0,0,0,0,0,0],e:0}]
  const s={...initial,outfit:1,pose:0,hair:9,score,fatAmount:100,muscleVolume:90,neckLength:90,torsoLength:78,upperArm:74,calf:75,eyeTilt:79,eyeWidth:71,mouthWidth:88,lipCurve:23,faceLength:67,irisSize:69,lookY:14,blush:48}
  await c.set(s)
  c.root.rotation.y=Math.PI
  const blob=await exportMotion(c,s,customClip(score),1)
  const {scene:loaded,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
  const mixer=new T.AnimationMixer(loaded)
  mixer.clipAction(animations[0]).play()
  const {b}=c.rig.motion
  const samples=[]
  for(const t of [.5,.25,.6,.25]){
    sampleMotion(c,s,'custom',t)
    c.root.updateMatrixWorld(true)
    mixer.setTime(t*2)
    loaded.updateMatrixWorld(true)
    const preview=c.face.face.children[0],exported=loaded.getObjectByName('NOVA_Face_0')
    if(!exported||exported.morphTargetInfluences.some((v,i)=>Math.abs(v-preview.morphTargetInfluences[i+5])>.0001))throw Error('Expression weights')
    const pt=new T.Vector3(),qt=new T.Vector3()
    for(let i=0;i<preview.geometry.attributes.position.count;i+=11){
      preview.getVertexPosition(i,pt)
      exported.getVertexPosition(i,qt)
      if(pt.distanceTo(qt)>.0001)throw Error('Expression shape')
    }
    samples.push([b.C_Spine_Soft.position.y,b.NOVA_Waves_R3.rotation.z,b.R_SkirtFront.rotation.x])
    for(const name of ['C_Head','L_Bust1','R_Bust1','L_Bust2','R_Bust2','C_Spine_Soft','R_SkirtFront','NOVA_Waves_R3','R_Elbow','L_Biceps','R_Calf']){
      const bone=b[name],copy=loaded.getObjectByName(bone.name)
      if(bone.matrixWorld.elements.some((v,i)=>!(Math.abs(v-copy.matrixWorld.elements[i])<.0001)))throw Error('Export mismatch '+name)
    }
  }
  if(samples[1].some((v,i)=>v!==samples[3][i]))throw Error('Seek')
  for(let i=0;i<3;i++)if(samples[0][i]===samples[1][i])throw Error('Static '+i)
  sampleMotion(c,{...s,softMotion:0,hairMotion:0,fabricMotion:0},'custom',.4)
  if(b.C_Spine_Soft.position.length()||b.NOVA_Waves_R3.rotation.z||b.R_SkirtFront.rotation.x)throw Error('Disable dynamics')
  renderer.dispose()
  return {shots,log}
 })
 console.log(log)
 await sharp({create:{width:1500,height:2650,channels:3,background:'black'}})
  .composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%5*300,top:Math.floor(i/5)*530}))).png().toFile('/tmp/dynamic.png')
}
