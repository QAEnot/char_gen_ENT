import {photoUniforms} from './photo-light'
import {sculptFace} from './face'
import {physique,shapeLimbs} from './physique'
import {faceSource,male} from './data'
import {bindPectorals,skinHair,linkHair,sweepHair} from './rigging'
import {hairSource,hairTint,attachLocks} from './hair'
import {asset} from './assets'
import * as T from 'three'
import {bindMotion,resetMotion,staticPose,ground} from './motion'
import {equip,freeLeft} from './weapons'
import {fitWeapon} from './weapon-poses'
import {updateJoints} from './joints'
import {tint,silverHair} from './tint'
import {prepareWardrobe,modular,modularStart,menswear,menswearStart} from './wardrobe'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const rad = Math.PI / 180
const loader = new GLTFLoader()
const shared = []
const original = new WeakMap()
const rest = attr => {
  if(!original.has(attr)) original.set(attr,attr.array.slice())
  return original.get(attr)
}
const color = hex=>new T.Color(hex)
const range = x=>(x-50)/50
const gaussian = x=>Math.exp(-x*x)

// Use the outfit's rig to localize the deformation in bind space. One continuous
// field keeps layers with different topology (skin, shirt, trim) aligned.
function torsoRegions(scene,positions) {
  const anchor=side=>scene.getObjectByName('J_Sec_'+side+'_Bust1').getWorldPosition(new T.Vector3())
  const chest=anchor('L').lerp(anchor('R'),.5)
  chest.y-=.009
  const pelvis=scene.getObjectByName('J_Bip_C_Hips').getWorldPosition(new T.Vector3())
  pelvis.y-=.065
  const smooth=T.MathUtils.smoothstep
  return {
    chest:region(positions,chest,(x,y,z)=> (1-smooth(Math.abs(x),.06,.165)) *
      (1-smooth(Math.abs(y),0,.135)) * smooth(-z,.014,.112)),
    // The rear field fades into the waist and thighs, leaving the front and
    // the hip joints unchanged. Include flared outer layers in the same field.
    glutes:region(positions,pelvis,(x,y,z)=> (1-smooth(Math.abs(x),.096,.228)) *
      (1-smooth(Math.abs(y),.015,.169)) * smooth(z,.004,.094))
  }
}

function region(positions,center,mask) {
  const vertices=[]
  const h=.0001
  for(let i=0;i<positions.length;i+=3) {
    const x=positions[i]-center.x, y=positions[i+1]-center.y, z=positions[i+2]
    const weight=mask(x,y,z)
    if(!weight)continue
    // Cache the gradient to transform the authored normals along with the mesh.
    const dx=(mask(x+h,y,z)-mask(x-h,y,z))/(2*h)
    const dy=(mask(x,y+h,z)-mask(x,y-h,z))/(2*h)
    const dz=(mask(x,y,z+h)-mask(x,y,z-h))/(2*h)
    vertices.push({i,x,y,weight,dx,dy,dz})
  }
  return vertices
}

