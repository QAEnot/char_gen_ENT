import {silverHair} from './tint'
import {skinHair} from './rigging'
import * as T from 'three'
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'

// Crown mesh, default dye and additional locks in head-local space.
const cuts=[
  [4,'#ff96b7',twins], [4,'#8073c9',buns], [3,'#ec9377',pony],
  [4,'#a36855',braids], [3,'#9cc6fd',waves], [4,'#67c6c1',side]
]
export const hairSource=id=>id===11?6:id===12?7:cuts[id-5]?.[0]??id
export const hairTint=s=>s.hairColor||cuts[s.hair-5]?.[1]
const shared=new Map()
const tau=2*Math.PI

// Each control point is [x,y,z,radius] in mm. Sample the radius along
// the same spline as the centerline so the taper follows each bend.
function lock(points){
  const n=points.length*5, sides=12
  const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z).multiplyScalar(.001)))
  const g=new T.TubeGeometry(path,n,1,sides,false),p=g.attributes.position
  const center=new T.Vector3(),v=new T.Vector3()
  for(let i=0;i<=n;i++){
    const t=path.getUtoTmapping(i/n),k=t*(points.length-1)
    const j=Math.min(points.length-2,Math.floor(k))
    const r=T.MathUtils.lerp(points[j][3],points[j+1][3],k-j)*.001
    path.getPoint(t,center)
    for(let a=0;a<=sides;a++){
      const index=i*(sides+1)+a
      g.attributes.uv.setXY(index,a/sides,1-i/n)
      v.fromBufferAttribute(p,index).sub(center).multiplyScalar(r).add(center)
      p.setXYZ(index,v.x,v.y,v.z)
    }
  }
  g.computeVertexNormals()
  return g
}

function twins(add,tie){
  for(const s of [-1,1]){
    tie(s*119,158,43,29,[s,.53,.2])
    for(let j=-2;j<=2;j++){
      add([[s*85,138,39,14],[s*133,170,45+j*10,19],[s*(163+j*8),145,54+j*20,24],
        [s*(180+j*9),43,75+j*21,23],[s*(177+j*14),-91,111+j*20,20],
        [s*(196+j*16),-211+j*12,129+j*17,13],[s*(210+j*19),-315+Math.abs(j)*35+j*6,105+j*18,.1]])
    }
  }
}
// A continuous shell replaces the open-ended rings. Use the same strand
// coordinate for relief and color so both wrap around without a UV seam.
function bunGeometry(side){
  const sphere=new T.SphereGeometry(1,64,80)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const g=mergeVertices(sphere)
  const p=g.attributes.position
  const uv=new T.Float32BufferAttribute(new Float32Array(p.count*2),2)
  const c=Math.sqrt(3)/2
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const strand=y+.065*z+.085*x*y+.036*x*z
    const groove=(1-Math.cos(tau*strand*3.85))*.5
    const radius=57-3.1*groove**2*(1-y*y)
    const axis=y*(53-6*y**12)
    const radial=x*radius
    p.setXYZ(i,side*(118+c*axis+.5*radial)*.001,
      (189-.5*axis+c*radial)*.001,(7-side*z*radius)*.001)
    uv.setXY(i,.5+2.9*strand,.47+.26*side*z)
  }
  g.setAttribute('uv',uv)
  g.computeVertexNormals()
  return g
}

