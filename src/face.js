import {matureFace} from './age'
import {MathUtils} from 'three'
import {faceDetails} from './details'
import {makeup,tint} from './tint'

const step=MathUtils.smoothstep
const bell=x=>Math.exp(-x*x)
const keys=[...Object.keys(faceDetails),'eyes','eyeSpace','jaw']
const scale=v=>(v-50)/50

// Work in millimetres around the head joint. Continuous fields move the
// lips, eye sockets, lashes and whites together, including at the midline.
function deform(pivot,d,eye,brow,brows,maturity){
  return (src,i,offset,out)=>{
    const x=1000*(src[i]+(offset?.[i]||0)-pivot.x)
    const y=1000*(src[i+1]+(offset?.[i+1]||0)-pivot.y)
    const z=1000*(src[i+2]+(offset?.[i+2]||0)-pivot.z)
    const u=Math.abs(x),side=Math.sign(x)
    // The back of the skull belongs to Body. Keep the shared edge still,
    // from the throat under the jaw up to the temples and hairline.
    const border=Math.max(50-.53*u,15+.39*Math.max(0,y-94))
    const join=step(-z,border,border+26)
    const front=step(-z,8,58)
    const face=front*(1-step(y,67,151))
    const cheek=bell((u-52)/30)*bell((y-20)/25)*front
    const chin=1-step(y,-22,4)
    const socket=step(u,0,20)*(1-step(u,72,109))*step(y,9,38)*(1-step(y,85,122))*step(-z,14,47)
    const oldEye=bell((u-42)/45)*bell((y-65)/38)
    const nose=bell(u/13)*bell((y-27)/13)*step(-z,88,103)
    const lips=(1-step(u,20,45))*bell(y/19)*front
    const ear=step(u,89,106)*(1-step(Math.abs(z+7),14,41))*bell((y-36)/46)
    let dx=.105*d.jaw*x*bell((y-7)/46)*front+.085*d.faceWidth*x*face
    dx+=side*(6*d.eyeSpace*oldEye*step(u,0,12)+.19*d.eyeWidth*(u-eye.x)*socket+
      5*d.cheekbones*bell((y-42)/22)*step(u,37,77)*front+
      3*d.cheeks*cheek+4*d.chinWidth*chin*step(u,0,21)*front)
    dx+=x*(.28*d.noseWidth*nose+.24*d.mouthWidth*lips)
    let dy=.27*d.eyes*(y-65)*oldEye+(.11*d.faceLength*(y-61)-7*d.chinLength*chin)*face
    dy+=socket*(7*d.eyeLevel+.21*(u-eye.x)*d.eyeTilt)+4.8*d.noseLevel*nose+
      (5*d.mouthLevel+4*d.lipCurve*step(u,1,24))*lips
    if(brows[i/3])dy+=9*d.browLevel+.25*d.browTilt*(u-brow.x)+.33*d.browWidth*(y-brow.y)
    let dz=-5.4*d.noseDepth*nose-6*d.cheeks*cheek-2*d.cheekbones*cheek
    if(maturity>0){
      // Soft tissue drops below the cheekbone and along the lower jaw.
      const fold=bell((u-42)/22)*bell((y-1)/22)*front
      dx+=side*2.7*fold*maturity
      dy-=maturity*(4.6*cheek+4.4*fold)
      dz+=maturity*(1.9*cheek-3*fold)
    }
    const rim=d.earSize*ear
    out[i]=(join*dx+side*(u-87)*.24*rim)*.001
    out[i+1]=(join*dy+.25*(y-36)*rim)*.001
    out[i+2]=join*dz*.001
  }
}

export function sculptFace(face,pivot){
  const g=face.children[0].geometry
  const {position,uv}=g.attributes
  const source=position.array.slice(),tex=uv.array.slice()
  const brows=new Uint8Array(position.count),irises=new Set()
  const find=name=>face.children.find(m=>m.material.name.includes(name))
  const iris=find('EyeIris'),skin=find('SKIN')
  function center(mesh){
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
    for(const i of mesh.geometry.index.array){
      const x=Math.abs(position.getX(i)-pivot.x),y=position.getY(i)-pivot.y
      left=Math.min(x,left);right=Math.max(x,right)
      bottom=Math.min(y,bottom);top=Math.max(y,top)
    }
    return {x:(left+right)*500,y:(bottom+top)*500}
  }
  const eye=center(iris),brow=center(find('FaceBrow'))
  for(const i of find('FaceBrow').geometry.index.array)brows[i]=1
  for(const mesh of [iris,find('EyeHighlight')])for(const i of mesh.geometry.index.array)irises.add(i)
  // The GLBs share one attribute set across all primitives. Store the
  // authored deltas once, then evaluate F(P + delta) - F(P) for each pose.
  const morphs=g.morphAttributes.position.map(attr=>{
    const base=attr.array.slice(),indices=[]
    for(let i=0;i<base.length;i+=3)if(base[i]||base[i+1]||base[i+2])indices.push(i)
    return {attr,base,indices}
  })
  const delta=new Float64Array(source.length),target=new Float64Array(source.length)
  let last='',look='50,0,0'
  return s=>{
    const shape=keys.map(k=>s[k]).join()+','+s.faceAge
    if(last!==shape){
      const d=Object.fromEntries(keys.map(k=>[k,scale(s[k])]))
      const maturity=matureFace(d,s.faceAge)
      // Reserve cheek and eyelid clearance when several controls pull
      // the same region simultaneously at the ends of their ranges.
      const stress=Math.max(1,(Math.abs(d.eyes)+Math.abs(d.eyeTilt)+Math.abs(d.eyeWidth)+Math.abs(d.eyeLevel))/3.35)
      d.eyeTilt/=stress;d.eyeWidth/=stress;d.eyeLevel/=stress
      const chinLoad=Math.max(1,Math.abs(d.chinLength+d.faceLength)/1.65)
      d.chinLength/=chinLoad;d.faceLength/=chinLoad
      const field=deform(pivot,d,eye,brow,brows,maturity)
      for(let i=0;i<source.length;i+=3)field(source,i,null,delta)
      for(let i=0;i<source.length;i++)position.array[i]=source[i]+delta[i]
      position.needsUpdate=true
      for(const {attr,base,indices} of morphs){
        for(const i of indices){
          field(source,i,base,target)
          for(let j=i;j<i+3;j++)attr.array[j]=base[j]+target[j]-delta[j]
        }
        attr.needsUpdate=true
      }
      // Three caches a packed texture per geometry for morphs. Rebuild
      // only on a shape edit, never during playback or colour changes.
      for(const m of face.children)m.geometry.dispose()
      last=shape
    }
    const irisAge=(s.faceAge??25)-25
    const gaze=[s.irisSize,s.lookX,s.lookY,irisAge].join()
    if(look!==gaze){
      const size=1+.205*scale(s.irisSize)-(irisAge<0?.009:.0018)*irisAge
      for(const i of irises){
        const u=tex[i*2],v=tex[i*2+1],cx=u<.5?.25:.75
        uv.setXY(i,cx+(u-cx-.00059*s.lookX)/size,.5+(v-.5+.0009*s.lookY)/size)
      }
      uv.needsUpdate=true
      look=gaze
    }
    const eyebrow=find('FaceBrow').material
    eyebrow.color.copy(eyebrow.userData.original)
    if(s.grayHair)eyebrow.color.lerp({r:.49,g:.46,b:.53},s.grayHair*.0075)
    skin.material.color.set(s.skin)
    makeup(skin.material,s)
    tint(iris.material,s.iris,'iris',s.splitIris?s.irisRight:s.iris)
  }
}
