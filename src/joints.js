import {Bone,MathUtils,Quaternion,Vector3} from 'three'

const sides=[['L',-1],['R',1]]
const {smoothstep}=MathUtils

// Signed distances from each joint, increasing towards the hand or foot.
// Paired rotations at each station preserve width along the hinge axis.
const elbows={name:'Elbow',parent:'UpperArm',joint:'LowerArm',
  stations:[-.12,-.09,-.065,-.047,-.033,-.022,-.014,-.007,0,.007,.014,.022,.033,.047,.065,.09,.12],
  span:.063,step:.0045,arc:.079,crease:.054,tip:.0035,cap:.022}
const knees={name:'Knee',parent:'UpperLeg',joint:'LowerLeg',
  stations:[-.165,-.128,-.098,-.075,-.054,-.038,-.023,-.011,0,.011,.023,.038,.054,.075,.098,.128,.165],
  span:.115,step:.0055,arc:.093,crease:.09,tip:.004,cap:.055}
const wrists={name:'Wrist',parent:'LowerArm',joint:'Hand',span:.037,step:.0045}
const ankles={name:'Ankle',parent:'LowerLeg',joint:'Foot',span:.055,step:.007}
const profiles=[elbows,knees,wrists,ankles]
const down=new Vector3(0,-1,0),right=new Vector3(1,0,0),left=new Vector3(-1,0,0)
const axisOf=(type,k)=>type===knees||type===ankles ? down : k===1 ? right : left

// Split long edges across the bend before assigning weights. Reuse shared
// midpoints across material primitives, keeping separate UV seams intact.
function refine(meshes,region,x){
  const attrs=meshes[0].geometry.attributes
  const skin=meshes[0].geometry
  const edges=new Map(),added=[]
  for(const {geometry} of meshes){
    const src=geometry.index.array,out=[]
    function triangle(a,b,c){
      let span=0,p,q,r
      for(let j=0;j<3;j++){
        const joint=region[a]
        if(joint&&joint===region[b]){
          const dx=Math.abs(x[a]-x[b])
          const center=(x[a]+x[b])*.5
          const {step,span:reach}=joint.type
          const spacing=geometry!==skin ? .012 : Math.abs(center)<reach/3 ? step : step*2
          if(dx>span&&Math.abs(center)<reach&&dx>spacing){
            span=dx;p=a;q=b;r=c
          }
        }
        const t=a;a=b;b=c;c=t
      }
      if(p===undefined){out.push(a,b,c);return}
      const key=Math.min(p,q)+'/'+Math.max(p,q)
      let m=edges.get(key)
      if(m===undefined){
        m=x.length
        edges.set(key,m)
        region[m]=region[p]
        added.push([p,q])
        x.push((x[p]+x[q])*.5)
      }
      triangle(p,m,r)
      triangle(m,q,r)
    }
    for(let i=0;i<src.length;i+=3)triangle(src[i],src[i+1],src[i+2])
    geometry.setIndex(out)
  }
  for(const [name,attr] of Object.entries(attrs)){
    const size=attr.itemSize,data=new attr.array.constructor(x.length*size)
    data.set(attr.array)
    if(name!=='skinIndex'&&name!=='skinWeight'){
      let offset=attr.array.length
      for(const [a,b] of added)for(let i=0;i<size;i++)data[offset++]=(data[size*a+i]+data[size*b+i])*.5
    }
    const expanded=new attr.constructor(data,size,attr.normalized)
    if(name==='normal'){
      const n=new Vector3()
      for(let i=attr.count;i<expanded.count;i++)n.fromBufferAttribute(expanded,i).normalize().toArray(data,3*i)
    }
    for(const mesh of meshes)mesh.geometry.setAttribute(name,expanded)
  }
}


function addJoint(b,parent,name,pivot,offset,extra){
  const bone=b[name]=new Bone()
  bone.name='NOVA_'+name
  bone.position.copy(pivot).add(offset)
  parent.add(bone)
  extra.push(bone)
}

