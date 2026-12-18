import {animatedWebp} from './animated-webp.mjs'
import sharp from 'sharp'
export default async function(p,fs){
 const knives=process.argv[3]==='knives'
 const claws=process.argv[3]==='claws'
 const boxing=process.argv[3]==='boxing'
 const defense=process.argv[3]==='defense'
 const spear=process.argv[3]==='spear'
 const data=await p.evaluate(async({defense,spear,boxing,claws,knives})=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {seriesClip,action}=await import('/src/fencing.js')
  const combo=seriesClip(knives?['knifeSlip','knifeRight','knifeDrop','knifeSlice','knifeBackhand','knifeDouble']:claws?['clawSlip','clawLeft','clawSlash','clawRise','clawLunge','clawTwin']:boxing?['boxRoll','beatRight','jab','cross','hook','uppercut']:spear?['spearWindow','spearLeft','spearThrust','spearGate','spearPass','spearLunge']:defense?['highGuard','inside','thrust','withdraw','circle','lunge']:['thrust','disengage','feint','lunge'])
  const c=new Character(),s={...initial,weapon:knives?5:claws?4:boxing?3:spear?2:1}
  await c.set(s)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
  const width=canvas.width=960,height=canvas.height=554,frames=[]
  renderer.setSize(920,680)
  function figure(center,span,x,y,w,h){
    camera.position.copy(center).add(new T.Vector3(0,0,4))
    camera.left=-span*w/h/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-span/2
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    g.drawImage(renderer.domElement,x,y,w,h)
  }
  const card=(x,y,w,h,r)=>{
    g.beginPath()
    g.roundRect(x,y,w,h,r)
    g.fill()
  }
  const n=combo.frames/2
  for(let i=0;i<n;i++){
    const t=i/n,current=action(combo,t).index
    sampleMotion(c,s,combo.id,t)
    g.fillStyle='#13131f'
    g.fillRect(0,0,width,height)
    const gradient=g.createLinearGradient(380,0,560,467)
    gradient.addColorStop(0,'#26233e')
    gradient.addColorStop(.63,'#544476')
    gradient.addColorStop(1,'#2b2843')
    g.fillStyle=gradient
    card(12,12,936,460,18)
    g.fillStyle='#18152a6b'
    g.strokeStyle='#c2aaff73'
    g.beginPath();g.ellipse(476,441,202,15,0,0,2*Math.PI);g.fill();g.stroke()
    c.root.rotation.y=Math.PI-(knives?-.83:claws?-.71:boxing?-1.03:defense?.83:1.11)
    if(knives)figure(new T.Vector3(-.14,.91,0),2.08,16,14,730,452)
    else if(claws)figure(new T.Vector3(-.12,.946,0),2.18,16,14,730,452)
    else if(boxing)figure(new T.Vector3(-.14,.86,0),1.96,16,14,730,452)
    else if(spear)figure(new T.Vector3(-.57,.91,0),2.08,16,14,730,452)
    else if(defense)figure(new T.Vector3(-.64,.91,0),2.08,16,14,730,452)
    else figure(new T.Vector3(-.84,.821,0),1.92,16,14,730,452)
    g.fillStyle='#cebcff'
    g.font='800 23px "Space Grotesk Variable"'
    g.textAlign='left'
    g.fillText('NOVA',37,56)
    g.font='700 21px "Manrope Variable"'
    g.fillStyle='#faf8ff'
    g.fillText(knives?'Ножи  /  Обратный хват':claws?'Когти  /  Уклон, отбив и серия атак':boxing?'Кастеты  /  Защита и серия ударов':spear?'Копьё  /  Защита и ответ':defense?'Рапира  /  Защита и ответ':'Рапира',127,56)
    g.save()
    g.fillStyle='#1f1b33'
    card(704,28,228,250,14)
    g.clip()
    c.root.rotation.y=Math.PI-(knives?.12:claws?.035:.32)
    const center=c.rig.motion.b.C_Head.localToWorld(new T.Vector3(0,.084,-.064))
    figure(center,.374,704,28,228,250)
    g.restore()
    g.font='700 17px "Manrope Variable"'
    g.textAlign='center'
    combo.parts.forEach((a,j)=>{
      const w=944/combo.parts.length,x=12+j*w
      g.fillStyle=j===current?'#bba0ff':'#292638'
      card(x,485,w-8,52,10)
      g.fillStyle=j===current?'#211834':'#e2daf8'
      g.fillText(a.label,x+(w-8)/2,517,w-17)
    })
    frames.push(canvas.toDataURL('image/webp',.93).split(',')[1])
  }
  return {frames,width,height}
 },{defense,spear,boxing,claws,knives})
 const out=await animatedWebp(data.frames,data.width,data.height,30)
 fs.writeFileSync(knives?'preview-knives.webp':claws?'preview-claws.webp':boxing?'preview-boxing.webp':spear?'preview-spear.webp':defense?'preview-rapier-defense.webp':'preview-rapier-attacks.webp',out)
 await sharp(out,{page:Math.floor(data.frames.length*.82)}).png().toFile(knives?'/tmp/knives-example.png':claws?'/tmp/claws-example.png':boxing?'/tmp/boxing-example.png':spear?'/tmp/spear-example.png':'/tmp/rapier-example.png')
}
