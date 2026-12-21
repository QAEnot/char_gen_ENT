import {travelRoute,travelAt} from './travel'
import {Vector3} from 'three'
import {icon} from './panel'
import {bodyCapsules} from './collisions'
import {balanceFrame} from './balance'
import {mapPanel,drawMap} from './balance-map'
import './rig-overlay.css'

const layers=[
  ['bones','Скелет','#8fe8ff',true],
  ['joints','Суставы','#f1e6ff',true],
  ['hair','Волосы','#ffaf80',false],
  ['volumes','Коллайдеры','#c2a1ff',false],
  ['feet','Опора стоп','#65ffca',true],
  ['balance','Центр масс','#ffcb72',true],
  ['vectors','Направления','#ff92b9',false],
  ['travel','Перемещение','#79b6ff',false]
]
const color=Object.fromEntries(layers.map(([id,,c])=>[id,c]))
const sides=['L_','R_']
const chains=[['C_Hips','C_Spine','C_Chest','C_UpperChest','C_Neck','C_Head']]
for(const s of sides){
  chains.push(['C_UpperChest',s+'Shoulder',s+'UpperArm',s+'LowerArm',s+'Hand'],
    ['C_Hips',s+'UpperLeg',s+'LowerLeg',s+'Foot'])
}
const digits=sides.flatMap(s=>['Little','Ring','Middle','Index','Thumb'].map(f=>
  [s+'Hand',...[1,2,3].map(i=>s+f+i)]))

function angle(a,m,z){
  return Math.round(a.clone().sub(m).angleTo(m.clone().sub(z))*180/Math.PI)+'°'
}

