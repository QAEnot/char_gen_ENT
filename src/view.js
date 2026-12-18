import {alignSpear} from './spear'
import {fencingClip} from './fencing'
import {dynamicOffset} from './dynamics'
import {customClip} from './keyframes'
import * as T from 'three'
import {weaponYaw} from './weapons'
import {Character} from './model'
import {library as motions,sampleMotion} from './motion'
import {updateJoints} from './joints'
const clamp=T.MathUtils.clamp
const combatMotion=(clip,state)=>!!clip?.weapon||clip?.id==='custom'&&!!fencingClip(state.score?.base)
// Fit the whole motion once so that the camera stays still across a combo.
const combatFraming={
  1:{width:3.54,headroom:.08,yaw:.31,pan:.79},
  2:{width:3.42,headroom:.19,yaw:.58,pan:.54},
  3:{width:1.76,headroom:0,yaw:-.46,pan:.22},
  4:{width:2.16,headroom:.165,yaw:.42,pan:.32},
  5:{width:1.96,headroom:.085,yaw:-.31,pan:.22},
  6:{width:2.26,headroom:.09,yaw:-.35,pan:.28},
  7:{width:2.06,headroom:.04,yaw:.07,pan:.21},
  8:{width:2.32,headroom:.04,yaw:-.42,pan:.31},
  9:{width:2.63,headroom:.05,yaw:1.72,pan:.42},
  10:{width:2.74,headroom:.094,yaw:.26,pan:.34}
}
export class Viewer {
  character=new Character()
  scene=new T.Scene()
  camera=new T.OrthographicCamera(-1,1,1,-1,.1,20)
  zoom=1
  pitch=0
  yaw=-.32
  focus=0
  rotating=false
  motion=null
  progress=0
  playing=false
  speed=1
  loop=true
  constructor(stage) {
    this.stage=stage
    const canvas=stage.querySelector('canvas')
    this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
    this.pixelRatio=Math.min(2,Math.max(1.5,devicePixelRatio))
    this.renderer.setPixelRatio(this.pixelRatio)
    this.scene.add(this.character.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
    const key=new T.DirectionalLight(0xffddda,2.1)
    key.position.set(-2,3,4)
    this.scene.add(key)
    new ResizeObserver(()=>{
      this.renderer.setSize(stage.clientWidth,stage.clientHeight,false)
      this.draw()
    }).observe(stage)
    this.connect(canvas)
  }
  async update(state,resume=false){
    if(await this.character.set(state)) {
      this.state=state
      if(this.motion?.id==='custom'){
        this.motion=state.score?customClip(state.score):null
        if(!this.motion)this.playing=false
        this.onMotion?.()
      }
      this.blend=null
      this.sample()
      this.draw()
      this.stage.classList.add('ready')
      if(resume&&this.motion&&!this.playing)this.toggle()
    }
  }
  draw(){
    const {stage,camera,renderer,state,character}=this
    if(!state)return
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w||!h)return
    const aspect=w/h
    const tall=state.height/100
    // Reserve headroom for the entire sweep, without zooming once per beat.
    const combat=combatMotion(this.motion,state)
    const overhead=this.motion&&!combat&&(state.weapon===1||state.weapon===2)
    const rapier=state.weapon===1
    const floating=this.motion?.id==='levitate'||(this.motion?.id==='custom'&&state.score?.base==='levitate')
    const layout=combatFraming[state.weapon]
    const extra=(combat&&layout?tall*layout.headroom:overhead?tall*(rapier?.33:.27):state.weapon===2?tall*.19:rapier?tall*.08:floating?tall*.14:0)+(state.item===2 ? .11 : .042)+(this.motion ? .09 : 0)
    const ground=(h<520 ? .79 : .835)+clamp((tall-1.68)*.08,0,.018)
    const rapierSpan=this.motion?.id==='dance'?3.45:this.motion?3.04:2.44
    const width=state.weapon?(combat&&layout?layout.width:rapier?rapierSpan:overhead?2.7:state.weapon>=9?1.84:1.55)*tall/1.68:this.motion?1.54*tall/1.68:state.pose===5?1.68:state.pose===3?1.43:1.04
    const fit=Math.max(2.15,(tall+extra)/(ground-.032+clamp((tall-1.68)*.045,0,.01)),width/aspect)
    const span=fit/this.zoom
    if(this.trackFace)this.focus=character.eyeY-.045-fit*(ground-.5)
    const center=clamp(fit*(ground-.5)+this.focus,0,tall+.04)
    const root=character.root
    const offset=this.blend?.cameraFrom
    const framing=offset===undefined?Number(combat):T.MathUtils.lerp(offset,Number(combat),this.blend.mix||0)
    const yaw=this.yaw-(this.trackFace?0:(layout?.yaw??0)*framing)
    root.rotation.y=Math.PI+yaw
    camera.position.set(0,center+Math.sin(this.pitch)*5,Math.cos(this.pitch)*5)
    camera.lookAt(0,center,0)
    camera.top=span/2;camera.bottom=-span/2
    const pan=(layout?.pan??0)*framing*(tall/1.68)*Math.sin(yaw)
    camera.right=span*aspect/2+pan;camera.left=-span*aspect/2+pan
    if(combat&&this.trackFace){
      const eye=character.rig.motion.b.C_Head.localToWorld(new T.Vector3(0,.075,-.07))
      camera.left=eye.x-span*aspect/2;camera.right=eye.x+span*aspect/2
      camera.position.y+=eye.y-center
      camera.lookAt(0,eye.y,0)
    }
    camera.updateProjectionMatrix()
    stage.style.setProperty('--floor',(50+100*center*Math.cos(this.pitch)/span)+'%')
    stage.style.setProperty('--platform-x',(50-75*pan/(span*aspect))+'%')
    stage.style.setProperty('--diameter',Math.min(w*1.05,h*1.42/fit)*this.zoom+'px')
    stage.style.setProperty('--spread',Math.max(.05,.17+this.pitch*.52))
    const label=stage.querySelector('#zoomValue'), value=Math.round(100*this.zoom)+'%'
    if(label.textContent!==value)label.textContent=value
    renderer.render(this.scene,camera)
  }
  zoomTo(value) {
    const next=clamp(value,.7,4.5)
    if(this.zoom<=1.01 && next>1.01) this.focus=.11
    if(next<=1.01){this.focus=0;this.trackFace=false}
    this.zoom=next
    this.draw()
  }
  frame(face=false,weapon=this.state?.weapon) {
    this.trackFace=face
    this.zoom=face ? 3.5 : 1
    this.focus=face?(this.character.eyeY||1.56)-.73-.045:0
    this.pitch=0
    this.yaw=face?-(this.state?.turn||0)*Math.PI/180:weaponYaw[weapon||0]
    this.draw()
  }
  connect(canvas){
    const points=new Map()
    const distance=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)}
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId)
      points.set(e.pointerId,e)
    }
    canvas.onpointermove=e=>{
      const prev=points.get(e.pointerId)
      if(!prev)return
      const d=points.size>1?distance():0
      points.set(e.pointerId,e)
      if(d)return this.zoomTo(this.zoom*distance()/d)
      const dx=e.x-prev.x,dy=e.y-prev.y
      if(e.buttons===2||e.shiftKey||this.zoom>1.05) {
        this.trackFace=false
        this.focus=clamp(this.focus+dy*2.15/this.zoom/canvas.clientHeight,-.69,1.14)
      }
      else this.pitch=clamp(this.pitch+dy*.004,-.22,.44)
      if(!e.shiftKey&&e.buttons!==2)this.yaw+=dx*.009
      this.draw()
    }
    canvas.onlostpointercapture=e=>points.delete(e.pointerId)
    canvas.oncontextmenu=e=>e.preventDefault()
    canvas.onwheel=e=>{e.preventDefault();this.zoomTo(this.zoom*Math.exp(-e.deltaY*.0012))}
    canvas.ondblclick=()=>this.frame()
  }
  spin(){
    this.rotating=!this.rotating
    this.schedule()
    return this.rotating
  }
  schedule(){
    if(this.req||(!this.playing&&!this.rotating))return
    this.slowFrames=0
    this.last=performance.now()
    const tick=now=>{
      this.req=0
      const elapsed=(now-this.last)/1000
      const dt=clamp(elapsed,0,.055)
      // Only downsample after sustained missed frames, never a single stall.
      this.slowFrames=elapsed>.024?this.slowFrames+1:Math.max(0,this.slowFrames-1)
      if(this.slowFrames>=9){
        this.slowFrames=0
        const ratio=this.renderer.getPixelRatio()
        if(ratio>1)this.renderer.setPixelRatio(Math.max(1,ratio-.25))
      }
      this.last=now
      if(this.rotating)this.yaw+=dt*.64
      if(this.playing){
        this.progress+=dt*this.speed/this.motion.duration
        if(this.progress>=1){
          if(this.loop)this.progress%=1
          else{this.progress=1;this.playing=false}
        }
        this.sample(dt)
        this.onMotion?.()
      }
      if(!this.rotating&&!this.playing&&this.renderer.getPixelRatio()!==this.pixelRatio)
        this.renderer.setPixelRatio(this.pixelRatio)
      this.draw()
      if(this.rotating||this.playing)this.req=requestAnimationFrame(tick)
    }
    this.req=requestAnimationFrame(tick)
  }
  sample(dt=0){
    if(!this.motion||!this.state)return
    const from=this.blend
    const {b}=this.character.rig.motion
    // Keep the outgoing clip moving during the crossfade.
    if(from?.clip){
      from.progress=(from.progress+dt*this.speed/from.clip.duration)%1
      sampleMotion(this.character,this.state,from.clip.id,from.progress)
      for(const name in b){
        from.rotations[name].copy(b[name].quaternion)
        if(from.offsets[name])from.offsets[name].copy(b[name].position)
      }
      from.position.copy(b.C_Hips.position)
      if(from.grip){
        const prop=this.character.props[0]
        from.grip.copy(prop.quaternion)
        from.propPos.copy(prop.position)
        from.propScale.copy(prop.scale)
      }
      from.face=this.character.face.face.children[0].morphTargetInfluences.slice()
    }
    sampleMotion(this.character,this.state,this.motion.id,this.progress)
    if(!from)return
    from.time+=dt
    from.mix=T.MathUtils.smootherstep(from.time,0,this.motion.weapon ? .17 : .32)
    const weight=1-from.mix

    for(const mesh of this.character.face.face.children){
      const weights=mesh.morphTargetInfluences
      if(weights)for(let i=0;i<weights.length;i++)weights[i]=T.MathUtils.lerp(weights[i],from.face[i],weight)
    }
    for(const name in b)b[name].quaternion.slerp(from.rotations[name],weight)
    updateJoints(b,this.state)
    b.C_Hips.position.lerp(from.position,weight)
    for(const name in from.offsets)b[name].position.lerp(from.offsets[name],weight)
    if(from.grip){
      const prop=this.character.props[0]
      if(this.state.weapon===2&&from.cameraFrom&&combatMotion(this.motion,this.state)){
        alignSpear(b,prop,true)
      }else{
        prop.quaternion.slerp(from.grip,weight)
        prop.position.lerp(from.propPos,weight)
        prop.scale.lerp(from.propScale,weight)
      }
    }
    if(!weight)this.blend=null
  }
  play(id){
    const clip=id==='custom'&&this.state?.score?customClip(this.state.score):fencingClip(id)||motions.find(m=>m.id===id)
    if(!clip||!this.state)return
    const {b}=this.character.rig.motion
    const rotations={},offsets={}
    for(const name in b){
      rotations[name]=b[name].quaternion.clone()
      if(dynamicOffset(b[name]))offsets[name]=b[name].position.clone()
    }
    this.blend={rotations,offsets,position:b.C_Hips.position.clone(),time:0,progress:this.progress,
      grip:this.character.props[0]?.quaternion.clone(),
      propPos:this.character.props[0]?.position.clone(),
      propScale:this.character.props[0]?.scale.clone(),
      face:this.character.face.face.children[0].morphTargetInfluences.slice(),
      cameraFrom:Number(combatMotion(this.motion,this.state)),
      clip:this.playing&&!this.blend?this.motion:null}
    this.motion=clip
    this.progress=0
    this.playing=true
    this.onMotion?.()
    this.schedule()
  }
  edit(state,progress=this.progress){
    this.state=state
    this.motion=customClip(state.score)
    this.seek(progress)
  }
  toggle(){
    if(!this.motion)return this.play(motions[0].id)
    if(this.progress>=1)this.progress=0
    this.playing=!this.playing
    this.onMotion?.()
    this.schedule()
  }
  seek(fraction){
    if(!this.motion)return
    this.blend=null
    this.playing=false
    this.progress=clamp(fraction,0,1)
    this.sample()
    this.draw()
    this.onMotion?.()
  }
  stop(){
    if(!this.motion)return
    this.motion=null
    this.playing=false
    this.blend=null
    this.progress=0
    this.character.apply(this.state)
    this.draw()
    this.onMotion?.()
  }
  png(){
    if(this.renderer.getPixelRatio()!==this.pixelRatio)this.renderer.setPixelRatio(this.pixelRatio)
    this.draw()
    return new Promise(resolve=>this.renderer.domElement.toBlob(resolve))
  }
  async glb(){
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    // Freeze evaluated morphs and skinned positions in character space.
    const group=new T.Group(),root=this.character.root
    root.updateMatrixWorld(true)
    const unrotate=new T.Matrix4().makeRotationY(Math.PI-root.rotation.y)
    root.traverse(o=>{
      if(!o.isMesh)return
      const g=new T.BufferGeometry(),mat=o.material.clone()
      mat.userData={}
      const coords=[],uv=[],idx=[],used=new Map(),pt=new T.Vector3(),attr=o.geometry.attributes
      const src=o.geometry.index?.array||Array.from({length:attr.position.count},(_,i)=>i)
      for(const i of src) {
        if(!used.has(i)){
          o.getVertexPosition(i,pt).applyMatrix4(o.matrixWorld).applyMatrix4(unrotate)
          coords.push(...pt.toArray())
          if(attr.uv)uv.push(attr.uv.getX(i),attr.uv.getY(i))
          used.set(i,used.size)
        }
        idx.push(used.get(i))
      }
      g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
      if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.computeVertexNormals()
      const mesh=new T.Mesh(g,mat);mesh.name=o.name
      group.add(mesh)
    })
    const data=await new GLTFExporter().parseAsync(group,{binary:true})
    return new Blob([data],{type:'model/gltf-binary'})
  }
}
