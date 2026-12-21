import {rangedMoves,rangedQueues,rangedMovement,rangedPose} from './ranged'
import {knifeMoves,knifeMovement,knifeArms} from './knives'
import {clawMoves,clawMovement,clawArms} from './claws'
import {boxingMoves,boxingMovement,boxingArms,boxingPivot} from './boxing'
import {spearMoves,spearMovement,spearArms,continueStep} from './spear'
import {MathUtils,Quaternion as Q,Vector3 as V} from 'three'
import {frame,orient,wrapGrip} from './weapon-poses'
import {rapierGrip} from './weapons'

const rad=Math.PI/180, up=new V(0,1,0)
const {smootherstep:ramp}=MathUtils
export const maxSeries=6
// Preserve the original rapier queue in projects created before polearms.
const queues={1:'series',2:'spearSeries',3:'boxingSeries',4:'clawSeries',5:'knifeSeries',...rangedQueues}
export const combatWeapons=Object.keys(queues).map(Number)
export const seriesKey=weapon=>queues[weapon]||'series'
// Times are in 60 Hz frames. The arm leads the step. The point stays
// extended briefly on recovery before the elbow folds back into terza.
const clips=(family,entries)=>entries.map(a=>({...a,family,duration:a.frames/60,weapon:1,group:'armed'}))
export const attacks=clips('attack',[
  {id:'thrust',label:'Укол с места',frames:54,hit:20,step:0,roll:60},
  {id:'lunge',label:'Выпад',frames:78,hit:29,step:1,roll:88},
  {id:'disengage',label:'Перевод',frames:72,hit:32,step:.63,roll:-59},
  {id:'feint',label:'Финт и укол',frames:96,hit:49,step:.85,roll:67}
])
export const guards=clips('guard',[
  {id:'highGuard',label:'Верхняя защита',frames:90,hit:28},
  {id:'lowGuard',label:'Нижняя защита',frames:84,hit:26},
  {id:'slip',label:'Уклон',frames:66,hit:22},
  {id:'withdraw',label:'Уход назад',frames:72,hit:23}
])
export const parries=clips('parry',[
  {id:'inside',label:'Отбив внутрь',frames:54,hit:18},
  {id:'outside',label:'Отбив наружу',frames:54,hit:18},
  {id:'lowParry',label:'Нижний отбив',frames:60,hit:21},
  {id:'circle',label:'Круговой отбив',frames:72,hit:33}
])
export const fencingMoves=[...attacks,...guards,...parries,...spearMoves,...boxingMoves,...clawMoves,...knifeMoves,...rangedMoves]
const entry=id=>fencingMoves.find(a=>a.id===id)
// A riposte can start as soon as the point has been deflected. For other
// pairs overlap the end of recovery with the preparation as before.
function overlap(a,next){
  if(a.weapon>=6)return a.rollGuard||next?.rollGuard?12:a.family==='attack'?21:18
  if(a.weapon===4||a.weapon===5){
    if(next?.family==='attack'&&a.family==='parry')return a.frames-a.hit-4
    if(next?.family==='attack'&&a.family==='attack')return a.frames-(a.lastHit??a.hit)-(a.weapon===5?12:10)
    if(a.weapon===5)return a.family==='guard'?19:16
    return a.family==='guard'?21:17
  }
  if(a.weapon===3){
    if(a.family==='parry'&&next?.family==='attack')return a.frames-a.hit-3
    if(a.family==='attack'&&next?.family==='attack'){
      const left=move=>move.id==='jab'||move.id==='hook'
      if(left(a)!==left(next))return a.frames-a.hit-6
    }
    return a.family==='attack'?18:16
  }
  if(a.family==='parry')return next?.family==='attack'?a.frames-a.hit-3:19
  if(a.family==='guard')return 22
  return a.step?20:14
}
// Use the very same overlap as action(), so a roll in the middle of
// a series keeps its displacement for every subsequent shot.
export function rollTravel(clip,t){
  const parts=clip.parts||[clip]
  let frame=clip.frames*t,metres=0
  for(const [i,part] of parts.entries()){
    if(part.rollGuard)metres+=.62*ramp(frame,16,43)+.86*ramp(frame,35,76)+.42*ramp(frame,65,99)
    frame-=part.frames-overlap(part,parts[i+1])
  }
  return metres
}
export function seriesClip(ids){
  if(!Array.isArray(ids)||ids.length<2||ids.length>maxSeries||!ids.every(entry))return null
  const parts=ids.map(entry)
  const weapon=parts[0].weapon
  if(parts.some(part=>part.weapon!==weapon))return null
  const frames=parts.reduce((sum,a,i)=>sum+a.frames-(i?overlap(parts[i-1],a):0),0)
  return {id:ids.join('+'),label:'Связка',duration:frames/60,frames,parts,weapon,group:'armed'}
}
export function fencingClip(id){
  if(typeof id!=='string')return null
  return entry(id)||(id.includes('+')?seriesClip(id.split('+')):null)
}