function shapeRegion(rig,vertices,width,height,depth,lift,spacing=0) {
  const {position,normal}=rig.body.children[0].geometry.attributes
  const base=rest(position), normals=rest(normal)
  const matrix=new T.Matrix3(), n=new T.Vector3()
  for(const {i,x,y,weight,dx,dy,dz} of vertices) {
    const side=Math.tanh(x/.034)
    const sx=width*x+spacing*side, sy=height*y+lift
    // The torso loop has already restored X and Z from the original mesh.
    position.array[i]+=sx*weight
    position.array[i+1]=base[i+1]+sy*weight
    position.array[i+2]+=depth*weight
    if(!width&&!height&&!depth&&!lift&&!spacing) {
      normal.array.set(normals.subarray(i,i+3),i)
      continue
    }
    matrix.set(
      1+(width+spacing*(1-side*side)/.034)*weight+sx*dx, sx*dy, sx*dz,
      sy*dx, 1+height*weight+sy*dy, sy*dz,
      depth*dx, depth*dy, 1+depth*dz
    ).invert().transpose()
    n.fromArray(normals,i).applyNormalMatrix(matrix).toArray(normal.array,i)
  }
  normal.needsUpdate=true
}
function stylize(m) {
  m.userData.original=m.color.clone()
  if(m.transparent) m.alphaTest=.07
  m.map.anisotropy=4
  const soft = /Face|Eye/.test(m.name)
  m.customProgramCacheKey=()=>soft?'face':'lit'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,photoUniforms)
    shader.vertexShader='varying vec3 vLitNormal;\n'+shader.vertexShader
      .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )','#if 1')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vLitNormal=transformedNormal;')
    shader.fragmentShader='uniform vec3 novaDirection, novaKey, novaRim; uniform vec4 novaSettings; varying vec3 vLitNormal;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 n=normalize(vLitNormal);
        float d=dot(n,normalize(novaDirection));
        float softness=novaSettings.z*.48;
        float light=smoothstep(-.14-softness,.02+softness,d)*.76+.24*smoothstep(.15,.9,d);
        vec3 lit=mix(vec3(.58,.52,.71),vec3(1.11,1.065,1.08),light);
        float rim=pow(1.-abs(n.z),3.);
        vec3 base=mix(vec3(1.),lit,${soft?'.28':'1.'});
        if(novaSettings.x>0.){
          // The source VRMs use unlit materials, so supply the same studio
          // lighting here that the added geometry receives through Three.
          vec3 fill=vec3(.51,.52,.65)*novaSettings.w;
          float key=${soft?'light*.46+.12':'light*.61'};
          base=fill+key*novaKey;
        }
        outgoingLight*=base;
        vec3 edge=mix(vec3(.25,.21,.56),vec3(.69,.26,.23),n.x*.5+.5);
        outgoingLight+=rim*mix(edge,novaRim*novaSettings.y*(.83-dot(n.xy,novaDirection.xy)*.46),novaSettings.x)*${soft?'.25':'.76'};
        #include <opaque_fragment>`)
  }
}

export function loadModel(id,cache=shared) {
  const wardrobe=id===modularStart
  return cache[id] ??= loader.loadAsync(asset('models/'+(wardrobe?1:id)+'.glb')).then(({scene,userData})=>{
    const body=scene.getObjectByName('Body'), face=scene.getObjectByName('Face')
    const strands=scene.getObjectByName('Hair001'),cap=scene.getObjectByName('Cap')
    const head=scene.getObjectByName('J_Bip_C_Head')
    const pivot=new T.Vector3().fromArray(userData.pivot)
    const bone=(name,side='C')=>scene.getObjectByName('J_Bip_'+side+'_'+name)
    scene.traverse(o=>{
      if(o.isMesh){stylize(o.material);o.frustumCulled=false}
      if(o.isBone) o.userData.rest=o.position.clone()
    })
    const hair=strands.isMesh?new T.Group().add(strands):strands
    if(!scene.getObjectByName('J_Sec_L_Bust1'))bindPectorals(scene,body.children[0])
    for(const obj of [face,hair,cap].filter(Boolean)) {
      obj.removeFromParent()
      obj.position.copy(pivot).negate()
    }
    const cut=new T.Group()
    skinHair(hair,pivot,'Fringe')
    cut.add(hair)
    if(cap)cut.add(cap)
    const line=hair.children[0].geometry.attributes.position
    const base=rest(line)
    const regions=torsoRegions(scene,body.children[0].geometry.attributes.position.array)
    const rig={scene,body,face,cut,bone,head,pivot,line,base,regions}
    // Locate the flared trim by its skin weights, before adding correctors.
    // Only the holding arm needs its cuff drawn back from the weapon.
    const {skinIndex,skinWeight}=body.children[0].geometry.attributes
    rig.cuffs=[]
    for(const [side,k] of [['L',-1],['R',1]]){
      const joint=body.children[0].skeleton.bones.findIndex(b=>b.name==='J_Sec_'+side+'_TipSleeve')
      if(joint<0)continue
      const wrist=bone('Hand',side).getWorldPosition(new T.Vector3())
      for(let i=0;i<skinIndex.array.length;i++){
        if(skinIndex.array[i]===joint&&skinWeight.array[i]>.01)rig.cuffs.push({i:i>>2,k,wrist})
      }
    }
    bindMotion(rig)
    rig.physique=physique(rig)
    rig.contour=shapeLimbs(rig)
    rig.sculpt=sculptFace(face,pivot)
    if(wardrobe)rig.dress=prepareWardrobe(rig)
    return rig
  }).catch(err=>{cache[id]=undefined;throw err})
}

