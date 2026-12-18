import {rollGround,fitRoll} from './roll'
import {longAim,rangedProp} from './ranged'
import {alignSpear} from './spear'
import {rapierGrip} from './weapons'
import {action,fence,fencingClip,fencingMoves} from './fencing'
import {applyKeys,faceWeights,evaluate} from './keyframes'
import {updateJoints} from './joints'
import {weaponPose,launcherLean,seatLauncher} from './weapon-poses'
import {animateWeapon,longMotion} from './weapon-motion'
import {bakeDynamics,dynamicOffset} from './dynamics'
import {armRoom} from './physique'
import {detailBody,detailMotion,openPalm,waveReach,poseHands} from './rigging'
import {Euler,MathUtils,Quaternion,Vector3} from 'three'
import {at,clips,readPose,smoothLoop} from './curves'
import data from './motion-data.json'

export const motions=[
  {id:'walk',label:'Ходьба',duration:1.16},
  {id:'run',label:'Бег',duration:.78},
  {id:'dance',label:'Танец',duration:3.84},
  {id:'wave',label:'Приветствие',duration:3.2}
]
// The four locomotion/gesture clips above also have armed variants.
export const library=[
  ...motions,
  {id:'idle',label:'Покой',duration:4.8,group:'states'},
  {id:'tired',label:'Усталость',duration:3.6,group:'states'},
  {id:'summon',label:'Призыв',duration:3.2,group:'magic'},
  {id:'levitate',label:'Левитация',duration:4,group:'magic'},
  ...fencingMoves
]

const tau=2*Math.PI, rad=Math.PI/180
const {smootherstep:smoothstep}=MathUtils
const rotation=(x,y,z,order='ZYX')=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,order))
const scratch=new Quaternion()
const up=new Vector3(0,0,1)

// The editor uses a shared bind pose. Restore it before applying any static
// pose or switching outfits, including bones absent from the pose sliders.
export function bindMotion(rig) {
  const b={}
  for(const name of data.joints)b[name]=rig.scene.getObjectByName('J_Bip_'+name)
  const toes=[]
  rig.scene.updateMatrixWorld(true)
  const pos=rig.body.children[0].geometry.attributes.position
  for(const side of ['L','R']){
    const foot=b[side+'_Foot']
    const origin=foot.getWorldPosition(new Vector3())
    const points=[]
    for(let i=0;i<pos.count;i++){
      const v=new Vector3().fromBufferAttribute(pos,i)
      if(v.y<.052 && v.x*origin.x>0)points.push(v.sub(origin))
    }
    toes.push({foot,points})
  }
  detailBody(rig,b)
  const rest=Object.values(b).map(j=>j.quaternion.clone())
  rig.motion={b,toes,rest,body:b,bodyRest:rest}
}

export function resetMotion(rig){
  const {b,rest}=rig.motion
  Object.values(b).forEach((j,i)=>j.quaternion.copy(rest[i]))
  for(const name in b){
    if(name.endsWith('_Soft'))b[name].position.set(0,0,0)
    else if(dynamicOffset(b[name]))b[name].position.copy(b[name].userData.rest)
  }
  b.C_Hips.position.copy(b.C_Hips.userData.rest)
}

export function ground(rig,lift) {
  // Support the lowest sole point, even when heels, leg length or pitch change.
  const {b,toes}=rig.motion
  const hips=b.C_Hips
  hips.position.y=0
  let low=Infinity
  for(const {foot,points} of toes) {
    foot.updateMatrix()
    const transform=foot.matrix.clone()
    for(let p=foot.parent;p!==hips.parent;p=p.parent){
      p.updateMatrix()
      transform.premultiply(p.matrix)
    }
    const e=transform.elements
    for(const v of points)low=Math.min(low,e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13])
  }
  hips.position.y=lift-low
  return hips.position.y
}

