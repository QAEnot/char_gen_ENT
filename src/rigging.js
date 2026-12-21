import {clearHair} from './collisions'
import {bindDynamics,secondary} from './dynamics'
import {bindJoints,bindMuscles} from './joints'
import {freeLeft} from './weapons'
import {Bone,Euler,Quaternion,MathUtils,Matrix4,Skeleton,SkinnedMesh,Uint16BufferAttribute,Float32BufferAttribute,Vector3} from 'three'

const sides=[['L',-1],['R',1]]
const fingers=['Index','Middle','Ring','Little','Thumb']
const {smoothstep,clamp}=MathUtils
const rad=Math.PI/180,tau=Math.PI*2

function joint(parent,name,x,y,z){
  const bone=new Bone()
  bone.name=name
  bone.position.set(x,y,z)
  parent.add(bone)
  return bone
}

// Native men's meshes have no secondary chest weights. Split a small
// portion of the upper chest influence on the front of each pectoral.
export function bindPectorals(scene,mesh){
  const upper=scene.getObjectByName('J_Bip_C_UpperChest')
  const {bones,boneInverses}=mesh.skeleton
  const indices=[]
  for(const [side,k] of sides){
    const first=joint(upper,'J_Sec_'+side+'_Bust1',k*.061,.018,-.054)
    const second=joint(first,'J_Sec_'+side+'_Bust2',0,-.013,-.035)
    indices.push(bones.length+1)
    for(const bone of [first,second]){
      bone.userData.rest=bone.position.clone()
      bone.updateWorldMatrix(true,false)
      bones.push(bone)
      boneInverses.push(bone.matrixWorld.clone().invert())
    }
  }
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const center=upper.getWorldPosition(new Vector3()),driver=bones.indexOf(upper)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)-center.x,y=position.getY(i)-center.y,z=position.getZ(i)-center.z
    const weight=.52*smoothstep(-z,.035,.092)*(1-smoothstep(Math.abs(y-.009),.02,.105))*
      (1-smoothstep(Math.abs(x),.086,.16))*smoothstep(Math.abs(x),0,.035)
    if(weight<.001)continue
    let slot=-1,src=-1
    for(let j=4*i;j<4*i+4;j++){
      if(!skinWeight.array[j])slot=j
      else if(skinIndex.array[j]===driver)src=j
    }
    if(src<0||slot<0)continue
    skinIndex.array[slot]=indices[+(x>0)]
    skinWeight.array[slot]=skinWeight.array[src]*weight
    skinWeight.array[src]-=skinWeight.array[slot]
  }
}

export function detailBody(rig,b){
  const hips=b.C_Hips, meshes=rig.body.children
  const {bones,boneInverses}=meshes[0].skeleton
  const extra=[]
  for(const [side,k] of sides){
    for(const finger of fingers)for(let i=1;i<=3;i++){
      const name=side+'_'+finger+i
      b[name]=rig.scene.getObjectByName('J_Bip_'+name)
    }
    for(let i=1;i<=2;i++)b[side+'_Bust'+i]=rig.scene.getObjectByName('J_Sec_'+side+'_Bust'+i)
    const glute=joint(hips,'NOVA_'+side+'_Glute',k*.068,-.022,.025)
    b[side+'_Glute']=glute
    extra.push(glute)
  }
  bindJoints(b,bones,extra,meshes)
  bindDynamics(rig,b,bones,extra)
  bindMuscles(b,bones,extra,meshes[0])
  rig.scene.updateMatrixWorld(true)
  const skin=new Skeleton([...bones,...extra],[...boneInverses,...extra.map(bone=>bone.matrixWorld.clone().invert())])
  // Primitives share attributes. Split only the pelvis influence, preserving
  // leg skinning, and keep the four influences per vertex required by glTF.
  const {skinIndex,skinWeight,position}=meshes[0].geometry.attributes
  const pelvis=bones.indexOf(hips)
  const center=hips.getWorldPosition(new Vector3())
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)-center.x,y=position.getY(i)-center.y,z=position.getZ(i)-center.z
    const weight=.69*smoothstep(z,.024,.094)*smoothstep(Math.abs(x),0,.052)*
      (1-smoothstep(Math.abs(x),.094,.176))*(1-smoothstep(Math.abs(y+.067),.015,.145))
    if(weight<.003)continue
    let src=-1,slot=-1
    for(let j=4*i;j<4*i+4;j++){
      if(skinIndex.array[j]===pelvis&&skinWeight.array[j]>0)src=j
      if(skinWeight.array[j]===0)slot=j
    }
    if(src<0||slot<0)continue
    skinIndex.array[slot]=bones.length+(x>0?1:0)
    skinWeight.array[slot]=skinWeight.array[src]*weight
    skinWeight.array[src]-=skinWeight.array[slot]
  }
  for(const mesh of meshes)mesh.bind(skin,mesh.bindMatrix)
}

