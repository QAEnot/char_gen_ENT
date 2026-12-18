import {animatedWebp} from './animated-webp.mjs'

// Pass a saved copy of the previous elbow-only rig as the second script argument.
export default async function(p,fs){
 const old=fs.readFileSync(process.argv[3],'utf8')
 const width=960,height=536,count=60
 let frames=null
 for(const before of [true,false]){
   if(before)await p.route('**/src/joints.js*',async r=>{
     const src=await (await r.fetch()).text()
     await r.fulfill({contentType:'text/javascript',body:old.replaceAll('bindElbows','bindJoints').replaceAll('updateElbows','updateJoints').replace(/^import .*/,src.split('\n')[0])})
   })
   else await p.unroute('**/src/joints.js*')
   await p.reload()
   await p.waitForSelector('#stage.ready')
   frames=await p.evaluate(async({frames,width,height,count})=>{
     const T=await import('/node_modules/three/build/three.module.js')
     const {Character}=await import('/src/model.js')
     const {initial}=await import('/src/data.js')
     const {sampleMotion}=await import('/src/motion.js')
     const state={...initial,outfit:0,turn:0,stance:0}
     const c=new Character(),scene=new T.Scene()
     await c.set(state)
     const renderer=new T.WebGLRenderer({antialias:true})
     const camera=new T.OrthographicCamera(-.52,.52,1.04,0,.01,5)
     camera.position.set(3,0,-.8)
     camera.lookAt(0,0,0)
     scene.background=new T.Color('#302e4b')
     scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
     const light=new T.DirectionalLight(0xffddda,1.9)
     light.position.set(1,2,-2)
     scene.add(light)
     renderer.setSize(width/2,width/2)
     const canvas=document.createElement('canvas')
     canvas.width=width
     canvas.height=height
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='#18182e'
     ctx.fillRect(0,0,width,height)
     ctx.font='bold 24px Arial'
     ctx.textAlign='center'
     ctx.fillStyle='#d1cedd'
     ctx.fillText('До',width*.25,36)
     ctx.fillStyle='#76f5da'
     ctx.fillText('После',width*.75,36)
     const out=[]
     for(let i=0;i<count;i++){
       sampleMotion(c,state,'run',i/count)
       renderer.render(scene,camera)
       if(!frames)out.push(renderer.domElement.toDataURL().split(',')[1])
       else{
         const img=new Image()
         img.src='data:image/png;base64,'+frames[i]
         await img.decode()
         ctx.drawImage(img,0,height-width/2)
         ctx.drawImage(renderer.domElement,width/2,height-width/2)
         ctx.fillStyle='#18182e'
         ctx.fillRect(width/2-2,0,4,height)
         out.push(canvas.toDataURL('image/webp',.94).split(',')[1])
       }
     }
     renderer.dispose()
     return out
   },{frames,width,height,count})
 }
 fs.writeFileSync('preview-joints.webp',await animatedWebp(frames,width,height,24))
}