function wave(b,t){
  const reach=waveReach(t)
  const sway=Math.sin(t*tau*3.4-1.6)*smoothstep(t,.21,.34)*(1-smoothstep(t,.66,.8))
  const nod=smoothstep(t,.04,.15)*(1-smoothstep(t,.15,.29))
  const breath=Math.sin(t*tau)
  b.C_Hips.rotation.set(0,0,-.045*reach)
  b.C_Spine.rotation.set(-nod*.09,reach*.12,.07*reach)
  b.C_Chest.rotation.set(0,.05*reach,.035*reach)
  b.C_UpperChest.rotation.set(-.03*breath,0,0)
  b.C_Neck.rotation.set(0,-.09*reach,0)
  b.C_Head.rotation.set(-.18*nod+.03*breath,-.11*reach,.10*reach+.03*sway)
  for(const [side,k] of [['L',-1],['R',1]]){
    const active=side==='R'?reach:0
    const arm=b[side+'_UpperArm'], forearm=b[side+'_LowerArm']
    b[side+'_UpperLeg'].rotation.set(0,0,k*.065+.045*reach)
    b[side+'_Foot'].rotation.set(0,-k*.11,-k*.065)
    arm.quaternion.copy(rotation(0,5*k,-k*(67+2*breath))).slerp(rotation(0,15,-17+3*sway),active)
    forearm.quaternion.copy(rotation(0,13*k,0)).slerp(rotation(0,8,105+11*sway),active)
    if(active)openPalm(b,active,Math.sin(t*tau*3.4-1.9)*reach)
  }
}

// One cycle of weight transfer, recovery, or a spell gesture. The hands
// trail the shoulders. Keep both soles planted until takeoff.
function gesture(b,id,t){
  const p=t*tau,breath=Math.sin(2*p),shift=Math.sin(p)
  const tired=id==='tired',cast=id==='summon',float=id==='levitate'
  const rise=1-Math.cos(p)
  const lift=float?.5*rise:0
  const pulse=cast?smoothstep(t,.06,.48)*(1-smoothstep(t,.57,.97)):0
  const reach=cast?smoothstep(t,.38,.55)*(1-smoothstep(t,.62,.92)):0
  const bow=tired?.3+.065*breath+.055*rise:.017*breath+.13*(pulse-reach)-.05*lift
  b.C_Hips.position.x+=shift*(float?.012:.024)
  b.C_Spine.rotation.set(-bow*.57,.035*shift-.32*pulse,-.026*shift)
  b.C_Chest.rotation.set(-bow*.43,.03*shift+.43*reach,.036*shift)
  b.C_Head.rotation.set(-bow*.68+.12*lift,.1*shift+.21*(pulse-reach),.049*shift)
  for(const [side,k] of [['L',-1],['R',1]]){
    const delay=Math.sin(p-.36*k)
    const lead=k===1
    const bend=(tired?.135+.04*breath:0)+lift*(lead?.52:.16)
    const leg=b[side+'_UpperLeg']
    leg.rotation.set(bend*.5+.32*lift*Number(lead),0,k*.072+.028*shift)
    b[side+'_LowerLeg'].rotation.x=-bend
    b[side+'_Foot'].rotation.set(.5*bend-.55*lift,-k*.12,-leg.rotation.z)
    const spread=lift*(38+6*delay)+pulse*(lead?47:35)
    const forward=8+(tired?17:0)+pulse*(lead?39:19)+reach*(lead?33:0)
    b[side+'_Shoulder'].rotation.z=k*(.06*lift+.04*pulse-.045*bow)
    b[side+'_UpperArm'].quaternion.copy(rotation(0,k*forward,k*(-68+spread+3*delay)))
    b[side+'_LowerArm'].quaternion.copy(rotation(0,k*(12+5*delay+16*lift),
      k*(12*lift+(lead?65*(pulse-reach):18*pulse))))
    b[side+'_Hand'].rotation.set(rad*(64*lift+49*pulse),0,rad*k*(17*lift+27*reach+5*delay))
  }
  return .20*lift
}

function dance(b,t){
  // Four beats of alternating reaches over the source footwork.
  const beat=t*4
  const swing=Math.sin(t*tau*2)
  for(const [side,k] of [['L',-1],['R',1]]){
    const lift=smoothstep(beat,0,.70)*(1-smoothstep(beat,3.26,4))
    const angle=Math.sin(t*tau*2*k)
    const amount=(.54+.43*angle)*lift
    b[side+'_UpperArm'].quaternion.slerp(rotation(0,12*k,k*(angle*36-11)),amount)
    b[side+'_LowerArm'].quaternion.slerp(rotation(0,14*k,k*48),amount)
    b[side+'_Hand'].quaternion.slerp(rotation(-40*k,0,k*14),amount)
  }
  b.C_Head.rotateZ(.09*swing)
}

