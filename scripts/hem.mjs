import sharp from 'sharp'
export default async function(p){
 const frames=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js'),{Character}=await import('/src/model.js'),{initial}=await import('/src/data.js'),{sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-.41,.41,1.35,.49,.01,8)
  const renderer=new T.WebGLRenderer({antialias:true})
  renderer.setSize(300,314)
  camera.position.z=5
  scene.background=new T.Color('#615878')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2.1))
  const frames=[]
  for(const id of [12,14,15]){
    const s={...initial,pose:0,turn:0,tilt:0,outfit:5+id,bottom:id,muscleVolume:75,fatAmount:55,thigh:82,waist:76}
    await c.set(s)
    for(const [a,t] of [[.45,.28],[1.55,.28],[-1.55,.28],[.77,.6],[-.4,.8],[2.5,.4]]){
      sampleMotion(c,s,'run',t)
      c.root.rotation.y=Math.PI+a
      renderer.render(scene,camera)
      frames.push(renderer.domElement.toDataURL('image/png').split(',')[1])
    }
  }
  return frames
 })
 await sharp({create:{width:1800,height:942,channels:3,background:'#433957'}}).composite(frames.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%6*300,top:Math.floor(i/6)*314}))).png().toFile('/tmp/hem.png')
}
