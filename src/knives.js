import {MathUtils,Vector3 as V} from 'three'
import {setFist} from './boxing'
import {wrapGrip} from './weapon-poses'

const rad=Math.PI/180
const group=(family,items)=>items.map(([id,label,frames,hit,step=0,lastHit=hit])=>
  ({id,label,frames,hit,lastHit,step,family,duration:frames/60,weapon:5,group:'armed'}))
export const knifeMoves=[
  ...group('attack',[
    ['knifeDrop','Удар сверху',68,30,.28],['knifeSlice','Боковой срез',60,28],
    ['knifeBackhand','Наотмашь',64,29],['knifeDouble','Двойной срез',94,29,.26,56]
  ]),
  ...group('guard',[
    ['knifeHigh','Верхняя защита',72,24],['knifeGate','Железные врата',70,23],
    ['knifeSlip','Уклон вправо',54,19],['knifeRetreat','Уход назад',66,24,-.43]
  ]),
  ...group('parry',[
    ['knifeLeft','Отвод влево',52,20],['knifeRight','Отвод вправо',54,21],
    ['knifeDown','Сбив вниз',56,22],['knifeLift','Подхват',60,24]
  ])
]

// Forearm bearing and elevation, elbow bend and plane, blade angle in
// the plane normal to the forearm, then a small ulnar wrist deviation.
// The edge leaves the fist on the little finger side throughout.
const stance={L:[-8,20,78,32,144,5],R:[-8,35,99,46,149,4]}
const keys=['Bearing','Elevation','Flex','Bank','Edge','Wrist']
const {smootherstep:ramp}=MathUtils
export function knifeMovement({id,family,hit:h,lastHit:last,frames:n,step},f,m,pulse,arc){
  const guard=family==='guard',attack=family==='attack',double=id==='knifeDouble'
  const hold=guard?13:4
  const charge=pulse(0,h-8,last+hold,n)
  const turn=pulse(3,h+2,last+hold,n-2)
  const drive=pulse(1,h-3,last+hold,n-5)
  const beat=t=>pulse(t-5,t+1,t+1,t+10)
  const breath=t=>pulse(t-9,t+2,t+4,t+20)
  const contact=beat(h)+(double?beat(last):0)
  m.focus=.67*charge+.25*contact
  m.flinch=(attack?.1:guard?.42:.23)*contact
  m.exhale=(attack?.85:guard?.32:.5)*(breath(h)+(double?breath(last):0))
  m.blink=.53*pulse(n-20,n-15,n-14,n-7)
  m.settle=(guard?.88:.54)*contact
  if(step){
    m.step=step*pulse(2,h,last+hold,n-4)
    m.lift=(step<0?.069:.049)*arc(2,h)+.04*arc(last+hold,n-4)
    m.toe=7*arc(2,h)-5*arc(last+hold,n-4)
  }
  for(const side of ['L','R'])for(const key of keys)m[side+key]=0
  function pose(side,weight,angles){
    keys.forEach((key,i)=>{m[side+key]+=weight*(angles[i]-stance[side][i])})
  }
  // Pass through the contact pose with a nonzero tangent. The wrist
  // completes the arc three frames after each contact.
  function cut(side,at,start,end,wind,hit,exit){
    const t=ramp(f,at-14,at+14),w=pulse(start,at-14,at+14,end)
    pose(side,w*(1-t)*(1-2*t),wind)
    pose(side,w*4*t*(1-t),hit)
    pose(side,w*t*(2*t-1),exit)
    m[side+'Wrist']+=3*pulse(at-3,at+3,at+4,at+12)
  }
  if(attack){
    const drop=id==='knifeDrop',back=id==='knifeBackhand',left=id==='knifeSlice'||double
    const wind=pulse(0,h-14,h-13,h)
    const first=pulse(3,h+3,h+5,double?last-2:n-3)
    const second=double?pulse(h+5,last+3,last+6,n-3):0
    m.twist=(left?-27:back?46:57)*first+(left?17:back?18:-11)*wind+53*second
    m.hipTurn=(left?-11:back?24:33)*pulse(2,h-3,h+3,double?last-5:n-6)+31*(double?pulse(h+2,last-3,last+4,n-5):0)
    m.pivot=left?(double?.86*pulse(h+1,last-3,last+5,n-6):0):(back?.62:.93)*drive
    m.lean=(drop?.38:back?.13:.22)*first+.32*second+.08*wind
    m.load=(back?2.36:1.27)*wind+.8*turn+(double?1.52*pulse(h+2,h+12,h+14,last):0)
    m.shift=(step?.113:.051)*drive-.021*wind
    m.side=(left?.088:-.084)*first-.098*second+(left?-.064:.065)*wind
    if(left){
      cut('L',h,0,double?h+31:n, [38,22,93,61,137,1],[-28,23,41,68,122,10],[-52,0,72,64,146,5])
      if(double){
        cut('R',last,h+1,n,[24,60,101,49,148,1],[-18,34,41,45,144,10],[-22,-7,65,58,162,5])
      }else pose('R',charge,[19,43,110,52,124,3])
    }else{
      pose('L',charge,[21,20,103,49,144,3])
      if(drop)cut('R',h,0,n,[19,83,91,42,160,1],[-14,39,45,37,156,10],[-17,-10,58,49,163,6])
      else cut('R',h,0,n,[-48,8,90,67,140,2],[-9,15,41,60,113,9],[45,22,65,60,126,6])
    }
  }else if(guard){
    const high=id==='knifeHigh',gate=id==='knifeGate',slip=id==='knifeSlip'
    const brace=pulse(0,h-2,h+hold,n-4)
    m.twist=(high?10:gate?23:slip?-22:-11)*turn
    m.hipTurn=.4*m.twist
    m.side=(high?-.04:gate?.024:slip?.218:-.068)*turn
    m.load=(gate?3.9:slip?2.5:1.26)*drive
    m.shift=(step?-.1:gate?.045:-.019)*drive
    m.lean=(step?-.38:slip?.21:gate?.27:.025)*turn
    if(high){
      pose('L',brace,[-8,61,71,29,116,7])
      pose('R',brace,[-6,54,86,33,119,6])
    }else if(gate){
      pose('L',brace,[-12,-14,58,37,165,5])
      pose('R',brace,[-10,-10,62,41,157,6])
    }else if(slip){
      pose('L',brace,[-14,39,60,32,127,7])
      pose('R',brace,[14,7,93,52,153,3])
    }else{
      pose('L',brace,[-6,24,48,29,131,8])
      pose('R',brace,[18,59,103,52,140,5])
    }
    m.LElevation-=4*contact
    m.RFlex+=5*contact
  }else{
    const down=id==='knifeDown',lift=id==='knifeLift',left=id==='knifeLeft'||down
    const side=left?'L':'R'
    const before=pulse(0,h-11,h-11,h+2),after=pulse(h-11,h+2,h+5,n-4)
    const rebound=pulse(h+2,h+8,h+9,h+17)
    m.twist=(left?-19:34)*turn
    m.hipTurn=.43*m.twist
    m.side=(left?.11:-.095)*turn
    m.lean=(down?.28:lift?.1:-.09)*turn
    m.shift=.034*drive-.017*contact
    m.load=(down?2.52:lift?2.3:1.05)*pulse(0,h-7,h,n-2)
    pose(left?'R':'L',charge,[14,19,104,49,147,4])
    pose(side,before,lift?[-21,-9,74,47,148,3]:[-22,36,73,53,145,3])
    pose(side,after,down?[-5,-20,51,54,123,8]:lift?[-6,62,59,39,120,7]:[32,32,66,50,111,8])
    m[side+'Flex']+=8*contact-3*rebound
    m[side+'Edge']+=10*contact-6*rebound
    m[side+'Elevation']+=down?5*contact:3*rebound
  }
  return m
}

export function knifeArms(b,state,m,chest){
  for(const k of [-1,1]){
    const side=k<0?'L':'R'
    const [az,el,flex,bank,edge,wrist]=keys.map((key,i)=>stance[side][i]+m[side+key])
    const bearing=rad*az,elevation=rad*el
    const forward=new V(k*Math.sin(bearing),0,-Math.cos(bearing))
    const across=new V(k*Math.cos(bearing),0,Math.sin(bearing))
    const fore=forward.clone().multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation))
    const down=forward.multiplyScalar(Math.sin(elevation)).setY(-Math.cos(elevation))
    const plane=bank+.082*state.fatAmount+.056*state.muscleVolume
    const pole=down.multiplyScalar(Math.cos(rad*plane)).addScaledVector(across,Math.sin(rad*plane))
    const upper=fore.clone().multiplyScalar(Math.cos(rad*flex)).addScaledVector(pole,Math.sin(rad*flex))
    // The local blade axis is +Y on the prop, +Z on the hand. Account
    // for the half-turn already applied to the reverse grip at equip time.
    setFist(b,k,chest,upper,fore,plane+edge-180,wrapGrip)
    b[side+'_Hand'].rotateY(k*rad*wrist)
  }
}
