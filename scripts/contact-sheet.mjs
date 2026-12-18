import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async mode=>{
   const T=await import('/node_modules/three/build/three.module.js')
   const {Character}=await import('/src/model.js')
   const {initial}=await import('/src/data.js')
   const {weaponYaw}=await import('/src/weapons.js')
   const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8)
   const renderer=new T.WebGLRenderer({antialias:true})
   const key=new T.DirectionalLight(0xffddda,2.1)
   key.position.set(-2,3,4)
   scene.background=new T.Color('#302e4b')
   scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
   renderer.setSize(400,400)
   const shots=[]
   const cases=mode==='gear'?[[1,50],[2,50],[6,50],[9,50],[10,50]]:[[9,50],[9,125],[10,-25],[10,50],[10,125]]
   for(const [weapon,shoulders] of cases){
     const s={...initial,weapon,shoulders,...(mode==='bulk'?{arms:-25,outfit:3,head:125,muscleVolume:100,fatAmount:100}:{})}
     await c.set(s)
     const b=c.rig.motion.b,prop=c.props[0]
     const q=new T.Quaternion(),v=()=>new T.Vector3()
     const axes=()=>[new T.Vector3(0,1,0).transformDirection(prop.matrixWorld),new T.Vector3(0,1,0).transformDirection(b.R_Hand.matrixWorld)]
     c.root.updateMatrixWorld(true)
     console.log(weapon,shoulders,...axes().map(pt=>pt.toArray().map(x=>x.toFixed(2)).join(' ')))
     for(const yaw of [weaponYaw[weapon],0,-1.47,1.48,3.14]){
       c.root.rotation.y=Math.PI+yaw
       c.root.updateMatrixWorld(true)
       const target=weapon>=9?b.R_UpperArm.getWorldPosition(v()):prop.getWorldPosition(v())
       let r=weapon===6?.21:.35
       if(weapon>=9)target.y+=.072
       if(weapon===1||weapon===2){target.set(0,.99,0);r=1.145}
       camera.position.set(target.x,target.y,4)
       camera.left=camera.bottom=-r
       camera.right=camera.top=r
       camera.updateProjectionMatrix()
       renderer.render(scene,camera)
       shots.push(renderer.domElement.toDataURL().split(',')[1])
     }
   }
   renderer.dispose()
   return shots
 },process.argv[3])
 await sharp({create:{width:2000,height:2000,channels:3,background:'#191827'}}).composite(shots.map((v,i)=>({input:Buffer.from(v,'base64'),left:i%5*400,top:Math.floor(i/5)*400}))).png().toFile('/tmp/contact-'+process.argv[3]+'.png')
 if(process.argv[3]==='final'){
   const layers=[]
   const titles=['Узкие плечи','Средние плечи','Широкие плечи']
   for(let j=0;j<3;j++){
     const left=14+j*414
     const caption='<svg width="400" height="62" xmlns="http://www.w3.org/2000/svg"><text x="200" y="40" font-weight="bold" font-size="23" text-anchor="middle" fill="#eeeaff" font-family="Arial, sans-serif">'+titles[j]+'</text></svg>'
     layers.push({input:Buffer.from(caption),left,top:0})
     for(const [index,col] of [1,3].entries()){
       const input=Buffer.from(shots[(j+2)*5+col],'base64')
       layers.push({input,left,top:62+414*index})
     }
   }
   await sharp({create:{width:1256,height:890,channels:3,background:'#191827'}}).composite(layers).png().toFile('preview-shoulders.png')
 }
}
