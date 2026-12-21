import * as T from 'three'
import {Character} from '../model'
import {sampleMotion} from '../motion'
import {applyLight} from '../photo-light'
import {landscape,backdrop,composite} from '../photo-render'
import {dimensions} from '../photo-settings'
import {photoSettings,evaluateScene} from './settings'
import {freeze} from '../view'
import {projectGLB} from '../glb'

const rad=Math.PI/180
function release(character){
  const assets=new Set()
  character.root.traverse(o=>{
    if(o.skeleton)assets.add(o.skeleton)
    if(!o.isMesh)return
    assets.add(o.geometry)
    assets.add(o.material)
    for(const a of Object.values(o.material))if(a?.isTexture)assets.add(a)
  })
  for(const a of assets)a.dispose()
}

function instance(state){
  const character=new Character(),group=new T.Group()
  group.add(character.root)
  const ready=character.set(state)
  let last,progress
  function pose(a,value){
    const {root}=character
    const p=value.pose
    if(a.clip!==last||a.clip!=='Neutral'&&value.progress!==progress){
      // IK and secondary motions are sampled in character space.
      group.position.set(0,0,0)
      group.rotation.y=0
      group.scale.setScalar(1)
      root.rotation.y=0
      group.updateMatrixWorld(true)
      if(a.clip!=='Neutral')sampleMotion(character,state,a.clip,value.progress)
      else if(last)character.apply(state)
      last=a.clip
      progress=value.progress
    }
    root.rotation.y=Math.PI
    group.rotation.y=p.yaw*rad
    group.scale.setScalar(p.scale/100)
    group.position.set(p.x/100,p.y/100,p.z/100)
    group.visible=!a.hidden
    group.updateMatrixWorld(true)
  }
  return {ready,group,pose,character,dispose:()=>ready.then(()=>release(character),()=>{})}
}
function surface(){
  const el=document.createElement('canvas')
  return (w,h)=>{
    if(el.width!==w)el.width=w
    if(el.height!==h)el.height=h
    return el.getContext('2d')
  }
}
function floor(ctx,camera,pos,scale,opacity){
  const v=pos.clone().project(camera),w=ctx.canvas.width,h=ctx.canvas.height
  const r=w*scale*.43/(camera.right-camera.left)
  ctx.save()
  ctx.translate((v.x+1)*w/2,(1-v.y)*h/2)
  ctx.scale(r,r*(.105+Math.abs(camera.rotation.x)*.46))
  const g=ctx.createRadialGradient(0,0,0,0,0,1.15)
  g.addColorStop(0,'#120f28')
  g.addColorStop(1,'#100d2600')
  ctx.globalAlpha=opacity
  ctx.fillStyle=g
  ctx.fillRect(-2,-2,4,4)
  ctx.restore()
}