// The original meshes were exported rigid. Bind in mesh coordinates so
// switching body, head scale or hairstyle never changes the rest transform.
export function skinHair(group,origin=new Vector3(),prefix='Locks'){
  const meshes=group.children.slice()
  const root=joint(group,'NOVA_'+prefix+'_Root',origin.x,origin.y,origin.z)
  const bones=[root]
  const locks=prefix==='Locks',braided=prefix==='Braids',waves=prefix==='Waves'
  const start=locks?.114:.075,step=locks?.128:.084
  for(const [side,k] of sides){
    let parent=root
    for(let i=0;i<4;i++){
      // Long strands turn around the head pivot and gradually inherit less of
      // its rotation below the ears. Keep the two chains independent.
      const offset=waves?[0,i?-.122:0,i?0:.055]:braided?[0,i?-.095:0,0]:[i?0:k*.075,i?-step:start,i?0:.036]
      parent=joint(parent,'NOVA_'+prefix+'_'+side+i,...offset)
      bones.push(parent)
    }
  }
  root.updateMatrixWorld(true)
  const skin=new Skeleton(bones)
  for(const mesh of meshes){
    const g=mesh.geometry,p=g.attributes.position
    if(!g.attributes.skinWeight){
      const ids=new Uint16BufferAttribute(new Uint16Array(p.count*4),4)
      const weights=new Float32BufferAttribute(new Float32Array(p.count*4),4)
      for(let i=0;i<p.count;i++){
        const depth=start-(p.getY(i)-origin.y)
        const right=smoothstep(p.getX(i)-origin.x,-.042,.042)
        const u=clamp(waves?(.079-p.getY(i))/.181:braided?(.058-p.getY(i))/.104:depth/step+.55,0,4)
        const a=Math.floor(u),f=smoothstep(u-a,0,1)
        const d=Math.min(4,a+1)
        ids.setXYZW(i,a,a?a+4:0,d,d+4)
        weights.setXYZW(i,(1-right)*(1-f),right*(1-f),(1-right)*f,right*f)
      }
      g.setAttribute('skinIndex',ids)
      g.setAttribute('skinWeight',weights)
    }
    const skinned=new SkinnedMesh(g,mesh.material)
    skinned.name=mesh.name
    skinned.frustumCulled=false
    skinned.bind(skin,new Matrix4())
    group.remove(mesh)
    group.add(skinned)
  }
  // Existing length controls address the mesh children in source order.
  group.remove(root)
  group.add(root)
}

export function linkHair(motion,mount){
  const b={...motion.body},rest=motion.bodyRest.slice()
  mount.traverse(node=>{
    if(!node.isBone||!/^NOVA_(Locks|Fringe|Braids|Waves)_[LR]\d$/.test(node.name))return
    node.quaternion.identity()
    b[node.name]=node
    rest.push(node.quaternion.clone())
  })
  settleLongHair(b)
  motion.b=b
  motion.rest=rest
}