function buns(add,tie){
  for(const s of [-1,1]){
    tie(s*99,170,8,39,[s,1,0])
    add(bunGeometry(s))
    add([[s*99,160,-3,8],[s*119,114,-35,7],[s*113,37,-68,5],[s*130,-21,-46,.1]])
  }
}
function pony(add,tie){
  tie(0,193,108,32,[0,.65,1])
  for(let j=-3;j<=3;j++){
    const x=j*14,f=Math.abs(j)
    add([[0,161,67,15],[x*.45,202,119,16],[x,213-f*6,174-f*10,21],
      [x*1.35,146,224-f*14,22],[x*1.4,-9,219-f*17,22],
      [x*1.25,-139+f*10,211-f*13,14],[x*1.35+26,-250+f*23+j*7,247-f*17,.1]])
  }
}
function braids(add,tie){
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      // Positive local Z points toward the back. Gather behind the ears
      // and curve over the shoulders before letting the braids hang.
      const points=[[s*72,82,42,18],[s*96,28,76,23]]
      for(let i=0;i<=28;i++){
        const a=i/28*2.7*tau+j*tau/3,r=13-5*i/28
        points.push([s*(104+Math.sin(a)*r+9*Math.sin(i/9)),9-i*8,90+53*(1-Math.exp(-i/6))+Math.sin(a*2)*8,1.24*r])
      }
      points.push([s*104,-228,143,10])
      add(points)
    }
    tie(s*104,-223,143,15,[0,1,0])
    for(let j=-1;j<=1;j++)add([[s*104,-223,143,8],[s*(104+8*j),-249,143,11],[s*(95+16*j),-285+j*6,138,.1]])
  }
}
// Flattened locks follow the curvature of the crown, then turn into
// overlapping waves. Dimensions below are in millimetres in head space.
function waveLock(index,layer){
  const sections=92,sides=16
  const p=[],uv=[],triangles=[]
  const {smootherstep:ease,lerp}=T.MathUtils
  const a=index*.205,edge=Math.abs(a)/1.5
  const phase=index*1.76+layer*2.7
  const end=448-84*edge*edge+29*Math.sin(phase)-layer*92
  for(let i=0;i<=sections;i++){
    const t=i/sections,y=lerp(219,-end,t)
    const blend=ease(89-y,0,205),fall=ease(46-y,0,168)
    const taper=1-.995*ease(-y,end-152,end)
    const arc=Math.sqrt(1-(Math.max(0,y-109)/117)**2)
    const crown=(127-9*edge*edge)*arc+4+1.6*Math.cos(phase)
    const bend=(42-y)*tau/(281+19*Math.sin(phase))+.62*Math.sin(phase)+.35*a
    const sway=fall*(13*Math.sin(bend)+7*Math.sin(.63*bend+phase))
    const depth=fall*(13*Math.cos(bend+.45*a)+6*Math.cos(.74*bend+phase))
    const halfWidth=lerp(19*arc,23+3*Math.sin(phase),blend)
    const thickness=lerp(7*arc,17+2*Math.cos(phase),blend)
    const rootAngle=a+.034*Math.sin(phase+y*.012)
    const flare=92+fall*10
    const cx=lerp((crown-thickness)*Math.sin(rootAngle),a*flare,blend)+sway
    const shoulder=12*edge*edge*Math.exp(-(((y+118)/95)**2))
    const cz=lerp((crown-thickness)*Math.cos(rootAngle),134-31*edge*edge+layer*21+shoulder,blend)+depth
    const angle=lerp(rootAngle,.22*a+.36*Math.sin(bend+.3),blend)
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let k=0;k<sides;k++){
      const u=k*tau/sides
      const w=Math.cos(u)*halfWidth*taper,h=Math.sin(u)*thickness*taper
      p.push(.001*(cx+w*c+h*s),.001*y,.001*(cz-w*s+h*c))
      uv.push(.5+.43*Math.cos(u),1-t)
      if(i){
        const j=(i-1)*sides+k,next=(i-1)*sides+(k+1)%sides
        triangles.push(j,next,j+sides,next,next+sides,j+sides)
      }
    }
  }
  for(let k=1;k<sides-1;k++){
    const last=sections*sides
    triangles.push(0,k+1,k,last,last+k,last+k+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(triangles)
  g.computeVertexNormals()
  return g
}
function waves(add){
  for(let j=-7;j<=7;j++)add(waveLock(j,0))
  // Face-framing pieces blend the short sides into the longer back.
  for(const s of [-1,1]){
    add([[s*65,191,0,5],[s*95,157,-15,11],[s*104,109,-22,16],
      [s*106,61,-18,17],[s*112,17,7,17],[s*110,-14,45,16],
      [s*114,-45,77,14],[s*123,-96,99,10],[s*108,-154,106,.1]])
    add([[s*80,168,-29,6],[s*102,126,-45,9],[s*103,78,-52,10],
      [s*108,34,-47,10],[s*114,-3,-26,7],[s*106,-38,-14,.1]])
  }
  for(let j=-5.5;j<=5.5;j+=2)add(waveLock(j,1))
}
function side(add,tie){
  tie(-116,121,34,32,[-1,.3,0])
  for(let j=-3;j<=3;j++){
    add([[-73,107,25,15],[-127,126,37+j*7,15],[-173-j*8,115,49+j*14,20],
      [-194-j*11,54,46+j*17,23],[-175-j*14,-22,55+j*16,18],
      [-186-j*16,-99+j*9,88+j*16,11],[-213-j*14,-174+Math.abs(j)*18+j*6,58+j*16,.1]])
  }
}

function waveTexture(ctx){
  // Soft edges and fine longitudinal fibers instead of repeated bands.
  for(let i=0;i<128;i++){
    const u=(i-64)/55
    const light=234-27*u*u+5*Math.sin(i*.48)+4*Math.cos(i*1.59)+5*Math.sin(i*.18)
    ctx.fillStyle='rgb('+light+','+light+','+(light+7)+')'
    ctx.fillRect(i,0,1,256)
  }
  const sheen=ctx.createLinearGradient(0,0,0,256)
  for(const [at,color] of [[0,'#2c326137'],[.11,'#ffffff11'],[.23,'#ffffff53'],
    [.29,'#ffffff00'],[.5,'#4e4e951c'],[.78,'#ffffff13'],[1,'#5147852c']])sheen.addColorStop(at,color)
  ctx.fillStyle=sheen
  ctx.fillRect(0,0,128,256)
}

function createCut(build,stylize){
  const hair=[],bands=[]
  function tie(x,y,z,r,axis){
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...axis).normalize())
    bands.push(new T.TorusGeometry(r*.001,.005,8,24).applyQuaternion(q).translate(x*.001,y*.001,z*.001))
  }
  build(strand=>hair.push(strand.isBufferGeometry?strand:lock(strand)),tie)
  const canvas=document.createElement('canvas')
  canvas.width=128;canvas.height=256
  const ctx=canvas.getContext('2d')
  if(build===waves){
    waveTexture(ctx)
  }else for(let i=0;i<128;i++){
    const light=226+13*Math.sin(i*tau/32)+7*Math.sin(i*tau/8)
    ctx.fillStyle='rgb('+light+','+light+','+(light+9)+')'
    ctx.fillRect(i,0,1,256)
    ctx.fillStyle='#ffffff91'
    ctx.fillRect(i,170+Math.cos(i*.29)*3,1,6+5*Math.sin(i*.65))
  }
  const map=new T.CanvasTexture(canvas)
  if(build===buns)map.wrapS=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshBasicMaterial({map})
  stylize(mat)
  const group=new T.Group()
  group.add(new T.Mesh(mergeGeometries(hair),mat))
  if(bands.length)group.add(new T.Mesh(mergeGeometries(bands),new T.MeshStandardMaterial({color:0xffcb63,roughness:.36})))
  const rest=group.children.map((mesh,i)=>{
    mesh.name=i?'HairBands':'HairLocks'
    mesh.frustumCulled=false
    return mesh.geometry.attributes.position.array.slice()
  })
  skinHair(group,undefined,build===braids?'Braids':build===waves?'Waves':'Locks')
  return {group,mat,rest}
}
export function attachLocks(mount,s,scale,length,stylize,cache=shared){
  if(!cuts[s.hair-5])return
  if(!cache.has(s.hair))cache.set(s.hair,createCut(cuts[s.hair-5][2],stylize))
  const {group,mat,rest}=cache.get(s.hair)
  const flowing=cuts[s.hair-5][2]===waves
  mat.color.set(hairTint(s))
  silverHair(mat,s.grayHair)
  group.scale.copy(scale)
  group.children.forEach((mesh,j)=>{
    if(!mesh.isMesh)return
    const p=mesh.geometry.attributes.position
    p.array.set(rest[j])
    for(let i=1;i<p.array.length;i+=3){
      const y=rest[j][i]
      // Ease into length changes across the nape, preserving the crown.
      const dy=y-.046
      const stretch=flowing&&Math.abs(dy)<.06?-((.06-dy)**2)/.24:Math.min(0,dy)
      p.array[i]=y+stretch*.34*length
      if(s.weapon===10){
        const brush=T.MathUtils.smoothstep(rest[j][i-1],-.035,.155)*
          (1-T.MathUtils.smoothstep(y,-.042,.103))
        p.array[i-1]-=(s.hair===5?.15:.124)*brush
        p.array[i+1]+=.046*brush
      }
    }
    p.needsUpdate=true
  })
  if(group.parent!==mount)mount.add(group)
}
