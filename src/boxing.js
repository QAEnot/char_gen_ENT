import {MathUtils,Quaternion as Q,Vector3 as V} from 'three'
import {orient} from './weapon-poses'
import {digits} from './rigging'

const rad=Math.PI/180
const group=(family,items)=>items.map(([id,label,frames,hit])=>
  ({id,label,frames,hit,family,duration:frames/60,weapon:3,group:'armed'}))
export const boxingMoves=[
  ...group('attack',[
    ['jab','Джеб',42,17],['cross','Кросс',50,20],
    ['hook','Хук слева',52,22],['uppercut','Апперкот',54,23]
  ]),
  ...group('guard',[
    ['boxHigh','Высокий блок',64,20],['boxBody','Блок корпуса',60,21],
    ['boxSlip','Уклон вправо',48,17],['boxRoll','Нырок',60,26]
  ]),
  ...group('parry',[
    ['beatLeft','Отбив левой',44,16],['beatRight','Отбив правой',44,16],
    ['beatDown','Сбив вниз',46,17],['beatOut','Отвод наружу',50,19]
  ])
]

// The left foot leads. Drive the pelvis just before the shoulders, then
// release the striking hand ahead of the weight transfer on recovery.
export function boxingMovement({id,family,hit:h,frames:n},f,m,pulse,arc){
  const punch=family==='attack',block=family==='guard'
  const beat=pulse(h-4,h+1,h+1,h+9)
  const hold=block?10:2
  const body=pulse(3,h+1,h+hold,n-2)
  const ready=pulse(0,h-5,h+hold,n)
  m.focus=.69*ready+.23*beat
  m.exhale=(punch?.94:block?.29:.48)*pulse(h-8,h+1,h+4,h+19)
  m.flinch=(block?.47:.14)*beat
  m.settle=(block?.82:.37)*beat
  if(punch){
    const jab=id==='jab',cross=id==='cross',hook=id==='hook'
    const drive=pulse(1,h-3,h+2,n-4)
    const wind=pulse(0,Math.max(7,h-12),Math.max(7,h-11),h-1)
    const strike=pulse(jab?0:2,h,h+1,n-5)
    m[id]=strike
    m.pivot=(cross?1:id==='uppercut'?.76:0)*drive
    m.brace=.8*ready
    m.twist=(jab?-24:cross?54:hook?-33:40)*body+(hook?15:jab?2:-8)*wind
    m.hipTurn=(jab?-8:cross?37:hook?-19:26)*drive+(hook?7:-4)*wind
    m.lean=(jab?.22:cross?.35:hook?.12:-.09)*body+.14*wind
    m.shift=(jab?.08:cross?.067:hook?.036:.041)*drive-.021*wind
    m.load=(jab?.27:cross?.77:hook?1.5:3.3)*wind+.55*body
    m.side=(jab?.037:cross?-.08:hook?.09:-.045)*body+(hook?-.068:.039)*wind
    if(jab){
      m.step=.22*pulse(1,h,h+4,n-3)
      m.lift=.038*arc(1,h)+.027*arc(h+4,n-3)
      m.toe=6*arc(1,h)-4*arc(h+4,n-3)
    }
    if(hook)m.sweep=pulse(0,h-9,h-7,h+4)
    if(id==='uppercut')m.scoop=pulse(1,h-12,h-11,h+1)
  }else if(block){
    const high=id==='boxHigh',low=id==='boxBody',roll=id==='boxRoll'
    const pass=pulse(1,14,15,37)-pulse(18,39,41,n)
    m.brace=high?1.28*ready:low?.25*ready:.88*ready
    m.cover=low?body:0
    m.side=roll?.173*pass:high?-.031*body:low?-.11*body:.235*body
    m.load=(roll?5.7:low?3.3:high?1.26:1.75)*body
    m.lean=(roll?.37:low?.31:high?.05:.16)*body
    m.shift=(roll?.071:low?.052:high?-.03:-.014)*body
    m.twist=roll?-18*pass:(low?25:high?10:-20)*body
    m.hipTurn=.39*m.twist
    m.blink=.75*pulse(h+5,h+9,h+10,h+16)
  }else{
    const left=id==='beatLeft'||id==='beatOut',out=id==='beatOut',down=id==='beatDown'
    const reach=pulse(0,h-3,h+4,n-4)
    const swat=pulse(5,h+1,h+2,n-8)
    m[left?'catchL':'catchR']=reach-.09*beat
    m.deflect=(out?-.174:left?.143:-.128)*swat
    m.drop=down?.195*swat:0
    m.brace=.51*ready
    m.twist=(left?-16:19)*body
    m.hipTurn=.35*m.twist
    m.side=(left?.084:-.075)*body
    m.shift=-.032*body
    m.load=(down?1.9:.87)*ready
    m.lean=(down?.17:-.08)*body
  }
  return m
}

