import {animatedWebp} from './animated-webp.mjs'
import sharp from 'sharp'
export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {rangedMoves}=await import('/src/ranged.js')
  const {seriesClip,action}=await import('/src/fencing.js')
  const {arsenal}=await import('/src/weapons.js')
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const width=1220,height=380,n=144
  renderer.setSize(464,510)
  const frames=Array.from({length:n},()=>{
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
    canvas.width=width;canvas.height=height
    g.fillStyle='#141423';g.fillRect(0,0,width,height)
    return g
  })
  for(let weapon=6;weapon<=10;weapon++){
    const i=weapon-6,x=12+i*241
    const moves=rangedMoves.filter(m=>m.weapon===weapon)
    const combo=seriesClip([moves[[0,1,0,0,1][i]],moves[4],moves[6],moves[3]].map(a=>a.id))
    const s={...initial,weapon}
    await c.set(s)
    const yaw=[.87,-.99,.89,-1.03,-1.07][i]
    c.root.rotation.y=Math.PI+yaw
    const span=[2.1,1.91,1.99,2.22,2.37][i]
    camera.position.set([.19,-.2,.22,-.31,-.23][i],span*255/464-.117,4)
    camera.left=-span/2;camera.right=span/2;camera.top=span*255/464;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    for(const [j,g] of frames.entries()){
      const t=j/n,current=action(combo,t).index
      sampleMotion(c,s,combo.id,t)
      renderer.render(scene,camera)
      const grad=g.createLinearGradient(x,15,x+100,405)
      grad.addColorStop(0,'#26253e');grad.addColorStop(.64,i%2?'#4c406d':'#3e446e');grad.addColorStop(1,'#26213f')
      g.fillStyle=grad;g.beginPath();g.roundRect(x,12,232,356,16);g.fill()
      g.fillStyle='#f7f4ff';g.textAlign='center';g.font='800 22px "Manrope Variable"'
      g.fillText(arsenal[weapon][0],x+116,50)
      g.strokeStyle='#b8aaff88';g.fillStyle='#18152977'
      g.beginPath();g.ellipse(x+116,303-27.5/span,85,9,0,0,2*Math.PI);g.fill();g.stroke()
      g.drawImage(renderer.domElement,x,48,232,255)
      g.fillStyle='#201c37';g.beginPath();g.roundRect(x+10,313,212,44,10);g.fill()
      g.fillStyle=combo.parts[current].family==='guard'?'#7aeedf':'#ddcaff';g.font='700 18px "Manrope Variable"'
      g.fillText(combo.parts[current].label,x+116,341,196)
    }
  }
  return {width,height,frames:frames.map(g=>g.canvas.toDataURL('image/webp',.9).split(',')[1])}
 })
 const out=await animatedWebp(data.frames,data.width,data.height,25)
 fs.writeFileSync('preview-ranged.webp',out)
 await sharp(out,{page:15}).png().toFile('/tmp/ranged-preview.png')
}