export function digits(b,side,k,grip,spread,phase){
  for(let n=0;n<4;n++){
    const finger=side+'_'+fingers[n]
    const curl=clamp(grip*(.87+n*.072)+.012*Math.sin(phase-.28*n),0,1)
    const fan=k*spread*[.21,.055,-.075,-.25][n]*(1-curl)
    b[finger+1].rotation.set(0,fan,-k*(.025+curl*1.14))
    b[finger+2].rotation.set(0,0,-k*(.018+curl*1.42))
    b[finger+3].rotation.set(0,0,-k*(.02+curl*.83))
  }
  b[side+'_Thumb1'].rotation.set(-.19*grip,k*(.12*spread-.49*grip),-k*(.1+.44*grip))
  b[side+'_Thumb2'].rotation.set(0,-k*.22*grip,-k*(.05+.31*grip))
  b[side+'_Thumb3'].rotation.set(0,-k*.26*grip,-k*.31*grip)
}

export function waveReach(t){
  return MathUtils.smootherstep(t,.012,.29)*(1-MathUtils.smootherstep(t,.69,.985))
}

// Palm normal is -Y in bind space. Share pronation between forearm
// and wrist, then wave in the plane of the open palm.
const roll=new Quaternion(),palm=new Quaternion(),angles=new Euler()
export function openPalm(b,reach,sway){
  roll.setFromEuler(angles.set(84*rad*reach,0,0))
  b.R_LowerArm.quaternion.multiply(roll)
  palm.setFromEuler(angles.set(90*rad*reach,0,14*rad*sway*reach,'ZYX'))
  b.R_Hand.quaternion.copy(roll.invert()).multiply(palm)
}

export function poseHands(b,state){
  if(state.pose===2)openPalm(b,1,0)
  for(const [side,k] of sides){
    const hand=b[side+'_Hand']
    const angle=k*rad*state['roll'+side]
    b[side+'_LowerArm'].rotateX(.65*angle)
    hand.rotateX(.35*angle)
    hand.rotateZ(-k*rad*state['bend'+side])
    const raised=state.pose===2&&side==='R'
    const grip=state['grip'+side]/100
    digits(b,side,k,raised?grip*grip:grip,state.fan/100,0)
  }
}

const counterTurn=new Quaternion(),restRotation=new Quaternion(),follow=new Quaternion()
const headAngles=new Euler(0,0,0,'YXZ')
function settleLongHair(b){
  const prefix=b.NOVA_Waves_L0?'NOVA_Waves_':'NOVA_Braids_'
  if(!b[prefix+'L0'])return
  counterTurn.copy(b.C_Neck.quaternion).multiply(b.C_Head.quaternion)
  if(b.NOVA_Waves_L0)headAngles.setFromQuaternion(counterTurn)
  counterTurn.invert().slerp(restRotation,.14)
  // A wide sheet of hair needs a gradual change of direction over the
  // nape. Share the correction between the roots and shoulder level.
  if(b.NOVA_Waves_L0){
    follow.copy(counterTurn).slerp(restRotation,.69)
    counterTurn.slerp(restRotation,.31)
  }
  for(const [side] of sides){
    b[prefix+side+'0'].quaternion.premultiply(counterTurn)
    if(b.NOVA_Waves_L0){
      b[prefix+side+'1'].quaternion.premultiply(follow)
      // Lift the near side away from the raised shoulder on large turns.
      const turn=(side==='R'?1:-1)*headAngles.y
      const clearance=.23*smoothstep(turn,.18,.92)+.095*smoothstep(headAngles.x,.18,.56)
      b[prefix+side+'0'].rotateX(-clearance)
    }
  }
}

export function sweepHair(b,state){
  if(state.weapon===9||state.weapon===10)avoidStock(b,state)
  clearHair(b,state)
}