export function setupRig(view){
  const {stage,camera,character}=view
  const toggle=stage.querySelector('#rigToggle')
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.id='rigOverlay'
  canvas.setAttribute('aria-hidden','true')
  const box=document.createElement('section')
  box.id='rigPanel'
  box.setAttribute('aria-label','Диагностика рига')
  box.hidden=true
  box.innerHTML=`<button id="rigFold" aria-controls="rigLayers">Диагностика ${icon('ChevronDown')}</button>
    <div id="rigLayers">${layers.map(([id,name,c,enabled])=>
      `<button data-layer="${id}" style="--key:${c}" aria-pressed="${enabled}"><i></i>${name}${icon('Check')}</button>`).join('')}
    <div id="rigDistance" hidden>Смещение <strong></strong></div>
    <div class="rigStats"><span></span><span>Лев.</span><span>Прав.</span>
    <span>Локоть</span><output></output><output></output>
    <span>Колено</span><output></output><output></output>
    <span title="Высота подошвы над полом">Стопа, см</span><output></output><output></output></div>${mapPanel}</div>`
  stage.append(box)
  const fold=box.querySelector('#rigFold'),body=box.querySelector('#rigLayers')
  const values=box.querySelectorAll('output'),map=box.querySelector('#supportMap')
  box.querySelector('[data-layer=vectors]').title='Направление движения при воспроизведении'
  box.querySelector('[data-layer=balance]').title='Оценка центра масс тела с оружием и проекция на пол'
  const travel=box.querySelector('[data-layer=travel]'),distance=box.querySelector('#rigDistance')
  travel.title='Разметка пола через 25 см и смещение корневого узла в GLB'
  const active=new Set(layers.filter(l=>l[3]).map(l=>l[0]))
  let previous
  function collapse(value){
    body.hidden=value
    fold.setAttribute('aria-expanded',!value)
  }
  fold.onclick=()=>collapse(!body.hidden)
  toggle.setAttribute('aria-controls',box.id)
  toggle.setAttribute('aria-pressed','false')
  toggle.onclick=()=>{
    box.hidden=!box.hidden
    toggle.setAttribute('aria-pressed',!box.hidden)
    toggle.title=box.hidden?'Показать риг':'Скрыть риг'
    toggle.setAttribute('aria-label',toggle.title)
    previous=null
    if(box.hidden){
      canvas.remove()
      view.onDraw=null
    }else{
      stage.append(canvas)
      collapse(stage.clientWidth<700||stage.clientHeight<460)
      view.onDraw=paint
      view.draw()
    }
  }
  for(const button of box.querySelectorAll('[data-layer]')){
    const key=button.dataset.layer
    button.onclick=()=>{
      if(active.has(key))active.delete(key)
      else active.add(key)
      button.setAttribute('aria-pressed',active.has(key))
      previous=null
      paint()
    }
  }
  function paint(){
    if(!view.state)return
    const {b}=character.rig.motion
    const w=stage.clientWidth,h=stage.clientHeight,dpr=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr)
      canvas.height=Math.round(h*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.clearRect(0,0,w,h)
    ctx.lineCap=ctx.lineJoin='round'
    const size=Math.max(.56,Math.min(1,h/580))
    const project=v=>{
      const a=v.clone().project(camera)
      return [(1+a.x)*w/2,(1-a.y)*h/2]
    }
    const p={},screen={}
    function point(k){
      if(!p[k]){
        p[k]=new Vector3().setFromMatrixPosition(b[k].matrixWorld)
        screen[k]=project(p[k])
      }
      return screen[k]
    }
    function line(points,c,width){
      ctx.beginPath()
      for(const xy of points)ctx.lineTo(...xy)
      ctx.strokeStyle=c
      ctx.lineWidth=width
      ctx.stroke()
    }
    function ring([x,y],r,c,fill='#191636'){
      ctx.beginPath()
      ctx.arc(x,y,r,0,Math.PI*2)
      ctx.fillStyle=fill
      ctx.fill()
      ctx.lineWidth=1.65*size
      ctx.strokeStyle=c
      ctx.stroke()
    }
    const route=travelRoute(view.motion,view.state)
    travel.hidden=!route
    distance.hidden=!route||!active.has('travel')
    if(!distance.hidden){
      const offset=travelAt(route,character.rig.motion,view.progress)
      const scale=character.root.scale.z
      const metres=offset*scale
      distance.firstElementChild.textContent=metres.toFixed(2).replace('.',',')+' м'
      // Follow the character for sustained travel. Lunges already move
      // relative to the stage and only need a fixed graduation.
      const along=route.extract?0:metres-(route.shots?character.rig.motion.shotShift*scale:0)
      const floor=(x,z)=>project(new Vector3(x/scale,0,z/scale).applyMatrix4(character.root.matrixWorld))
      for(const x of [-.30,.30]){
        line([floor(x,-1.15),floor(x,1.15)],'#79b6ff77',1.2)
        for(let i=-5;i<=5;i++){
          const mark=Math.round(along*4)+i,z=along-mark*.25
          if(Math.abs(z)>1.15)continue
          const whole=mark%4===0
          line([floor(x,z),floor(x*(whole?1.31:1.16),z)],color.travel,whole?2.3:1.4)
        }
      }
      if(route.extract)line([floor(-.3,-metres),floor(.3,-metres)],color.travel,2)
    }
    if(active.has('volumes')){
      for(const {a,z,r} of bodyCapsules(b,view.state)){
        const pair=[project(a),project(z)],d=2*r*h/(camera.top-camera.bottom)
        line(pair,color.volumes+'63',d+2)
        line(pair,'#6a44ac54',d)
      }
    }
    const stats=[]
    for(const chain of chains)chain.forEach(point)
    if(active.has('hair')){
      for(const type of ['Fringe','Locks','Braids','Waves'])for(const side of ['L','R']){
        const prefix='NOVA_'+type+'_'+side
        if(!b[prefix+'0'])continue
        const path=[0,1,2,3].map(i=>{
          const bone=b[prefix+i]
          const sign=side==='L'?-1:1
          // The two long-hair chains share a central pivot. Display their
          // lateral guide points so both sides remain distinguishable.
          const v=type==='Braids'?new Vector3(.104*sign,0,i?.14:.08):
            type==='Waves'?new Vector3(.08*sign,0,.07):new Vector3()
          return project(bone.localToWorld(v))
        })
        line(path,'#19132aca',4*size)
        line(path,color.hair,1.8*size)
        for(const v of path)ring(v,2*size,color.hair)
      }
    }
    for(const chain of [...chains,...digits]){
      const small=chain.length===4
      if(small&&size<.8&&view.zoom<1.6)continue
      if(active.has('bones')){
        const path=chain.map(point)
        line(path,'#11122bbb',small?2.6:5*size)
        line(path,color.bones,small?1.1:2.4*size)
      }
      if(small&&active.has('joints'))for(const k of chain.slice(1))ring(point(k),1.25,color.joints)
    }
    if(active.has('joints')){
      for(const k of new Set(chains.flat()))ring(point(k),4*size,color.joints)
    }
    const frame=balanceFrame(character.rig.motion,view.state)
    const footprint=(points,c,fill)=>{
      if(!points.length)return
      const path=points.map(v=>project(v.clone().setY(0)))
      path.push(path[0])
      line(path,'#19193388',3)
      line(path,c,1.4)
      ctx.fillStyle=fill
      ctx.fill()
    }
    map.hidden=!active.has('feet')&&!active.has('balance')
    if(!body.hidden&&!map.hidden)drawMap(map,frame,character.root,active.has('balance'),active.has('feet'))
    if(active.has('feet'))footprint(frame.polygon,'#65ffca88','#65ffca22')
    for(const [i,{contact,outline,patch}] of frame.feet.entries()){
      const s=sides[i]
      const y=contact.y
      stats[i]=angle(p[s+'UpperArm'],p[s+'LowerArm'],p[s+'Hand'])
      stats[i+2]=angle(p[s+'UpperLeg'],p[s+'LowerLeg'],p[s+'Foot'])
      stats[i+4]=(Math.round(y*1000)/10).toString().replace('.',',')
      if(!active.has('feet'))continue
      const floor=contact.clone().setY(0)
      const c=y<-.005?'#ff737f':y>.005?'#e1deff99':color.feet
      footprint(outline,c,'#19193344')
      footprint(patch,c,'#65ffca55')
      line([project(floor),project(contact)],c,1.3)
      ring(project(contact),3,c,c)
    }
    if(!body.hidden)stats.forEach((v,i)=>{if(values[i].textContent!==v)values[i].textContent=v})
    if(active.has('balance')){
      const mass=frame.mass.clone(),c=color.balance
      const a=project(mass),z=project(mass.setY(0))
      ctx.setLineDash([4,5])
      line([a,z],'#241935aa',3*size)
      line([a,z],c,1.6*size)
      ctx.setLineDash([])
      ring(a,7*size,c)
      ring(a,2*size,c,c)
      ring(z,4*size,c)
    }
    if(active.has('vectors')&&view.playing){
      const dt=(view.progress-(previous?.time??0))*view.motion.duration
      const local={},root=character.root.matrixWorld,inv=root.clone().invert()
      for(const k of ['L_Hand','R_Hand','L_Foot','R_Foot','C_Head','C_Hips']){
        const v=local[k]=p[k].clone().applyMatrix4(inv)
        if(previous?.clip!==view.motion||dt<=0||dt>.2)continue
        const tip=v.clone().sub(previous.local[k]).multiplyScalar(.12/dt).clampLength(0,.16)
        const [x,y]=screen[k],[u,z]=project(tip.add(v).applyMatrix4(root))
        if(Math.hypot(u-x,z-y)<6)continue
        const theta=Math.atan2(z-y,u-x)
        const wing=d=>[u-7*Math.cos(theta+d),z-7*Math.sin(theta+d)]
        const path=[[x,y],[u,z],wing(.5),[u,z],wing(-.5)]
        line(path,'#23112ccc',4)
        line(path,color.vectors,2)
      }
      previous={time:view.progress,clip:view.motion,local}
    }else previous=null
  }
}
