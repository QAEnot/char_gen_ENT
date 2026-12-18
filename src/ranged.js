import {rollPose} from './roll'
import {Vector3 as V,Quaternion as Q,Euler,MathUtils} from 'three'
import {weaponArms,launcherLean} from './weapon-poses'
import {setFist} from './boxing'
import {digits} from './rigging'
import {grip,gripFrame} from './weapons'

const rad=Math.PI/180
const {smootherstep:ramp}=MathUtils
const turn=(x,y,z)=>new Q().setFromEuler(new Euler(rad*x,rad*y,rad*z,'YXZ'))
// Each shot has its own contact frame. The final beat determines where
// recovery may overlap another clip, including in the keyframe editor.
const sets=[
  [6,'star',[
    ['Бросок сверху',[30]],['Боковой бросок',[26]],['С шагом',[32]],['Снизу вверх',[33]]]],
  [7,'pistol',[
    ['Одиночный',[24]],['Два выстрела',[23,37]],['С шага',[30]],['Из приседа',[36]]]],
  [8,'carbine',[
    ['Короткая очередь',[28,34,40]],['Одиночный',[29]],['С переносом',[24,30,46,52]],['Из приседа',[36,42,48]]]],
  [9,'rifle',[
    ['Прицельный',[42]],['Навскидку',[23]],['С разворота',[34]],['Из приседа',[41]]]],
  [10,'launcher',[
    ['Прямой пуск',[38]],['По дуге',[41]],['С разворота',[40]],['Из приседа',[46]]]]
]
export const rangedMoves=sets.flatMap(([weapon,prefix,attacks])=>{
  const clip=(family,variant,label,frames,hit,shots=[])=>({
    group:'armed',weapon,family,variant,label,frames,hit,shots,
    rollGuard:family==='guard'&&variant===2&&weapon!==10,
    id:prefix+(family==='attack'?'Shot':'Guard')+variant,duration:frames/60
  })
  const recovery=weapon===10?52:weapon===6?44:38
  return [
    ...attacks.map(([label,shots],i)=>clip('attack',i,label,shots.at(-1)+recovery,shots[0],shots)),
    clip('guard',0,'В укрытие',86,32),
    clip('guard',1,'Уклон вбок',68,24),
    clip('guard',2,weapon===10?'Низкий рывок':'Кувырок',weapon===10?82:118,weapon===10?30:57),
    clip('guard',3,'Отход назад',76,26)
  ]
})
export const rangedQueues=Object.fromEntries(sets.map(([weapon,prefix])=>[weapon,prefix+'Series']))

