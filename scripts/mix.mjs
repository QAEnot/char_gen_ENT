import sharp from 'sharp'
export default async function(p,fs){
 await p.setViewportSize({width:980,height:850})
 const input=fs.readFileSync('/tmp/nova.glb').toString('base64')
 const result=await p.evaluate(async input=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.46,.46,2,-.08,.1,10)
  scene.background=new T.Color('#595977')
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(300,660)
  const arr=[]
  const shot=()=>{renderer.render(scene,camera);arr.push(renderer.domElement.toDataURL().split(',')[1])}
  const {scene:glb}=await new GLTFLoader().parseAsync(Uint8Array.from(atob(input),c=>c.charCodeAt(0)).buffer,'')
  scene.add(glb)
  shot()
  scene.remove(glb)
  const c=new Character()
  scene.add(c.root)
  for(const angle of [1.55,0,-1.15]) {
  c.root.rotation.y=Math.PI+angle
  await c.set({...initial})
  shot()
  }
  for(let i=0;i<5;i++){
   await c.set({...initial,base:i,hair:(i+2)%5,outfit:(i+3)%5,legs:0,waist:0,hips:100,shoulders:0,arms:0,head:0,volume:0,tilt:14,item:i+1,stance:10,turn:-24})
   for(const angle of [-.25,2.4]){
    c.root.rotation.y=Math.PI+angle
    shot()
   }
  }
  return arr
 },input)
 const set=[]
 for(let i=0;i<result.length;i++)set.push({input:await sharp(Buffer.from(result[i],'base64')).resize(210).toBuffer(),top:Math.floor(i/7)*462,left:i%7*210})
 await sharp({create:{width:1470,height:924,channels:3,background:'#44405b'}}).composite(set).png().toFile('/tmp/mix.png')
}
