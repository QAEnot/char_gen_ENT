import {MathUtils,Quaternion,Vector3 as V} from 'three'
import {solve,wrapGrip} from './weapon-poses'
import {grip,gripFrame} from './weapons'

const rad=Math.PI/180
const {smootherstep:ramp}=MathUtils
const passStep=.32
const group=(family,items)=>items.map(([id,label,frames,hit,step=0])=>
  ({id,label,frames,hit,step,family,duration:frames/60,weapon:2,group:'armed'}))
export const spearMoves=[
  ...group('attack',[
    ['spearThrust','Прямой укол',60,23],
    ['spearLunge','Укол с шагом',84,32,.92],
    ['spearRise','Снизу вверх',78,34,.5],
    ['spearDrop','Сверху вниз',90,40,.64]
  ]),
  ...group('guard',[
    ['spearWindow','Окно',90,29],
    ['spearGate','Железные ворота',90,30],
    ['spearSlip','Уход вбок',72,26],
    ['spearRetreat','Уход назад',78,28]
  ]),
  ...group('parry',[
    ['spearLeft','Отбив влево',60,21],
    ['spearRight','Отбив вправо',60,21],
    ['spearLow','Нижний отбив',66,25],
    ['spearPass','Отбив с шагом',78,30,passStep]
  ])
]

// Pitch and yaw steer the shaft in chest space. Lift the midpoint with
// both hands or lever the point around it, independently of the step.
export function spearMovement(a,f,m,pulse,arc){
  const {hit:h,frames:n,id,step}=a
  const settle=pulse(h-2,h+5,h+6,h+16)
  const focus=pulse(0,h-8,h+6,n-3)
  m.focus=.66*focus
  m.settle=.5*settle
  m.exhale=.44*pulse(h-9,h+3,h+7,h+23)
  if(step){
    m.step=step*pulse(h-17,h+1,h+10,n-6)
    m.lift=step*(.062*arc(h-17,h+1)+.047*arc(h+10,n-6))
    m.toe=step*(12*pulse(h-16,h-8,h-6,h+2)-8*arc(h+10,n-6))
  }
  if(a.family==='attack'){
    const rise=id==='spearRise',drop=id==='spearDrop'
    const wind=pulse(0,h-17,h-16,h-1)
    const drive=pulse(h-19,h,h+5,n-4)
    const thrust=pulse(h-17,h-1,h+6,n-1)
    const sweep=pulse(h-22,h-4,h+5,n-7)
    m.load=wind*(rise?2.3:1.04)
    m.shift=(.092+.262*step)*drive-.047*wind
    m.lean=(.34+.59*step)*drive-.09*wind
    m.arm=thrust-.18*wind
    m.advance=(drop?.77:1)*pulse(drop?h-26:h-22,h,h+5,n-3)
    m.slide=(drop?.09:.117)*thrust-.046*wind
    m.twist=7*wind-5*drive
    m.pitch=(rise?-.39:drop?.32:.04)*wind+(rise?.39:drop?-.06:.14+.23*step)*sweep
    m.yaw=(rise?-.065:drop?.18:.04)*wind-.092*thrust
    m.level=(rise?-.017:drop?.196:0)*wind+(drop?.148:rise?.071:.076)*thrust
    m.focus+=.21*drive
    m.exhale*=1.53+.47*step
    m.blink=step?pulse(n-21,n-17,n-16,n-9):0
  }else if(a.family==='guard'){
    const hold=pulse(2,h,h+12,n-4)
    const follow=pulse(7,h+6,h+13,n)
    const breath=.012*Math.sin(2*Math.PI*f/n)*hold
    m.load=focus
    m.shift=-.044*hold
    m.slide=-.038*hold
    m.exhale*=.61
    m.level=breath
    if(id==='spearWindow'){
      m.level+=.206*hold
      m.pitch=-.23*follow
      m.twist=14*hold
      m.yaw=-.18*hold
      m.lean=-.08*hold
    }else if(id==='spearGate'){
      m.level-=.035*hold
      m.pitch=-.64*hold
      m.twist=-12*follow
      m.yaw=.20*hold
      m.shift=.016*hold
      m.load*=2.15
      m.lean=.14*hold
    }else if(id==='spearSlip'){
      m.side=.232*hold
      m.lean=.13*follow
      m.twist=17*follow
      m.yaw=.16*hold
      m.pitch=.13*hold
      m.arm=.41*hold
    }else{
      m.step=-.55*hold
      m.shift=-.119*hold
      m.lean=-.36*hold
      m.lift=.076*arc(2,h)+.046*arc(h+12,n-4)
      m.toe=9*arc(2,h)-5*arc(h+12,n-4)
      m.pitch=.39*follow
      m.twist=-9*hold
      m.slide=-.094*hold
    }
  }else{
    const low=id==='spearLow',pass=id==='spearPass'
    const dir=id==='spearLeft'||pass?-1:1
    const turn=pulse(h-18,h,h+5,n-4)
    const load=pulse(0,h-14,h-13,h-2)
    const beat=pulse(h-4,h+2,h+2,h+10)
    const brace=pulse(h-20,h+2,h+9,n)
    m.flinch=.21*beat
    m.arm=.45*brace-.08*beat
    m.load=focus*(low?1.9:.72)
    m.side=pass?.106*brace:-dir*.042*brace
    m.lean=(pass?.42:.11)*brace-.05*beat
    m.shift=(pass?.14:.024)*brace
    m.twist=dir*(6*load-14*turn-2*beat)
    m.yaw=dir*(.26*turn-.12*load+.038*beat)
    m.pitch=(low?-.56:pass?.16:.09)*turn+.04*beat-.06*load
    m.level=(low?-.03:.048)*brace
    m.slide=-.014*beat+.045*turn
    m.focus+=.19*beat
  }
  return m
}

