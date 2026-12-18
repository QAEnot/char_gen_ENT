import {MathUtils,Vector3 as V} from 'three'
import {setFist} from './boxing'

const rad=Math.PI/180
const group=(family,items)=>items.map(([id,label,frames,hit,step=0])=>
  ({id,label,frames,hit,step,family,duration:frames/60,weapon:4,group:'armed'}))
export const clawMoves=[
  ...group('attack',[
    ['clawSlash','По диагонали',58,25],['clawRise','Снизу вверх',62,27],
    ['clawLunge','Выпад',64,25,.36],['clawTwin','Двойной взмах',74,32,.23]
  ]),
  ...group('guard',[
    ['clawHigh','Верхний блок',68,22],['clawLow','Нижний блок',64,22],
    ['clawSlip','Уклон влево',56,21],['clawBack','Уход назад',66,24,-.39]
  ]),
  ...group('parry',[
    ['clawLeft','Отбив влево',48,18],['clawRight','Отбив вправо',50,19],
    ['clawSink','Сбив вниз',54,21],['clawOpen','Разведение',60,24]
  ])
]

// Angles in degrees, mirrored around the line of sight. Each row describes
// outward bearing, elevation, elbow flexion, elbow plane and forearm roll.
const rest={L:[-9,34,81,27,42],R:[-2,15,93,37,29]}
const channels=['Bearing','Elevation','Flex','Bank','Roll']
export function clawMovement({id,family,hit:h,frames:n,step},f,m,pulse,arc){
  const attack=family==='attack',guard=family==='guard'
  const hold=guard?11:3
  const ready=pulse(0,h-7,h+hold,n)
  const turn=pulse(3,h+3,h+hold+1,n-2)
  const drive=pulse(1,h-3,h+hold,n-5)
  const impact=pulse(h-4,h+2,h+2,h+10)
  m.focus=.66*ready+.26*impact
  m.flinch=(attack?.1:guard?.44:.26)*impact
  m.exhale=(attack?.89:guard?.28:.49)*pulse(h-9,h+2,h+4,h+22)
  m.settle=(guard?.8:.52)*impact
  m.blink=(guard?.85:.42)*pulse(n-20,n-15,n-14,n-7)
  if(step){
    m.step=step*pulse(2,h,h+hold+2,n-4)
    m.lift=(step<0?.075:.055)*arc(2,h)+.041*arc(h+hold+2,n-4)
    m.toe=8*arc(2,h)-6*arc(h+hold+2,n-4)
  }
  // Blend offsets, not full orientations, so both hands can continue
  // moving through a parry and into the following attack.
  function hand(side,...keys){
    channels.forEach((key,i)=>{
      let value=0
      for(const [weight,...pose] of keys)value+=(pose[i]-rest[side][i])*weight
      m[side+key]=value
    })
  }
  if(attack){
    const lunge=id==='clawLunge',twin=id==='clawTwin',rise=id==='clawRise'
    // Interpolate through the point of contact, without stopping there.
    // The three weights form a quadratic through wind-up, cut and exit.
    const t=MathUtils.smootherstep(f,h-15,h+15)
    const sweep=pulse(0,h-15,h+15,n-1)
    const start=sweep*(1-t)*(1-2*t)
    const reach=sweep*4*t*(1-t)
    const follow=sweep*t*(2*t-1)
    const wind=pulse(0,h-14,h-14,h)
    const pull=pulse(1,h-5,h+12,n)
    m.twist=(rise?54:twin?21:-26)*turn+(rise?-12:twin?-5:13)*wind
    m.hipTurn=(rise?32:twin?12:-12)*drive+(rise?-6:6)*wind
    m.pivot=(rise?.91:twin?.53:0)*drive
    m.load=(rise?3.5:twin?2:.9)*wind+(twin?1.9:.62)*turn
    m.lean=(rise?-.13:lunge?.42:.28)*turn+.12*wind
    m.shift=(lunge?.138:twin?.104:.062)*drive-.021*wind
    m.side=(rise?-.102:twin?.012:.067)*turn+(rise?.078:-.038)*wind
    if(lunge){
      hand('L',[wind,6,26,103,34,27],[pulse(7,h,h+4,n-8),-5,10,12,30,72])
      hand('R',[pull,22,32,109,45,19])
    }else if(twin){
      hand('L',[start,12,62,81,43,21],[reach,-4,12,34,39,69],[follow,27,-26,61,56,78])
      hand('R',[start,22,58,87,46,26],[reach,1,16,38,38,68],[follow,34,-23,64,59,80])
    }else if(rise){
      hand('R',[start,37,-28,69,55,14],[reach,-10,22,35,38,24],[follow,-27,52,59,42,6])
      hand('L',[pull,19,12,91,36,55])
    }else{
      hand('L',[start,34,55,78,43,36],[reach,-19,-3,36,64,61],[follow,-42,-37,59,68,72])
      hand('R',[pull,26,28,105,46,12])
    }
  }else if(guard){
    const high=id==='clawHigh',low=id==='clawLow',slip=id==='clawSlip'
    const brace=pulse(0,h-2,h+hold,n-3)
    const lift=.021*Math.sin(f*2*Math.PI/n)*brace
    m.load=(low?4.7:slip?2.45:1.28)*drive
    m.side=(slip?-.217:low?.066:high?-.018:.064)*turn
    m.twist=(slip?35:low?16:high?13:-13)*turn
    m.hipTurn=.43*m.twist
    m.lean=(low?.32:slip?.21:high?.03:-.4)*turn+lift
    m.shift=(step?-.092:low?.055:slip?.025:-.015)*drive
    if(high){
      hand('L',[brace,-5,58,70,23,61])
      hand('R',[brace,-4,51,75,27,58])
    }else if(low){
      hand('L',[brace,-7,-24,49,42,72])
      hand('R',[brace,-6,-18,57,51,69])
    }else if(slip){
      hand('L',[brace,20,7,103,49,14])
      hand('R',[brace,-14,39,67,30,65])
    }else{
      hand('L',[brace,-5,18,43,29,66])
      hand('R',[brace,18,45,105,42,34])
    }
  }else{
    const left=id==='clawLeft',down=id==='clawSink',both=id==='clawOpen'
    const prepare=pulse(0,h-10,h-10,h+1)
    const swat=pulse(h-10,h+1,h+5,n-4)
    const recoil=pulse(h,h+6,h+7,h+16)
    m.side=(both?0:left?.116:-.106)*turn
    m.twist=(both?18:left?-21:32)*turn
    m.hipTurn=.42*m.twist
    m.load=(down?2.45:1.15)*drive
    m.shift=.027*drive-.016*impact
    m.lean=(down?.22:-.09)*turn
    for(const side of ['L','R']){
      if(!both&&left!==(side==='L')){
        hand(side,[ready,9,13,104,37,29])
      }else{
        hand(side,[prepare,both?1:-8,34,62,35,43],
          [swat,down?9:both?33:42,down?-29:both?28:19,down?44:54,down?60:37,down?72:29])
        m[side+'Flex']+=9*impact-4*recoil
        m[side+'Elevation']+=down?6*impact:4*recoil
      }
    }
  }
  return m
}

// Describe the blade axis first. The orthogonal elbow plane stays defined
// even when the claws pass above the shoulder, without a wrist flip.
export function clawArms(b,state,m,chest){
  for(const k of [-1,1]){
    const side=k<0?'L':'R'
    const [az,el,flex,bank,roll]=channels.map((key,i)=>rest[side][i]+m[side+key])
    const bearing=az*rad,elevation=el*rad
    const out=new V(k*Math.cos(bearing),0,Math.sin(bearing))
    const forward=new V(k*Math.sin(bearing),0,-Math.cos(bearing))
    const fore=forward.clone().multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation))
    const down=forward.multiplyScalar(Math.sin(elevation)).setY(-Math.cos(elevation))
    const plane=rad*(bank+8*state.fatAmount/100+5*state.muscleVolume/100)
    const pole=down.multiplyScalar(Math.cos(plane)).addScaledVector(out,Math.sin(plane))
    const arm=fore.clone().multiplyScalar(Math.cos(rad*flex)).addScaledVector(pole,Math.sin(rad*flex))
    setFist(b,k,chest,arm,fore,roll)
  }
}
