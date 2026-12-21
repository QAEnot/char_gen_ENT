import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial,suits}=await import('/src/data.js')
  const {designSettings}=await import('/src/atelier.js')
  const {sampleMotion,motions}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.51,.51,1.81,-.05,.1,10)
  camera.position.z=4
  scene.background=new T.Color('#4c4863')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(230,420)
  const shots=[]
  const presets=[[0,50,0,50],[100,0,0,50],[100,100,0,50],[0,50,100,0],[0,50,100,100],[100,100,100,50]]
  for(let row=0;row<4;row++)for(const [i,[muscleVolume,muscleLength,fatAmount,fatDistribution]] of presets.entries()){
    const s={...initial,base:0,outfit:row===3?i:7,bottom:2,turn:0,tilt:0,pose:0,
      muscleVolume,muscleLength,fatAmount,fatDistribution,armsAngle:row===0?-14:0}
    if(row===3)Object.assign(s,{muscleVolume:100,muscleLength:i%2*100,fatAmount:100,fatDistribution:i%2*100})
    await c.set(s)
    c.root.rotation.y=Math.PI+[0,1.38,2.88,-.25][row]
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
    const {position,normal}=c.rig.body.children[0].geometry.attributes
    const base=position.array.slice(),light=normal.array.slice()
    c.apply(s)
    if(!base.every((v,k)=>Number.isFinite(v)&&v===position.array[k])||!light.every((v,k)=>Number.isFinite(v)&&v===normal.array[k]))throw Error('Unstable geometry '+i)
  }
  for(let outfit=0;outfit<suits.length;outfit++){
    const s={...initial,...designSettings(outfit-5),outfit,bottom:Math.max(0,outfit-5),base:outfit%5,pose:5}
    await c.set(s)
    const {position,normal}=c.rig.body.children[0].geometry.attributes
    const base=position.array.slice(),light=normal.array.slice()
    const sample=options=>{
      c.apply({...s,...options})
      return position.array.slice()
    }
    const short=sample({muscleVolume:100,muscleLength:0})
    const long=sample({muscleVolume:100,muscleLength:100})
    const central=sample({fatAmount:100,fatDistribution:0})
    const lower=sample({fatAmount:100,fatDistribution:100})
    const peak=(a,b)=>a.reduce((m,v,i)=>Math.max(m,Math.abs(v-b[i])),0)
    if(peak(short,long)<.004||peak(central,lower)<.015)throw Error('Insufficient variation '+outfit)
    const max={...s,muscleVolume:100,fatAmount:100,fatDistribution:100,neckLength:125,neckWidth:125,torsoLength:125,belly:125,ribDepth:125,ribWidth:125,bustLift:125,bustSpacing:125,gluteLift:125,thigh:125,calf:125,upperArm:125,forearm:125}
    c.apply(max)
    for(const {id} of motions){
      sampleMotion(c,max,id,.37)
      c.root.updateMatrixWorld(true)
      c.rig.body.traverse(o=>{
        if(!o.isSkinnedMesh)return
        const pt=new T.Vector3()
        for(let i=0;i<o.geometry.index.count;i+=113){
          o.getVertexPosition(o.geometry.index.getX(i),pt)
          if(!Number.isFinite(pt.lengthSq()))throw Error('Invalid pose '+outfit+' '+id)
        }
      })
    }
    sample({fatDistribution:0})
    if(peak(base,position.array)!==0||peak(light,normal.array)!==0)throw Error('Reset failed '+outfit)
  }
  console.log(suits.length,'outfits OK')
  return shots
 })
 const parts=shots.map((s,i)=>({input:Buffer.from(s,'base64'),top:Math.floor(i/6)*420,left:i%6*230}))
 await sharp({create:{width:1380,height:1680,channels:3,background:'#4c4863'}}).composite(parts).png().toFile('/tmp/physique.png')
}
