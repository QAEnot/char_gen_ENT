import * as T from 'three'
import {fabricMasks} from '../wardrobe'
import {weaponMetals} from '../weapons'
import {hasMaterials,needsNormals} from './recipe.js'
import {paintGroup} from './materials.js'
import {sampleMotion,library} from '../motion'
import {customClip} from '../keyframes'
import {layout,weaponOf} from '../reel'
import {seriesClip,seriesKey} from '../fencing'

export function availableClips(view){
  const s=view.state
  const clips=[{id:'Neutral',label:view.motion?'Текущий кадр':'Текущая поза',duration:0}]
  if(s.score&&(!weaponOf(s)||weaponOf(s)===s.weapon)){
    clips.push({...customClip(s.score),loop:s.score.cyclic})
    if(s.reel)clips.push(layout(s))
  }
  const combo=seriesClip(s[seriesKey(s.weapon)])
  if(combo?.weapon===s.weapon)clips.push(combo)
  for(const c of library){
    if(c.weapon&&c.weapon!==s.weapon||s.weapon&&['magic','states'].includes(c.group))continue
    clips.push({...c,loop:!c.weapon})
  }
  if(view.motion&&!clips.some(c=>c.id===view.motion.id))clips.push(view.motion)
  return clips
}

const vertexShader=`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform bool ground;
out vec2 tex;
out vec3 n;
out float metres;
#ifdef TRACK
out vec3 anchor;
uniform vec3 restScale;
#endif
void main(){
#ifdef TRACK
  anchor=position*restScale;
#endif
  #include <beginnormal_vertex>
  #include <morphinstance_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 world=modelMatrix*vec4(transformed,1.);
  if(ground){
    world.xz+=world.y*vec2(.45,-.25);
    world.y=0.;
  }
  vec4 pos=viewMatrix*world;
  gl_Position=projectionMatrix*pos;
  n=normalMatrix*objectNormal;
  tex=uv;
  metres=-pos.z;
}`
const fragmentShader=`
in vec2 tex;
in vec3 n;
in float metres;
#ifdef TRACK
in vec3 anchor;
#endif
uniform sampler2D diffuseMap, mask;
uniform bool mapped;
uniform float threshold, surface, garment, materialCode, rightEye, lip;
uniform vec3 glow;
layout(location=0) out vec4 labels;
layout(location=1) out vec4 normals;
layout(location=2) out vec4 emissions;
layout(location=3) out vec4 materials;
vec2 encode16(float code){return vec2(mod(code,256.),floor(code/256.))/255.;}
void main(){
  if(mapped && texture(diffuseMap,tex).a<threshold)discard;
  float id=(garment>0. && texture(mask,tex).r>.5)?garment:surface;
  if(rightEye>0. && tex.x<.5)id=rightEye;
  if(lip>0. && length((tex*768.-vec2(384.,579.))/vec2(37.,5.))<1.)id=lip;
  labels=vec4(encode16(id),encode16(1.+round(clamp((metres-.05)/16.,0.,1.)*65534.)));
  normals=vec4(normalize(n)*(gl_FrontFacing?.5:-.5)+.5,1.);
  emissions=vec4(glow*.25,1.);
#ifdef TRACK
  // The fourth attachment is free: each surface has one material code.
  // Store signed local positions as three 10-bit circular coordinates.
  vec3 cell=mod(floor(anchor+.5),1024.);
  vec3 high=floor(cell/256.);
  materials=vec4(mod(cell,256.),dot(high,vec3(1.,4.,16.)))/255.;
#else
  materials=vec4(encode16(materialCode),0.,1.);
#endif
}`

function region(mesh){
  const name=mesh.material.name||''
  for(let o=mesh;o;o=o.parent){
    if(o.name.startsWith('NOVA_Weapon'))return 'weapon'
    if(o.name==='HairLocks')return 'hair'
  }
  if(/EyeIris|EyeHighlight/.test(name))return 'eyes'
  if(/Eyeline|Eyelash|Brow|Mouth/.test(name))return 'features'
  if(/HAIR|Hair/.test(name))return 'hair'
  if(/SKIN|Eye/.test(name))return 'skin'
  return /CLOTH|NOVA_Boots|NOVA_Cuffs/.test(name+mesh.name)?'clothing':'accessory'
}
const parts={EyeIris:'iris',EyeHighlight:'glint',FaceEyeline:'lash',FaceEyelash:'lash',
  FaceBrow:'brow',FaceMouth:'mouth',EyeWhite:'white',EyeExtra:'white',Face_00_SKIN:'face'}