const targets=()=>({arm:0,lean:0,shift:0,step:0,lift:0,toe:0,yaw:0,pitch:0,roll:0,
  off:0,focus:0,exhale:0,blink:0,load:0,settle:0,side:0,twist:0,carry:0,dip:0,flinch:0,level:0,slide:0,advance:0,
  pivot:0,hipTurn:0,brace:0,jab:0,cross:0,hook:0,uppercut:0,sweep:0,scoop:0,cover:0,catchL:0,catchR:0,deflect:0,drop:0})

function movement(a,f){
  const m=targets()
  const {hit:h,frames:n,step}=a
  const pulse=(a,b,c,d)=>ramp(f,a,b)*(1-ramp(f,c,d))
  const arc=(a,b)=>Math.sin(Math.PI*ramp(f,a,b))
  if(a.weapon>=6)return rangedMovement(a,f,m,pulse,arc)
  if(a.weapon===5)return knifeMovement(a,f,m,pulse,arc)
  if(a.weapon===4)return clawMovement(a,f,m,pulse,arc)
  if(a.weapon===3)return boxingMovement(a,f,m,pulse,arc)
  if(a.weapon===2)return spearMovement(a,f,m,pulse,arc)
  if(a.family==='guard'){
    const high=a.id==='highGuard',low=a.id==='lowGuard',slip=a.id==='slip'
    const hold=pulse(2,h,h+11,n-3)
    const brace=pulse(0,h-4,h+8,n)
    const follow=pulse(6,h+5,h+11,n)
    const breath=Math.sin(2*Math.PI*f/n)*hold
    m.focus=.59*brace+.2*hold
    m.exhale=.29*pulse(h-9,h+5,h+8,n-10)
    m.load=brace*(low?2.3:1.04)
    m.off=.33*follow
    m.settle=.48*pulse(h-4,h+3,h+4,h+15)
    if(high||low){
      // A sustained cover, with the point still moving slightly on breath.
      m.arm=(high?.57:.75)*hold
      m.roll=(high?48:-62)*brace
      m.pitch=(high?.52:-.49)*hold+.023*breath
      m.yaw=(high?-.54:-.17)*hold+.037*breath
      m.carry=(high?.09:.04)*hold
      m.dip=low?.09*hold:0
      m.shift=-.046*brace
      m.lean=low?.16*follow:-.09*follow
      m.twist=(high?-10:-7)*follow
    }else if(slip){
      // Move the head off line while the point remains in front.
      m.side=.218*hold
      m.twist=16*follow
      m.lean=.19*follow
      m.shift=-.056*hold
      m.arm=.41*brace
      m.pitch=-.12*hold
      m.yaw=-.17*hold
      m.roll=31*brace
      m.off=.60*follow
    }else{
      // Draw the lead foot back under the body, then replant it on return.
      m.shift=-.124*hold
      m.lean=-.35*brace
      m.step=-.54*hold
      m.lift=.083*arc(2,h)+.049*arc(h+11,n-3)
      m.toe=9*arc(2,h)-5*arc(h+11,n-3)
      m.arm=.49*brace
      m.yaw=.16*follow
      m.pitch=.04*hold
      m.roll=-25*hold
      m.blink=pulse(n-22,n-18,n-17,n-10)
    }
  }else if(a.family==='parry'){
    const circle=a.id==='circle',low=a.id==='lowParry'
    const sign=a.id==='inside'||circle?-1:1
    const extend=pulse(1,h-1,h+6,n-3)
    const turn=pulse(h-16,h,h+5,n-4)
    const push=pulse(h-12,h+2,h+6,n-8)
    // The wrist leads the blade, yields briefly at the imagined contact
    // and settles before the arm folds. The elbow never fully locks.
    const impact=pulse(h-3,h+2,h+2,h+10)
    const recoil=pulse(h+1,h+7,h+7,h+17)
    m.arm=.68*extend-.071*impact+.026*recoil
    m.off=.34*pulse(4,h+4,h+9,n)
    m.roll=-sign*(low?54:62)*turn+sign*4*impact
    m.pitch=(low?-.73:.145)*turn+.043*impact-.024*recoil
    m.yaw=sign*((low?.34:.46)*turn+.064*impact-.04*recoil)
    m.carry=sign*.12*turn
    m.dip=low?.105*turn:0
    m.twist=sign*9*push
    m.shift=.047*push-.009*impact
    m.lean=.14*push-.055*impact
    m.settle=.64*impact
    m.load=(low?1.87:.93)*pulse(0,h-5,h+7,n)
    m.focus=.72*pulse(0,h-6,h+6,n)+.18*impact
    m.exhale=.42*pulse(h-6,h+3,h+6,h+20)
    m.flinch=.19*impact
    if(circle){
      // A continuous loop of the tip beneath the incoming blade.
      const sweep=2*Math.PI*ramp(f,1,h+3)
      m.yaw+=.29*Math.sin(sweep)
      m.pitch-=.21*(1-Math.cos(sweep))
      m.roll-=18*pulse(1,11,12,24)
    }
  }else{
    const fake=a.id==='feint',change=a.id==='disengage'
    const hint=fake?pulse(2,16,17,34):0
    const reach=pulse(h-20,h-2,h+6,n-3)
    const push=pulse(h-16,h+1,h+6,n-6)
    const pass=pulse(h-19,h-9,h-7,h+1)
    const pressure=pulse(Math.max(0,h-23),h-9,h+5,n)
    const land=pulse(h-14,h+1,h+10,n-7)
    const returnStart=h+10
    const length=.32+.68*step
    m.arm+=reach+.54*hint
    m.lean+=push*length+.18*hint
    m.shift+=push*(.096+.25*step)+.038*hint
    m.step+=step*land
    m.lift+=step*(.062*arc(h-14,h+1)+.047*arc(returnStart,n-7))
    m.toe+=step*(12*pulse(h-14,h-6,h-5,h+2)-9*arc(returnStart,n-7))
    m.off+=length*pulse(h-19,h+4,h+7,n-1)+.12*hint
    m.load+=pulse(0,Math.max(5,h-17),h-16,h-5)
    m.settle+=length*pulse(h-1,h+5,h+6,h+16)
    m.roll+=a.roll*reach-21*hint
    m.pitch+=fake?.092*hint-.24*pass:change?-.32*pass:(.034+.058*step)*push
    m.yaw+=change?.145*pulse(0,9,10,24)-.155*pulse(13,25,26,h+7):
      fake?-.13*hint+.19*pulse(23,37,40,h+5):0
    m.focus+=.6*pressure+.26*hint+.26*push
    m.exhale+=pulse(h-9,h+2,h+4,h+21)*(.55+.45*step)+.19*hint
    if(fake||a.id==='lunge')m.blink+=pulse(n-23,n-19,n-18,n-11)
  }
  return m
}

