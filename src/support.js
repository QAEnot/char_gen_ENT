import {centerOfMass} from './balance'
import {MathUtils,Quaternion,Vector3} from 'three'
import {at,smoothLoop} from './curves'

// Work in the rig's own metre space. Camera orbit and model height must
// have no effect on a solve, including on an unparented export clone.
function legChain(foot){
  const shin=foot.parent,leg=shin.parent
  return [shin,leg,leg.parent]
}

export function footMatrix(foot){
  foot.updateMatrix()
  const matrix=foot.matrix.clone()
  for(const p of legChain(foot)){
    p.updateMatrix()
    matrix.premultiply(p.matrix)
  }
  return matrix
}

export function lowest(matrix,points){
  const e=matrix.elements
  let y=Infinity,point
  for(const v of points){
    const h=e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13]
    if(h<y){y=h;point=v}
  }
  return {y,point}
}

function orientation(foot){
  const q=foot.quaternion.clone()
  for(const p of legChain(foot))q.premultiply(p.quaternion)
  const e=footMatrix(foot).elements
  const normal=new Vector3(e[1],e[5],e[9]).divide(foot.scale).normalize()
  return {q,normal}
}

export function stanceTargets({toes}){
  return toes.map(({foot})=>({
    position:new Vector3().setFromMatrixPosition(footMatrix(foot)),
    rotation:orientation(foot)
  }))
}

const axis=new Vector3(1,0,0)
// Preserve the source knee plane and axial twist. The thigh's non-uniform
// scale also acts on the rotated shin, so solve the actual FK chain length.
function plant({foot,points},{position,rotation},floor,soft=.001){
  const shin=foot.parent,leg=shin.parent,hips=leg.parent
  const socket=leg.position.clone().applyQuaternion(hips.quaternion).add(hips.position)
  const base=shin.quaternion.clone(),thigh=leg.quaternion.clone()
  const delta=new Quaternion(),span=new Vector3()
  function lengthAt(angle){
    shin.quaternion.copy(base).multiply(delta.setFromAxisAngle(axis,angle))
    return span.copy(foot.position).applyQuaternion(shin.quaternion).add(shin.position).multiply(leg.scale).length()
  }
  const straight=Math.max(0,-shin.rotation.x)
  const end=lengthAt(straight)
  const target=position.clone()
  // Re-evaluate the sole after solving for the ankle. Inverse foot
  // scale cancels the leg slider only in the rest pose.
  for(let pass=0;pass<5;pass++){
    const aim=target.clone().sub(socket)
    const gap=end-aim.length()
    const reach=gap>soft?aim.length():end-soft*Math.exp(gap/soft-1)
    let lo=straight-2.95,hi=straight
    for(let i=0;i<17;i++){
      const mid=(lo+hi)/2
      if(lengthAt(mid)<reach)lo=mid
      else hi=mid
    }
    const q=hips.quaternion.clone().multiply(thigh)
    q.premultiply(delta.setFromUnitVectors(span.applyQuaternion(q).normalize(),aim.normalize()))
    leg.quaternion.copy(hips.quaternion).invert().multiply(q)
    // Keep the ground normal fixed in sole space, even with shear from
    // scaling the thigh. This prevents a switch from heel to toe at rest.
    const normal=new Vector3(0,1,0).applyQuaternion(q.clone().invert()).multiply(leg.scale)
      .applyQuaternion(shin.quaternion.clone().invert()).normalize()
    foot.quaternion.copy(q).multiply(shin.quaternion).invert().multiply(rotation.q)
    const source=rotation.normal.clone().applyQuaternion(foot.quaternion)
    foot.quaternion.premultiply(delta.setFromUnitVectors(source,normal))
    if(pass===4)break
    const matrix=footMatrix(foot)
    const dy=floor-lowest(matrix,points).y
    if(Math.abs(dy)<.00002)break
    target.y=matrix.elements[13]+dy
  }
}

export function stand(motion,targets){
  // Leave knee travel for lateral weight transfer and pelvic tilt.
  motion.b.C_Hips.position.y-=.009
  motion.toes.forEach((sole,i)=>plant(sole,targets[i],0))
}