function surfaces(root,portrait,tracking,paint,external){
  const list=[],regions=[],materials=[],codes=new Map()
  root.traverse(o=>{
    if(!o.isMesh)return
    const m=o.material,index=list.length,group=region(o),mask=fabricMasks.get(o)
    const part=portrait&&Object.keys(parts).find(k=>m.name.includes(k))
    const eye=part&&group==='eyes'
    const add=(kind,side)=>regions.push({id:regions.length+1,mesh_index:index,surface:0,region:kind,
      ...(part?{feature:parts[part]}:{}),...(eye?{side}:{}),
      protected_region:kind==='eyes'?'eyes':kind==='weapon'?'weapon':''})
    const id=add(group,'left'),garment=mask?add('clothing'):0,rightEye=eye?add(group,'right'):0
    // Closed lips live on the shared face atlas, distinct from the mouth cavity.
    const lip=parts[part]==='face'?add('skin'):0
    if(lip)regions[lip-1].feature='lip'
    if(!codes.has(m)){
      codes.set(m,materials.length+1)
      materials.push({id:materials.length+1,name:m.name||o.name,default_material:false,surfaces:[]})
    }
    const code=codes.get(m)
    if(paint)for(let k=id-1;k<regions.length;k++){
      const r=regions[k]
      const kind=paintGroup(r,m,o.name,external,weaponMetals.has(m))
      if(kind)r.paint=kind
      if(kind==='metal'&&['RapierBlade','RapierPoint'].includes(o.name))r.blade=true
    }
    if(tracking)for(let k=id-1;k<regions.length;k++){
      regions[k].material=code
      if(group==='weapon'&&['RapierBlade','RapierPoint','RapierRidge','SpearShaft'].includes(o.name))
        regions[k].stroke=o.name==='SpearShaft'?'shaft':'blade'
    }
    materials[code-1].surfaces.push({mesh_index:index,surface:0})
    const uniforms={lip,rightEye,mapped:!!m.map,diffuseMap:m.map||null,mask:mask||null,threshold:m.alphaTest||.08,
      glow:m.emissive?.clone().multiplyScalar(m.emissiveIntensity??1)||new T.Color(0),surface:id,garment,materialCode:code,ground:false}
    if(tracking)uniforms.restScale=new T.Vector3()
    const data=new T.ShaderMaterial({vertexShader,fragmentShader,glslVersion:T.GLSL3,side:m.side,defines:tracking?{TRACK:1}:{},
      uniforms:Object.fromEntries(Object.entries(uniforms).map(([k,value])=>[k,{value}]))})
    list.push({mesh:o,source:m,data})
  })
  return {list,regions,materials}
}

function snapshot(root){
  const items=[]
  root.traverse(o=>items.push([o,o.position.clone(),o===root?o.rotation.clone():o.quaternion.clone(),o.scale.clone(),o.visible,o.morphTargetInfluences?.slice()]))
  return ()=>{
    for(const [o,pos,q,s,visible,face] of items){
      o.position.copy(pos);(o===root?o.rotation:o.quaternion).copy(q);o.scale.copy(s);o.visible=visible
      if(face)for(let i=0;i<face.length;i++)o.morphTargetInfluences[i]=face[i]
    }
    root.updateMatrixWorld(true)
  }
}
function basis(angle,tilt){
  const a=angle*Math.PI/180
  const z=new T.Vector3(Math.sin(a)*Math.cos(tilt),Math.sin(tilt),Math.cos(a)*Math.cos(tilt))
  const x=new T.Vector3(Math.cos(a),0,-Math.sin(a))
  return {x,y:new T.Vector3().crossVectors(z,x),z}
}

