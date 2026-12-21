import sharp from 'sharp'
export default async function(p){
  const frames=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {designIds,designSettings}=await import('/src/atelier.js')
    const {sampleMotion}=await import('/src/motion.js')
    const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-.49,.49,1.81,-.04,.01,8)
    const renderer=new T.WebGLRenderer({antialias:true})
    renderer.setSize(300,566)
    camera.position.z=5
    scene.background=new T.Color('#615878')
    scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2.1))
    const key=new T.DirectionalLight(0xfffaff,1.9)
    key.position.set(-2,3,4)
    scene.add(key)
    const frames=[]
    for(let j=0;j<4;j++)for(const [i,id] of designIds.entries()){
      const s={...initial,base:i%5,pose:0,turn:0,tilt:0,outfit:5+id,bottom:id,...designSettings(id),
        ...(j===1?{outer:0}:j===2?{hair:8,muscleVolume:75,fatAmount:55,thigh:82,waist:76,gloves:2}:
        j===3?{outer:i%4+1,footwear:2+i%3,bootHeight:0,gloves:3,coatLength:90,skirtLength:85,skirtFlare:80,weave:2,motif:1,motifOpacity:28}:{} )}
      await c.set(s)
      const meshes=c.rig.body.children
      for(const m of meshes.filter(m=>m.name.startsWith('NOVA_'))){
        const {position,skinWeight,skinIndex}=m.geometry.attributes
        if(!position.count||!position.array.every(Number.isFinite)||!skinIndex.array.every(v=>v<m.skeleton.bones.length))throw Error('mesh '+m.name)
        for(let v=0;v<skinWeight.count;v++)if(Math.abs(new T.Vector4().fromBufferAttribute(skinWeight,v).manhattanLength()-1)>1e-5)throw Error('weight')
      }
      if(j>=2)sampleMotion(c,s,j===2?'run':'dance',.28)
      c.root.rotation.y=Math.PI+[-.16,0,.52,2.8][j]
      renderer.render(scene,camera)
      frames.push(renderer.domElement.toDataURL('image/png').split(',')[1])
    }
    return frames
  })
  await sharp({create:{width:1800,height:2264,channels:3,background:'#433957'}}).composite(frames.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%6*300,top:Math.floor(i/6)*566}))).png().toFile('/tmp/tailoring.png')
  console.log(frames.length,'wardrobe samples OK')
}