// For each stance, integrate displacement of the *same* piece of sole
// between adjacent samples. This permits rolling from heel to toe without
// locking the ankle to a straight line. Blend corrections out in flight.
export function strideContacts(motion,id,frames){
  const n=frames.length,run=id==='run'
  const curves=motion.toes.map(({points},side)=>{
    const start=Math.round((run?[.016,.47]:[.04,.55])[side]*n)
    const count=Math.round((run?.17:.51)*n),fade=Math.round((run?.105:.09)*n)
    const frame=i=>frames[(i+n)%n][side]
    const path=[new Vector3()]
    for(let j=0;j<count;j++){
      const a=frame(start+j),b=frame(start+j+1)
      const v=lowest(a,points).point
      path.push(path[j].clone().add(v.clone().applyMatrix4(b)).sub(v.clone().applyMatrix4(a)))
    }
    return {start,count,fade,path}
  })
  const distance=curves.reduce((sum,c)=>sum+c.path[c.count].z*n/c.count,0)/2
  for(const c of curves){
    const {path,count,start,fade}=c
    const x=Array(n).fill(0),z=x.slice(),weight=x.slice()
    path.forEach((v,j)=>v.z-=distance*j/n)
    const mid=path.reduce((sum,v)=>sum.add(v),new Vector3()).divideScalar(path.length)
    for(let j=-fade;j<=count+fade;j++){
      const i=(start+j+n)%n
      const w=MathUtils.smootherstep(Math.min(j,count-j),-fade,0)
      const d=path[MathUtils.clamp(j,0,count)]
      x[i]=(mid.x-d.x)*w
      z[i]=(mid.z-d.z)*w
      weight[i]=w
    }
    c.offset=[x,z,weight].map(v=>smoothLoop(v,1.3))
  }
  return {distance,run,offsets:curves.map(c=>c.offset)}
}

function step(motion,contact,t){
  const hips=motion.b.C_Hips
  // The shortened, non-uniform thigh can otherwise reach full extension
  // during push-off while the other knee is still travelling forward.
  const drop=contact.run?0:.014*MathUtils.smoothstep(1-motion.b.L_UpperLeg.scale.y,.02,.18)
  hips.position.y-=drop
  motion.toes.forEach((sole,i)=>{
    const [x,z,weight]=contact.offsets[i].map(v=>at(v,t))
    const {foot,points}=sole
    const m=footMatrix(foot),y=lowest(m,points).y
    const swing=(t+(i?.45:.96))%1
    const clearance=contact.run?0:.036*MathUtils.smootherstep(Math.min(swing-.51,1-swing),0,.125)
    const floor=Math.max(clearance,(y+drop)*(1-weight))
    if(weight<.0001&&Math.abs(floor-y)<.0001)return
    const position=new Vector3().setFromMatrixPosition(m)
    position.x+=x
    position.z+=z
    position.y+=floor-y
    const chain=[foot,foot.parent,foot.parent.parent]
    const before=weight<1&&y>floor-.001?chain.map(p=>p.quaternion.clone()):null
    plant(sole,{position,rotation:orientation(foot)},floor,.003)
    if(before)chain.forEach((p,j)=>p.quaternion.slerp(before[j],(1-weight)**3))
  })
}

// Cache the solved angles along with the support curve. Filtering in clip
// time prevents the knee snapping straight when a step reaches its limit,
// without introducing latency on scrubs or doing two IK solves per render.
export function bakeSteps(motion,contact,pose){
  const n=160
  const bones=motion.toes.flatMap(({foot})=>[foot,foot.parent,foot.parent.parent])
  const tracks=bones.map(()=>[[],[],[],[]])
  for(let i=0;i<n;i++){
    pose(i/n)
    step(motion,contact,i/n)
    bones.forEach(({quaternion},j)=>{
      const q=quaternion.toArray(),values=tracks[j]
      const sign=i&&q.reduce((d,x,k)=>d+x*values[k][i-1],0)<0?-1:1
      q.forEach((v,k)=>values[k].push(sign*v))
    })
  }
  const short=MathUtils.smoothstep(1-motion.b.L_UpperLeg.scale.y,.05,.18)
  const curves=tracks.map(axes=>axes.map(values=>smoothLoop(values,.9+1.6*short)))
  const apply=t=>{
    bones.forEach((bone,i)=>bone.quaternion.fromArray(curves[i].map(c=>at(c,t))).normalize())
  }
  if(!contact.run)return apply
  // During flight the lowest foot may switch abruptly. Keep the original
  // smooth pelvis path and compensate only for small filtering errors.
  const bias=Array.from({length:n},(_,i)=>{
    pose(i/n)
    apply(i/n)
    return Math.max(0,...motion.toes.map(({foot,points})=>-lowest(footMatrix(foot),points).y))
  })
  const envelope=bias.map((v,i)=>Math.max(v,bias[(i+n-1)%n],bias[(i+1)%n]))
  const correction=smoothLoop(envelope,1.35)
  return t=>{
    apply(t)
    motion.b.C_Hips.position.y+=at(correction,t)
  }
}

// During a crossfade the two clips may be on opposite supporting legs.
// Transfer the difference in sole height, while keeping the original pelvis
// path and letting the knees absorb the extra length of the blended limbs.
export function footHeights({toes}){
  return toes.map(({foot,points})=>lowest(footMatrix(foot),points).y)
}

