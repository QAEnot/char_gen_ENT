import {animatedWebp} from './animated-webp.mjs'
import sharp from 'sharp'
export default async function(p,fs){
 for(const clip of process.argv[3]?[process.argv[3]]:['walk','run','dance','wave']){
  const {frames,width,height,fps}=await p.evaluate(async clip=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {arsenal}=await import('/src/weapons.js')
    const {sampleMotion,motions}=await import('/src/motion.js')
    const motion=motions.find(m=>m.id===clip)
    const n=Math.round(motion.duration*25),fps=n/motion.duration
    const w=260,h=326,width=w*5+12,height=h*2+72
    const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8)
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
    const key=new T.DirectionalLight(0xffddda,2.1)
    key.position.set(-2,3,4)
    scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),key,c.root)
    const frames=Array.from({length:n},()=>{
      const canvas=document.createElement('canvas')
      canvas.width=width
      canvas.height=height
      const g=canvas.getContext('2d',{alpha:false})
      g.fillStyle='#141321'
      g.fillRect(0,0,width,height)
      g.font='800 24px "Manrope Variable"'
      g.fillStyle='#c2aaff'
      g.fillText('NOVA',21,40)
      g.fillStyle='#f6f1ff'
      g.fillText(motion.label,122,40)
      g.textAlign='center'
      for(let j=0;j<10;j++){
        const x=12+j%5*w,y=61+Math.floor(j/5)*h
        const hue=[258,220,323,255,214][j%5]
        const sky=g.createLinearGradient(x,y,x+40,y+305)
        sky.addColorStop(0,'hsl('+hue+', 26%, 20%)')
        sky.addColorStop(.72,'hsl('+hue+', 28%, 36%)')
        sky.addColorStop(1,'#242135')
        g.fillStyle=sky
        g.beginPath()
        g.roundRect(x,y,w-12,h-12,12)
        g.fill()
        g.font='700 18px "Manrope Variable"'
        g.fillStyle='#f1edfc'
        g.fillText(arsenal[j+1][0],x+124,y+296)
        g.strokeStyle='#c4abf775'
        g.fillStyle='#14111f4d'
        g.beginPath()
        g.ellipse(x+124,y+255,86,10,0,0,Math.PI*2)
        g.fill()
        g.stroke()
      }
      return g
    })
    renderer.setSize(372,405)
    for(let id=1;id<=10;id++){
      const s={...initial,weapon:id}
      await c.set(s)
      const moving=clip==='walk'||clip==='run'
      const yaw=(moving?[0,-.64,-.59,-.84,.18,-.34,-.51,-.8,.94,.87,-.86]:
        [0,-.16,-.32,-.63,.19,-.37,.17,-.55,.47,.29,-.51])[id]
      c.root.rotation.y=Math.PI+yaw
      let span=id===1?2.36:id===2?2.49:id===9?2.21:2.08
      let cx=id===1?-.29:id===2?-.12:id===9?.17:id===10?-.14:id===7?-.09:0
      const bounds=new T.Box3(new T.Vector3(-.44,0,-.25),new T.Vector3(.44,1.74,.25))
      for(let j=0;j<n;j++){
        sampleMotion(c,s,clip,j/n)
        c.root.updateMatrixWorld(true)
        for(const prop of c.props)bounds.expandByObject(prop,true)
      }
      const {min,max}=bounds
      span=Math.max(span,(max.y+.05)*270/255,(max.x-min.x+.11)*270/248)
      const half=span*124/270-.05
      cx=T.MathUtils.clamp(cx,max.x-half,min.x+half)
      camera.left=-span*124/270
      camera.right=-camera.left
      camera.top=span*255/270
      camera.bottom=camera.top-span
      camera.position.set(cx,0,4)
      camera.updateProjectionMatrix()
      for(const [j,g] of frames.entries()){
        sampleMotion(c,s,clip,j/n)
        renderer.render(scene,camera)
        g.drawImage(renderer.domElement,12+(id-1)%5*w,61+Math.floor((id-1)/5)*h,248,270)
      }
    }
    await c.set(initial)
    renderer.dispose()
    return {frames:frames.map(g=>g.canvas.toDataURL('image/webp',.9).split(',')[1]),width,height,fps}
  },clip)
  const out=await animatedWebp(frames,width,height,fps)
  fs.writeFileSync('preview-armed-'+clip+'.webp',out)
  await sharp(out,{page:Math.floor(frames.length*.38)}).png().toFile('/tmp/preview-'+clip+'.png')
  console.log(clip,frames.length,out.length)
 }
}
