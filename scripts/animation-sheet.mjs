import sharp from 'sharp'
export default async function(p,fs){
 const result=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-.74,.74,2,-.08,.1,10)
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(300,420)
  const c=new Character()
  scene.add(c.root)
  const frames=[]
  for(const {id} of motions){
    const row=[]
    for(let i=0;i<7;i++){
      const state={...initial,outfit:i===5?1:i===6?3:0}
      await c.set(state)
      c.root.rotation.y=Math.PI+([-1.57,-1.57,-1.57,-.35,-.35,-.65,-.35][i])
      sampleMotion(c,state,id,[0,.15,.32,.4,.6,.05,.22][i])
      renderer.render(scene,camera)
      row.push(renderer.domElement.toDataURL('image/png').split(',')[1])
    }
    frames.push(row)
  }
  return frames
 })
 const set=[]
 for(const [j,row] of result.entries())for(const [i,url] of row.entries())set.push({input:await sharp(Buffer.from(url,'base64')).resize(205).toBuffer(),top:j*288,left:i*205})
 await sharp({create:{width:1435,height:1152,channels:3,background:'#56516d'}}).composite(set).png().toFile('/tmp/anims.png')
}