export function bindJoints(b,bones,extra,meshes){
  const {position,skinIndex,skinWeight}=meshes[0].geometry.attributes
  const distance=new Array(position.count),region=[]
  for(const type of profiles)for(const [side,k] of sides){
    const upper=b[side+'_'+type.parent],lower=b[side+'_'+type.joint]
    const axis=axisOf(type,k),pivot=lower.getWorldPosition(new Vector3())
    const u=bones.indexOf(upper),l=bones.indexOf(lower)
    const sleeve=type===elbows?bones.findIndex(j=>j.name==='J_Sec_'+side+'_LowerSleeve'):-1
    const name=side+'_'+type.name
    const start=bones.length+extra.length
    const joint={type,k,pivot,start,u,l}
    if(type.stations){
      for(const [i,s] of type.stations.entries()){
        const key=name+(s===0?'':i)
        const offset=axis.clone().multiplyScalar(s)
        for(const suffix of ['','B'])addJoint(b,upper,key+suffix,lower.position,offset,extra)
      }
    }else{
      for(let j=1;j<=3;j++)addJoint(b,upper,name+j,lower.position,new Vector3(),extra)
    }
    const point=new Vector3()
    for(let i=0;i<position.count;i++){
      const s=point.fromBufferAttribute(position,i).sub(pivot).dot(axis)
      if(type===ankles ? s<-.10 : Math.abs(s)>(type.stations?.at(-1)??type.span*1.6))continue
      let total=0
      for(let j=4*i;j<4*i+4;j++){
        const index=skinIndex.array[j]
        if(index===u||index===l||index===sleeve)total+=skinWeight.array[j]
      }
      if(total>.99999){
        region[i]=joint
        distance[i]=s
      }
    }
  }
  refine(meshes,region,distance)
  const attrs=meshes[0].geometry.attributes
  const skin=new Set(meshes[0].geometry.index.array)
  const n=new Vector3(),n0=new Vector3()
  for(let i=0;i<region.length;i++){
    if(!region[i])continue
    const {type,k,pivot,start,u,l}=region[i]
    const x=distance[i],stations=type.stations
    if(!stations){
      // A short rotation gradient keeps the hand, fingers, heel and sole
      // rigid beyond the joint. Fade the ankle earlier towards the instep.
      const instep=type===ankles?smoothstep(pivot.z-attrs.position.getZ(i),.012,.084):0
      const t=type===ankles?smoothstep(x+.041*instep,-.058,.032):smoothstep(x,-.034,.029)
      const idx=[u,start,start+1,start+2,l]
      const a=Math.min(3,Math.floor(t*4)),f=t*4-a
      attrs.skinIndex.setXYZW(i,idx[a],idx[a+1],0,0)
      attrs.skinWeight.setXYZW(i,1-f,f,0,0)
      continue
    }
    if(type===elbows&&skin.has(i)){
      const amount=.92*(1-smoothstep(Math.abs(x),.021,.096))
      const cy=pivot.y-.035*Math.min(0,x)
      const cz=pivot.z-.072*Math.max(0,x)
      const y=attrs.position.getY(i)-cy,z=attrs.position.getZ(i)-cz
      const radius=.0275+.0055*smoothstep(Math.abs(x),.014,x>0 ? .063 : .086)
      const f=1+amount*(radius/Math.max(1e-6,Math.hypot(y,z))-1)
      attrs.position.setY(i,cy+y*f)
      attrs.position.setZ(i,cz+z*f)
      n.set(0,y,z).normalize().lerp(n0.fromBufferAttribute(attrs.normal,i),1-amount).normalize()
      attrs.normal.setXYZ(i,n.x,n.y,n.z)
    }

    if(type===knees&&skin.has(i)){
      // Preserve the thigh and calf tapers. The patella sits forward of
      // the narrower shin, with a flatter section across the condyles.
      const d=Math.abs(x)
      const amount=.88*(1-smoothstep(d,.024,.113))
      const cx=pivot.x-k*(x<0 ? .06 : .025)*x
      const cz=pivot.z+(x<0 ? .055 : .18)*x
      const width=.036+.006*smoothstep(d,.015,.092)
      const depth=.045+.006*smoothstep(d,.022,.097)
      const dx=attrs.position.getX(i)-cx,dz=attrs.position.getZ(i)-cz
      const f=1+amount*(1/Math.max(1e-6,Math.hypot(dx/width,dz/depth))-1)
      attrs.position.setX(i,cx+dx*f)
      // Ease the shin into the knee axis instead of carrying the calf's
      // rear offset through the fold (visible along the suit piping).
      const align=.008*smoothstep(x,0,.044)*(1-smoothstep(x,.044,.142))
      attrs.position.setZ(i,cz+dz*f-align)
      n.set(dx/(width*width),0,dz/(depth*depth)).normalize().lerp(n0.fromBufferAttribute(attrs.normal,i),1-amount).normalize()
      attrs.normal.setXYZ(i,n.x,n.y,n.z)
    }
    let j=0
    while(j<stations.length-2&&x>stations[j+1])j++
    const f=.5*(x-stations[j])/(stations[j+1]-stations[j])
    const index=start+2*j
    attrs.skinIndex.setXYZW(i,index,index+1,index+2,index+3)
    attrs.skinWeight.setXYZW(i,.5-f,.5-f,f,f)
  }
}

