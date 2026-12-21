import {Bone,MathUtils,Vector3,Quaternion} from 'three'
import {at} from './curves'
const {smoothstep:step,clamp}=MathUtils
const sides=[['L',-1],['R',1]]
const softParents=['C_Hips','C_Spine','C_Chest','L_UpperLeg','R_UpperLeg']
const softKey=name=>name+'_Soft'
export const dynamicOffset=joint=>/^J_Sec_[LR]_(Skirt(Front|Back|Side)0?|Bust[12])$/.test(joint.name)||joint.name.endsWith('_Soft')
export const translating=joint=>dynamicOffset(joint)||/^NOVA_[LR]_(Elbow|Knee)/.test(joint.name)

// Each corrector is a child of the original driver. Splitting its influence
// preserves the bind surface and all primary joint motion at zero response.
export function bindDynamics(rig,b,bones,extra){
  const indices=new Map()
  for(const name of softParents){
    const bone=new Bone()
    bone.name='NOVA_'+softKey(name)
    b[name].add(bone)
    b[softKey(name)]=bone
    indices.set(bones.indexOf(b[name]),[name,bones.length+extra.length])
    extra.push(bone)
  }
  for(const bone of bones){
    if(/^J_Sec_([LR]_(Skirt(Front|Back|Side)[012]?|(Tip|Lower)Sleeve|HoodString[12])|C_Hood)$/.test(bone.name))
      b[bone.name.slice(6)]=bone
  }
  const {skinIndex,skinWeight,position}=rig.body.children[0].geometry.attributes
  const hips=b.C_Hips.getWorldPosition(new Vector3())
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),h=position.getY(i)-hips.y,z=position.getZ(i)-hips.z
    if(h<-.35||h>.22||x>.23)continue
    let driver=null,weight=0
    const sum=new Map()
    for(let j=4*i;j<4*i+4;j++){
      const index=skinIndex.array[j],w=skinWeight.array[j]
      if(w>0)sum.set(index,(sum.get(index)||0)+w)
    }
    for(const [index,w] of sum)if(indices.has(index)&&w>weight){driver=index;weight=w}
    if(driver===null||sum.size>=4)continue
    const [name,target]=indices.get(driver)
    const thigh=name.endsWith('Leg')
    const mask=thigh?
      step(-h,.052,.13)*(1-step(-h,.21,.35)):
      step(h,-.075,.048)*(1-step(h,.128,.218))*(1-step(x,.146,.219))*
        (.33+.67*Math.max(step(-z,.01,.095),step(x,.055,.12)))
    if(mask<.001)continue
    sum.set(driver,weight*(1-mask))
    sum.set(target,weight*mask)
    let j=4*i
    for(const [index,w] of sum){skinIndex.array[j]=index;skinWeight.array[j++]=w}
    while(j<4*i+4){skinIndex.array[j]=0;skinWeight.array[j++]=0}
  }
}

const point=new Vector3()
function landmark(b,bone,x,y,z){
  point.set(x,y,z)
  for(let p=bone;p!==b.C_Hips.parent;p=p.parent)
    point.multiply(p.scale).applyQuaternion(p.quaternion).add(p.position)
  return [point.x,point.y,point.z]
}

// Mass-spring displacement relative to an accelerating attachment. Integrate
// in clip time and warm up cyclic tracks, so seeking and export are reversible.
function response(path,dt,loop,frequency,damping){
  const n=path.length
  const read=i=>path[loop?(i%n+n)%n:clamp(i,0,n-1)]
  const curve=[]
  let position=0,velocity=0
  const omega=2*Math.PI*frequency,step=dt/3
  const drag=Math.exp(-2*damping*omega*step)
  for(let i=loop?-Math.ceil(1.6/dt):0;i<n;i++){
    const acc=(read(i+2)-2*read(i)+read(i-2))/(4*dt*dt)
    for(let sub=0;sub<3;sub++){
      velocity=(velocity-(position*omega*omega+clamp(acc,-42,42))*step)*drag
      position+=velocity*step
    }
    if(i>=0)curve.push(position)
  }
  if(loop)return t=>at(curve,t-Math.floor(t))
  const padded=[curve[0],...curve,curve[n-1],curve[n-1]]
  return t=>at(padded,(1+clamp(t,0,1)*(n-1))/padded.length)
}

function fullness(state){
  return (.4*state.bustSize+.6*state.bustVolume-50)/75
}

