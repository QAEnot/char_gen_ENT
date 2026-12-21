import sharp from 'sharp'
import assert from 'node:assert/strict'
export default async function(p){
 const {shots,cols,rows}=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial,styles,names}=await import('/src/data.js')
  const {tops,bottoms,separate}=await import('/src/wardrobe.js')
  const {designSettings}=await import('/src/atelier.js')
  const {presets}=await import('/src/details.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.53,.53,1.98,-.14,.1,10)
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(150,300)
  const c=new Character()
  scene.add(c.root)
  const frames=[]
  for(let i=0;i<tops.length*bottoms.length;i++){
    const top=Math.floor(i/bottoms.length),bottom=i%bottoms.length
    const base=i%names.length,hair=5+Math.floor(i/names.length)%(styles.length-5)
    const s={...initial,...designSettings(top),...presets.figure[i%4].patch,...presets.portrait[(top+bottom)%4].patch,base,hair,...separate(top,bottom),pose:0,length:[25,50,80][i%3]}
    await c.set(s)
    const pos=c.rig.body.children[0].geometry.attributes.position
    const snapshot=pos.array.slice()
    c.apply(s)
    if(!pos.array.every((v,k)=>v===snapshot[k]&&Number.isFinite(v)))throw Error('Unstable fit '+i)
    for(const motion of motions){
      sampleMotion(c,s,motion.id,.21+.06*base)
      c.root.updateMatrixWorld(true)
      if(!c.root.getObjectByName('HairLocks').matrixWorld.elements.every(Number.isFinite))throw Error('Invalid mount '+i)
    }
    sampleMotion(c,s,motions[(top+bottom)%4].id,.31)
    c.root.rotation.y=Math.PI+[-.23,.64,-.42,-.8][(top+bottom)%4]
    renderer.render(scene,camera)
    frames.push(renderer.domElement.toDataURL('image/png').split(',')[1])
  }
  return {shots:frames,cols:bottoms.length,rows:tops.length}
 })
 assert.equal(shots.length,cols*rows)
 const set=shots.map((url,i)=>({input:Buffer.from(url,'base64'),top:Math.floor(i/cols)*300,left:i%cols*150}))
 await sharp({create:{width:cols*150,height:rows*300,channels:3,background:'#56516d'}}).composite(set).png().toFile('/tmp/fittings.png')
 console.log(shots.length,'combinations OK')
}
