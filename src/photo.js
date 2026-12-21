import {createElement,Sun,Grid3x3,Move,Rotate3D} from 'lucide'
import {button,icon} from './panel'
import {defaults,formats,dimensions,sizes,ranges,lights,lightPreset,scenes,shots,optics} from './photo-settings'
import {landscape,photoRenderer} from './photo-render'

const $=q=>document.querySelector(q)
const vector=shape=>createElement(shape,{width:'20',height:'20','stroke-width':1.8}).outerHTML
const pressed=b=>'aria-pressed="'+b+'"'
const parts=['Кадр','Свет','Фон','Эффекты']
const icons=[icon('Camera'),vector(Sun),icon('Image'),icon('Sparkles')]
const valueText=(k,v)=>(k==='exposure'?(v/10).toFixed(1):v)+ranges[k][3]
const pct=(k,v)=>100*(v-ranges[k][1])/(ranges[k][2]-ranges[k][1])+'%'
const section=(title,html,keys='')=>`<section><h2>${title}${keys?`<button class="reset" data-revert="${keys}">${icon('RotateCcw')}Сбросить</button>`:''}</h2>${html}</section>`

function panel(p,part){
  const options=(k,names)=>`<div class="chips photo-${k}">${names.map((name,i)=>`<button data-option="${k}" data-id="${i}" ${pressed(p[k]===i)}>${name}</button>`).join('')}</div>`
  const sliders=keys=>`<div class="sliders">${keys.split(' ').map(k=>{
    const [label,min,max]=ranges[k]
    return `<label class="row"><span>${label}</span><output>${valueText(k,p[k])}</output><input type="range" min="${min}" max="${max}" data-adjust="${k}" aria-label="${label}" value="${p[k]}" style="--pct:${pct(k,p[k])};--default:${pct(k,defaults[k])}"></label>`
  }).join('')}</div>`
  const group=(title,keys)=>section(title,sliders(keys),keys)
  const color=(k,label)=>`<label class="photo-color"><span>${label}</span><input aria-label="${label}" type="color" value="${p[k]}" data-adjust="${k}"></label>`
  if(part===0)return section('Формат',options('format',formats.map(([w,h])=>`<i style="aspect-ratio:${w}/${h};height:${Math.min(24,26*h/w)}px"></i>${w}:${h}`)))+
    section('Крупность',options('shot',shots)+options('lens',optics),'shot lens zoom panX panY')+
    group('Камера','zoom yaw pitch roll')+group('Смещение','panX panY')
  if(part===1)return section('Схема света','<div class="photo-lights">'+lights.map(([name,az,,, ,key,rim],i)=>
    `<button data-light="${i}" ${pressed(Object.entries(lightPreset(i)).every(([k,v])=>p[k]===v))}><i style="--key:${key};--rim:${rim};--source:${50+az*.39}%"></i>${name}</button>`).join('')+'</div>')+
    section('Источники',sliders('key fill rim')+'<div class="photo-colors">'+color('keyColor','Основной')+color('rimColor','Контровой')+'</div>','key fill rim keyColor rimColor')+
    group('Направление и тени','azimuth elevation softness')
  if(part===2)return section('Фон снимка','<div class="scenes photo-scenes">'+scenes.map((label,i)=>
    `<button data-option="scene" data-id="${i}" data-photo-bg="${i}" ${pressed(p.scene===i)}><i></i>${label}</button>`).join('')+'</div>')+
    (p.scene===8?'<p class="photo-note">Шахматная сетка показывает прозрачные области PNG.</p>':
    (p.scene===6||p.scene===7?'<div class="photo-colors">'+color('backColor','Основа')+(p.scene===6?color('secondColor','Центр'):'')+'</div>':'')+
    group('Оформление',([0,1,4,5].includes(p.scene)?'blur ':'')+'shade'+(p.shot===0?' shadow':'')))
  return group('Цвет персонажа','exposure contrast saturation')+
    section('Стилизация',sliders('halo line')+'<div class="photo-colors">'+color('lineColor','Цвет контура')+'</div>','halo line lineColor')+
    (p.scene===8?'':group('По краям кадра','vignette'))
}

