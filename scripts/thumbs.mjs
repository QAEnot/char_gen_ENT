export default async function(page,fs){
const data=await page.evaluate(async(mode)=>{
 const hairOnly={buns:6,braids:8,waves:9}[mode]
 const onlyNew=mode==='new'||hairOnly
 const T=await import('/node_modules/three/build/three.module.js')
 const {Character}=await import('/src/model.js')
 const {initial}=await import('/src/data.js')
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
 camera.position.z=4
 const c=new Character()
 scene.add(c.root,new T.HemisphereLight(0xffffff,0xaaaaff,2.4))
 const result={}
 renderer.setSize(300,320)
 async function shot(key,s,dy=.018,width=.32,rotation=-.32){
   await c.set(s)
   c.root.visible=true;c.root.rotation.y=Math.PI+rotation
   c.root.position.set(0,0,0)
   camera.left=-width/2;camera.right=width/2;camera.top=c.eyeY+dy+width*8/15;camera.bottom=c.eyeY+dy-width*8/15
   camera.updateProjectionMatrix();renderer.render(scene,camera)
   result[key]=renderer.domElement.toDataURL('image/webp',.94).split(',')[1]
 }
 if(mode==='hands'){
   await shot('pose2',{...initial,pose:2},-.43,1.28,-.38)
   return result
 }
 if(!onlyNew)for(let i=0;i<5;i++){
   const s={...initial,base:i,outfit:i,hair:i,turn:6}
   await shot('base'+i,s,-.009,.316,-.44)
   await shot('outfit'+i,s,-.534,.82)
   await shot('hair'+i,s,-.036,.49,1.1)
 }
 if(!onlyNew)for(let i=0;i<6;i++) {
   await shot('item'+i,{...initial,base:4,hair:4,outfit:4,item:i,turn:0},.034,.4,-.23)
   await shot('pose'+i,{...initial,pose:i},-.43,1.28,-.38)
 }
 if(!hairOnly)for(let i=0;i<8;i++){
   const s={...initial,base:0,hair:4,outfit:5+i,bottom:i,pose:0,turn:0,tilt:0}
   await shot('outfit'+(5+i),s,-.53,.91,-.24)
   await shot('top'+i,s,-.355,.59,-.34)
   await shot('bottom'+i,s,-.82,.77,-.32)
 }
 for(let i=5;i<=10;i++){
   if(hairOnly&&i!==hairOnly)continue
   const s={...initial,hair:i,turn:0,pose:0,outfit:6,bottom:1}
   const [y,w,yaw]=[[ -.104,.65,-.33],[.004,.49,-.47],[-.056,.55,1.3],[-.107,.59,2.69],[-.143,.79,2.4],[-.057,.55,-.2]][i-5]
   await shot('hair'+i,s,y,w,yaw)
 }
 return result
},process.argv[3])
for(const [key,val] of Object.entries(data))fs.writeFileSync('public/thumbs/'+key+'.webp',Buffer.from(val,'base64'))
}