function avoidStock(b,state){
  const tube=state.weapon===10
  const amount=tube?.39+.12*(1-smoothstep(state.shoulders,-25,125)):.18
  for(const name of ['Locks','Braids','Waves']){
    const root=b['NOVA_'+name+'_R0']
    if(!root)continue
    // Sweep the locks back, then let the ends hang down again.
    root.rotateX(-amount*.78)
    root.rotateZ(-amount)
    const tip=b['NOVA_'+name+'_R1']
    tip.rotateX(amount*.62)
    tip.rotateZ(amount*.53)
  }
}

// Phase-locked secondary motion is reversible and independent of playback FPS.
// The leg correction follows hip flexion. The thorax follows breathing and
// spine rotation with a small delayed component at the second joint.
export function detailMotion(b,state,id,t,seconds,read,flow,attack){
  const phase=t*tau,cycle=phase*(id==='dance'?4:1)
  const run=id==='run',wave=id==='wave',dance=id==='dance'
  const reach=wave?waveReach(t):0
  const chestMotion=state.softMotion*state.bustMotion/10000
  const stride=id==='pose'?0:run?1:wave?.16:dance?.78:id==='idle'?.07:id==='tired'?.15:.55
  for(const [side,k] of sides){
    const p=cycle+(k<0?Math.PI:0)
    const open=attack?attack.off:id==='levitate'?.42*(1-Math.cos(phase)):id==='summon'?waveReach(t):side===(state.weapon?'L':'R')?reach:0
    const grip=run?.64+.04*Math.sin(p):dance?.14+.08*Math.sin(p):.21+.047*Math.sin(p-.36)
    const fan=dance?.44+.19*Math.cos(p):.14
    const hand=b[side+'_Hand']
    if(id!=='pose'&&(!state.weapon||(k===-1&&freeLeft(state.weapon)&&!(attack&&state.weapon===2)))){
      digits(b,side,k,grip*(1-open),fan+open*(.76+.08*Math.sin(3*phase)),p)
      hand.rotateZ(-k*(1-open)*(.052+.058*Math.sin(p-.5)))
      hand.rotateX(.041*Math.cos(p-.34)*(1-open))
    }
    const leg=b[side+'_UpperLeg']
    const flex=2*Math.atan2(leg.quaternion.x,leg.quaternion.w)
    b[side+'_Glute'].rotation.set(-.14*flex,.034*k*flex,-.021*k*flex)
    const breath=.026*Math.sin(phase-.21)*chestMotion
    const support=.018*chestMotion*stride*Math.sin(cycle*2-.42)
    b[side+'_Bust1'].rotation.set(breath+support,-k*.009*chestMotion*Math.cos(phase),0)
    b[side+'_Bust2'].rotation.set(.012*chestMotion*stride*Math.sin(cycle*2-1.04),0,-k*.009*chestMotion*Math.sin(phase))
    for(const prefix of ['Locks','Fringe','Braids','Waves']){
      const strength=state.hairMotion/100*(prefix==='Fringe'?.48:prefix==='Waves'?.63:1)
      for(let j=0;j<4;j++){
        const bone=b['NOVA_'+prefix+'_'+side+j]
        if(!bone)break
        const lag=.48*j
        const sway=stride*Math.sin(cycle-.65-lag)+.32*reach*Math.sin(phase*3-.8-lag)
        const trail=stride*(.65+.42*Math.cos(2*cycle-.65-1.3*lag))+.32*reach
        const delayed=seconds-.033*j
        const inertialX=clamp(1.6*read('head2',delayed)+.7*read('head1',delayed),-.13,.13)
        const inertialZ=clamp(1.6*read('head0',delayed),-.12,.12)
        const gust=(prefix==='Fringe'?.00042:.00125)*(1+.12*j)
        bone.rotation.set(strength*(-.072*trail-inertialX-gust*flow[1]),strength*.025*sway,
          strength*(.074*sway+inertialZ+k*.026*Math.sin(2*cycle-lag)*stride-gust*flow[0]))
      }
    }
  }
  secondary(b,state,seconds,read,flow,id)
  settleLongHair(b)
  sweepHair(b,state)
}