// A fixed projection and ground pivot across every take. Include the weapon
// extremities, accessories and projected shadow in the animated bounds.
export function capture(view,p,plan){
  const {scene,renderer,character,state}=view,root=character.root
  const restorePose=view.sampleExternal?()=>view.sampleExternal({clip:'Neutral'}):snapshot(root)
  const {rig}=character
  const hips=rig?.body.children[0].geometry.attributes.position
  const original=!hips||p.hipScale===100?null:hips.array.slice()
  const b=rig?.motion.b
  const scales=rig?[rig.head,b.L_Hand,b.R_Hand].map(o=>[o,o.scale.clone()]):[]
  const props=new Map()
  function resetScales(){
    for(const [o,s] of scales)o.scale.copy(s)
    for(const [o,s] of props)o.scale.copy(s)
  }
  function restore(){
    if(original){
      hips.array.set(original)
      hips.needsUpdate=true
    }
    restorePose()
  }
  const head=!view.sampleExternal&&(p.art?.face||p.art?.hair)&&character.face
  const tracking=p.style==='pixel'&&p.stabilize&&p.tracking&&plan.clips.some(c=>c.frames_per_direction>=3)
  const paint=hasMaterials(p),lighting=needsNormals(p)
  const {list,regions,materials}=surfaces(root,head&&p.art.face,tracking,paint,!!view.sampleExternal)
  let calibrated=false
  const shadow=p.maps.includes('shadow'),tilt=shadow?12:0
  const axes=plan.directions.map(a=>basis(a,tilt*Math.PI/180))
  const w=p.width*p.oversample,h=p.height*p.oversample
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace})
  const data=new T.WebGLRenderTarget(w,h,{count:4})
  const camera=new T.OrthographicCamera(-1,1,1,-1,.05,16.05)
  const [px,py]=plan.pivot
  const crop=camera.clone()
  let detail,labels
  // Head-local axes in output pixels. Do not frame from hair bounds:
  // swinging braids, hats and offscreen locks would move the highlights.
  function projectHead(a,m,result){
    const matrix=head.face.matrixWorld
    const up=new T.Vector3().setFromMatrixColumn(matrix,1)
    const scale=up.length()/m
    up.normalize()
    const origin=head.pivot.clone().applyMatrix4(matrix)
    const x=px+origin.dot(a.x)/m,y=py-origin.dot(a.y)/m
    const iris=parseInt(state.iris.slice(1),16)
    const right=state.splitIris?parseInt(state.irisRight.slice(1),16):iris
    result.guide=new Float32Array([x,y,scale,up.dot(a.x),-up.dot(a.y),iris,right])
    if(!p.art.face)return
    const center=head.pivot.clone().add(new T.Vector3(0,.05,-.075)).applyMatrix4(matrix)
    const side=Math.ceil(scale*.26)+2
    const q=Math.min(32,Math.floor(144/side))
    if(q<=p.oversample)return
    const left=Math.round(px+center.dot(a.x)/m-side/2)
    const top=Math.round(py-center.dot(a.y)/m-side/2)
    result.rect=new Int32Array([left,top,side,q])
    crop.copy(camera)
    crop.left=(left-px)*m;crop.right=crop.left+side*m
    crop.top=(py-top)*m;crop.bottom=crop.top-side*m
    crop.updateProjectionMatrix()
    const size=side*q
    detail??=new T.WebGLRenderTarget(size,size,{colorSpace:T.SRGBColorSpace})
    labels??=new T.WebGLRenderTarget(size,size,{count:4})
    detail.setSize(size,size);labels.setSize(size,size)
    // Keep every occluder in the scene, including hands and weapons.
    renderer.setRenderTarget(detail)
    renderer.render(scene,crop)
    result.face_color=read(detail)
  }
  if(original){
    const y=rig.bone('Hips').userData.rest.y
    for(let i=0;i<original.length;i+=3){
      const offset=(original[i+1]-y+.05)/.145
      hips.array[i]*=1+(p.hipScale/100-1)*Math.exp(-offset*offset)
    }
    hips.needsUpdate=true
  }
  let pixel=0
  // Keep the bevels wider than a source sample even edge-on. The point
  // still tapers to zero. Colour and auxiliary passes share this geometry.
  const blades=p.style==='pixel'&&p.protect
    ?list.filter(({mesh})=>['RapierBlade','RapierPoint'].includes(mesh.name)):[]
  function bladeGeometry(mesh,metres){
    const geo=mesh.geometry.clone(),pos=geo.attributes.position
    const scale=mesh.getWorldScale(new T.Vector3())
    const min=Math.min(.022,.85*metres/p.oversample)
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z)
      if(!r)continue
      pos.setX(i,x*Math.max(1,min/(r*Math.abs(scale.x))))
      pos.setZ(i,z*Math.max(1,min/(r*Math.abs(scale.z))))
    }
    geo.computeVertexNormals()
    return geo
  }
  const v=new T.Vector3(),ground=new T.Vector3()
  function pose(f){
    if(view.sampleExternal)return view.sampleExternal(f)
    resetScales()
    if(f.clip==='Neutral')restorePose()
    else sampleMotion(character,state,f.clip,f.progress)
    for(const [o,s] of scales)o.scale.copy(s).multiplyScalar((o===rig.head?p.headScale:p.handScale)/100)
    for(const o of character.props||[]){
      props.set(o,o.scale.clone())
      o.scale.multiplyScalar(100/p.handScale)
    }
    root.rotation.set(0,Math.PI,0)
    root.updateMatrixWorld(true)
  }
  function include(point,axis){
    const y=point.dot(axis.y)
    pixel=Math.max(pixel,Math.abs(point.dot(axis.x))/Math.min(px,p.width-px),y/py,-y/(p.height-py))
  }
  function measure(f){
    pose(f)
    for(const {mesh} of list){
      if(!mesh.visible)continue
      const {index,attributes}=mesh.geometry,count=index?.count??attributes.position.count
      const step=Math.max(1,Math.floor(count/1300))
      for(let i=0;i<count;i+=step){
        mesh.getVertexPosition(index?index.getX(i):i,v).applyMatrix4(mesh.matrixWorld)
        if(shadow)ground.set(v.x+.45*v.y,0,v.z-.25*v.y)
        for(const a of axes){
          include(v,a)
          if(shadow)include(ground,a)
        }
      }
    }
  }
  function read(rt,i=0){
    const {width:w,height:h}=rt
    const bytes=new Uint8Array(w*h*4)
    renderer.readRenderTargetPixels(rt,0,0,w,h,bytes,0,i)
    return bytes
  }
  function render(f){
    pose(f)
    const a=axes[plan.directions.indexOf(f.direction_deg)]
    const m=pixel*1.105
    if(!Number.isFinite(m)||m<=0)throw Error('Не удалось определить границы модели')
    camera.position.copy(a.z).multiplyScalar(8)
    camera.lookAt(0,0,0)
    camera.left=-px*m;camera.right=(p.width-px)*m
    camera.top=py*m;camera.bottom=-(p.height-py)*m
    camera.updateProjectionMatrix()
    const old=renderer.getRenderTarget()
    try{
      for(const entry of blades){
        entry.original=entry.mesh.geometry
        entry.widened??=bladeGeometry(entry.mesh,m)
        entry.mesh.geometry=entry.widened
      }
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      const result={color:read(target)}
      if(p.style==='pixel'){
        if(head)projectHead(a,m,result)
        for(const {mesh,data} of list){
          mesh.material=data
          data.uniforms.ground.value=false
          if(tracking&&!calibrated)data.uniforms.restScale.value.setFromMatrixScale(mesh.matrixWorld).multiplyScalar(256)
        }
        calibrated=true
        if(tracking)result.units=new Float32Array([m*256])
        function renderIds(rt,cam,prefix){
          renderer.setRenderTarget(rt)
          renderer.render(scene,cam)
          result[prefix+'ids']=read(rt)
          for(const [i,key] of ['normal','emission','material_id'].entries()){
            if(tracking&&key==='material_id')result[prefix+'anchors']=read(rt,i+1)
            else if(p.maps.includes(key)||lighting&&key==='normal')result[prefix+key]=read(rt,i+1)
          }
        }
        if(result.rect)renderIds(labels,crop,'face_')
        renderIds(data,camera,'')
        if(shadow){
          for(const {data} of list)data.uniforms.ground.value=true
          renderer.render(scene,camera)
          result.shadow=read(data)
        }
      }
      return result
    }finally{
      for(const entry of blades)if(entry.original)entry.mesh.geometry=entry.original
      for(const {mesh,source} of list)mesh.material=source
      renderer.setRenderTarget(old)
    }
  }
  return {measure,render,regions,materials,restore,
    framing:()=>({ground_world:[0,0,0],pivot:plan.pivot,base_yaw_deg:0,elevation_deg:tilt,vertical_metres:pixel*1.105*p.height}),
    dispose(){
      target.dispose();data.dispose()
      detail?.dispose();labels?.dispose()
      for(const entry of blades)entry.widened?.dispose()
      for(const item of list)item.data.dispose()
    }}
}