const hinge=new Vector3(),forward=new Vector3(),inside=new Vector3()
const qRoll=new Quaternion()
const unit=new Vector3(1,1,1)
// Split the central portion of each muscle from its existing influence.
// This leaves the joint gradients, attachment points and limb length intact.
export function bindMuscles(b,bones,extra,mesh){
  const {skinIndex,skinWeight,position}=mesh.geometry.attributes
  const drivers=new Map()
  for(const [side] of sides){
    for(const arm of [true,false]){
      const key=side+(arm?'_Biceps':'_Calf')
      const parent=b[side+(arm?'_UpperArm':'_LowerLeg')]
      const end=b[side+(arm?'_LowerArm':'_Foot')]
      const bone=b[key]=new Bone()
      bone.name='NOVA_'+key
      bone.position.copy(end.position).multiplyScalar(arm?.34:.53)
      parent.add(bone)
      const origin=parent.getWorldPosition(new Vector3())
      const axis=end.getWorldPosition(new Vector3()).sub(origin)
      drivers.set(bones.indexOf(parent),{arm,origin,axis:axis.divideScalar(axis.lengthSq()),index:bones.length+extra.length})
      extra.push(bone)
    }
  }
  const point=new Vector3()
  for(let i=0;i<position.count;i++){
    let slot=-1,driver=-1
    for(let j=4*i;j<4*i+4;j++){
      if(!skinWeight.array[j])slot=j
      else if(drivers.has(skinIndex.array[j]))driver=j
    }
    if(slot<0||driver<0)continue
    const {arm,origin,axis,index}=drivers.get(skinIndex.array[driver])
    const t=point.fromBufferAttribute(position,i).sub(origin).dot(axis)
    const w=arm?smoothstep(t,.07,.29)*(1-smoothstep(t,.32,.50)):
      smoothstep(t,.39,.53)*(1-smoothstep(t,.55,.78))
    if(!w)continue
    skinIndex.array[slot]=index
    skinWeight.array[slot]=w*skinWeight.array[driver]
    skinWeight.array[driver]-=skinWeight.array[slot]
  }
}