export function rangedMovement({weapon:w,family,variant:v,frames:n,hit:h,shots},f,m,pulse,arc){
  const star=w===6,heavy=w===10
  Object.assign(m,{ready:0,kick:0,snap:0,flash:0,throwing:0,wind:0,follow:0,low:0,wide:0,
    flight:0,release:0,arcShot:0,scan:0,duck:0,tuck:0,rollFrame:0,butt:0,braceStock:0,peek:0,strafe:0})
  const step=(size,stop)=>{
    m.step=size*pulse(2,h,h+stop,n-4)
    m.lift=.061*arc(2,h)+.046*arc(h+stop,n-4)
    m.toe=7*arc(2,h)-5*arc(h+stop,n-4)
  }
  if(family==='guard'){
    const roll=v===2&&!heavy,dash=v===2&&heavy
    const hide=v===0,back=v===3
    const hold=pulse(0,h,h+(hide?16:7),n)
    m.focus=.78*pulse(0,h-8,h+9,n)
    m.exhale=.42*pulse(h-9,h+5,h+9,n-6)
    m.blink=.79*pulse(h-7,h-2,h+1,h+8)
    if(roll){
      m.rollFrame=f>12&&f<106?f:0
      m.tuck=pulse(2,32,72,108)
      m.duck=pulse(0,29,85,n)
      m.load=11*m.duck
      m.lean=.49*m.duck
      m.shift=.029*m.duck
      m.butt=pulse(22,39,61,78)
      m.braceStock=pulse(33,42,45,54)
      m.off=pulse(12,30,51,74)
      return m
    }
    const drive=pulse(2,h-3,h+8,n-3)
    m.duck=(hide?1:back?.33:dash?.85:.46)*hold
    m.peek=hide?pulse(h+3,h+19,h+24,n-5):0
    m.load=(hide?13.5:back?3.2:dash?9.5:4.7)*hold-3.1*m.peek
    m.lean=(back?-.27:hide?.49:.27)*drive-.19*m.peek
    m.shift=(back?-.107:hide?.04:.018)*drive
    m.side=(hide?-.11:back?.068:dash?-.19:heavy?.14:.24)*hold+.21*m.peek
    if(dash){
      m.strafe=-.288*drive
      m.lift=.057*arc(2,h-3)+.043*arc(h+8,n-3)
    }
    m.twist=(back?-14:hide?12:dash?24:heavy?-5:-17)*drive-17*m.peek
    m.hipTurn=.39*m.twist
    if(back)step(-.43,9)
    m.ready=.39*m.peek
    m.settle=.76*pulse(h-7,h+2,h+4,h+17)
    return m
  }
  const last=shots.at(-1),deep=v===3&&!star,advance=v===2&&w<=7
  const lift=pulse(1,h-6,last+7,n-4),drive=pulse(3,h-2,last+8,n-2)
  m.ready=lift
  m.focus=.8*pulse(0,h-9,last+6,n)
  m.load=(deep?11.8:heavy?2.36:1.04)*pulse(0,h-8,last+8,n-3)
  m.duck=deep?.48*drive:0
  m.lean=(deep?.35:heavy?.22:.14)*drive
  m.shift=(advance?.115:deep?.036:.041)*drive
  m.side=(heavy?-.05:deep?.096:-.037)*drive
  m.hipTurn=(star?32:8)*drive
  if(advance)step(.31,10)
  if(star){
    const wind=pulse(0,h-13,h-13,h+3)
    m.wind=wind
    m.wide=v===1?wind:0
    m.low=v===3?wind:0
    m.throwing=pulse(h-16,h+1,h+3,n-5)
    m.follow=pulse(h-3,h+10,h+11,n-7)
    m.release=pulse(h+1,h+6,h+14,n-5)
    m.flight=Math.max(0,Math.min(1,(f-h)/13))
    // Once out of view, supply a new star during the return to guard.
    if(f>=h+14)m.flight=-1
    m.twist=48*m.throwing-22*wind+14*m.follow
    m.hipTurn=32*pulse(h-19,h-3,h+6,n-3)-12*wind
    m.pivot=.76*drive
    m.load+=2.9*m.low
    m.side+=.101*wind-.095*m.follow
    m.lean+=.2*m.throwing-.25*wind
    m.exhale=.9*pulse(h-7,h+2,h+5,h+22)
    m.flinch=.16*pulse(h-4,h,h+1,h+7)
    return m
  }
  m.arcShot=heavy&&v===1?lift:0
  if(v===2&&w>=8){
    m.scan=w===8?-.66*lift+1.4*pulse(29,46,55,n-5):pulse(0,h-18,h-17,h+3)
    m.twist=26*m.scan
    m.hipTurn+=15*m.scan
  }
  for(const t of shots){
    const age=f-t
    if(age>=0&&age<6)m.flash=Math.max(m.flash,(1-ramp(age,1,w===10?6:4)))
    const kick=pulse(t-1,t+3,t+3,t+(w===8?11:heavy?24:16))
    const after=pulse(t+4,t+11,t+11,t+21)
    m.kick+=kick-.16*after
    m.snap+=pulse(t-2,t+1,t+1,t+6)
    m.exhale=Math.max(m.exhale,(heavy?.95:.63)*pulse(t-7,t+2,t+5,t+22))
    m.flinch=Math.max(m.flinch,(heavy?.57:.27)*kick)
  }
  m.settle=(heavy?1.08:.41)*m.kick
  m.lean-=(heavy?.17:.063)*m.kick
  m.shift-=(heavy?.039:.014)*m.kick
  return m
}

// Use the same chest-space attachment points as the rifle stock and the
// launcher sleeve fitting pass. Keep the two hand targets on a single prop.
export function longAim(w,m){
  const heavy=w===10,auto=w===8
  const pitch=auto?-15*m.ready+2.7*m.kick:heavy?4*m.ready+14*m.arcShot+2.7*m.kick:1.2*m.kick
  return {q:turn(pitch+(auto?6:heavy?1:0)*m.duck,auto?2*m.ready:0,auto?4*m.ready:0),
    pole:heavy?.04:auto?-.06:-.11*m.ready,slide:heavy?.018+.02*m.duck-.011*m.kick:0,
    ranged:true,fold:m.tuck,butt:m.butt,braceStock:m.braceStock,raise:auto?.068*m.ready+.049*m.duck:0}
}

