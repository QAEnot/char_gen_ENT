import {Vector3 as V,Matrix4,Quaternion as Q,MathUtils} from 'three'
import {grip,gripFrame,freeLeft,supportGrip} from './weapons'
import {updateJoints} from './joints'
import {digits} from './rigging'

const rad=Math.PI/180
// Chest yaw, lean, leg separation, stride, knee flexion, gaze.
// The shoulders turn against the step. Grip targets below are relative
// to the midpoint of the shoulders, in upper-chest space.
const poses=[
  null,
  [24,-4,7,-14,22,-24],[-14,-1,5,8,10,14],[-27,-4,7,13,16,27],
  [-29,-9,10,15,26,29],[-22,-7,8,12,24,22],[-34,-6,9,14,22,34],
  [19,-6,7,-10,15,-8],[-22,-7,8,11,23,22],[-22,-5,7,10,16,21],[-15,-6,8,12,21,15]
]
const up=new V(0,1,0)
const unit=(x,y,z)=>new V(x,y,z).normalize()
export function frame(y,z){
  const x=new V().crossVectors(y,z).normalize()
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,new V().crossVectors(x,y)))
}
// Align the arm's X axis, with the thumb towards the flexion plane.
export function orient(k,axis,thumb){
  const x=axis.clone().multiplyScalar(k).normalize()
  const y=new V().crossVectors(x,thumb).normalize()
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,new V().crossVectors(x,y)))
}

// Close the thumb over the index finger on vertical grips. Local XYZ angles in degrees,
// from the knuckle to the tip. Roll the fingers in to close the natural fan.
const wrappedFingers={
  Index:[[-14,0,-71],[0,0,-55],[0,-7,-75]],
  Middle:[[-5,0,-72],[0,0,-59],[0,-3,-74]],
  Ring:[[2,0,-74],[0,0,-53],[0,1,-67]],
  Little:[[9,0,-70],[0,0,-57],[0,4,-68]],
  Thumb:[[-32,-6,-37],[0,-44,17],[0,-45,-6]]
}
export function wrapGrip(b,side,k){
  for(const [finger,chain] of Object.entries(wrappedFingers)){
    chain.forEach(([x,y,z],i)=>{
      b[side+'_'+finger+(i+1)].rotation.set(x*rad,k*y*rad,k*z*rad)
    })
  }
}

export function solve(b,k,target,thumb,aim,pole,carry=false,offset=grip(k),swing=false){
  const side=k===1?'R_':'L_'
  const arm=b[side+'UpperArm'],fore=b[side+'LowerArm'],hand=b[side+'Hand']
  const origin=arm.position.clone().add(arm.parent.position)
  const toGrip=target.clone().sub(origin)
  const a=fore.position.clone().multiply(arm.scale).length(),length=hand.position.length()
  if(swing){
    // Leave room for the wrist at full reach. A smooth cap keeps the IK
    // elbow away from the straight-arm singularity at the end of a swing.
    const dist=Math.max(.001,toGrip.length()),over=dist-(a+length-.014)
    toGrip.multiplyScalar(1-.5*(over+Math.hypot(over,.025))/dist)
  }
  const finger=gripFrame(k).invert()
  const inverseScale=new V(1,1,1).divide(arm.scale)
  // Two-bone IK with an elbow pole. Re-evaluate the wrist after orienting
  // the fist, accounting for the inherited non-uniform arm scale.
  let wrist=toGrip.clone().multiplyScalar(.82)
  let d=length
  for(let i=0;i<(carry?20:10);i++){
    const dist=Math.max(.001,wrist.length()),axis=wrist.clone().normalize()
    const mid=MathUtils.clamp((dist*dist+a*a-d*d)/(2*dist),-a,a)
    const elbow=pole.clone().addScaledVector(axis,-axis.dot(pole)).normalize()
      .multiplyScalar(Math.sqrt(Math.max(0,a*a-mid*mid))).addScaledVector(axis,mid)
    const lower=wrist.clone().sub(elbow).normalize()
    const direction=aim||lower
    const facing=frame(thumb,direction)
    const palm=facing.multiply(finger)
    // At full extension the pole still defines the elbow plane.
    const q=orient(k,elbow,mid===a?pole.clone().negate():lower).multiply(new Q().setFromUnitVectors(fore.position.clone().multiply(arm.scale).normalize(),new V(k,0,0)))
    arm.quaternion.copy(q)
    const inv=q.clone().invert()
    const local=lower.clone().applyQuaternion(inv).multiply(inverseScale)
    d=length/local.length()
    const relative=orient(k,local,thumb.clone().applyQuaternion(inv))
      .multiply(new Q().setFromUnitVectors(hand.position.clone().normalize(),new V(k,0,0)))
    fore.quaternion.copy(relative)
    hand.quaternion.copy(relative).invert().multiply(inv).multiply(palm)
    const shift=offset.clone().applyQuaternion(palm).applyQuaternion(inv).multiply(arm.scale).applyQuaternion(q)
    const next=toGrip.clone().sub(shift)
    if(carry){
      // Near full extension the pole and wrist are coupled. Relax each
      // correction to keep the support elbow on a continuous path.
      const close=next.distanceToSquared(wrist)<1e-12
      wrist.lerp(next,.65)
      if(close&&i>4)break
    }else wrist=next
  }
  // The actual prop transform supplies the second grip even when arm
  // length or shoulder width has put the ideal target out of reach.
  return p=>p.applyQuaternion(gripFrame(k)).add(offset).applyQuaternion(hand.quaternion)
    .add(hand.position).applyQuaternion(fore.quaternion).add(fore.position)
    .multiply(arm.scale).applyQuaternion(arm.quaternion).add(origin)
}