export function createStage(view){
  const {renderer}=view
  const scene=new T.Scene(),group=new T.Group()
  const key=view.key.clone(),hemi=view.hemi.clone()
  scene.add(group,key,hemi)
  const camera=new T.OrthographicCamera(-1,1,1,-1,.05,60)
  const people=new Map(),background=surface(),layer=surface()
  let art,stamp,revision=0
  async function prepare(s){
    const rev=++revision
    for(const [state,p] of people)if(!s.actors.some(a=>a.state===state)){
      people.delete(state)
      group.remove(p.group)
      p.dispose()
    }
    const actors=s.actors.map(({state})=>{
      if(!people.has(state)){
        const person=instance(state)
        people.set(state,person)
        group.add(person.group)
      }
      return people.get(state).ready
    })
    const [image]=await Promise.all([landscape(s.look.scene),...actors])
    if(rev!==revision)return false
    art=image
    return true
  }
  // Render each new cast member once before applying scene motion.
  function portraits(cache){
    const visible=group.children.map(o=>o.visible)
    try{
      for(const [state,p] of people){
        if(cache.has(state))continue
        for(const g of group.children)g.visible=g===p.group
        p.character.root.rotation.y=Math.PI
        const camera=new T.OrthographicCamera(-.196,.196,.275,-.275,.01,8)
        camera.position.set(0,p.character.eyeY-.036,4)
        renderer.setDrawingBufferSize(96,136,1)
        renderer.render(scene,camera)
        cache.set(state,renderer.domElement.toDataURL('image/webp',.9))
      }
    }finally{group.children.forEach((g,i)=>g.visible=visible[i])}
  }
  function draw(canvas,s,frame,max=0){
    const p=photoSettings(s.look),[dw,dh]=dimensions(p)
    const scale=max?Math.min(max/Math.max(dw,dh),1):1
    const w=Math.round(dw*scale),h=Math.round(dh*scale)
    if(canvas.width!==w)canvas.width=w
    if(canvas.height!==h)canvas.height=h
    const ctx=canvas.getContext('2d'),bg=background(w,h)
    const next=[w,h,p.scene,p.shade,p.blur].join('/')
    if(stamp!==next){
      bg.clearRect(0,0,w,h)
      backdrop(bg,w,h,art,p)
      stamp=next
    }
    ctx.clearRect(0,0,w,h)
    ctx.drawImage(bg.canvas,0,0)
    const {camera:c,actors}=evaluateScene(s,frame)
    const span=2.24*100/c.zoom
    camera.clearViewOffset()
    camera.top=span/2;camera.bottom=-span/2
    camera.right=span*w/h/2;camera.left=-camera.right
    camera.rotation.set(-c.pitch*rad,c.angle*rad,0,'YXZ')
    camera.position.set(0,0,20).applyQuaternion(camera.quaternion)
    camera.position.x+=c.pan/100
    camera.position.y+=c.level/100
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const points=[]
    for(const [i,a] of s.actors.entries()){
      const person=people.get(a.state)
      if(a.hidden){
        person.group.visible=false
        points.push({x:0,y:0,top:0,depth:0})
        continue
      }
      person.pose(a,actors[i])
      const {position,scale}=person.group
      if(!a.hidden&&p.shadow&&p.scene!==8){
        const ground=position.clone()
        ground.y=0
        floor(ctx,camera,ground,scale.y,p.shadow*.01/(1+Math.abs(position.y)*3))
      }
      const foot=position.clone().project(camera)
      const head=position.clone()
      head.y+=a.state.height*scale.y/100
      head.project(camera)
      points.push({x:(foot.x+1)/2,y:(1-foot.y)/2,top:(1-head.y)/2,depth:foot.z})
    }
    applyLight({key,hemi},camera,p)
    try{
      const tw=Math.ceil(w/Math.ceil(w/1536)),th=Math.ceil(h/Math.ceil(h/1536))
      // A single tile already is the complete foreground. No readback into
      // an intermediate canvas is needed for previews and movie frames.
      const fg=tw===w&&th===h?null:layer(w,h)
      fg?.clearRect(0,0,w,h)
      if(renderer.domElement.width!==tw||renderer.domElement.height!==th||renderer.getPixelRatio()!==1)
        renderer.setDrawingBufferSize(tw,th,1)
      for(let y=0;y<h;y+=th)for(let x=0;x<w;x+=tw){
        camera.setViewOffset(w,h,x,y,tw,th)
        renderer.render(scene,camera)
        fg?.drawImage(renderer.domElement,x,y)
      }
      composite(ctx,fg?.canvas||renderer.domElement,null,w,h,p)
    }finally{applyLight({key,hemi})}
    return points
  }
  async function glb(s){
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    const frozen=new T.Group()
    for(const {state,hidden} of s.actors){
      if(hidden)continue
      const actor=freeze(people.get(state).group)
      actor.name=state.name
      frozen.add(actor)
    }
    const buffer=await new GLTFExporter().parseAsync(frozen,{binary:true})
    return projectGLB(buffer,'scene',s)
  }
  function dispose(){
    revision++
    for(const p of people.values())p.dispose()
    people.clear()
    group.clear()
    stamp=null
    for(const f of [background,layer])f(1,1)
  }
  return {prepare,draw,glb,dispose,portraits}
}