// Blend the motion targets before solving the limbs. In a parry-riposte
// let the next extension take over instead of folding the elbow twice.
export function action(clip,t){
  const parts=clip.parts||[clip]
  let f=t*clip.frames,result=null,index=0
  for(const [i,a] of parts.entries()){
    if(f<0)break
    if(f<=a.frames){
      const m=movement(a,f)
      if(!result)result=m
      else{
        const cut=(a.weapon===4||a.weapon===5)&&parts[i-1].family==='attack'&&a.family==='attack'
        const reply=parts[i-1].family==='parry'&&a.family==='attack'
        const fade=cut?1-ramp(f,0,18):reply?1-ramp(f,0,Math.min(18,a.hit-3)):1
        // Unwind opposing forearm rolls over a longer arc than the beat.
        const rollFade=reply?1-ramp(f,0,24):1
        for(const key in m)result[key]=result[key]*(key==='roll'?rollFade:fade)+m[key]
      }
      if(parts[i-1]?.id==='spearPass'&&a.family==='attack')continueStep(result,a,f)
      if(f>=7||i===0)index=i
    }
    f-=a.frames-overlap(a,parts[i+1])
  }
  for(const key of ['focus','arm','exhale','blink'])result[key]=Math.min(1,result[key])
  return {...result,index}
}

