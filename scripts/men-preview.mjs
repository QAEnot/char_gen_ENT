import {unzipSync} from 'three/addons/libs/fflate.module.js'
import {animatedWebp} from './animated-webp.mjs'
import sharp from 'sharp'

// Load the packed GLBs directly. This checks the actual glTF skin, animation
// tracks and expressions independently of NOVA's project settings.
export default async function(p,fs){
  const version=JSON.parse(fs.readFileSync('package.json')).version
  const files=unzipSync(fs.readFileSync('dist/NOVA-'+version+'-men.zip'))
  const width=1400,height=560,frames=[],fps=24,count=4*fps
  await p.evaluate(async({width,height})=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
    const w=width/5,h=height-54
    r.setSize(w,h)
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=width;canvas.height=height
    const models=[]
    window.addModel=async data=>{
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
      const mixer=new T.AnimationMixer(scene)
      mixer.clipAction(animations[0]).play()
      const light=new T.DirectionalLight(0xfffaff,.6)
      light.position.set(-2,3,4)
      scene.add(light,new T.HemisphereLight(0xffffff,0xaaaaff,2.1))
      const i=models.length
      scene.rotation.y=[-.18,.51,-.25,-.57,.05][i]
      const span=[2.19,2.21,2.22,2.22,2.35][i]
      const camera=new T.OrthographicCamera(-span*w/h/2,span*w/h/2,span/2,-span/2,.01,12)
      camera.position.set(0,span*.443,4)
      const hand=scene.getObjectByName('J_Bip_R_Hand')
      const v=new T.Vector3(),start=hand.getWorldPosition(v.clone())
      let movement=0
      for(let j=0;j<20;j++){
        mixer.setTime(animations[0].duration*j/20)
        scene.updateMatrixWorld(true)
        scene.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))throw Error(o.name)})
        movement=Math.max(movement,hand.getWorldPosition(v).distanceTo(start))
      }
      if(!(movement>.001))throw Error('Stationary hand in '+animations[0].name)
      models.push({scene,camera,mixer,duration:animations[0].duration})
      return [animations[0].name,movement]
    }
    window.frameAt=t=>{
      models.forEach(({scene,camera,mixer,duration},i)=>{
        mixer.setTime(duration*t*[1,3,1,5,1][i])
        r.render(scene,camera)
        const x=i*w
        const bg=ctx.createLinearGradient(0,0,0,h)
        bg.addColorStop(0,['#333956','#53415e','#293c61','#693c54','#254351'][i])
        bg.addColorStop(1,'#181726')
        ctx.fillStyle=bg;ctx.fillRect(x,0,w,height)
        ctx.fillStyle='#100f1c99'
        ctx.beginPath();ctx.ellipse(x+w/2,h*.94,83,10,0,0,Math.PI*2);ctx.fill()
        ctx.drawImage(r.domElement,x,0)
        ctx.font='bold 22px Manrope Variable, sans-serif'
        ctx.textAlign='center'
        ctx.fillStyle='#eeeaff'
        ctx.fillText(['Рэн','Хару','Кай','Дайчи','Сора'][i],x+w/2,h+28)
      })
      return canvas.toDataURL('image/webp',.94).split(',')[1]
    }
  },{width,height})
  for(const [name,bytes] of Object.entries(files))if(name.endsWith('.glb')){
    console.log(name,await p.evaluate(data=>window.addModel(data),Buffer.from(bytes).toString('base64')))
  }
  for(let i=0;i<count;i++){
    const frame=await p.evaluate(t=>window.frameAt(t),i/count)
    if(i===46)await sharp(Buffer.from(frame,'base64')).resize(950).toFile('/tmp/men-animated.png')
    frames.push(frame)
  }
  fs.writeFileSync('dist/NOVA-'+version+'-men.webp',await animatedWebp(frames,width,height,fps))
}