export function rangedPose(b,s,m){
  const w=s.weapon,star=w===6,pistol=w===7
  const yaw=MathUtils.lerp((star?-22:pistol?-12:w===8?-42:w===9?-21:-15)+m.twist,-20,m.tuck)
  const pitch=-4-15*m.lean-11*m.duck
  const chest=turn(pitch+(w===9?4*m.ready+6*m.duck:0),yaw,-66*m.side)
  const torso=b.C_Hips.quaternion.clone().invert().multiply(chest)
  b.C_Spine.quaternion.identity().slerp(torso,.46)
  b.C_Chest.quaternion.identity().slerp(torso,.54)
  const gaze=chest.clone().invert().multiply(turn(-5-15*m.duck+.16*s.nod,
    .22*(s.turn-13)+19*m.scan-8*m.peek,-16*m.side+.19*s.tilt))
  b.C_Neck.quaternion.identity().slerp(gaze,.44)
  b.C_Head.quaternion.identity().slerp(gaze,.56)
  launcherLean(b,s)
  if(w===10){
    const pin=Math.min(1,Math.max(0,-m.side)*5)
    b.C_Neck.rotateZ(rad*10*pin)
    b.C_Head.rotateZ(rad*5*pin)
  }
  if(star||pistol){
    const r=m.ready,t=m.throwing,c=m.wind
    const q=turn(pistol?-24+30*r+12*m.kick+51*m.tuck:0,pistol?12:0,0)
    const target=star?new V(.323+.078*c-.169*t-.081*m.follow,-.099+.304*c-.211*m.wide-.365*m.low+.18*t-.12*m.follow,
      -.232+.104*c-.08*m.low-.216*t+.076*m.follow):new V(.194-.025*r,-.162+.176*r+.026*m.kick,-.296-.171*r+.039*m.kick)
    target.lerp(new V(star?.386:.323,.107,-.218),m.tuck)
    const thumb=star?new V(-.58+.52*t, .82+.18*t,.11-.12*t-.61*m.low).normalize():new V(0,1,0).applyQuaternion(q)
    const aim=star?null:new V(0,0,-1).applyQuaternion(q)
    weaponArms(b,s,{hands:[[...target.toArray(),thumb,aim,new V(1,-.95+.6*c,.39+.8*m.low)],null]})
    const lift=.12+.37*r-.4*c+.36*m.duck
    const fore=new V(.19-.44*t-.45*m.tuck,lift,-1).normalize(),pole=new V(-.44,-1,.18)
    pole.addScaledVector(fore,-pole.dot(fore)).normalize()
    const flex=rad*(85-26*c+11*m.tuck-19*r)
    const upper=fore.clone().multiplyScalar(Math.cos(flex)).addScaledVector(pole,Math.sin(flex))
    setFist(b,-1,chest,upper,fore,35)
    if(star)digits(b,'R',1,.84*(1-m.release),.62*m.release,0)
  }else weaponArms(b,s,longAim(w,m))
  if(w===8)b.L_Thumb1.rotateY(.2)
  if(!star)b.R_Index2.rotateZ(-.24*m.snap)
  if(m.rollFrame)rollPose(b,s,m.rollFrame)
}

export function rangedProp(character,w,m,release){
  const prop=character.props[0]
  if(w===6){
    const t=m?.flight||0
    prop.quaternion.copy(gripFrame(1))
    prop.position.copy(grip(1,6))
    prop.scale.setScalar(1)
    if(t>0){
      const hand=prop.parent
      hand.updateWorldMatrix(true,false)
      const inv=hand.matrixWorld.clone().invert()
      const transform=inv.clone().multiply(character.root.matrixWorld)
      const offset=new V(0,.22*t-.23*t*t,-1.53*t).applyMatrix4(transform)
        .sub(new V().setFromMatrixPosition(transform))
      // Keep the hub on a parabola in character space. Cancel the current
      // hand transform so the exported prop can remain a child of the hand.
      const hub=new V(0,.118,0)
      prop.position.add(hub.clone().applyQuaternion(prop.quaternion))
      prop.rotateX(t*4*Math.PI)
      prop.updateMatrix()
      inv.multiply(release).multiply(prop.matrix).decompose(prop.position,prop.quaternion,prop.scale)
      prop.scale.multiplyScalar(Math.max(.00001,1-ramp(t,.66,.99)))
      prop.position.add(offset).sub(hub.multiply(prop.scale).applyQuaternion(prop.quaternion))
    }else if(t<0)prop.scale.setScalar(Math.max(.00001,1-m.release))
  }else{
    prop.getObjectByName('NOVA_Flash').scale.setScalar(Math.max(.00001,m?.flash||0))
  }
}
