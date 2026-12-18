import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-.365,.365,.365,-.365,.01,8)
  const renderer=new T.WebGLRenderer({antialias:true}),shots=[]
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.background=new T.Color('#302e4b')
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
  renderer.setSize(300,300)
  for(const [weapon,yaw] of [[10,-.58],[10,1.98],[9,.7]]){
   for(const hair of [0,1,2,3,5,8,9,10]){
    const s={...initial,weapon,hair,shoulders:-25}
    await c.set(s)
    c.root.rotation.y=Math.PI+yaw
    camera.position.set(0,c.eyeY-.06,4)
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL().split(',')[1])
   }
  }
  renderer.dispose()
  return shots
 })
 await sharp({create:{width:2400,height:900,channels:3,background:'#191827'}}).composite(shots.map((v,i)=>({input:Buffer.from(v,'base64'),left:i%8*300,top:Math.floor(i/8)*300}))).png().toFile('/tmp/weapon-hair.png')
}