export function bakeDynamics(b,state,duration,loop,sample){
  const frames=Math.ceil(duration*60),signals={}
  // Sample attachment points in the unperturbed rib cage frame. Never feed
  // a previous secondary pose back into the acceleration measurement.
  const anchors=sides.map(([side])=>new Vector3().copy(b[side+'_Bust1'].userData.rest)
    .addScaledVector(b[side+'_Bust2'].userData.rest,1+.32*fullness(state)))
  const add=(name,point)=>point.forEach((v,i)=>(signals[name+i]??=[]).push(v))
  for(let i=0;i<frames+(loop?0:1);i++){
    sample(i/frames)
    add('head',landmark(b,b.C_Head,0,.13,.06))
    add('chest',landmark(b,b.C_Chest,0,.074,-.105))
    add('waist',landmark(b,b.C_Spine,0,.04,-.09))
    add('hips',landmark(b,b.C_Hips,0,-.045,.07))
    for(const [i,[side]] of sides.entries()){
      const anchor=anchors[i]
      add(side+'bust',landmark(b,b.C_UpperChest,anchor.x,anchor.y,anchor.z))
      add(side+'leg',landmark(b,b[side+'_UpperLeg'],0,-.205,0))
      add(side+'hand',landmark(b,b[side+'_Hand'],0,0,0))
    }
  }
  const curves={},damp=.38+.0045*state.damping
  const frequency=3.45-.48*fullness(state)-.002*state.fatAmount
  for(const [name,path] of Object.entries(signals)){
    if(name.includes('bust')){
      curves[name]=response(path,duration/frames,loop,frequency,damp*.9)
      continue
    }
    const hz=name.startsWith('head')?2.45:name.includes('hand')?3.3:name.includes('leg')?3.05:4.7-state.fatAmount*.014
    curves[name]=response(path,duration/frames,loop,hz,damp)
  }
  return (name,t)=>curves[name](t)
}

const rotation=new Quaternion(),bendAxis=new Vector3(1,0,0)
// Keep each panel on the outside of its supporting thigh. Rotate about
// the hip, so the front hem does not follow a receding leg through the body.
function supportCloth(b,k,side,state){
  const thigh=b[side+'_UpperLeg']
  const opposite=b[(side==='R'?'L':'R')+'_UpperLeg']
  const swing=joint=>2*Math.atan2(joint.quaternion.x*Math.sign(joint.quaternion.w),Math.abs(joint.quaternion.w))
  const angle=swing(thigh),other=swing(opposite)
  const strength=step(Math.abs(angle-other)+Math.abs(angle)*.35,0,1.15)
  for(const segment of ['Front','Back','Side']){
    const root=b[side+'_Skirt'+segment]||b[side+'_Skirt'+segment+'0']
    if(!root)continue
    root.position.copy(root.userData.rest)
    const dir=segment==='Front'?1:-1
    const front=segment!=='Side'
    const clearance=.012+state.fatAmount*.000075+.005*Math.max(0,((state.skirtLength??50)-50)/50)
    const modular=state.outfit>=5
    const lift=front?Math.max(0,dir*(other-angle))*(modular?.78:.59):0
    if(front){
      rotation.setFromAxisAngle(bendAxis,dir*lift)
      root.position.applyQuaternion(rotation)
      root.quaternion.premultiply(rotation)
    }
    // The hem is suspended from the thigh. Ease its pitch back toward
    // gravity while the lift is still carried by the top of each panel.
    if(modular){
      const swing=angle+dir*lift
      const correction=front?dir*step(dir*swing,.22,1.35)*.48:swing*.53
      rotation.setFromAxisAngle(bendAxis,-correction)
      root.quaternion.premultiply(rotation)
      if(front)root.position.z-=dir*.019*step(dir*swing,.18,1.2)
    }
    const expand=clearance*strength
    root.position.x+=k*expand*(front ? .82 : 1.65)
    if(!front&&!root.name.endsWith('0')){
      root.position.z-=.037*step(angle,.12,1.08)
      root.position.y-=.016*strength
    }
    if(front){
      root.position.z-=dir*expand
      // Pleated skirts have a shorter front panel. Extend its reach as
      // the knee comes up, with progressively less drag near the waistband.
      if(!root.name.endsWith('0')){
        const reach=step(dir*angle,.12,1.08)
        root.position.z-=dir*.031*reach
        root.position.y-=.019*reach
      }
    }
  }
}
const worldToChest=new Quaternion(),offset=new Vector3(),lagged=new Vector3()

