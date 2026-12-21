import {Vector3,PerspectiveCamera,OrthographicCamera,Euler,Box3} from 'three'
import {asset} from './assets'
import {applyLight} from './photo-light'
import {dimensions,formats} from './photo-settings'

const rad=Math.PI/180
const landscapes={}
export async function landscape(scene){
  const name=({0:'sky',1:'sky',4:'forest',5:'beach'})[scene]
  if(!name)return null
  if(!landscapes[name]){
    const img=new Image()
    img.src=asset(name+'.png')
    landscapes[name]=img.decode().then(()=>img).catch(e=>{delete landscapes[name];throw e})
  }
  return landscapes[name]
}

// Sample only referenced vertices: the VRM material groups share attributes,
// including hidden items. Cache the posed points between camera adjustments.
function subject(character){
  const {root,rig}=character
  root.updateMatrixWorld(true)
  const points=[],v=new Vector3()
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    const {index,attributes}=mesh.geometry
    const count=index?.count??attributes.position.count
    const step=Math.max(1,Math.floor(count/4800))
    for(let i=0;i<count;i+=step){
      mesh.getVertexPosition(index?index.getX(i):i,v)
      v.applyMatrix4(mesh.matrixWorld)
      points.push(v.x,v.y,v.z)
    }
  })
  const head=rig.motion.b.C_Head
  return {points,face:head.localToWorld(new Vector3(0,.065,-.055)),headScale:head.getWorldScale(new Vector3()).y}
}

function cameraFor(p,subject,height){
  const [a,b]=formats[p.format],aspect=a/b
  const lens=[0,35,50,85,135][p.lens]
  const tangent=12/(lens||85)
  const camera=lens?new PerspectiveCamera(2*Math.atan(tangent)/rad,aspect,.01,200):
    new OrthographicCamera(-1,1,1,-1,.01,200)
  camera.quaternion.setFromEuler(new Euler(-p.pitch*rad,-p.yaw*rad,p.roll*rad,'YXZ'))
  const inverse=camera.quaternion.clone().invert()
  const center=subject.face.clone(),v=new Vector3()
  let span,depth=0
  if(p.shot===0){
    const bounds=new Box3()
    for(let i=0;i<subject.points.length;i+=3)
      bounds.expandByPoint(v.fromArray(subject.points,i).applyQuaternion(inverse))
    bounds.getCenter(center)
    bounds.getSize(v)
    depth=v.z*.5
    span=Math.max(v.y,v.x/aspect)*1.12
    center.applyQuaternion(camera.quaternion)
  }else if(p.shot===1){
    center.y-=.19*height
    span=.65*height*Math.max(1,.73/aspect)
  }else{
    center.y-=.032*subject.headScale
    span=.51*subject.headScale*Math.max(1,.76/aspect)
  }
  camera.zoom=p.zoom/100
  camera.position.set(0,0,lens?span/(2*tangent)+depth:6).applyQuaternion(camera.quaternion).add(center)
  if(!lens){
    camera.left=-span*aspect/2;camera.right=span*aspect/2
    camera.bottom=-span/2;camera.top=span/2
  }
  camera.updateMatrixWorld(true)
  return camera
}
function buffer(canvas,w,h){
  if(canvas.width!==w)canvas.width=w
  if(canvas.height!==h)canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,w,h)
  return ctx
}
export function backdrop(ctx,w,h,img,p){
  if(p.scene===8)return
  ctx.save()
  const blur=Math.min(w,h)*.00032*p.blur
  const light=p.shade*(p.scene===1?.0077:.01)
  ctx.filter='brightness('+light+')'+(p.scene===1?' hue-rotate(-48deg)':'')
  if(img){
    const scale=Math.max((w+6*blur)/img.width,(h+6*blur)/img.height)
    const bw=img.width*scale,bh=img.height*scale
    if(blur)ctx.filter+=' blur('+blur+'px)'
    ctx.drawImage(img,(w-bw)*.5,(h-bh)*.5,bw,bh)
  }else{
    const g=ctx.createRadialGradient(.5*w,.42*h,0,.5*w,.42*h,Math.max(w,h)*.78)
    const colors=p.scene===2?['#77708c','#1e202d']:p.scene===3?['#fffff8','#a8aac1']:[p.secondColor,p.backColor]
    colors.forEach((c,i)=>g.addColorStop(i,c))
    ctx.fillStyle=p.scene===7?p.backColor:g
    ctx.fillRect(0,0,w,h)
  }
  ctx.restore()
}
function shadow(ctx,camera,w,h,p){
  if(!p.shadow||p.scene===8||p.shot!==0)return
  const v=new Vector3().project(camera),edge=new Vector3(.38,0,0).applyQuaternion(camera.quaternion).project(camera)
  const radius=Math.abs(edge.x-v.x)*w*.5
  ctx.save()
  ctx.translate((v.x+1)*w/2,(1-v.y)*h/2)
  ctx.rotate(-p.roll*rad)
  ctx.scale(radius,radius*(.1+Math.max(0,Math.sin(p.pitch*rad))*.65))
  const g=ctx.createRadialGradient(0,0,0,0,0,1.25)
  g.addColorStop(0,'#100d26')
  g.addColorStop(1,'#100d2600')
  ctx.fillStyle=g
  ctx.globalAlpha=p.shadow*.01
  ctx.fillRect(-2,-2,4,4)
  ctx.restore()
}