export function updateJoints(b,state){
  const bulk=state.muscleVolume/100*(1.15-.003*state.muscleLength)*(1-.003*state.fatAmount)
  for(const [side] of sides){
    const elbow=b[side+'_LowerArm'].quaternion
    const flex=smoothstep(2*(elbow.y**2+elbow.z**2),.04,1.6)
    const ankle=b[side+'_Foot'].quaternion
    const toe=smoothstep(-2*(ankle.x*ankle.w-ankle.y*ankle.z),0,.65)
    const calf=bulk*(.035*smoothstep(Math.abs(b[side+'_LowerLeg'].quaternion.x),.08,.75)+.09*toe)
    b[side+'_Biceps'].scale.set(1,1+.12*bulk*flex,1+.16*bulk*flex)
    b[side+'_Calf'].scale.set(1+calf*.7,1,1+calf)
  }
  for(const type of profiles)for(const [side,k] of sides){
    const lower=b[side+'_'+type.joint],q=lower.quaternion
    const prefix=side+'_'+type.name
    if(!type.stations){
      for(let i=1;i<=3;i++){
        const joint=b[prefix+i]
        joint.quaternion.identity().slerp(q,i/4)
        joint.scale.lerpVectors(unit,lower.scale,i/4)
      }
      continue
    }
    const {stations}=type
    const r=type===knees ? .043+.004*state.muscleVolume/100+.006*state.fatAmount/100 :
      .0255+.0035*state.muscleVolume/100+.006*state.fatAmount/100
    const axis=axisOf(type,k)
    // Separate flexion from axial rotation in the actual bend plane.
    forward.copy(axis).applyQuaternion(q)
    hinge.crossVectors(axis,forward)
    const a=.5*Math.atan2(hinge.length(),forward.dot(axis))
    if(a<1e-7)hinge.set(0,0,1)
    else hinge.normalize()
    const sin=Math.sin(a),cos=Math.cos(a)
    forward.copy(axis).applyAxisAngle(hinge,a)
    inside.crossVectors(hinge,forward)
    const axial=q.x*axis.x+q.y*axis.y
    const roll=2*Math.atan2(axial*Math.sign(q.w),Math.abs(q.w))

    for(let i=0;i<stations.length;i++){
      const x=stations[i],s=Math.abs(x),sign=Math.sign(x)
      const name=prefix+(x===0?'':i),left=b[name],right=b[name+'B']
      // Unroll the outside over the joint and join the straight shafts
      // tangentially. The inside compresses progressively until contact.
      const arc=r*a
      const length=s+arc*(1-(1-Math.min(1,s/type.arc))**2)
      const t=Math.min(a,length/r),tail=Math.max(0,length-arc)
      const ox=r*Math.sin(t)+tail*cos
      const tip=type.tip*sin*sin*(1-smoothstep(s,0,type.cap))
      const oy=-r*Math.cos(t)+tail*sin-tip
      const gap=s*cos-r*sin
      const ease=Math.min(.01,r*sin)
      const ix=gap>=ease ? gap : gap<=-ease ? 0 : (gap+ease)**2/(4*ease)
      const fold=type===knees ? smoothstep(s,0,.052) : 1
      const iy=s*sin*fold+r*cos+r*(1-cos)*(1-smoothstep(s,0,type.crease))
      const dx=(ox-ix)*.5/r,dy=(iy-oy)*.5/r
      // A symmetric pair of rotations averages to the desired direction
      // times cos(spread), keeping the full transverse diameter in glTF.
      const angle=a+sign*Math.atan2(dx,dy)
      const spread=Math.acos(Math.min(1,Math.hypot(dx,dy)))
      const twist=roll*smoothstep(x,stations[0],stations.at(-1))
      qRoll.setFromAxisAngle(axis,twist)
      left.position.copy(lower.position).addScaledVector(forward,sign*(ox+ix)*.5)
        .addScaledVector(inside,(oy+iy)*.5)
      right.position.copy(left.position)
      left.quaternion.setFromAxisAngle(hinge,angle-spread).multiply(qRoll)
      right.quaternion.setFromAxisAngle(hinge,angle+spread).multiply(qRoll)
    }
  }
}
