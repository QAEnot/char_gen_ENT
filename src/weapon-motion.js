import {Euler,MathUtils,Quaternion,Vector3} from 'three'
import {freeLeft} from './weapons'
import {waveReach} from './rigging'
import {weaponArms} from './weapon-poses'

const tau=Math.PI*2,rad=Math.PI/180
const {sin,cos}=Math
const angles=new Euler()
const turn=(x,y,z)=>new Quaternion().setFromEuler(angles.set(x*rad,y*rad,z*rad,'YXZ'))
const freeArm=['Shoulder','UpperArm','LowerArm','Hand'].map(part=>({part,q:new Quaternion()}))

// Poses describe changes in chest space, in degrees. The forearm and hand
// angles are absolute offsets from the original guard, not accumulated bends.
// This lets the hand trail a swinging elbow, or steady a long blade.
function lightArm(b,k,upper,lower,hand){
  const prefix=k===1?'R_':'L_'
  const a=b[prefix+'UpperArm'],f=b[prefix+'LowerArm'],h=b[prefix+'Hand']
  const q=(v)=>turn(v[0],k*v[1],k*v[2])
  const fore=a.quaternion.clone().multiply(f.quaternion)
  const palm=fore.clone().multiply(h.quaternion)
  const shoulder=b[prefix+'Shoulder']
  shoulder.quaternion.identity().slerp(q(upper),.19)
  // Convert the target orientations back to local space from wrist to
  // clavicle, while each parent's chest-space orientation is still known.
  a.quaternion.premultiply(q(upper))
  fore.premultiply(q(lower))
  h.quaternion.copy(palm).premultiply(q(hand)).premultiply(fore.clone().invert())
  f.quaternion.copy(fore).premultiply(a.quaternion.clone().invert())
  a.quaternion.premultiply(shoulder.quaternion.clone().invert())
}

// Paths in upper-chest space (metres). The near leg trails when the hand
// passes forward. A second harmonic picks up both footfalls, and the grip
// changes angle a little later than the forearm. Both sides solve from
// the same cycle, so seeking and export do not depend on the previous frame.
function carry(state,t,run){
  const phase=t*tau+(run?.74:-.32)
  const room=.023*state.fatAmount/100+.014*state.muscleVolume/100
  const hand=k=>{
    const p=phase+(k===1?0:Math.PI),s=cos(p),lift=sin(p),lag=cos(p-.34)
    const beat=sin(2*phase-.47),swing=run?1.52:1
    const v=(x,y,z)=>new Vector3(k*x,y,z).normalize()
    const grip=(x,y,z,axis,aim=null,pole=v(.97,-.59,1.24))=>[k*(x+room),y,z,axis,aim,pole]
    switch(state.weapon){
      case 1: // Carry the long point ahead with a smaller angular swing.
        return grip(.316+.016*lift,(run?-.161:-.209)+.044*s+.008*beat,
          -.233-.058*swing*s,v(.23+.04*lift,.78,-(run?.68:.74)-.075*lag))
      case 2: // Slope the shaft forward and lift the ferrule clear.
        return grip(.394+.009*lift,(run?-.114:-.149)+.013*beat+.024*s,
          -.163-.046*swing*s,v(.002+.023*lift,.95,(run?-.78:-.39)+.078*lag))
      case 3: // Off guard on the march, hands higher in the run.
        return grip(.25+.016*lift,(run?-.128:-.225)+.081*swing*s+.014*beat,
          -.206-.091*swing*s,v(-.56,.84,-.09+.18*lag))
      case 4:
        return grip(.319+.025*lift,(run?-.16:-.223)+.062*swing*s+.009*beat,
          -.201-.091*swing*s,v(-.23,.95,.1*lag),null)
      case 5: // Separate the guards from the sleeves and keep both edges out.
        return grip(.315+.02*lift,(run?-.143:-.218)+.074*swing*s+.011*beat,
          -.216-.084*swing*s,v(-.6,.81,.16*lag))
      case 6: // Carry outside the flank until the throwing pose.
        return grip(.35+.022*lift,(run?-.12:-.224)+.062*swing*s+.014*beat,
          -.209-.077*swing*s,v(-.25,.95,-.14+.14*lag))
      case 7: // Bent elbow, close carry with the muzzle rising on the run.
        return grip(.255+.015*lift,(run?-.105:-.221)+.047*s+.011*beat,
          -.294-.057*s,v(-.05,1,(run?.51:-.49)+.13*lag))
    }
  }
  return {hands:[hand(1),freeLeft(state.weapon)?null:hand(-1)]}
}

function flourish(b,id,k,t){
  const p=t*tau,s=p*2+(k===1?0:Math.PI)
  const sweep=sin(s+.28),reach=sin(s-.12),follow=sin(s-.48)
  const lift=cos(s),beat=sin(4*p-.35),accent=cos(p)
  const pose=(...args)=>lightArm(b,k,...args)
  switch(id){
    case 1:
      pose([19*sweep,-14*lift,13+9*beat],[14*reach,-22*lift,8*accent],
        [12*follow,-21*lift,-9+14*reach])
      break
    case 2:
      pose([14*sweep,-7*lift,19+7*beat],[12+13*reach,-9*lift,12+8*accent],
        [-23+17*follow,9*lift,-16+12*reach])
      break
    case 3:
      pose([21*sweep,3*lift,6+4*beat],[18*reach,-4*lift,5*accent],
        [17*follow,-12*lift,13*reach])
      break
    case 4:
      pose([25*sweep,-20*reach,16+18*lift],[28*reach,-14*lift,19*accent],
        [22*follow,-18*lift,14*reach])
      break
    case 5:
      pose([23*sweep,-12*lift,14+11*beat],[29*reach,-16*lift,14*accent],
        [21*follow,-9*lift,18*reach])
      break
    case 6:
      pose([15*sweep,17*lift,-18+16*reach],[18*reach,9*beat,-11+16*lift],
        [11*follow,13*accent,17*lift])
      break
    case 7:
      pose([-14+20*sweep,-8*lift,9*beat],[12+17*reach,-23*lift,9*accent],
        [6+16*follow,-21*lift,10*reach])
  }
}