export function composite(ctx,layer,fx,w,h,p){
  const short=Math.min(w,h)
  if(p.line){
    const c=buffer(fx,w,h)
    c.drawImage(layer,0,0)
    c.globalCompositeOperation='source-in'
    c.fillStyle=p.lineColor
    c.fillRect(0,0,w,h)
    c.globalCompositeOperation='source-over'
    const radius=short*p.line*.000075
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      ctx.drawImage(fx,Math.cos(a)*radius,Math.sin(a)*radius)
    }
  }
  ctx.save()
  ctx.filter='brightness('+2**(p.exposure/10)+') contrast('+p.contrast+'%) saturate('+p.saturation+'%)'
  ctx.drawImage(layer,0,0)
  ctx.restore()
  if(p.halo){
    ctx.save()
    ctx.globalAlpha=p.halo*.005
    ctx.globalCompositeOperation=p.scene===8?'source-atop':'screen'
    ctx.filter='blur('+short*.012+'px) brightness(1.25) contrast(145%)'
    ctx.drawImage(layer,0,0)
    ctx.restore()
  }
  if(p.vignette&&p.scene!==8){
    ctx.save()
    ctx.scale(w,h)
    const g=ctx.createRadialGradient(.5,.46,.22,.5,.46,.75)
    g.addColorStop(0,'#110e2600')
    g.addColorStop(1,'#110e26')
    ctx.globalAlpha=p.vignette*.01
    ctx.fillStyle=g
    ctx.fillRect(0,0,1,1)
    ctx.restore()
  }
}

export function photoRenderer(view){
  const layer=document.createElement('canvas'),fx=document.createElement('canvas')
  let model
  function paint(canvas,p,img,preview=0){
    const {renderer,scene,character}=view
    const root=character.root,yaw=root.rotation.y
    const [dw,dh]=dimensions(p),scale=preview?Math.min(1,preview/Math.max(dw,dh)):1
    const w=Math.round(dw*scale),h=Math.round(dh*scale)
    const ctx=buffer(canvas,w,h)
    backdrop(ctx,w,h,img,p)
    try{
      root.rotation.y=Math.PI
      model??=subject(character)
      const camera=cameraFor(p,model,view.state.height/100)
      applyLight(view,camera,p)
      const fg=buffer(layer,w,h)
      // Use equally sized tiles to bound GPU memory and avoid MSAA reallocations.
      const tw=Math.ceil(w/Math.ceil(w/1536)),th=Math.ceil(h/Math.ceil(h/1536))
      if(renderer.domElement.width!==tw||renderer.domElement.height!==th||renderer.getPixelRatio()!==1)
        renderer.setDrawingBufferSize(tw,th,1)
      for(let y=0;y<h;y+=th)for(let x=0;x<w;x+=tw){
        camera.setViewOffset(w,h,x-w*p.panX/100,y-h*p.panY/100,tw,th)
        renderer.render(scene,camera)
        fg.drawImage(renderer.domElement,x,y)
      }
      camera.setViewOffset(w,h,-w*p.panX/100,-h*p.panY/100,w,h)
      shadow(ctx,camera,w,h,p)
      composite(ctx,layer,fx,w,h,p)
    }finally{
      root.rotation.y=yaw
      root.updateMatrixWorld(true)
      applyLight(view)
      if(!preview)layer.width=fx.width=1
    }
  }
  return {paint,invalidate(){model=null},release(){model=null;layer.width=fx.width=1}}
}