// A stepping beat ends on the lead foot. Keep it planted for a direct
// reply, or continue from that exact mark when taking a second step.
export function continueStep(m,a,f){
  const h=a.hit,n=a.frames
  const forward=ramp(f,h-17,h+1),back=ramp(f,h+10,n-6)
  const stride=a.step||passStep
  const extra=stride-passStep
  m.step=(passStep+extra*forward)*(1-back)
  m.lift=.062*extra*Math.sin(Math.PI*forward)+.047*stride*Math.sin(Math.PI*back)
  m.toe=10*extra*Math.sin(Math.PI*forward)-8*stride*Math.sin(Math.PI*back)
  // Follow the planted foot with the hips until the next transfer.
  m.shift+=.12*(1-forward)*ramp(f,0,18)
}

// Both fists solve against a common rigid line. The guiding hand lets
// the shaft slide on extension while the rear hand stays at the same mark.
export function spearArms(b,s,m){
  const reach=1+.8*(b.R_UpperArm.scale.x-1)
  const pitch=.158+m.pitch,yaw=1.106+m.yaw
  const axis=new V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
  const center=b.R_Shoulder.position.clone().add(b.R_UpperArm.position)
  center.x=0
  const fullness=Math.max(0,(s.bustSize+s.bustVolume-100)/150)
  const room=.032*s.fatAmount/100+.017*s.muscleVolume/100+.033*fullness
  const extension=m.advance
  center.add(new V(-.049+.062*m.arm+.176*extension,-.17+m.level,
    -.256-.044*m.arm-.053*extension-room).multiplyScalar(reach))
  const span=(.418-m.slide)*reach
  for(const k of [1,-1]){
    const target=center.clone().addScaledVector(axis,k*span/2)
    // Give the rear palm extra clearance where the shaft passes the ribs.
    if(k<0)target.z-=room*.84
    const pole=new V(k>0?.68:-.24,-1,.38)
    solve(b,k,target,axis,null,pole,true,grip(k,2),true)
    wrapGrip(b,k>0?'R':'L',k)
  }
}

const yAxis=new V(0,1,0)
// The prop is attached to the lead wrist. Resolve its local transform
// from the actual palms so non-uniform arm scaling cannot stretch the pole.
export function alignSpear(b,prop,m){
  const lead=grip(1,2)
  prop.quaternion.copy(gripFrame(1))
  prop.position.copy(lead)
  prop.scale.setScalar(1)
  if(!m){
    // Slide the shaft through the grip if weight transfer lowers the hand.
    const tip=prop.getObjectByName('SpearFoot')
    tip.updateWorldMatrix(true,false)
    const e=tip.matrixWorld.elements
    const penetration=.006*Math.hypot(e[1],e[9])+.7115*e[5]-e[13]
    if(penetration>0&&e[5]>.2)prop.translateY(penetration*tip.scale.y/e[5])
    return
  }
  const front=b.R_Hand.localToWorld(lead.clone())
  const back=b.L_Hand.localToWorld(grip(-1,2))
  const distance=front.distanceTo(back)/b.C_UpperChest.getWorldScale(new V()).y
  const axis=lead.clone().sub(b.R_Hand.worldToLocal(back))
  const length=axis.length()
  if(length<.001||distance<.001)return
  const scale=length/distance
  const delta=new Quaternion().setFromUnitVectors(yAxis.clone().applyQuaternion(prop.quaternion),axis.normalize())
  prop.quaternion.premultiply(delta)
  prop.scale.y=scale
  prop.position.addScaledVector(axis,(.663-distance)*scale)
}