function addAccessory(group,type,tint) {
  const black=new T.MeshStandardMaterial({color:0x28203f,metalness:.45,roughness:.36})
  const accent=new T.MeshStandardMaterial({color:tint,emissive:tint,emissiveIntensity:.3})
  const neon=new T.MeshBasicMaterial({color:tint})
  const metal=new T.MeshStandardMaterial({color:0xf9eeff,metalness:.25,roughness:.32})
  const lens=new T.MeshBasicMaterial({color:tint,transparent:true,opacity:.18})
  const add=(geo,mat,x,y,z,rz=0,rx=0,ry=0)=>{
    const mesh=new T.Mesh(geo,mat)
    mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz)
    group.add(mesh)
    return mesh
  }
  const arc=(r,w)=>new T.TorusGeometry(r,w,10,80)
  if(type===1) {
    for(const k of [-1,1]){
      add(arc(.037,.0026),black,k*.042,.062,-.117,0,0,k*.22)
      add(new T.CircleGeometry(.036,48),lens,k*.042,.062,-.117,0,0,Math.PI+k*.22)
      add(new T.BoxGeometry(.004,.004,.105),black,k*.089,.065,-.054,0,0,k*.18)
      add(new T.BoxGeometry(.009,.005,.006),accent,k*.079,.065,-.108)
    }
    add(new T.BoxGeometry(.014,.004,.004),black,0,.068,-.124)
  }
  if(type===2){
    add(arc(.14,.004),neon,0,.283,.012,0,1.44)
    add(arc(.128,.001),metal,0,.283,.012,0,1.44)
    for(const k of [-1,1]) add(new T.OctahedronGeometry(.012),accent,k*.14,.283,.012).scale.y=1.8
  }
  if(type===3){
    for(const k of [-1,1]){
      for(const [w,h,m,y,z] of [[.06,.104,black,.203,-.017],[.041,.071,accent,.205,-.044]]) {
        const ear = add(new T.ConeGeometry(w,h,3),m,.097*k,y,z,-k*.36)
        ear.scale.z=.66
      }
    }
  }
  if(type===4){
    for(const k of [-1,1]){
      add(new T.CylinderGeometry(.056,.056,.043,48),black,k*.128,.053,.001,Math.PI/2)
      add(new T.CylinderGeometry(.046,.046,.006,48),metal,k*.151,.053,.001,Math.PI/2)
      add(arc(.034,.005),accent,k*.155,.053,.001,0,0,Math.PI/2)
      add(new T.CylinderGeometry(.025,.025,.006,48),black,k*.156,.053,.001,Math.PI/2)
    }
    add(new T.TorusGeometry(.137,.012,12,64,Math.PI),black,0,.096,.003).scale.z=1.8
  }
  if(type===5){
    for(const k of [-1,1]){
      add(arc(.018,.0025),metal,k*.1,-.002,-.011)
      add(new T.OctahedronGeometry(.014),accent,k*.1,-.039,-.011).scale.y=1.9
    }
  }
}

