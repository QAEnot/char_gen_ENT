import {MathUtils,Matrix3,Vector3} from 'three'

const {smoothstep:step,lerp}=MathUtils
const bell=(x,c,r)=>Math.exp(-(((x-c)/r)**2))
const radial=(v,r)=>v/Math.sqrt(v*v+r*r)

// Bind-space landmarks are measured before any pose or limb scaling.
// A single displacement field covers the skin, fitted layers and loose seams.
function landmarks(rig){
  const point=key=>rig.bone(key,'R').getWorldPosition(new Vector3())
  return {
    hip:rig.bone('Hips').getWorldPosition(new Vector3()).y,
    neck:rig.bone('Neck').getWorldPosition(new Vector3()),
    head:rig.head.getWorldPosition(new Vector3()),
    shoulder:point('UpperArm'),elbow:point('LowerArm'),wrist:point('Hand'),
    thigh:point('UpperLeg'),knee:point('LowerLeg'),ankle:point('Foot')
  }
}

// Follow the local neck axis from the shoulder girdle to the head joint.
// Fade before the skull so the jaw, scalp and hair keep their original fit.
function neckTargets({neck,head},x,y,z,out){
  const t=(y-neck.y)/(head.y-neck.y)
  if(t<=-1||t>=1)return
  const dx=x-lerp(neck.x,head.x,Math.max(0,t))
  const dz=z-lerp(neck.z,head.z,Math.max(0,t))
  const r=Math.hypot(dx,dz)
  if(r>=.125)return
  const mask=step(t,-1,-.12)*(1-step(r,.058,.125))
  const envelope=mask*(1-step(t,.26,1))
  const lateral=radial(dx,.021),depth=radial(dz,.024)
  const nape=step(dz,-.035,.018)
  const slope=mask*bell(Math.abs(dx),.058,.039)*bell(t,-.12,.43)*(.33+.67*nape)
  for(let i=0;i<3;i++){
    const length=i-1
    const bulk=envelope*(.006+.007*bell(t,.19+.11*length,.48+.14*length))
    out[3*i]+=lateral*bulk
    out[3*i+1]+=slope*(.007-.0015*length)
    out[3*i+2]+=depth*bulk*(.42+.45*nape)
  }
  for(let i=0;i<2;i++){
    const fullness=envelope*(i?.008:.012)*(.78+.22*bell(t,.42,.5))
    out[9+3*i]+=lateral*fullness
    out[10+3*i]+=.002*slope
    out[11+3*i]+=depth*fullness
  }
}

