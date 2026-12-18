import sharp from 'sharp'
import {animatedWebp} from './animated-webp.mjs'
export default async function(p,fs){
 const data=JSON.parse(fs.readFileSync('NOVA-run.json'))
 const width=640,height=720
 const frames=await p.evaluate(async({data,width,height})=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-1.04*width/height,1.04*width/height,1.88,-.2,.01,5)
  camera.position.z=3
  const sky=await new T.TextureLoader().loadAsync('/sky.png')
  sky.colorSpace=T.SRGBColorSpace
  sky.repeat.x=.72
  sky.offset.x=.20
  scene.background=sky
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  const light=new T.DirectionalLight(0xffddda,2.1)
  light.position.set(-2,3,4)
  scene.add(light)
  const disc=new T.Mesh(new T.RingGeometry(.522,.529,96),new T.MeshBasicMaterial({color:0xc9aeff,transparent:true,opacity:.8}))
  disc.position.set(0,0,-.8)
  disc.scale.y=.148
  scene.add(disc)
  const shade=new T.Mesh(new T.CircleGeometry(.51,96),new T.MeshBasicMaterial({color:0x432d77,transparent:true,opacity:.47}))
  shade.position.set(0,0,-.79)
  shade.scale.y=.148
  scene.add(shade)
  renderer.setSize(width,height)
  const frames=[]
  await c.set(data)
  c.root.rotation.y=Math.PI-.57
  for(let i=0;i<data.score.frames;i+=2){
    sampleMotion(c,data,'custom',i/data.score.frames)
    renderer.render(scene,camera)
    frames.push(renderer.domElement.toDataURL('image/webp',.92).split(',')[1])
  }
  renderer.dispose()
  return frames
 },{data,width,height})
 const out=await animatedWebp(frames,width,height,30)
 fs.writeFileSync('preview-run.webp',out)
 await sharp(out,{page:28}).png().toFile('/tmp/run-frame.png')
 console.log(frames.length,out.length)
}