// Solve both legs against fixed ankle landmarks in character space.
// Scaling the thigh along local Y also changes the length of the shin
// when the knee bends. Invert that distance instead of assuming rigid links.
function legs(b,m,leftLead,toes){
  const lead=leftLead?-1:1
  const hips=b.C_Hips,scale=b.R_UpperLeg.scale.y
  hips.position.z-=scale*(m.shift-(leftLead?.004:.014)*m.load)
  hips.position.x+=lead*.027*m.lean+.32*m.side
  hips.rotation.y=rad*(leftLead?-23+m.hipTurn:31+9*m.lean)
  const kneeDrive=m.lean<0 ? .12*Math.tanh(m.lean/.12) : m.lean
  const shift=m.strafe||0
  hips.position.x+=.54*shift
  let height,rearSole
  for(const rear of [true,false]){
    const side=rear?(leftLead?'R':'L'):(leftLead?'L':'R')
    const thigh=b[side+'_UpperLeg'],shin=b[side+'_LowerLeg'],foot=b[side+'_Foot']
    const socket=thigh.position.clone().applyQuaternion(hips.quaternion)
    const target=new V(lead*(rear?-.118:.105)+(rear?0:shift),0,scale*(rear?.239:-.278-.40*m.step))
      .sub(hips.position).sub(socket)
    const span=new V()
    function bend(angle){
      shin.rotation.set(-angle,0,0)
      return span.copy(foot.position).applyQuaternion(shin.quaternion).add(shin.position).multiply(thigh.scale).lengthSq()
    }
    const pivot=rear?m.pivot:0
    const yaw=rad*(leftLead?(rear?-38+25*pivot:5):rear?61:-4)
    const pitch=-12*rad*pivot
    const rise=pivot?boxingPivot(target,foot,toes,yaw,pitch):0
    const base=new Q().setFromAxisAngle(up,yaw)
    const heel=hips.userData.rest.y+thigh.position.y+shin.position.y+foot.position.y
    let normal,inv,adjust=0
    // The leg slider scales along the thigh. Match sole heights after
    // that scale has been projected through the knee and the ankle.
    for(let i=0;i<(rear?1:3);i++){
      if(rear){
        const d2=bend(rad*(47+5*pivot+5*m.load-(leftLead?13:36)*kneeDrive+5*m.settle))
        height=Math.sqrt(d2-target.x**2-target.z**2)
        target.y=-height
      }else{
        target.y=m.lift-height+adjust
        const d2=target.lengthSq()
        let lo=.045,hi=2.35
        for(let j=0;j<20;j++){
          const mid=(lo+hi)/2
          if(bend(mid)>d2)lo=mid
          else hi=mid
        }
      }
      const world=new Q().setFromUnitVectors(span.normalize().applyQuaternion(base),target.clone().normalize()).multiply(base)
      thigh.quaternion.copy(hips.quaternion).invert().multiply(world)
      inv=world.invert()
      normal=up.clone().applyQuaternion(inv).multiply(thigh.scale).applyQuaternion(shin.quaternion.clone().invert())
      const sole=heel*normal.length()*foot.scale.y
      if(rear)rearSole=sole+rise*normal.length()
      else adjust=sole-rearSole
    }
    foot.quaternion.copy(shin.quaternion).invert().multiply(inv)
    foot.quaternion.premultiply(new Q().setFromUnitVectors(up.clone().applyQuaternion(foot.quaternion),normal.normalize()))
    foot.rotateY(yaw)
    if(pivot)foot.rotateX(pitch)
    if(!rear)foot.rotateX(rad*m.toe)
  }
}