// Five targets: compact, medium and long muscle bellies, then two
// stylized fat distributions. Coordinates and offsets are in metres.
function targets(rig,x,y,z,out){
  const {hip,shoulder,elbow,wrist,thigh,knee,ankle}=rig
  const u=Math.abs(x),side=Math.sign(x),h=y-hip
  const arm=step(u,shoulder.x-.01,shoulder.x+.052)*step(h,.218,.314)*(1-step(u,wrist.x-.06,wrist.x))
  const upper=u<elbow.x
  const a=upper?shoulder:elbow,b=upper?elbow:wrist
  const t=(u-a.x)/(b.x-a.x)
  const dy=y-lerp(a.y,b.y,t),dz=z-lerp(a.z,b.z,t)
  const armY=arm*radial(dy,.033),armZ=arm*radial(dz,.034)
  const deltoid=bell(u,shoulder.x+.025,.051)*step(h,.27,.353)*(1-step(h,.41,.45))
  const armEnds=step(t,-.05,.17)*(1-step(t,.78,1))

  const high=y>knee.y
  const c=high?thigh:knee,d=high?knee:ankle
  const v=(c.y-y)/(c.y-d.y)
  const leg=step(v,0,.27)*(1-step(v,.72,1))
  const legX=radial(u-lerp(c.x,d.x,v),high?.064:.043)*step(u,0,.058)
  const legZ=radial(z-lerp(c.z,d.z,v),high?.065:.046)
  const back=step(z,-.025,.045)
  const trunk=(1-step(u,.14,.275))*(1-step(h,.244,.36))
  const flank=trunk*radial(u,.096),sagittal=trunk*radial(z+.01,.066)
  const lat=bell(h,.234,.088)
  const core=bell(h,.12,.125)

  for(let i=0;i<3;i++){
    const length=i-1
    const width=1+length*.295
    const bicep=bell(t,upper?.54:.38,(upper?.275:.31)*width)
    const armBulk=armEnds*(upper?.019:.012)*bicep+.004*bell(u,elbow.x,.136)
    const quad=bell(v,high?.43:.34,(high?.32:.235)*width)
    const legBulk=leg*quad*(high?.026:.019)
    const rib=bell(h,.22,.102*width)
    const k=i*3
    out[k]=side*(flank*(.014*lat+.008*rib+.004*core)+.01*deltoid+legX*legBulk)
    out[k+1]=armY*armBulk+.014*deltoid
    out[k+2]=armZ*(armBulk+.014*deltoid)+sagittal*(.008*rib+.006*core)+
      legZ*legBulk*(high?1.12-.33*back:.52+.72*back)
  }

  const belly=bell(h,.087,.134),pelvis=bell(h,-.046,.145)
  const limb=high?step(v,-.12,.34)*(1-step(v,.7,1))*bell(v,.27,.54):
    leg*bell(v,.38,.43)
  const armPad=.014*bell(u,shoulder.x+.106,.142)
  for(let i=0;i<2;i++){
    const k=9+i*3
    const waist=i?.023:.06,hips=i?.046:.017
    const pad=limb*(high?(i?.03:.014):.011)
    out[k]=side*(flank*(waist*belly+hips*pelvis+.014*lat)+pad*legX)
    out[k+1]=armY*armPad
    out[k+2]=sagittal*(waist*belly*(1.34-.72*back)+hips*pelvis*(.53+.47*back)+.012*lat)+
      pad*legZ+armZ*armPad
  }
  neckTargets(rig,x,y,z,out)
  return out
}

// Cache offsets and their spatial derivatives once. Inverse-transpose
// transport retains the original smoothed normals and material boundaries.
function bake(joints,base){
  const data=new Float32Array(base.length*20)
  const sample=new Float64Array(15),offset=new Float64Array(15)
  const h=.0001
  for(let i=0;i<base.length;i+=3){
    const x=base[i],y=base[i+1],z=base[i+2]
    targets(joints,x,y,z,offset)
    const at=i*20
    data.set(offset,at)
    for(let axis=0;axis<3;axis++){
      targets(joints,x+(axis===0?h:0),y+(axis===1?h:0),z+(axis===2?h:0),sample)
      for(let j=0;j<15;j++)data[at+15*(axis+1)+j]=(sample[j]-offset[j])/h
    }
  }
  return data
}

export function physique(rig){
  const joints=landmarks(rig)
  const {position,normal}=rig.body.children[0].geometry.attributes
  const matrix=new Matrix3(),n=new Vector3(),delta=new Float64Array(12)
  let data
  return (s,base)=>{
    const mass=s.muscleVolume/100,length=(s.muscleLength-50)/50
    const fat=s.fatAmount/100,blend=s.fatDistribution/100
    if(!mass&&!length&&!fat)return
    data??=bake(joints,base)
    // Redistribute the existing contour as length changes, keeping
    // overall stature, bone lengths and joint centres fixed.
    const short=Math.max(0,-length)*(.34+mass)
    const long=Math.max(0,length)*(.34+mass)
    const mid=mass-short-long,central=fat*(1-blend),lower=fat*blend
    for(let i=0;i<base.length;i+=3){
      for(let j=0;j<12;j++){
        const k=i*20+15*Math.floor(j/3)+j%3
        delta[j]=data[k]*short+data[k+3]*mid+data[k+6]*long+data[k+9]*central+data[k+12]*lower
      }
      for(let j=0;j<3;j++)position.array[i+j]+=delta[j]
      matrix.set(1+delta[3],delta[6],delta[9],delta[4],1+delta[7],delta[10],delta[5],delta[8],1+delta[11])
      n.fromArray(normal.array,i).applyNormalMatrix(matrix.invert().transpose()).toArray(normal.array,i)
    }
    normal.needsUpdate=true
  }
}