// The solver works in the chest's coordinates. Reuse its solution while the
// torso moves, including during spring sampling and animated GLB export.
const armCache=new WeakMap()
export function weaponArms(b,s,motion=null){
  b.R_Shoulder.quaternion.identity()
  b.L_Shoulder.quaternion.identity()
  const cached=armCache.get(b)
  if(!motion&&cached?.state===s&&cached.lift===b.R_Hand.userData.launcherLift){
    for(const [bone,q] of cached.rotations)bone.quaternion.copy(q)
    return
  }
  const id=s.weapon
  const shoulder=b.R_UpperArm.position.clone().add(b.R_Shoulder.position)
  shoulder.x=0
  const reach=.87+.13*b.R_UpperArm.scale.x
  const pt=(x,y,z)=>new V(x,y,z).multiplyScalar(reach).add(shoulder)
  const out=unit(.83,-1,.45),other=unit(-.86,-1,.47)
  const right=(x,y,z,thumb,aim=null,pole=out)=>solve(b,1,pt(x,y,z),thumb,aim,pole,!!motion,grip(1,id),!!motion)
  const left=(x,y,z,thumb,aim=null,pole=other)=>solve(b,-1,pt(x,y,z),thumb,aim,pole,!!motion,grip(-1,id),!!motion)
  if(motion?.hands){
    right(...motion.hands[0])
    if(motion.hands[1])left(...motion.hands[1])
  }else switch(id){
    case 1:
      // Rapier guard with the right foot forward and the off hand raised.
      right(.235,-.178,-.391,unit(.29,.50,-.83))
      left(-.255,-.04,-.238,unit(.55,.78,-.31),null,unit(-.8,-1,.91))
      break
    case 2:
      right(.409,-.23,-.163,unit(.005,1,-.027),unit(.52,-.04,-.85))
      left(-.25,-.36,-.042,unit(.17,.18,-1),null,unit(-1,-.55,.8))
      break
    case 3:
      // Left lead, low rear guard and elbows below the fists.
      right(.063,-.116,-.276,unit(-.86,.51,.06),unit(-.51,.18,-.86))
      left(-.133,-.025,-.405,unit(.84,.5,.13),unit(.17,.18,-1))
      break
    case 4:
      right(.308,-.159,-.256,unit(-.22,.95,.18),unit(.28,.11,-1))
      left(-.18,-.056,-.403,unit(.48,.86,.12),unit(.06,.17,-1))
      break
    case 5:
      right(.305,.033,-.253,unit(-.78,.64,-.13),unit(-.04,.72,-.8))
      left(-.23,-.087,-.37,unit(.56,.82,.08),unit(-.04,.22,-1))
      break
    case 6:
      right(.359,.127,-.112,unit(-.81,.5,.39),unit(.42,.91,-.09),unit(1,-.65,.23))
      left(-.19,-.075,-.407,unit(.32,.84,-.44))
      break
    case 7:
      right(.169,.017,-.49,unit(-.07,1,-.09),unit(.13,.09,-1))
      left(-.216,-.406,.031,unit(.37,.08,-1),null,unit(-.34,-1,1))
      break
    default:{
      const rifle=id===9&&!motion?.port,heavy=id===10
      const aim=heavy?unit(-.265,.04,-1):rifle?unit(-.39,.03,-1):unit(-.8,motion?.run?.28:.39,-.59)
      const socket=b.R_UpperArm.position.clone().add(b.R_Shoulder.position)
      const start=heavy?socket.clone().add(new V(.014+.006*(1-MathUtils.smoothstep(s.shoulders,-25,65)),-.032+(b.R_Hand.userData.launcherLift||0),-.16-.073*s.fatAmount/100)):
        rifle?socket.clone().add(new V(-.054,-.02,-.251)):pt(.066,-.089,-.254-.057*s.fatAmount/100)
      const thumb=rifle||heavy?up.clone():unit(motion?.run?.25:.41,1,-.08)
      const pole=rifle?unit(1,-1,.61):heavy?out:unit(-.07,-1,.34)
      if(rifle)other.set(-1,-1,.11).normalize()
      if(motion){
        const {q,slide}=motion
        const pivot=heavy?socket.add(new V(.04,.04,0)):rifle?socket.add(new V(0,0,-.055)):start.clone().lerp(shoulder,.42)
        start.sub(pivot).applyQuaternion(q).add(pivot)
        if(heavy){
          start.addScaledVector(aim,slide)
          start.y+=motion.lift||0
        }
        if(!heavy&&!rifle)start.y+=slide
        thumb.applyQuaternion(q)
        aim.applyQuaternion(q)
        if(motion.port)start.x+=motion.sway
        if(motion.raise)start.y+=motion.raise
        if(motion.ranged&&!heavy){
          if(!rifle){
            other.set(-1.6,-.46,.78)
            start.z-=.026
          }else{
            start.z-=.0015
          }
          if(motion.fold){
            // Carry across the body and keep the muzzle off the floor.
            const fold=motion.fold
            const carry=motion.butt,brace=motion.braceStock
            const length=MathUtils.smoothstep(s.arms,-25,125)
            const compact=1-MathUtils.smoothstep(s.legs,-25,50)
            // Short legs bring the stock closer to the floor. Keep the
            // butt tucked on entry without locking the right elbow.
            const lift=rifle?(.014+.049*compact)*(1-length):.043+.056*compact*(1-length)
            const inset=rifle?0:.031*compact*(1-length)
            const reachZ=.084-(rifle?.022:.017)*(1-length)
            start.lerp(pt(.051-.077*carry-(.046+.53*lift+inset)*brace,
              .114-.092*carry-lift*brace,-.268-reachZ*carry),fold)
            const depth=-.27+(.315+.065*length)*carry-(.086-.064*length)*brace
            const across=frame(unit(0,1,-.28*carry),unit(-1,0,depth))
            const rotation=frame(thumb,aim).slerp(across,MathUtils.smoothstep(fold,.21,1))
            // Raise the butt past the bent forearm while moving the rifle
            // from the shoulder to the transverse carry.
            if(rifle)rotation.multiply(new Q().setFromAxisAngle(new V(1,0,0),.32*Math.sin(Math.PI*fold)))
            thumb.set(0,1,0).applyQuaternion(rotation)
            aim.set(0,0,1).applyQuaternion(rotation)
            pole.lerp(unit(1.85+.9*carry,-1,.16),fold)
            other.lerp(unit(-1,-.46,.67),fold)
          }
        }
        if(!heavy&&!rifle){
          // Keep the carbine inside the supporting arm's reach before IK.
          // Ease into the limit so the elbow never snaps straight on a beat.
          const support=new V(0,0,supportGrip(id)).applyQuaternion(frame(thumb,aim))
            .add(start).sub(b.L_Shoulder.position).sub(b.L_UpperArm.position)
          const length=support.length()
          const reach=.446+.37*(b.L_UpperArm.scale.x-1)
          const excess=length-reach
          start.addScaledVector(support,-.5*(excess+Math.hypot(excess,.016))/length)
        }
        pole.x+=motion.pole*((id===8||motion.port)?.36:1)
        other.x+=motion.pole*.8
      }
      for(let i=0;i<7;i++){
        const holder=solve(b,1,start,thumb,aim,pole)
        const second=holder(new V(0,0,supportGrip(id)))
        const axis=holder(new V(0,1,0)).sub(holder(new V())).normalize()
        const support=solve(b,-1,second,axis,null,other,!!motion)
        const miss=support(new V()).sub(second)
        if(miss.length()<.00015)break
        start.addScaledVector(miss,1.12)
      }
    }
  }
  for(const [side,k] of [['L',-1],['R',1]]){
    const holding=k===1||!freeLeft(id)
    if(holding&&(id===1||id===5||id>=7)){
      wrapGrip(b,side,k)
      continue
    }
    digits(b,side,k,holding?(id===3||id===4?.98:.85):id===2?.41:.16,holding?0:.88,0)
  }
  if(motion)return
  const rotations=Object.entries(b).filter(([key])=>/^[RL]_(UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(key))
    .map(([,bone])=>[bone,bone.quaternion.clone()])
  armCache.set(b,{state:s,rotations,lift:b.R_Hand.userData.launcherLift})
}

export function launcherLean(b,s){
  if(s.weapon!==10)return
  const tilt=rad*19*(1-MathUtils.smoothstep(s.shoulders,-25,92))
  b.C_Neck.rotateZ(tilt*.66)
  b.C_Head.rotateZ(tilt*.34)
}

export function weaponPose(b,s){
  const [yaw,lean,width,stride,bend,gaze]=poses[s.weapon]
  b.C_Spine.rotation.set(rad*lean*.48,rad*yaw*.45,0,'YXZ')
  b.C_Chest.rotation.set(rad*lean*.52,rad*yaw*.55,0,'YXZ')
  b.C_Neck.rotation.y=rad*gaze*.34
  b.C_Head.rotation.set(rad*(s.nod-lean*.74),rad*(s.turn-13+gaze*.66),rad*s.tilt,'YXZ')
  launcherLean(b,s)
  // Split the stride around the bent leg's lowest point. The height of the
  // sole also depends on the inherited leg scale and heel of the costume.
  function step(side,k,correction){
    const thigh=b[side+'_UpperLeg'],leg=b[side+'_LowerLeg'],foot=b[side+'_Foot']
    leg.rotation.set(-bend*rad,0,0)
    const span=foot.position.clone().applyQuaternion(leg.quaternion).add(leg.position).multiply(thigh.scale)
    thigh.rotation.set(Math.atan2(span.z,-span.y)-rad*k*stride+correction,-rad*k*9,rad*k*(width+s.stance-4),'YZX')
    foot.quaternion.copy(thigh.quaternion).multiply(leg.quaternion).invert()
    const normal=up.clone().applyQuaternion(thigh.quaternion.clone().invert())
      .multiply(thigh.scale).applyQuaternion(leg.quaternion.clone().invert())
    const heel=b.C_Hips.userData.rest.y+thigh.position.y+leg.position.y+foot.position.y
    const sole=span.applyQuaternion(thigh.quaternion).y-heel*normal.length()*foot.scale.y
    foot.quaternion.premultiply(new Q().setFromUnitVectors(up.clone().applyQuaternion(foot.quaternion),normal.normalize()))
    foot.rotateY(-rad*k*(k*stride<0?4:s.weapon===1||s.weapon===7?48:27))
    return sole
  }
  let correction=0
  for(let i=0;i<4;i++){
    const gap=step('R',1,correction)-step('L',-1,correction)
    if(Math.abs(gap)<.00025)break
    correction+=gap/(1.6*b.R_UpperLeg.scale.y*Math.sin(rad*stride))
  }
  weaponArms(b,s)
}

// The shoulder changes shape as the arm moves. Refit against the actual
// skinned sleeve after secondary motion, without feeding corrections from
// one frame into the next. The clone used by GLB export follows this path too.
export function seatLauncher(character,s,motion){
  const {rig,props,root}=character,b=rig.motion.b
  for(let i=0;i<3;i++){
    root.updateMatrixWorld(true)
    const gap=shoulderContact(rig.body.children[0],b,props[0],false)
    if(!Number.isFinite(gap)||Math.abs(gap)<.00025)break
    motion.lift=(motion.lift||0)+MathUtils.clamp(gap,-.02,.02)
    weaponArms(b,s,motion)
    updateJoints(b,s)
  }
}

// Rest the equipment against the posed mesh, including the selected outfit.
// Fit once when the character changes, then reuse the grip in chest space.
function shoulderContact(mesh,b,prop,rifle){
  const inv=prop.matrixWorld.clone().invert()
  const shoulder=new V().setFromMatrixPosition(b.R_UpperArm.matrixWorld).applyMatrix4(inv)
  const transform=inv.multiply(mesh.matrixWorld)
  const point=new V(),positions=mesh.geometry.attributes.position
  let limit=-Infinity
  for(let i=0;i<positions.count;i++){
    // The body primitives share bind-space attributes.
    if(positions.getY(i)<1.17||positions.getX(i)<0||positions.getX(i)>.28)continue
    mesh.getVertexPosition(i,point).applyMatrix4(transform)
    if(point.distanceToSquared(shoulder)>.137**2)continue
    const {x,y,z}=point
    if(rifle){
      if(Math.abs(x)<=.033&&y>=.011&&y<=.089)limit=Math.max(limit,z)
    }else if(z>=-.247&&z<=-.032&&Math.abs(x)<=.061){
      // Clearance below the white shoulder section of the tube.
      limit=Math.max(limit,y+Math.sqrt(.061**2-x*x)-.136)
    }
  }
  return limit
}

export function fitWeapon(character,s){
  const {rig,props,root}=character,prop=props[0]
  if(s.weapon===2){
    // Leave the grip anchored. Fit the ferrule to the floor and slide the
    // head along the upper shaft, compensating for inherited arm scale.
    const m=prop.matrixWorld.elements
    const base=prop.getObjectByName('SpearFoot')
    const shaft=prop.getObjectByName('SpearShaft')
    const top=prop.getObjectByName('SpearHead')
    const edge=.006*Math.hypot(m[1],m[9])
    base.scale.y=((m[13]-edge)/m[5]+base.position.y)/.7115
    top.position.y=(s.height*.0119-m[13])/m[5]-.915
    shaft.scale.y=1+top.position.y/.895
    shaft.position.y=.1125+top.position.y*.5
    prop.updateMatrixWorld(true)
  }else if(s.weapon===9||s.weapon===10){
    const b=rig.motion.b,mesh=rig.body.children[0]
    if(s.weapon===9){
      const stock=prop.getObjectByName('RifleStock')
      const contact=shoulderContact(mesh,b,prop,true)
      // Telescope from the receiver, keeping the butt against the shoulder.
      const rear=Number.isFinite(contact)?MathUtils.clamp(contact,-.256,-.11):-.2055
      stock.scale.z=(-rear-.08)/.1255
      stock.position.z=.08*(stock.scale.z-1)
      stock.updateMatrixWorld(true)
    }else{
      for(let i=0;i<4;i++){
        const gap=shoulderContact(mesh,b,prop,false)
        if(!Number.isFinite(gap)||Math.abs(gap)<.0004)break
        b.R_Hand.userData.launcherLift+=MathUtils.clamp(gap,-.04,.04)
        armCache.delete(b)
        weaponArms(b,s)
        updateJoints(b,s)
        root.updateMatrixWorld(true)
      }
    }
  }
}