// Pivot the rear shoe about its forefoot. Use the actual sole samples
// because different outfits and foot scales change the contact height.
export function boxingPivot(target,foot,toes,yaw,angle){
  const points=toes.find(t=>t.foot===foot).points
  const cos=Math.cos(angle),sin=Math.sin(angle)
  let flat=Infinity,low=Infinity
  for(const p of points){
    flat=Math.min(flat,p.y)
    low=Math.min(low,cos*p.y*foot.scale.y-sin*p.z*foot.scale.z)
  }
  const ball=new V(0,flat,-.126).multiply(foot.scale)
  target.add(ball.clone().applyAxisAngle(new V(0,1,0),-38*rad))
    .sub(ball.applyAxisAngle(new V(1,0,0),angle).applyAxisAngle(new V(0,1,0),yaw))
  return flat*foot.scale.y-low
}

// Solve to the centre line of the clenched hand. A fixed flexion plane
// carries the forearm roll through extension without flipping the wrist.
export function boxingArms(b,state,m,chest){
  const room=.068*state.fatAmount/100+.037*state.muscleVolume/100
  for(const k of [-1,1]){
    const left=k<0,side=left?'L':'R'
    const upper=b[side+'_UpperArm'],lower=b[side+'_LowerArm'],hand=b[side+'_Hand']
    const straight=left?m.jab:m.cross,hook=left?m.hook:0,rise=left?0:m.uppercut
    const sweep=left?m.sweep:0,scoop=left?0:m.scoop
    const parry=left?m.catchL:m.catchR
    const tuck=m.brace*(1-straight-hook-rise-parry)
    const shoulder=upper.position.clone().add(upper.parent.position)
    shoulder.setY(0).setZ(0).applyQuaternion(chest)
    const target=new V(
      k*(.141+.36*room-.018*tuck+.032*(left?m.catchR:m.catchL)+.04*m.cover+.09*sweep+.049*scoop)+parry*m.deflect,
      (left?.047:.079)+.058*tuck-.16*m.cover-.174*scoop+.02*parry-m.drop*parry,
      -(left?.301:.222)-.59*room+(left?.068:.014)*tuck-.052*m.cover-.14*parry-.046*sweep)
    target.lerp(new V(.025,.107,-.362),hook)
    target.lerp(new V(.068,.155,-.342),rise)
    target.sub(shoulder).normalize()
    const a=lower.position.clone().multiply(upper.scale).length(),d=hand.position.length()+.058
    const span=new V(k*(.43+room*3+.69*hook+.76*sweep),-1+1.23*hook+.42*sweep,.13)
    const axis=new V(-k*.087,.171,-1).normalize()
    target.lerp(axis,straight).normalize()
    const pole=span.addScaledVector(target,-target.dot(span)).normalize()
    const reach=.306+.46*room+.024*m.cover+.107*parry+.04*sweep+.025*scoop
      +.067*rise+.037*hook+(left?-.042:.016)*tuck+.32*Math.max(0,k*m.side)
    const bent=Math.acos(MathUtils.clamp((reach**2-a*a-d*d)/(2*a*d),-.81,.72))
    const flex=MathUtils.lerp(bent,rad*10,straight)
    const angle=Math.atan2(d*Math.sin(flex),a+d*Math.cos(flex))
    const arm=target.clone().multiplyScalar(Math.cos(angle)).addScaledVector(pole,Math.sin(angle))
    const fore=target.multiplyScalar(Math.cos(flex-angle)).addScaledVector(pole,-Math.sin(flex-angle))
    setFist(b,k,chest,arm,fore,32+39*straight-18*hook+14*parry-24*rise)
  }
}

// The knuckles and the claws both follow the forearm. Keep the wrist
// neutral and apply pronation to the forearm, including the glove cuff.
export function setFist(b,k,chest,arm,fore,roll,grasp=digits){
  const side=k<0?'L':'R'
  const upper=b[side+'_UpperArm'],lower=b[side+'_LowerArm'],hand=b[side+'_Hand']
  const world=orient(k,arm,fore).multiply(new Q().setFromUnitVectors(lower.position.clone().multiply(upper.scale).normalize(),new V(k,0,0)))
  upper.quaternion.copy(chest).invert().multiply(world)
  const local=fore.applyQuaternion(world.invert()).divide(upper.scale).normalize()
  lower.quaternion.copy(orient(k,local,new V(-k,0,0)))
  lower.rotateX(rad*roll)
  lower.quaternion.multiply(new Q().setFromUnitVectors(hand.position.clone().normalize(),new V(k,0,0)))
  hand.rotation.set(0,0,0)
  grasp(b,side,k,.98,0,0)
}
