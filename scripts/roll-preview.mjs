import {animatedWebp} from './animated-webp.mjs'
import sharp from 'sharp'

export default async function(p,fs){
 const data=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {rangedMoves}=await import('/src/ranged.js')
  const {arsenal}=await import('/src/weapons.js')
  const clips=rangedMoves.filter(a=>a.rollGuard)
  const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const key=new T.DirectionalLight(0xffddda,2.1)
  key.position.set(-2,3,4)
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2),key)
  const width=928,height=752
  renderer.setSize(896,640)
  const frames=Array.from({length:clips[0].frames},()=>{
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
    canvas.width=width;canvas.height=height
    g.fillStyle='#10101f';g.fillRect(0,0,width,height)
    return g
  })
  for(const [i,a] of clips.entries()){
    const s={...initial,weapon:a.weapon}
    await c.set(s)
    const x=12+(i%2)*456,y=12+Math.floor(i/2)*368
    const yaw=[1.05,-1.23,1.32,-1.04][i]
    c.root.rotation.y=Math.PI+yaw
    const span=2.49
    camera.position.set(0,.82,4)
    camera.left=-span/2;camera.right=span/2;camera.top=span*160/448;camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    for(const [j,g] of frames.entries()){
      sampleMotion(c,s,a.id,j/a.frames)
      renderer.render(scene,camera)
      const grad=g.createLinearGradient(x,y,x+64,y+370)
      grad.addColorStop(0,'#26253e');grad.addColorStop(.72,i%2?'#544476':'#38466f');grad.addColorStop(1,'#242137')
      g.fillStyle=grad;g.beginPath();g.roundRect(x,y,448,360,16);g.fill()
      g.textAlign='left';g.font='800 20px "Manrope Variable"';g.fillStyle='#f6f5ff'
      g.fillText(arsenal[a.weapon][0],x+20,y+32)
      g.strokeStyle='#c9c1ff44';g.beginPath();g.moveTo(x+10,y+334);g.lineTo(x+438,y+334);g.stroke()
      const hip=c.rig.motion.b.C_Hips.getWorldPosition(new T.Vector3())
      g.fillStyle='#11102866';g.beginPath();g.ellipse(x+224+hip.x*120,y+334,82,9,0,0,2*Math.PI);g.fill()
      g.drawImage(renderer.domElement,x,y+26,448,320)
      g.fillStyle='#92eee2';g.fillRect(x+12,y+351,424*(j+1)/frames.length,2)
    }
  }
  return {width,height,frames:frames.map(g=>g.canvas.toDataURL('image/webp',.94).split(',')[1])}
 })
 const out=await animatedWebp(data.frames,data.width,data.height,30)
 fs.writeFileSync('preview-roll.webp',out)
 await sharp(out,{page:51}).png().toFile('/tmp/roll-preview.png')
}