export function fence(b,state,m,toes){
  const leftLead=state.weapon>=3
  legs(b,m,leftLead,toes)
  if(state.weapon>=6)return rangedPose(b,state,m)
  const {arm,lean,off,load,settle}=m
  // Orient the shoulder line and face independently of the pelvis.
  const pitch=rad*(leftLead?-9-21*lean-2*settle:-3-22*lean-2*settle+2*load)
  const yaw=rad*((leftLead?-25:state.weapon===2?60:49+15*arm+6*lean)+m.twist)
  const chest=new Q().setFromAxisAngle(new V(1,0,0),pitch).multiply(new Q().setFromAxisAngle(up,yaw))
  chest.premultiply(new Q().setFromAxisAngle(new V(0,0,1),-1.42*m.side))
  const torso=b.C_Hips.quaternion.clone().invert().multiply(chest)
  b.C_Spine.quaternion.identity().slerp(torso,.43)
  b.C_Chest.quaternion.identity().slerp(torso,.57)
  const gaze=chest.clone().invert().multiply(new Q().setFromAxisAngle(up,rad*(.18*(state.turn-13)-3*m.yaw)))
  b.C_Neck.quaternion.identity().slerp(gaze,.4)
  b.C_Head.quaternion.identity().slerp(gaze,.6)
  b.C_Head.rotateX(rad*(-4+6*lean-3*load-2*settle+.24*state.nod))
  b.C_Head.rotateZ(rad*(.3*state.tilt-3*m.yaw))
  if(state.weapon===5)return knifeArms(b,state,m,chest)
  if(state.weapon===4)return clawArms(b,state,m,chest)
  if(leftLead)return boxingArms(b,state,m,chest)
  if(state.weapon===2)return spearArms(b,state,m)
  // Lead with the cup. Keep a little elbow flex even at maximum reach.
  const shoulder=b.R_Shoulder,upper=b.R_UpperArm,lower=b.R_LowerArm
  shoulder.rotation.set(0,.19*arm,.065*arm)
  const room=.07*state.fatAmount/100+.045*state.muscleVolume/100
  const blade=new V(-.09+.056*arm+m.yaw+.086*arm*m.roll/90,.32-.213*arm+m.pitch,-1).normalize()
  const knuckles=new V(.36,-1,0).applyAxisAngle(blade,m.roll*rad)
  knuckles.addScaledVector(blade,-knuckles.dot(blade)).normalize()
  // Keep the pommel clear of the sleeve through pronation. The point
  // circles more widely than the forearm during the disengagement.
  const f=blade.clone().addScaledVector(knuckles,.285)
  f.x+=.10*(1-arm)-.64*m.yaw+m.carry
  f.y-=.68*Math.min(m.pitch,0)+m.dip
  // Steep covers bring the pommel close to the scaled forearm.
  const clearance=.21+.15*ramp(Math.abs(m.pitch),.32,.54)
  f.addScaledVector(knuckles,Math.max(0,clearance-f.dot(knuckles))).normalize()
  const pole=new V(.59+room,-1,.12)
  pole.addScaledVector(f,-pole.dot(f)).normalize()
  const flex=rad*(67-59*arm)
  const a=f.clone().multiplyScalar(Math.cos(flex)).addScaledVector(pole,Math.sin(flex))
  const upperWorld=orient(1,a,f).multiply(new Q().setFromUnitVectors(lower.position.clone().multiply(upper.scale).normalize(),new V(1,0,0)))
  upper.quaternion.copy(shoulder.quaternion).invert().multiply(chest.clone().invert()).multiply(upperWorld)
  const palm=frame(blade,knuckles).multiply(rapierGrip(true).invert())
  const local=f.applyQuaternion(upperWorld.clone().invert()).divide(upper.scale).normalize()
  const thumb=knuckles.clone().negate().applyQuaternion(upperWorld.clone().invert())
  lower.quaternion.copy(orient(1,local,thumb)).multiply(new Q().setFromUnitVectors(b.R_Hand.position.clone().normalize(),new V(1,0,0)))
  b.R_Hand.quaternion.copy(upperWorld.multiply(lower.quaternion)).invert().multiply(palm)
  wrapGrip(b,'R',1)
  // The left arm opens behind the torso with a small lag on recovery.
  b.L_Shoulder.rotation.y=-.09+.19*off
  b.L_UpperArm.rotation.set(0,rad*(-35+49*off),rad*(57-72*off),'YZX')
  b.L_LowerArm.rotation.set(rad*(-25+28*off),rad*(-29+24*off),rad*(-116+105*off),'ZYX')
  b.L_Hand.rotation.set(.33-.24*off,-.2+.22*off,.08+.14*off)
}