export function blendSupport(motion,from,to,weight){
  const clearance=MathUtils.lerp(Math.min(...to),Math.min(...from),weight)
  const gap=MathUtils.lerp(to[0]-to[1],from[0]-from[1],weight)
  const heights=footHeights(motion)
  const fade=MathUtils.smoothstep(Math.min(weight,1-weight),0,.12)
  motion.toes.forEach((sole,i)=>{
    const goal=clearance+Math.max(0,i?-gap:gap)
    const delta=goal-heights[i]
    if(Math.abs(delta)<.00003)return
    const {foot}=sole
    const position=new Vector3().setFromMatrixPosition(footMatrix(foot))
    position.y+=delta
    const chain=[foot,foot.parent,foot.parent.parent]
    const before=chain.map(p=>p.quaternion.clone())
    plant(sole,{position,rotation:orientation(foot)},goal,.004)
    chain.forEach((p,j)=>p.quaternion.slerp(before[j],1-fade))
  })
  motion.b.C_Hips.position.y+=clearance-Math.min(...footHeights(motion))
}

// Preserve base-clip footprints under an editable layer. Compute the
// reference at the requested time, without relying on playback history.
export function supportReference(motion){
  return stanceTargets(motion).map((target,i)=>{
    const {foot,points}=motion.toes[i]
    const matrix=footMatrix(foot)
    const height=lowest(matrix,points).y
    const center=new Vector3()
    let count=0
    for(const v of points){
      const p=v.clone().applyMatrix4(matrix)
      if(p.y<=height+.006){center.add(p);count++}
    }
    return {...target,height,center:center.divideScalar(count)}
  })
}

export function applySupport(motion,state,ref,[left,right,crouch,balance],lift){
  const {b,toes}=motion,hips=b.C_Hips
  const influence=ref.map(({height},i)=>(1-MathUtils.smootherstep(height,.004,.045))*
    Math.max((i?right:left)/100,balance/100,MathUtils.smoothstep(crouch,0,3)))
  const strength=Math.max(...influence)
  if(!strength)return
  const baseHeight=hips.position.y
  const pinned=stanceTargets(motion)
  const heights=footHeights(motion)
  const plane=Math.min(...heights)
  const center=new Vector3()
  let total=0
  for(const [i,target] of pinned.entries()){
    const w=influence[i],anchor=ref[i]
    target.position.lerp(anchor.position,w)
    target.rotation.q.slerp(anchor.rotation.q,w)
    target.rotation.normal.lerp(anchor.rotation.normal,w).normalize()
    target.height=MathUtils.lerp(heights[i],anchor.height+lift,w)
    center.addScaledVector(anchor.center,w)
    total+=w
  }
  if(balance){
    const mass=hips.parent.worldToLocal(centerOfMass(b,state))
    const offset=center.divideScalar(total).sub(mass).setY(0)
    // The feet stay behind as the pelvis moves, so most of the body mass
    // follows the change. Limit the shift to a comfortable support step.
    hips.position.addScaledVector(offset.clampLength(0,.14),1.08*balance/100*strength)
  }
  const scale=hips.parent.getWorldScale(new Vector3()).y
  const drop=Math.min(.40*b.L_UpperLeg.scale.y,crouch*.01/scale)
  hips.position.y-=strength*drop
  // Restrict the pelvis to the common reach of the planted legs. Reserve
  // a little flexion rather than driving a knee into hyperextension.
  for(const [i,{foot}] of toes.entries()){
    if(!influence[i])continue
    const shin=foot.parent,leg=shin.parent
    const socket=leg.position.clone().applyQuaternion(hips.quaternion)
    const delta=pinned[i].position.clone().sub(socket)
    const length=shin.position.clone().add(foot.position).multiply(leg.scale).length()-.001
    const height=Math.sqrt(Math.max(.04,length**2-(delta.x-hips.position.x)**2-(delta.z-hips.position.z)**2))
    const limit=delta.y+height+lift*influence[i]
    hips.position.y-=Math.max(0,hips.position.y-limit)*influence[i]
  }
  for(const [i,sole] of toes.entries()){
    const target=pinned[i]
    if(!influence[i]){
      // Leave a free leg alone unless lowering the pelvis would put it
      // below the ground. Keep its swing when the character is in the air.
      const dy=hips.position.y-baseHeight
      if(target.height+dy>=plane)continue
      target.height=plane
    }
    plant(sole,target,target.height,.00035)
  }
  const low=Math.min(...footHeights(motion))
  if(low<plane)hips.position.y+=plane-low
}
