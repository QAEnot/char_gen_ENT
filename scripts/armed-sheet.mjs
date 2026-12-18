import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async clip=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1.22,1.22,2.3,-.24,.01,8)
  const renderer=new T.WebGLRenderer({antialias:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.background=new T.Color('#302e4b')
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
  renderer.setSize(300,315)
  camera.position.z=4
  const shots=[]
  for(let id=1;id<=10;id++){
   const s={...initial,weapon:id}
   await c.set(s)
   for(let j=0;j<8;j++){
    const t=(j%4)/4+(j>=4?.07:0)
    c.root.rotation.y=Math.PI+(j>=4?-1.35:.08)
    sampleMotion(c,s,clip,t)
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL().split(',')[1])
   }
  }
  renderer.dispose()
  return shots
 },process.argv[3])
 await sharp({create:{width:2400,height:3150,channels:3,background:'#191827'}}).composite(shots.map((v,i)=>({input:Buffer.from(v,'base64'),left:i%8*300,top:Math.floor(i/8)*315}))).png().toFile('/tmp/armed-'+process.argv[3]+'.png')
}