// Extra angle for lowered arms, in degrees. Leave wide gestures untouched.
export const armRoom=s=>2.2*s.muscleVolume/100+(3.4+1.6*s.fatDistribution/100)*s.fatAmount/100+1.6*Math.max(0,(s.upperArm-50)/50,(s.ribWidth-50)/50)

// Additional contour controls use the same bind-space landmarks as fat and
// muscle. Taper around the joint centres to preserve the bend correctors.
function contour(j,d,x,y,z,out){
  const u=Math.abs(x),side=Math.sign(x),h=y-j.hip
  const {neck,head,shoulder,elbow,wrist,thigh,knee,ankle}=j
  const trunk=(1-step(u,.11,.195))*(1-step(h,.26,.36))
  const rib=bell(h,.218,.102)*trunk
  const belly=bell(h,.087,.094)*trunk*step(-z,.005,.085)
  let dx=.021*d.ribWidth*rib*radial(x,.069)
  let dy=0,dz=.021*d.ribDepth*rib*radial(z+.01,.058)-.031*d.belly*belly
  if(h>.2){
    const t=(y-neck.y)/(head.y-neck.y)
    const nape=z-lerp(neck.z,head.z,Math.max(0,t))
    const collar=step(t,-1,-.12)*(1-step(t,.21,.6))*(1-step(Math.hypot(x,nape),.058,.12))
    dx+=.011*d.neckWidth*collar*radial(x,.021)
    dz+=.011*d.neckWidth*collar*radial(nape,.021)
    const upper=u<elbow.x
    const a=upper?shoulder:elbow,b=upper?elbow:wrist
    const f=(u-a.x)/(b.x-a.x)
    const size=step(f,0,.26)*(1-step(f,.64,1))*step(h,.2,.31)*
      (upper?.016*d.upperArm:.012*d.forearm)*bell(f,upper?.47:.36,.49)
    dy+=size*radial(y-lerp(a.y,b.y,f),.035)
    dz+=size*radial(z-lerp(a.z,b.z,f),.035)
  }
  if(y<thigh.y&&y>ankle.y){
    const high=y>knee.y
    const a=high?thigh:knee,b=high?knee:ankle
    const t=(a.y-y)/(a.y-b.y)
    const size=step(t,0,.26)*(1-step(t,.65,1))*
      (high?.027*d.thigh*bell(t,.34,.51):.018*d.calf*bell(t,.36,.33))
    dx+=size*side*radial(u-lerp(a.x,b.x,t),high?.059:.042)*step(u,0,.052)
    dz+=size*radial(z-lerp(a.z,b.z,t),high?.064:.041)
  }
  out[0]=dx;out[1]=dy;out[2]=dz
}

const contourKeys=['ribWidth','ribDepth','belly','neckWidth','upperArm','forearm','thigh','calf']
export function shapeLimbs(rig){
  const joints=landmarks(rig)
  const {position,normal}=rig.body.children[0].geometry.attributes
  const m=new Matrix3(),n=new Vector3()
  const offset=new Float64Array(3),sample=new Float64Array(3)
  let last,field
  return (s,base)=>{
    if(contourKeys.every(k=>s[k]===50))return
    const key=contourKeys.map(k=>s[k]).join()
    if(last!==key){
      const d=Object.fromEntries(contourKeys.map(k=>[k,(s[k]-50)/50]))
      const h=.0001
      field??=new Float32Array(base.length*4)
      for(let i=0;i<base.length;i+=3){
        const x=base[i],y=base[i+1],z=base[i+2]
        contour(joints,d,x,y,z,offset)
        field.set(offset,4*i)
        for(let a=0;a<3;a++){
          contour(joints,d,x+(a===0?h:0),y+(a===1?h:0),z+(a===2?h:0),sample)
          for(let k=0;k<3;k++)field[4*i+3+a*3+k]=(sample[k]-offset[k])/h+(a===k?1:0)
        }
      }
      last=key
    }
    for(let i=0;i<base.length;i+=3){
      const at=4*i
      for(let k=0;k<3;k++)position.array[i+k]+=field[at+k]
      m.fromArray(field,at+3).invert().transpose()
      n.fromArray(normal.array,i).applyNormalMatrix(m).toArray(normal.array,i)
    }
    normal.needsUpdate=true
  }
}