export class Character {
  models=[]
  cuts=new Map()
  root=new T.Group()
  mount=new T.Group()
  accessory=new T.Group()
  async set(s) {
    const version=this.version=Symbol()
    const bodyId=menswear(s)?6+s.outfit-menswearStart:modular(s)?modularStart:s.outfit
    const [rig,face,hair]=await Promise.all([bodyId,faceSource(s),hairSource(s.hair)].map(id=>loadModel(id,this.models)))
    if(version!==this.version)return false
    this.root.clear()
    this.root.add(rig.scene)
    rig.head.add(this.mount)
    this.mount.clear().add(face.face,hair.cut,this.accessory)
    this.rig=rig; this.face=face; this.hair=hair
    this.apply(s)
    return true
  }
  applyFace(s){
    const {face}=this
    face.sculpt(s)
    face.face.traverse(o=>{
      if(!o.isMesh)return
      const morph=o.morphTargetInfluences
      morph.fill(0)
      if(s.expression) morph[[0,1,2,3,0,4,6][s.expression]]=s.emotion/100
      morph[7]=s.smile/100; morph[8]=s.mouth/100
    })
  }
  apply(s) {
    const {rig,hair,accessory}=this
    const {bone,body,head}=rig
    resetMotion(rig)
    const refit=male(s)&&!menswear(s)
    const proportion=(1+.115*range(s.head))*(refit?.942:1)
    head.scale.setScalar(proportion)
    const leg=.12*range(s.legs)
    const hips=bone('Hips')
    const extension=leg*Math.abs(bone('LowerLeg','L').position.y+bone('Foot','L').position.y)
    const neck=.015*range(s.neckLength),torso=.049*range(s.torsoLength)
    head.position.y=head.userData.rest.y+neck
    for(const name of ['Chest','UpperChest']){
      const joint=bone(name)
      joint.position.y=joint.userData.rest.y+torso*.5
    }
    const height=rig.pivot.y+extension+neck+torso+.21*proportion
    this.root.scale.setScalar(s.height/100/height)
    for(const [side,k] of [['L',-1],['R',1]]){
      const arm=bone('UpperArm',side)
      arm.scale.x=1+.11*range(s.arms)+(refit?.069:0)
      const shoulder=bone('Shoulder',side)
      shoulder.position.x=shoulder.userData.rest.x+k*(.024*range(s.shoulders)+(refit?.022:0))
      bone('UpperLeg',side).scale.y=1+leg
      bone('Foot',side).scale.y=1/(1+leg)
    }
    rig.motion.b.R_Hand.userData.launcherLift=0
    staticPose(rig.motion.b,s)
    ground(rig,0)
    equip(this,rig.motion.b,s)
    updateJoints(rig.motion.b,s)
    // Deform the shared rest vertices before skinning so seams and outfit layers stay together.
    const pos=body.children[0].geometry.attributes.position, base=rest(pos)
    const normal=body.children[0].geometry.attributes.normal
    normal.array.set(rest(normal))
    const waist=range(s.waist)+(refit?.47:0), hip=range(s.hips)-(refit?.85:0)
    for(let i=0;i<base.length;i+=3){
      const x=base[i],y=base[i+1]-hips.userData.rest.y
      const w=1+.19*waist*gaussian((y-.117)/.083)+.125*hip*gaussian((y+.049)/.128)
      const taper=refit?1+.085*gaussian((y-.261)/.105)*(1-T.MathUtils.smoothstep(Math.abs(x),.135,.24))
        -.135*gaussian((y+.165)/.139)*T.MathUtils.smoothstep(Math.abs(x),.038,.14):1
      pos.array[i]=x*w*taper;pos.array[i+1]=base[i+1];pos.array[i+2]=base[i+2]*w
    }
    const bust=range(s.bustSize), depth=range(s.bustVolume)
    if(male(s)){
      // The original separates are cut on a short, curved pattern block.
      // Ease their front into a shallower plane, keeping the chest sliders live.
      const native=menswear(s)
      shapeRegion(rig,rig.regions.chest,.10*bust,.12*bust,(native?0:.036)-.016*depth,.012*range(s.bustLift),.006*range(s.bustSpacing))
    }else shapeRegion(rig,rig.regions.chest,.15*bust,.20*bust,depth*(depth<0 ? -.021 : -.032),.016*range(s.bustLift),.009*range(s.bustSpacing))
    const glutes=range(s.gluteSize)
    shapeRegion(rig,rig.regions.glutes,.12*glutes,.16*glutes,.024*range(s.gluteVolume),.018*range(s.gluteLift))
    rig.physique(s,base)
    rig.contour(s,base)
    rig.fit?.(s,base,pos.array)
    if(s.weapon)for(const {i,k,wrist} of rig.cuffs){
      if(k<0&&freeLeft(s.weapon)&&s.weapon!==2)continue
      pos.setXYZ(i,wrist.x+(pos.getX(i)-wrist.x)*.46-k*.085,
        wrist.y+(pos.getY(i)-wrist.y)*.65,wrist.z+(pos.getZ(i)-wrist.z)*.65)
    }
    pos.needsUpdate=true
    this.applyFace(s)
    if(rig.dress)rig.dress(s)
    else body.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      if(m.name.includes('SKIN'))tint(m,s.skin,'body',menswear(s)?'#ffffff':s.cloth)
      else tint(m,m.name.includes('Shoes')?s.shoes:m.name.includes('Bottoms')?s.bottomColor:s.cloth,'fabric')
    })
    hair.cut.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      m.color.copy(m.userData.original)
      if(hairTint(s) && !m.name.endsWith('03')) {
        m.color.set(hairTint(s))
        if(m.name.endsWith('02'))m.color.multiplyScalar(.62)
      }
      if(!m.name.endsWith('03'))silverHair(m,s.grayHair)
    })
    // Match the crown of the hairstyle to the face, preserving clearance over the scalp.
    const crown=(s.base===2||s.outfit===2?1.035:1)/(s.hair===2?1.025:1)
    const fullness=s.volume/100
    hair.cut.scale.set(1.012+.085*fullness,Math.max(1,crown),1.01+.055*fullness)
    const {line,base:hairBase}=hair
    // Route the low right strands behind the shoulder rest. Fade the
    // adjustment out before the crown so the hairline stays on the scalp.
    line.array.set(hairBase)
    for(let i=1;i<hairBase.length;i+=3){
      const d=hairBase[i]-hair.pivot.y
      line.array[i]=hairBase[i]+Math.min(0,d-.046)*.34*range(s.length)
      if(s.weapon===10||s.weapon===9){
        const x=hairBase[i-1]-hair.pivot.x,z=hairBase[i+1]-hair.pivot.z
        const near=T.MathUtils.smoothstep(x,-.025,.108)
        const below=1-T.MathUtils.smoothstep(d,-.045,.082)
        const low=1-T.MathUtils.smoothstep(d,-.09,.025)
        const amount=near*below*(s.weapon===10?1+(s.hair===1?.79:.46)*low:.52+.83*low)
        line.array[i-1]-=.097*amount
        line.array[i]+=.02*amount
        line.array[i+1]+=.054*amount*T.MathUtils.smoothstep(z,-.13,.05)
        if(s.weapon===9)line.array[i]+=.077*low*T.MathUtils.smoothstep(x,0,.048)
      }
    }
    line.needsUpdate=true
    attachLocks(this.mount,s,hair.cut.scale,range(s.length),stylize,this.cuts)
    linkHair(rig.motion,this.mount)
    sweepHair(rig.motion.b,s)
    const key=s.item+s.metal
    if(this.last!==key){
      const mats=new Set()
      for(const obj of accessory.children) {obj.geometry.dispose();mats.add(obj.material)}
      mats.forEach(m=>m.dispose())
      accessory.clear()
      if(s.item)addAccessory(accessory,s.item,s.metal)
      this.last=key
    }
    accessory.position.y=s.offset/1000+(s.item===1?.006*range(s.eyeLevel):s.item===5?-.006*range(s.earSize):0)
    accessory.scale.setScalar(1+range(s.size)*.12)
    if(s.item===5)accessory.scale.x*=1+.04*range(s.earSize)
    if(s.item===1)accessory.scale.x*=1+.09*range(s.eyeSpace)+.05*range(s.faceWidth)
    this.eyeY=(rig.pivot.y+extension+neck+torso+(.068+.007*range(s.eyeLevel))*proportion)*this.root.scale.y
    this.root.updateMatrixWorld(true)
    if(s.weapon)fitWeapon(this,s)
  }
}