function salute(b,id,k,t){
  // Anticipation, lift and settle. Both hands occupied: lead with the right
  // and let the left answer the nod without opening either fist.
  const a=waveReach(t),f=waveReach(t*1.024-.023),h=waveReach(t*1.046-.044)
  const echo=sin(t*tau*2.7)*a,lead=k===1?1:-.6
  const salute=lead*(a+.22*echo),answer=lead*(f+.22*sin(t*tau*2.7-.41)*f)
  const pose=(...args)=>lightArm(b,k,...args)
  switch(id){
    case 1:pose([13*a,0,4*a],[16*f,4*f,0],[22*h+3*echo,0,-8*h]);break
    case 2:pose([4*a,0,3*a],[7*f,3*f,2*a],[-12*h+3*echo,2*h,-4*h]);break
    case 3:pose([17*salute,-5*a,4*a],[20*answer,6*f,6*echo],[15*h*lead,7*echo,6*h]);break
    case 4:pose([20*salute,16*a,17*a+5*echo],[24*answer,8*f,17*f],[16*h*lead,4*h,20*h+8*echo]);break
    case 5:pose([24*salute,-4*a,9*a],[27*answer,7*f,7*echo],[22*h*lead,8*echo,10*h]);break
    case 6:pose([-12*a,7*a,-16*a],[-9*f,-5*f,-24*f],[4*echo,5*h,-20*h]);break
    case 7:pose([-36*a,-4*a,8*a],[-12*f,4*f,4*echo],[-23*h,2*echo,-6*h])
  }
}

// A long prop is a single rigid object. Swing the carbine between the
// hands; pivot the rifle and launcher at the stock and shoulder respectively.
export function longMotion(id,clip,t){
  const rifle=id===9,heavy=id===10
  const p=t*tau,run=clip==='run'
  let pitch,yaw,roll,pole,slide=0
  if(clip==='dance'){
    const a=sin(2*p),f=sin(2*p-.32),beat=sin(4*p-.42)
    pitch=heavy?5+7*f+2*beat:rifle?-5+10*f+2*beat:3+6*f+2*beat
    yaw=(heavy?5:rifle?8:6)*cos(2*p)
    roll=(heavy?4:rifle?7:6)*sin(p)
    pole=(id===8?.16:.26)*a+.1*beat
    slide=.018*cos(2*p-.21)
  }else if(clip==='wave'){
    const lift=waveReach(t),settle=waveReach(t*1.033-.032),nod=MathUtils.smoothstep(t,.04,.16)*(1-MathUtils.smoothstep(t,.16,.37))
    pitch=(heavy?6:rifle?-12:16)*settle-5*nod
    yaw=(heavy?-3:rifle?6:-2)*lift
    roll=(heavy?3:rifle?5:6)*lift
    slide=.018*lift
    const sway=sin(2*p-.4)*lift
    pitch+=sway*(heavy?1.7:3)
    yaw+=2.5*sway
    pole=.27*lift-.14*nod+.085*sway
  }else{
    const phase=p+(run?.74:-.32),s=cos(phase-.18),step=sin(2*phase-.47)
    const power=run?1.42:1
    // Compensate for torso pitch. The tube stays on the shoulder. The
    // other long guns leave the shoulder and move diagonally at port.
    pitch=(run?(heavy?6:9):heavy?3:2)+power*((heavy?1.1:2.9)*s+1.4*step)
    yaw=power*(heavy?1.6:3.3)*sin(phase)
    roll=power*(heavy?1.2:2.6)*s
    slide=power*.009*step
    pole=power*(.15*cos(phase+.2)+.055*step)
    if(!heavy)return {port:true,run,q:turn(pitch,yaw,roll),pole,slide,sway:.013*power*s}
  }
  // Let a carried launcher glide along its shoulder contact instead of
  // folding the elbow tightly against the ribs on the upward beat.
  if(heavy)slide=(run?.018:.034)+.72*slide
  return {q:turn(pitch,yaw,roll),pole,slide}
}

export function animateWeapon(b,state,clip,t){
  const id=state.weapon
  if(id>=8){
    weaponArms(b,state,longMotion(id,clip,t))
    return
  }
  const free=freeLeft(id),mirror=clip==='wave'
  if(free)for(const {part,q} of freeArm){
    q.copy(b[(mirror?'R_':'L_')+part].quaternion)
    if(mirror)q.set(q.x,-q.y,-q.z,q.w)
  }
  const travel=clip==='walk'||clip==='run'
  weaponArms(b,state,travel?carry(state,t,clip==='run'):null)
  if(free)for(const {part,q} of freeArm)b['L_'+part].quaternion.copy(q)
  if(travel)return
  for(const k of free?[1]:[1,-1]){
    if(clip==='dance')flourish(b,id,k,t)
    else if(clip==='wave')salute(b,id,k,t)
  }
}