// Shorter steps with a braced load. Use the same leg arc when baking
// floor contact and posing the visible skeleton.
const loadFactor=[0,.045,.07,0,.025,.025,0,.025,.08,.105,.17]
function stride(b,id,t,load){
  readPose(b,id,t)
  if(id==='run'||load){
    const run=id==='run'
    for(const side of ['L','R']){
      b[side+'_UpperLeg'].quaternion.slerp(scratch.identity(),(run?.16:0)+load*.74)
      b[side+'_LowerLeg'].quaternion.slerp(scratch.identity(),(run?.17:0)+load*.58)
    }
  }
}

// The supporting foot changes twice per cycle. Smooth the contact curve
// in clip time so a seek, a dropped frame and GLB export agree exactly.
function contact(rig,id,load){
  const {motion}=rig,{b}=motion
  const key=b.L_UpperLeg.scale.y+":"+load
  motion.contact??={}
  if(motion.contact[id]?.key!==key){
    const n=clips[id][0].length*3
    const heights=Array.from({length:n},(_,i)=>{
      stride(b,id,i/n,load)
      return ground(rig,(id==='run'?.25*(1-load):0)*at(clips[id][1],i/n))
    })
    motion.contact[id]={key,curve:smoothLoop(heights,id==='run'?3.4:2.6)}
  }
  return motion.contact[id].curve
}

export const poses = [
  // shoulder drop, forward swing, elbow flex, elbow lift, on each side
  [[69,-5,13,0],[72,-3,14,0]],
  [[48,-4,19,-70],[68,-6,17,0]],
  [[72,-8,20,0],[14,14,12,85]],
  [[25,15,12,0],[25,15,12,0]],
  [[62,19,64,15],[62,19,64,15]],
  [[0,0,0,0],[0,0,0,0]]
]

export function staticPose(b,s){
    if(s.weapon)return weaponPose(b,s)
    for(const [side,k] of [['L',-1],['R',1]]){
      const arm=b[side+'_UpperArm'],elbow=b[side+'_LowerArm']
      const [drop,forward,bend,lift]=poses[s.pose][k===-1?0:1]
      const dress=s.outfit===2||s.outfit===3
      const clearance=dress?5:0
      const atHip=s.pose===1 && k===-1
      const space=armRoom(s)*(atHip?.88:MathUtils.smoothstep(drop,36,68))
      const angle=Math.min(drop+s.armsAngle,72-clearance)-space
      arm.rotation.set(0,k*rad*forward,-k*rad*angle,'ZYX')
      elbow.rotation.set(0,k*rad*bend,k*rad*lift,'ZYX')
      b[side+'_Hand'].rotation.set(atHip ? .75 : 0,0,atHip?-.61:0)
      b[side+'_UpperLeg'].rotation.z=k*rad*s.stance
      b[side+'_Foot'].rotation.z=-k*rad*s.stance
    }
    poseHands(b,s)
    b.C_Head.rotation.set(s.nod*rad,s.turn*rad,s.tilt*rad,'YXZ')
}

