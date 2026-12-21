import sharp from 'sharp'
export default async function(p){
  const frames=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {malePreset}=await import('/src/data.js')
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
    camera.position.z=4
    const c=new Character(),light=new T.DirectionalLight(0xfffaff,.85)
    light.position.set(-2,3,4)
    scene.add(c.root,new T.HemisphereLight(0xffffff,0xaaaaff,2.4),light)
    const images=[]
    for(let i=5;i<10;i++){
      const s=malePreset(i)
      await c.set(s)
      r.setClearColor([0x363758,0x4c4460,0x3e5365,0x654453,0x354956][i-5])
      for(const [h,y,w,rotation] of [[750,.97,1.005,-.22],[360,c.eyeY+.012,.398,-.36]]){
        r.setSize(360,h)
        c.root.rotation.y=Math.PI+rotation
        camera.left=-w/2;camera.right=w/2;camera.top=y+w*h/720;camera.bottom=y-w*h/720
        camera.updateProjectionMatrix();r.render(scene,camera)
        images.push(r.domElement.toDataURL('image/png').split(',')[1])
      }
    }
    return images
  })
  await sharp({create:{width:1800,height:1110,channels:3,background:'#191827'}}).composite(
    frames.map((data,i)=>({input:Buffer.from(data,'base64'),left:360*Math.floor(i/2),top:i%2?750:0}))).png().toFile('/tmp/men-sheet.png')
  await sharp('/tmp/men-sheet.png').resize(1100).toFile('/tmp/men-small.png')
}