// Transfer inertial displacement back into the parent bone's coordinates.
// The root carries the fitted garment and the second joint follows more slowly.
function bustResponse(b,state,v,id){
  worldToChest.identity()
  for(let joint=b.C_UpperChest;joint!==b.C_Hips.parent;joint=joint.parent)
    worldToChest.premultiply(joint.quaternion)
  worldToChest.invert()
  const gain=state.bustMotion*.01*state.softMotion*.01
  const shape=fullness(state)
  // Soften the sharp foot-contact impulses in the walk and dance sources.
  const impact=id==='walk' ? .53 : id==='dance' ? .76 : 1
  const amount=gain*(1+.25*shape)*impact
  const delay=.036+.008*shape
  for(const [side] of sides){
    const first=b[side+'_Bust1'],second=b[side+'_Bust2']
    const key=side+'bust'
    const sample=(out,d)=>out.set(v(key+0,d),v(key+1,d),v(key+2,d)).applyQuaternion(worldToChest)
    sample(offset,0)
    sample(lagged,delay)
    // Smooth saturation bounds excursion even on abrupt user-authored keys.
    const vertical=.014*Math.tanh(amount*(.76*offset.y+.24*lagged.y)/.014)
    const lateral=.007*Math.tanh(amount*.54*offset.x/.007)
    const depth=.006*Math.tanh(amount*(.34*offset.z-.18*offset.y)/.006)
    first.position.copy(first.userData.rest)
    first.position.x+=lateral
    first.position.y+=vertical
    first.position.z+=depth
    first.rotateX(3.1*vertical)
    first.rotateY(-2*lateral)
    second.position.copy(second.userData.rest)
    second.position.y+=.003*Math.tanh(amount*lagged.y/.014)
    second.rotateX(.046*Math.tanh(amount*(lagged.y-offset.y)/.012))
  }
}

export function secondary(b,state,atTime,read,flow,id){
  const v=(key,delay=0)=>read(key,atTime-delay)
  const fabric=state.fabricMotion/100*(1+(.5-(state.fabricWeight??50)/100)*1.25),tissue=state.softMotion/100
  const mass=(state.fatAmount/100)**1.25*tissue*(1-.18*state.muscleVolume/100)
  const lower=state.fatDistribution/100
  const limit=(v,r)=>r*Math.tanh(v/r)
  const inverse=new Quaternion()
  // Spring displacements live in rig space. Cancel the ancestor transforms
  // before applying a local offset, including in an inverted roll.
  const local=(point,parent)=>{
    if(parent===b.C_Hips.parent)return
    local(point,parent.parent)
    point.applyQuaternion(inverse.copy(parent.quaternion).invert()).divide(parent.scale)
  }
  const soft=(name,landmark,amount,delay)=>{
    const bone=b[softKey(name)]
    bone.position.set(limit(v(landmark+0,delay),.013),limit(v(landmark+1,delay),.019),
      limit(v(landmark+2,delay)-.32*v(landmark+1,delay),.014)).multiplyScalar(amount)
    if(amount)local(bone.position,bone.parent)
  }
  bustResponse(b,state,v,id)
  soft('C_Hips','waist',mass*(1.12-.43*lower),.023)
  soft('C_Spine','waist',mass*(1.3-.69*lower),.009)
  soft('C_Chest','chest',mass*(.88-.37*lower),0)
  if(b.C_Hood){
    // Drive the hood and its two drawstrings from the baked chest signal.
    // The lower segment trails the knot and swings away from the torso.
    const sway=delay=>limit(v('chest0',delay)*3.2,.09)
    const lift=delay=>limit(Math.abs(v('chest1',delay))*2.2-v('chest2',delay),.08)
    b.C_Hood.rotation.set(-fabric*lift(.025),0,fabric*sway(.035)*.42)
    for(const [side,k] of sides)for(const j of [1,2]){
      const lag=.037*j+k*.004
      b[side+'_HoodString'+j].rotation.set(fabric*Math.max(0,lift(lag)),0,fabric*sway(lag))
    }
  }
  for(const [side,k] of sides){
    const leg=side+'leg',hand=side+'hand'
    soft(side+'_UpperLeg',leg,mass*(.44+.59*lower),.014)
    const glute=b[side+'_Glute']
    glute.rotateX(limit(1.9*v('hips1',.018)+.7*v(leg+2),.08)*mass*(.55+lower))
    for(const segment of ['Front','Back','Side']){
      for(const suffix of ['','0','1','2']){
        const bone=b[side+'_Skirt'+segment+suffix]
        if(!bone)continue
        const lag=suffix==='2'?.055:suffix==='1'?.028:.012
        const strength=fabric*(suffix===''?1:suffix==='0'?.3:suffix==='1'?.56:.78)
        const drift=v(leg+2,lag)+.55*v('hips2',lag)
        const flare=limit(Math.abs(v(leg+1,lag))*1.8,.075)+flow[3]*.0017
        bone.rotation.set(strength*(limit(-drift*2.35,.17)+(segment==='Front'?flare:segment==='Back'?-flare:0)),
          strength*limit(k*drift,.058),strength*(limit(v(leg+0,lag)*2,.1)+k*flare-flow[2]*.0014))
      }
    }
    supportCloth(b,k,side,state)
    for(const suffix of ['LowerSleeve','TipSleeve']){
      const bone=b[side+'_'+suffix]
      if(!bone)continue
      const d=suffix==='TipSleeve'?.044:.018
      bone.rotation.set(fabric*limit(v(hand+2,d)*2,.11),-k*fabric*limit(v(hand+0,d),.09),k*fabric*(limit(v(hand+1,d)*2,.13)+flow[4]*.0026))
    }
  }
}