export function setupPhoto(view,say,commit,download){
  const root=document.createElement('div')
  root.id='shoot'
  root.hidden=true
  root.innerHTML=`<div id="viewfinder">
    <div class="shot-bar"><span id="shotInfo"></span>
    <div class="shot-tools"><button id="orbitShot" title="Вращать" aria-label="Вращать" aria-pressed="true">${vector(Rotate3D)}</button><button id="panShot" title="Перемещать" aria-label="Перемещать" aria-pressed="false">${vector(Move)}</button>
    <button id="gridShot" title="Сетка третей" aria-label="Сетка третей" aria-pressed="false">${vector(Grid3x3)}</button>
    ${button('resetShot','Сбросить ракурс','RotateCcw')}</div></div>
    <div id="paper"><div id="composition"><canvas id="shotCanvas" aria-label="Предпросмотр снимка"></canvas></div></div>
    <div id="shotFrame">${button('shotPrev','На кадр назад','StepBack')}<input type="range" aria-label="Кадр анимации" min="0" id="shotTime">${button('shotNext','На кадр вперёд','StepForward')}<output></output></div>
    <div class="shot-tip">Поворот мышью · Shift для смещения · Колесо для масштаба</div>
  </div>
  <aside id="photoWorkspace" role="tabpanel" aria-labelledby="photoMode">
    <nav id="photoTabs" aria-label="Параметры съёмки">${parts.map((n,i)=>`<button data-part="${i}">${icons[i]}${n}</button>`).join('')}</nav>
    <div id="photoPanel"></div>
    <footer><select id="shotSize" aria-label="Размер снимка"></select>${button('capture','Скачать снимок в PNG','Download','Скачать PNG','primary')}</footer>
  </aside>`
  $('main').after(root)
  const panelEl=$('#photoPanel'),canvas=$('#shotCanvas'),paper=$('#paper'),box=$('#composition')
  const renderer=photoRenderer(view)
  let p,part=0,before,frameCount,task=0,revision=0,pan=false
  const cameraReset={zoom:100,panX:0,panY:0,pitch:0,yaw:-15,roll:0}
  const frameNow=()=>Math.round(view.progress*frameCount)
  function syncFrame(){
    const t=$('#shotTime'),f=frameNow()
    $('#shotFrame').hidden=!view.motion
    if(!view.motion)return
    t.max=frameCount
    t.value=f
    t.style.setProperty('--pct',f/frameCount*100+'%')
    $('#shotFrame output').textContent=f+' / '+frameCount
    $('#shotPrev').disabled=f<=0
    $('#shotNext').disabled=f>=frameCount
  }
  function seek(f){
    if(!view.motion)return
    view.seek(Math.round(f)/frameCount)
    syncFrame()
  }
  $('#shotPrev').onclick=()=>seek(frameNow()-1)
  $('#shotNext').onclick=()=>seek(frameNow()+1)
  $('#shotTime').oninput=e=>seek(+e.target.value)
  function queue(){
    revision++
    if(task||root.hidden)return
    task=requestAnimationFrame(async()=>{
      task=0
      const version=revision
      try{
        const img=await landscape(p.scene)
        if(version!==revision||root.hidden)return
        const [w,h]=formats[p.format]
        const scale=Math.min(paper.clientWidth/w,paper.clientHeight/h)
        if(scale<=0)return
        box.style.width=w*scale+'px'
        box.style.height=h*scale+'px'
        renderer.paint(canvas,p,img,Math.min(1536,Math.ceil(Math.max(w,h)*scale*view.pixelRatio)))
        canvas.dataset.ready=String(version)
      }catch(e){console.error(e);say('Не удалось показать снимок')}
    })
  }
  new ResizeObserver(queue).observe(paper)
  function sync(){
    const [w,h]=dimensions(p)
    $('#shotInfo').textContent=formats[p.format].join(':')+'  ·  '+w+' × '+h
    $('#shotSize').innerHTML=sizes.map((_,size)=>`<option value="${size}" ${size===p.size?'selected':''}>${dimensions({...p,size}).join(' × ')} px</option>`).join('')
    root.style.setProperty('--back',p.backColor)
    root.style.setProperty('--second',p.secondColor)
    for(const input of panelEl.querySelectorAll('[data-adjust]')){
      const k=input.dataset.adjust
      if(input.type==='range'){
        input.style.setProperty('--pct',pct(k,p[k]))
        input.previousElementSibling.textContent=valueText(k,p[k])
      }
      if(input.value!==String(p[k]))input.value=p[k]
    }
    for(const button of panelEl.querySelectorAll('[data-light]')){
      const preset=lightPreset(+button.dataset.light)
      button.setAttribute('aria-pressed',Object.keys(preset).every(k=>preset[k]===p[k]))
    }
    queue()
  }
  function refresh(reset=false){
    const y=panelEl.scrollTop
    for(const b of $('#photoTabs').children)b.setAttribute('aria-pressed',+b.dataset.part===part)
    panelEl.innerHTML=panel(p,part)
    panelEl.scrollTop=reset?0:y
    sync()
  }
  function finish(){
    if(before&&JSON.stringify(before)!==JSON.stringify(p))commit(p)
    before=null
  }
  function edit(patch,live=false){
    before??=p
    p={...p,...patch}
    if(live)sync()
    else{finish();refresh()}
  }
  $('#photoTabs').onclick=e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    part=+btn.dataset.part
    refresh(true)
  }
  panelEl.onclick=e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    const {option,id,light,revert}=btn.dataset
    if(revert)return edit(Object.fromEntries(revert.split(' ').map(k=>[k,defaults[k]])))
    if(light!==undefined)return edit(lightPreset(+light))
    if(option)edit({[option]:+id,...(option==='shot'?{zoom:100,panX:0,panY:0}:{})})
  }
  panelEl.oninput=e=>{
    const {value,type,dataset:{adjust}}=e.target
    if(adjust)edit({[adjust]:type==='range'?+value:value},true)
  }
  panelEl.onchange=finish
  panelEl.ondblclick=e=>{
    const k=e.target.closest('.row')?.querySelector('input')?.dataset.adjust
    if(k)edit({[k]:defaults[k]})
  }
  $('#shotSize').onchange=e=>edit({size:+e.target.value})
  $('#resetShot').onclick=()=>edit(cameraReset)
  $('#capture').onclick=()=>download('shot')
  $('#gridShot').onclick=e=>e.currentTarget.setAttribute('aria-pressed',box.classList.toggle('grid'))
  function dragMode(active){
    pan=active
    $('#panShot').setAttribute('aria-pressed',pan)
    $('#orbitShot').setAttribute('aria-pressed',!pan)
    paper.classList.toggle('pan',pan)
  }
  $('#panShot').onclick=()=>dragMode(true)
  $('#orbitShot').onclick=()=>dragMode(false)
  const pointers=new Map()
  const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  const clamp=(k,v)=>Math.min(ranges[k][2],Math.max(ranges[k][1],Math.round(v)))
  let origin
  function start(){
    origin={p,point:pointers.values().next().value,d:pointers.size>1?distance():0}
  }
  paper.onpointerdown=e=>{
    paper.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    start()
  }
  paper.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    pointers.set(e.pointerId,e)
    const {point,p:o,d}=origin,dx=e.x-point.x,dy=e.y-point.y
    if(d)return edit({zoom:clamp('zoom',o.zoom*distance()/d)},true)
    if(pan||e.shiftKey||e.buttons===2)return edit({panX:clamp('panX',o.panX+dx*100/box.clientWidth),panY:clamp('panY',o.panY+dy*100/box.clientHeight)},true)
    edit({yaw:Math.round(((o.yaw+dx*.45)%360+540)%360-180),pitch:clamp('pitch',o.pitch+dy*.25)},true)
  }
  paper.onlostpointercapture=e=>{
    pointers.delete(e.pointerId)
    if(pointers.size)start()
    else finish()
  }
  paper.oncontextmenu=e=>e.preventDefault()
  paper.onwheel=e=>{
    e.preventDefault()
    edit({zoom:clamp('zoom',p.zoom*Math.exp(-e.deltaY*.0012))},true)
    finish()
  }
  return {
    get active(){return !root.hidden},
    get settings(){return p},
    enter(settings){
      if(!root.hidden||!view.state)return
      if(view.playing)view.toggle()
      if(view.rotating)$('#spin').click()
      if(view.req){cancelAnimationFrame(view.req);view.req=0}
      if(view.stage.classList.contains('expanded'))$('#expand').click()
      // A transient crossfade cannot be reconstructed from a saved clip.
      // Settle it at the indicated timeline position before photographing.
      if(view.blend&&view.motion)view.seek(view.progress)
      const yaw=view.character.root.rotation.y*180/Math.PI-180
      p=settings||{...defaults,yaw:Math.round(((yaw%360+540)%360)-180),scene:Number(view.stage.dataset.scene||0),shot:view.trackFace?2:0}
      frameCount=view.motion?Math.max(1,Math.round(view.motion.duration*60)):1
      view.photoDraw=()=>{renderer.invalidate();queue()}
      $('main').hidden=true
      root.hidden=false
      part=0
      dragMode(false)
      syncFrame()
      refresh(true)
    },
    leave(){
      if(root.hidden)return
      finish()
      root.hidden=true
      $('main').hidden=false
      revision++
      view.photoDraw=null
      renderer.release()
      delete canvas.dataset.ready
      canvas.width=1
      view.renderer.setDrawingBufferSize(view.stage.clientWidth,view.stage.clientHeight,view.pixelRatio)
      view.draw()
    },
    restore(settings){before=null;p=settings||defaults;refresh()},
    step(d){seek(frameNow()+d)},
    async png(){
      const settings=p,progress=view.progress
      const image=await landscape(settings.scene)
      if(root.hidden||progress!==view.progress)throw Error('Frame changed during export')
      const output=document.createElement('canvas')
      renderer.paint(output,settings,image)
      return new Promise((resolve,reject)=>output.toBlob(blob=>{
        output.width=1
        if(blob)resolve(blob)
        else reject(Error('PNG encoding failed'))
      }))
    }
  }
}
