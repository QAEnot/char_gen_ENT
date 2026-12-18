import sharp from 'sharp'
import assert from 'node:assert/strict'

export default async function(p){
 const result=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial,suits}=await import('/src/data.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.17,.17,.13,-.13,.01,5)
  scene.background=new T.Color('#39344a')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(340,260)
  const shots=[],measurements=[]
  const presets=[[0,50,0,50],[100,0,0,50],[100,100,0,50],[0,50,100,0],[0,50,100,100],[100,100,100,0]]
  for(let id=0;id<suits.length;id++){
    const s={...initial,base:id%5,outfit:id,bottom:Math.max(0,id-5),turn:0,tilt:0,pose:0}
    await c.set(s)
    const {rig}=c
    const {position,normal}=rig.body.children[0].geometry.attributes
    const base=position.array.slice(),light=normal.array.slice()
    const neck=rig.bone('Neck').getWorldPosition(new T.Vector3())
    const head=rig.head.getWorldPosition(new T.Vector3())
    const scale=c.root.scale.y
    const neckY=neck.y/scale,headY=head.y/scale
    const check=Array.from(new Set(rig.body.children[0].geometry.index.array)).filter(i=>{
      const t=(base[i*3+1]-neckY)/(headY-neckY)
      return t>.27&&t<.62&&Math.abs(base[i*3])<.045
    })
    const widths=[]
    for(const [muscleVolume,muscleLength,fatAmount,fatDistribution] of presets){
      c.apply({...s,muscleVolume,muscleLength,fatAmount,fatDistribution})
      const xs=check.map(i=>position.getX(i))
      widths.push(Math.round(1000*(Math.max(...xs)-Math.min(...xs))))
      if(!position.array.every(Number.isFinite))throw Error('Invalid vertices '+id)
      const drift=position.array.reduce((max,v,i)=>base[i-i%3+1]<headY?max:Math.max(max,Math.abs(v-base[i])),0)
      if(drift>1e-6)throw Error('Head drift '+id)
    }
    measurements.push(widths)
    const extreme={...s,muscleVolume:100,muscleLength:100,fatAmount:100,fatDistribution:0,turn:55,nod:25,tilt:-25}
    c.apply(extreme)
    for(const {id:clip} of motions){
      sampleMotion(c,extreme,clip,.42)
      c.root.updateMatrixWorld(true)
      const point=new T.Vector3()
      for(const i of check){
        rig.body.children[0].getVertexPosition(i,point)
        if(!Number.isFinite(point.lengthSq()))throw Error('Invalid pose')
      }
    }
    c.apply(s)
    if(!base.every((v,i)=>v===position.array[i]&&light[i]===normal.array[i]))throw Error('Reset failed '+id)
  }
  for(const [outfit,yaw,turn,nod] of [[11,0,0,0],[11,1.42,0,-12],[0,-.35,-28,-8],[1,.54,30,0],[7,2.88,0,0]]){
    for(const [muscleVolume,muscleLength,fatAmount,fatDistribution] of presets){
      await c.set({...initial,outfit,bottom:Math.max(0,outfit-5),turn,tilt:0,nod,pose:0,muscleVolume,muscleLength,fatAmount,fatDistribution})
      const center=c.rig.bone('Neck').getWorldPosition(new T.Vector3())
      center.y+=.038
      camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))
      camera.lookAt(center)
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
    }
  }
  return {shots,measurements}
 })
 const parts=result.shots.map((s,i)=>({input:Buffer.from(s,'base64'),top:Math.floor(i/6)*260,left:i%6*340}))
 await sharp({create:{width:2040,height:1300,channels:3,background:'#39344a'}}).composite(parts).png().toFile('/tmp/neck.png')
 console.log(result.measurements.length,'outfits, widths in mm',result.measurements[0])
 for(const [rest,short,long,central,lower,both] of result.measurements){
   assert.ok(short>rest&&long>short&&central>lower&&lower>rest&&both>Math.max(central,long))
 }
}