function primary(rig,state,id,t,score,time,attack){
  const {b}=rig.motion, hips=b.C_Hips
  let altitude=0
  hips.position.copy(hips.userData.rest)
  if(clips[id]){
    const phase=id==='dance'?t*4:t
    const load=id==='dance'?0:loadFactor[state.weapon]||0
    hips.position.y=at(contact(rig,id,load),phase)
    stride(b,id,phase,load)
    hips.position.x+=at(clips[id][0],phase)
    if(id==='dance')dance(b,t)
    else if(state.weapon>=8){
      // Brace the upper body without changing foot contact or hip timing.
      const brace=state.weapon===10?.64:.43
      b.C_Chest.quaternion.slerp(scratch.identity(),brace)
      b.C_Neck.quaternion.slerp(scratch,brace*.78)
      b.C_Head.quaternion.slerp(scratch,brace)
    }
    for(const [side,k] of [['L',-1],['R',1]]){
      const clearance=((state.outfit===2||state.outfit===3) ? .18 : .09)+armRoom(state)*rad*.65
      b[side+'_UpperArm'].quaternion.premultiply(scratch.setFromAxisAngle(up,k*clearance))
    }
  }else{
    resetMotion(rig)
    if(attack)fence(b,state,attack,rig.motion.toes)
    else if(id==='pose')staticPose(b,state)
    else if(id==='wave')wave(b,t)
    else altitude=gesture(b,id,t)
    const clearance=id==='pose'||state.weapon?0:armRoom(state)*rad
    b.L_UpperArm.rotateZ(-clearance)
    b.R_UpperArm.rotateZ(clearance*(id==='wave'?1-waveReach(t):1))
    ground(rig,altitude)
  }
  if(id!=='pose'&&!attack){
    if(state.weapon)animateWeapon(b,state,id,t)
    launcherLean(b,state)
    b.C_Head.rotateY(state.turn*rad*.55)
    b.C_Head.rotateX(state.nod*rad)
    b.C_Head.rotateZ(state.tilt*rad)
  }
  let lift=0
  if(score){
    lift=applyKeys(b,score,time)
    if(lift||Object.keys(score.lines).some(name=>/Hips|Leg|Foot/.test(name))){
      const air=clips[id]?(id==='run'?.25:0)*at(clips[id][1],id==='dance'?4*t:t):altitude
      ground(rig,lift+air)
    }
  }
  if(attack?.rollFrame){
    rollGround(b)
    attack.floorLift=lift
  }
}

export function sampleMotion(character,state,clip,t){
  const rig=character.rig,{motion}=rig
  const score=clip==='custom'?state.score:null
  const id=score?.base||clip
  const combat=fencingClip(id)
  const duration=score?score.frames/60:combat?.duration??library.find(m=>m.id===id).duration
  const sample=time=>{
    const phase=(time*(score?.cycles||1))%1
    const attack=combat? action(combat,phase):null
    primary(rig,state,id,phase,score,time,attack)
    return attack
  }
  if(motion.input!==state){
    motion.input=state
    motion.springs={}
  }
  if(!motion.springs[clip]){
    const response=bakeDynamics(motion.b,state,duration,score?.cyclic??true,sample)
    motion.springs[clip]=(key,seconds)=>response(key,seconds/duration)
  }
  // Sample the release pose explicitly. A seek into a throw and forward
  // playback must give the same flight even while the arm is retracting.
  const phase=(t*(score?.cycles||1))%1
  const flight=state.weapon===6&&combat?action(combat,phase).flight:0
  let release
  if(flight>0){
    sample(t-13*flight/(combat.frames*(score?.cycles||1)))
    motion.b.R_Hand.updateWorldMatrix(true,false)
    release=motion.b.R_Hand.matrixWorld.clone()
  }
  const attack=sample(t)
  if(state.weapon===1)character.props[0].quaternion.copy(rapierGrip(attack))
  const flow=score?.lines.C_Flow?evaluate(score,'C_Flow',score.frames*t):[0,0,0,0,0]
  detailMotion(motion.b,state,id,phase,t*duration,motion.springs[clip],flow,attack)
  if(score)applyKeys(motion.b,score,t,true)
  // Only the final pose needs corrective bones, not the spring bake samples.
  updateJoints(motion.b,state)
  if(state.weapon===2)alignSpear(motion.b,character.props[0],attack)
  if(state.weapon===10&&!score&&(id==='walk'||id==='run')){
    seatLauncher(character,state,longMotion(10,id,phase))
  }
  if(state.weapon===10&&attack)seatLauncher(character,state,longAim(10,attack))
  if(state.weapon>=6)rangedProp(character,state.weapon,attack,release)
  if(attack?.rollFrame)fitRoll(character,attack.rollFrame,attack.floorLift)
  const weights=faceWeights(state,score,t,duration,attack)
  for(const mesh of character.face.face.children){
    if(mesh.morphTargetInfluences)for(let i=0;i<weights.length;i++)mesh.morphTargetInfluences[i]=weights[i]
  }
}
