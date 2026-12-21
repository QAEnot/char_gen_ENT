import sharp from 'sharp'
export default async function(p){
  const frames=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {malePreset,initial}=await import('/src/data.js')
    const {ageSettings,ageSteps}=await import('/src/age.js')
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
    camera.position.z=4
    const c=new Character(),light=new T.DirectionalLight(0xfffaff,.85)
    light.position.set(-2,3,4)
    scene.add(c.root,new T.HemisphereLight(0xffffff,0xaaaaff,2.4),light)
    const images=[]
    r.setSize(332,360)
    for(const [row,look] of [{...initial,base:3,hair:3,outfit:3},malePreset(5),malePreset(6)].entries()){
      for(const age of ageSteps){
        const s={...look,...ageSettings(age),pose:0,item:0,turn:0,tilt:0}
        await c.set(s)
        r.setClearColor([0x504463,0x394361,0x364651][row])
        c.root.rotation.y=Math.PI+(row===2?-1.42:-.22)
        c.root.updateMatrixWorld(true)
        const eye=c.rig.head.localToWorld(new T.Vector3(0,.067,-.055))
        const x=eye.x*.65,y=eye.y-(row===2?.199:.008),w=row===2?.76:.315
        camera.left=x-w/2;camera.right=x+w/2;camera.top=y+w*180/332;camera.bottom=y-w*180/332
        camera.updateProjectionMatrix();r.render(scene,camera)
        images.push(r.domElement.toDataURL('image/png').split(',')[1])
      }
    }
    return images
  })
  const labels=[18,25,40,60,80].map((n,i)=>'<text x="'+(166+332*i)+'" y="34" text-anchor="middle" fill="#e1d7ff" font-family="sans-serif" font-size="24">'+n+'</text>').join('')
  const header=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1660" height="52">'+labels+'</svg>')
  await sharp({create:{width:1660,height:1132,channels:3,background:'#191827'}}).composite(
    [{input:header,left:0,top:0},...frames.map((data,i)=>({input:Buffer.from(data,'base64'),left:332*(i%5),top:52+360*Math.floor(i/5)}))]).png().toFile('/tmp/age-sheet.png')
  await sharp('/tmp/age-sheet.png').resize(1160).toFile('/tmp/age-small.png')
}
