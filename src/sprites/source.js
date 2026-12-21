import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readSprites} from './recipe.js'

// One animation mixer per imported model. Leave the editor scene and its
// lights, poses, morph targets and undo history completely separate.
export async function readSource(buffer,json,name,settings){
  if(json.buffers?.some(b=>b.uri!=null)||json.images?.some(b=>b.uri!=null))
    throw Error('Упакуйте текстуры и буферы внутрь GLB')
  if(json.extensionsUsed?.some(k=>['EXT_mesh_gpu_instancing','KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(k)))
    throw Error('Нужен GLB без инстансов и сжатия Draco, Meshopt или KTX2')
  if(json.nodes?.length>6000||json.animations?.length>128||json.images?.length>128||
    json.accessors?.some(a=>!Number.isSafeInteger(a.count)||a.count<1||a.count>10000000))
    throw Error('Слишком сложная модель GLB')
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(!url.startsWith('blob:'))throw Error('Для GLB доступны только встроенные ресурсы')
    return url
  })
  let missing=false
  manager.onError=()=>{missing=true}
  const {scene:model,animations}=await new GLTFLoader(manager).parseAsync(buffer,'')
  const mixer=new T.AnimationMixer(model),scene=new T.Scene(),root=new T.Group()
  const assets=new Set()
  let vertices=0,unsupported=false
  model.traverse(o=>{
    if(o.isLight)o.visible=false
    if(o.isLine||o.isPoints||o.isInstancedMesh)unsupported=true
    if(!o.isMesh)return
    if(Array.isArray(o.material)||!o.geometry.attributes.position)unsupported=true
    vertices+=o.geometry.attributes.position?.count||0
    assets.add(o.geometry)
    for(const material of [o.material].flat()){
      assets.add(material)
      for(const value of Object.values(material))if(value?.isTexture)assets.add(value)
    }
    o.frustumCulled=false
    if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals()
  })
  function dispose(){
    mixer.stopAllAction()
    mixer.uncacheRoot(model)
    for(const a of assets){a.dispose();if(a.isTexture)a.image?.close?.()}
  }
  try{
    if(missing)throw Error('Не удалось загрузить текстуры GLB')
    if(!vertices||unsupported)throw Error('Выберите GLB с треугольными сетками')
    if(vertices>1500000)throw Error('В модели больше 1,5 млн вершин')
    model.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model,true)
    const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3())
    const span=Math.max(size.x,size.y,size.z)
    if(!Number.isFinite(span)||span<=0)throw Error('Пустая геометрия GLB')
    const scale=1.8/span
    root.scale.setScalar(scale)
    root.position.set(-center.x,-bounds.min.y,-center.z).multiplyScalar(scale)
    root.add(model)
    scene.add(root,new T.HemisphereLight(0xfffaff,0xafabff,2))
    const key=new T.DirectionalLight(0xffddda,2.1)
    key.position.set(-2,3,4)
    scene.add(key)
    const clips=[{id:'Neutral',label:'Исходная поза',duration:0}]
    const actions=new Map()
    for(const [i,anim] of animations.entries()){
      if(!Number.isFinite(anim.duration)||anim.duration<=0||!anim.tracks.length)continue
      const label=anim.name?.slice(0,100)||'Клип '+(i+1),id='glb_'+i
      clips.push({id,label,duration:anim.duration,loop:/loop|cycle/i.test(label)})
      actions.set(id,mixer.clipAction(anim).setLoop(T.LoopOnce,1))
    }
    function sample(f){
      mixer.stopAllAction()
      const a=actions.get(f.clip)
      if(a){
        a.reset().play()
        a.clampWhenFinished=true
        a.time=f.sample_time_seconds
        mixer.update(0)
      }
      root.updateMatrixWorld(true)
    }
    const p=readSprites({cycle:'auto',...(settings||{clips:[(clips[1]||clips[0]).id]}),headScale:100,handScale:100,hipScale:100})
    if(!p.clips.length||p.clips.some(id=>!clips.some(c=>c.id===id)))throw Error('В GLB отсутствует выбранный клип')
    return {scene,character:{root},sampleExternal:sample,dispose,clips,name,buffer,p,prev:[],next:[]}
  }catch(e){dispose();throw e}
}
