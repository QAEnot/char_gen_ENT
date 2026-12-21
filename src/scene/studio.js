import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {storeProject} from '../library'
import {button,icon} from '../panel'
import {sizes,formats,lights,dimensions} from '../photo-settings'
import {names} from '../data'
import {inspectGLB} from '../glb'
import {asset} from '../assets'
import {panel,tabs,escape,display,percent} from './controls'
import {webpSequence} from './webp'
import {createStage} from './render'
import {limits,makeActor,maxActors,readScene,sampleCharacter,arrange,fresh,camera} from './settings'

const $=q=>document.querySelector(q)
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const bounded=(k,v)=>clamp(Math.round(v),limits[k][1],limits[k][2])
const png=el=>new Promise((resolve,reject)=>el.toBlob(blob=>blob?resolve(blob):reject(Error('Не удалось создать PNG'))))
const time=f=>(f/60).toFixed(2)
function download(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

export function setupScenes(view,{say,dialog,readCharacter,current,saved,updateButtons,activate}){
  const root=document.createElement('div')
  root.id='sceneStudio'
  root.hidden=true
  root.innerHTML=`<div id="scStage">
    <div id="scBar"><button id="scName"></button><span id="scInfo"></span><div class="shot-tools">
    ${button('scMarks','Показать метки','UserRound')}${button('scFit','Общий план','frame')}${button('scExpand','Предпросмотр без панели','Maximize')}</div></div>
    <div id="scPaper"><div id="scBox"><canvas id="scCanvas" aria-label="Предпросмотр сцены"></canvas><div id="scPins"></div></div></div>
    <div id="scHint"></div>
    <div id="scTrack">${button('scStart','К началу','StepBack')}${button('scPlay','Воспроизвести','Play')}<input type="range" min="0" value="0" id="scTime" aria-label="Время сцены"><output></output>${button('scLoop','Повторять сцену','Repeat')}</div>
    <div id="scBusy" hidden><span></span><button class="outline" id="scCancel">Отменить</button></div>
  </div>
  <aside id="sceneWorkspace" role="tabpanel" aria-labelledby="sceneMode">
    <nav id="scTabs">${tabs}</nav><div id="scPanel"></div>
    <footer><select id="scSize" aria-label="Размер кадра"></select>${button('scPng','Скачать PNG','Download','Скачать PNG','primary')}</footer>
  </aside><input type="file" id="scFile" hidden accept=".json,.glb"></div>`
  $('main').after(root)
  const stage=createStage(view),canvas=$('#scCanvas'),paper=$('#scPaper'),box=$('#scBox'),area=$('#scPanel')
  const modal=$('dialog'),track=$('#scTime'),prev=[],next=[]
  const ui={index:0,tab:0,end:false,portraits:new WeakMap()}
  let s,frame=0,request=0,queued=0,loading=false,controller,revision=0,drag,edit,marks=true,points=[],wheelTimer
  const actor=()=>s.actors[ui.index]
  const snapshot=()=>({...s,frame})
  const active=()=>!root.hidden
  function page(){
    return ui.tab===2?(ui.end?'end':'camera'):(ui.end?'to':'from')
  }
  function fit(){
    if(!active()||!s)return
    const [a,b]=formats[s.look.format]
    const scale=Math.min(paper.clientWidth/a,paper.clientHeight/b)
    box.style.width=scale*a+'px'
    box.style.height=scale*b+'px'
  }
  new ResizeObserver(()=>{fit();if(!request)draw()}).observe(paper)
  function transport(){
    track.max=s.seconds*60
    track.value=frame
    track.style.setProperty('--pct',frame/(s.seconds*60)*100+'%')
    $('#scTrack output').textContent=time(frame)+' / '+s.seconds+' с'
    $('#scLoop').setAttribute('aria-pressed',s.loop)
  }
  // Scrubbing can produce several input events between two display frames.
  // Keep the new state immediately, but draw only the final position.
  function queueDraw(){
    if(!queued)queued=requestAnimationFrame(draw)
  }
  function draw(){
    if(queued)cancelAnimationFrame(queued)
    queued=0
    if(!active()||!s||loading||controller)return
    points=stage.draw(canvas,s,frame,Math.min(1536,Math.max(480,Math.round(Math.max(box.clientWidth,box.clientHeight)*1.45))))
    const margin=Math.min(50,1750/Math.max(1,box.clientHeight))
    for(const [i,p] of points.entries()){
      const el=$('#scPins').children[i]
      el.hidden=s.actors[i].hidden||!marks||!!request||root.classList.contains('wide')
      el.style.left=p.x*100+'%'
      el.style.top=clamp(p.y*100+3,margin,100-margin)+'%'
    }
    transport()
  }
  function pause(){
    if(!request)return
    cancelAnimationFrame(request)
    request=0
    $('#scPlay').innerHTML=icon('Play')
    $('#scPlay').setAttribute('aria-label','Воспроизвести')
    $('#scPlay').title='Воспроизвести'
  }
  function seek(f){
    pause()
    frame=clamp(Math.round(f),0,s.seconds*60)
    queueDraw()
  }
  function play(){
    if(request)return seek(frame)
    if(controller||loading)return
    if(frame===s.seconds*60)frame=0
    $('#scPlay').innerHTML=icon('Pause')
    $('#scPlay').setAttribute('aria-label','Пауза')
    $('#scPlay').title='Пауза'
    const start=performance.now()-frame*1000/60
    const tick=now=>{
      const f=Math.floor(Math.max(0,now-start)*.06)
      if(!s.loop&&f>=s.seconds*60)return seek(s.seconds*60)
      frame=f%(s.seconds*60)
      draw()
      request=requestAnimationFrame(tick)
    }
    request=requestAnimationFrame(tick)
  }
  function refresh(reset=false){
    ui.index=clamp(ui.index,0,s.actors.length-1)
    if(!(ui.tab===2?s.end:actor().to))ui.end=false
    const top=area.scrollTop
    area.innerHTML=panel(s,ui)
    area.scrollTop=reset?0:top
    $('#scName').innerHTML=escape(s.name)+icon('Pencil')
    $('#scInfo').textContent=s.actors.length+' / '+maxActors+'　'+formats[s.look.format].join(':')
    $('#scHint').textContent=ui.tab===2?'Тяните фон для поворота камеры · Колесо меняет масштаб':'Тяните героя для перемещения · Shift меняет глубину'
    $('#scMarks').setAttribute('aria-pressed',marks)
    $('#scPins').innerHTML=s.actors.map((a,i)=>`<button data-pin="${i}" style="--actor:var(--actor${i})" aria-label="${escape(a.state.name)}" aria-pressed="${ui.index===i}">${i+1}</button>`).join('')
    for(const [i,b] of [...$('#scTabs').children].entries())b.setAttribute('aria-pressed',ui.tab===i)
    $('#scSize').replaceChildren(...sizes.map((_,size)=>new Option(dimensions({...s.look,size}).join(' × '),size)))
    $('#scSize').value=s.look.size
    transport();fit();updateButtons()
  }
  function busy(message='',cancellable=false){
    $('#scBusy').hidden=!message
    $('#scBusy span').textContent=message
    $('#scCancel').hidden=!cancellable
    $('#sceneWorkspace').inert=cancellable
    $('#scPng').disabled=!!message
    $('#scPlay').disabled=!!message
    if(message)delete canvas.dataset.ready
    else canvas.dataset.ready='true'
  }
  async function prepare(){
    const id=++revision
    loading=true
    busy('Подготовка сцены…')
    try{
      if(!await stage.prepare(s)||id!==revision)return
      stage.portraits(ui.portraits)
      for(const el of area.querySelectorAll('.sc-card [data-person]'))el.querySelector('img').src=ui.portraits.get(s.actors[+el.dataset.person].state)
      loading=false
      busy()
      draw()
    }catch(e){
      if(id!==revision)return
      console.error(e)
      busy('Не удалось собрать сцену')
    }
  }
  function remember(old){
    if(old===s)return
    prev.push(old)
    if(prev.length>60)prev.shift()
    next.length=0
    updateButtons()
  }
  function finish(){
    clearTimeout(wheelTimer)
    if(edit){remember(edit);edit=null}
    drag=null
  }
  function change(patch,rebuild=false){
    finish()
    pause()
    const old=s
    s={...s,...patch}
    frame=Math.min(frame,s.seconds*60)
    remember(old)
    refresh()
    if(rebuild)prepare()
    else draw()
  }
  function actorPatch(patch){
    return {actors:s.actors.map((a,i)=>i===ui.index?{...a,...patch}:a)}
  }
  function history(undo){
    if(controller)return
    finish();pause()
    const from=undo?prev:next,to=undo?next:prev
    if(!from.length)return
    to.push(s)
    s=from.pop()
    frame=Math.min(frame,s.seconds*60)
    refresh()
    prepare()
  }
  function select(index,tab=ui.tab){
    finish()
    ui.index=index;ui.tab=tab;ui.end=false
    refresh(true)
    draw()
  }
  function add(person,replace){
    const actors=s.actors.slice()
    if(replace){
      const old=actor()
      actors[ui.index]={...person,from:old.from,to:old.to}
    }else{
      if(actors.length>=maxActors)return say('В сцене уже четыре героя')
      if(actors.length===1&&actors[0].from.x===0&&!actors[0].to)
        actors[0]={...actors[0],from:{...actors[0].from,x:-46}}
      const x=[46,-46,135,-135,0,215,-215].find(n=>actors.every(a=>Math.abs(a.from.x-n)>40))
      person={...person,from:{...person.from,x:x??0}}
      actors.push(person)
      ui.index=actors.length-1
    }
    ui.end=false
    const zoom=[100,100,100,85,78][actors.length]
    const next={actors}
    if(!s.end&&!replace&&s.camera.zoom>zoom)next.camera={...s.camera,zoom}
    change(next,true)
    area.scrollTop=0
  }
  function fromProject(data){
    const state=readCharacter(data)
    const playback=data.playback
    if(playback&&Number.isInteger(playback.weapon)&&playback.weapon>=0&&playback.weapon<=10)state.weapon=playback.weapon
    const motion=playback?{...playback,speed:[.5,.75,1,1.5,2].includes(playback.speed)?playback.speed:1,
      progress:Number.isFinite(playback.progress)?clamp(playback.progress,0,1):0}:null
    return makeActor(state,motion)
  }
  function choose(replace){
    pause();draw()
    let list=[]
    try{list=Object.values(saved())}catch{}
    dialog(replace?'Заменить героя':'Добавить героя',`<div class="sc-choices">
      <button id="scCurrent" class="outline">Из редактора · ${escape(current().name)}</button>
      <button id="scImport" class="outline">Из проекта NOVA · JSON или GLB</button>
      <div class="sc-bases">${names.map((n,i)=>`<button data-base-actor="${i}"><img alt="" src="${asset('thumbs/base'+i+'.webp')}">${n}</button>`).join('')}</div>
      ${list.map((p,i)=>`<button class="option" data-saved-actor="${i}">${icon('UserRound')}${escape(String(p.name))}</button>`).join('')}</div>`)
    const insert=data=>{
      try{
        const person=fromProject(data)
        modal.close()
        add(person,replace)
      }catch{modal.close();say('Выберите проект персонажа NOVA')}
    }
    $('#scCurrent').onclick=()=>insert(current())
    $('#scImport').onclick=()=>$('#scFile').click()
    $('.sc-choices').onclick=e=>{
      const d=e.target.closest('button')?.dataset
      if(d?.baseActor!==undefined)insert(sampleCharacter(+d.baseActor))
      if(d?.savedActor!==undefined)insert(list[+d.savedActor])
    }
    $('#scFile').onchange=async e=>{
      const file=e.target.files[0]
      e.target.value=''
      if(!file)return
      const input=$('#scImport')
      try{
        if(file.size>128*1024**2)throw Error()
        const data=/\.glb$/i.test(file.name)?inspectGLB(await file.arrayBuffer()).project?.settings:JSON.parse(await file.text())
        if(modal.open&&input.isConnected)insert(data)
      }catch{modal.close();say('Не удалось прочитать проект NOVA')}
    }
  }
  function endpoint(){
    return ui.end?s.seconds*(ui.tab===2&&s.roundTrip?30:60):0
  }
  function adjust(k,value,paint=true){
    pause()
    edit??=s
    if(k==='seconds')s={...s,seconds:value}
    else if(['delay','speed','offset'].includes(k))s={...s,...actorPatch({[k]:value})}
    else if(ui.tab===3)s={...s,look:{...s.look,[k]:value}}
    else{
      const key=page(),cam=ui.tab===2
      const valueAt={...(cam?s:actor())[key],[k]:value}
      s={...s,...(cam?{[key]:valueAt}:actorPatch({[key]:valueAt}))}
      if(cam?s.end:actor().to)frame=endpoint()
    }
    const slider=area.querySelector('[data-sc-range="'+k+'"]')
    if(slider){
      slider.value=value
      slider.style.setProperty('--pct',percent(k,value))
      slider.previousElementSibling.textContent=display(k,value)
    }
    frame=Math.min(frame,s.seconds*60)
    if(paint)queueDraw()
  }
  function fitScene(){
    const poses=s.actors.filter(a=>!a.hidden).flatMap(a=>[a.from,a.to].filter(Boolean))
    const [w,h]=formats[s.look.format]
    const left=Math.min(...poses.map(p=>p.x),0),right=Math.max(...poses.map(p=>p.x),0)
    const zoom=bounded('zoom',Math.min(100,224*w/h/(right-left+150)))
    ui.end=false
    change({camera:{...camera,zoom,pan:bounded('pan',(left+right)/2)},end:null})
  }
  area.oninput=e=>{
    const k=e.target.dataset.scRange
    if(k)adjust(k,+e.target.value)
  }
  area.onchange=e=>{
    const el=e.target,k=el.dataset.scCheck
    if(el.dataset.scRange)return finish()
    if(el.id==='scClip')return change(actorPatch({clip:el.value}))
    if(k==='roundTrip'){
      change({roundTrip:el.checked})
      return seek(endpoint())
    }
    if(k)change(k==='repeat'?{loop:el.checked}:actorPatch({loop:el.checked}))
  }
  $('#scTabs').onclick=e=>{
    const tab=e.target.closest('button')?.dataset.scTab
    if(tab!==undefined)select(ui.index,+tab)
  }
  area.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {person,visible,end,scOption:k,index}=b.dataset
    if(person!==undefined)return select(+person)
    if(visible!==undefined)return change({actors:s.actors.map((a,i)=>i===+visible?{...a,hidden:!a.hidden}:a)})
    const cam=ui.tab===2
    if(end!==undefined){
      ui.end=end==='1'
      if(ui.end&&!(cam?s.end:actor().to))change(cam?{end:{...s.camera}}:actorPatch({to:{...actor().from}}))
      refresh()
      return seek(endpoint())
    }
    if(b.id==='scDropEnd'){
      ui.end=false
      return change(cam?{end:null}:actorPatch({to:null}))
    }
    if(b.id==='scReset')return fitScene()
    if(b.id==='scNew'){
      frame=ui.index=0
      ui.end=false
      return change(fresh(fromProject(current())),true)
    }
    if(b.id==='scAdd'||b.id==='scReplace')return choose(b.id==='scReplace')
    if(b.id==='scRemove')return change({actors:s.actors.filter((_,i)=>i!==ui.index)},true)
    if(b.id==='scCopy'){
      const copy=structuredClone(actor())
      copy.hidden=false
      copy.to=null
      return add(copy,false)
    }
    if(k==='layout')return change({actors:arrange(s.actors,+index)})
    if(k){
      const look={...s.look,[k]:+index}
      if(k==='light')look.rim=lights[+index][7]
      change({look},k==='scene')
    }
  }
  $('#scStart').onclick=()=>seek(0)
  $('#scFit').onclick=fitScene
  $('#scPlay').onclick=play
  $('#scLoop').onclick=()=>change({loop:!s.loop})
  $('#scSize').onchange=e=>change({look:{...s.look,size:+e.target.value}})
  $('#scMarks').onclick=()=>{marks=!marks;refresh();draw()}
  $('#scExpand').onclick=()=>{root.classList.toggle('wide');fit();draw()}
  track.oninput=()=>seek(+track.value)
  box.onpointerdown=e=>{
    if(controller||loading||e.button!==0||drag)return
    const r=box.getBoundingClientRect()
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    const reach=points.map((p,i)=>({...p,i})).filter(p=>!s.actors[p.i].hidden&&y>=p.top-.04&&y<=p.y+.04&&
      Math.abs(x-p.x)<Math.max(.035,(p.y-p.top)*.21*r.height/r.width)).sort((a,b)=>a.depth-b.depth)
    const id=e.target.dataset.pin??(ui.tab===2?undefined:reach[0]?.i)
    const hero=id!==undefined&&!e.altKey
    if(hero&&(+id!==ui.index||ui.tab!==0))select(+id,0)
    if(!hero&&ui.tab!==2)select(ui.index,2)
    pause();finish()
    const c=ui.tab===2?s[page()]:s.camera
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,hero,depth:e.shiftKey,base:(hero?actor():s)[page()],
      unit:22400/(c.zoom*r.height),angle:c.angle*Math.PI/180}
    box.setPointerCapture(e.pointerId)
    draw()
  }
  box.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return
    const {base,hero,unit,angle,depth}=drag,dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(hero){
      const lateral=dx*unit
      adjust('x',bounded('x',base.x+lateral*Math.cos(angle)+(depth?dy*unit*Math.sin(angle):0)),false)
      adjust('z',bounded('z',base.z-lateral*Math.sin(angle)+(depth?dy*unit*Math.cos(angle):0)),depth)
      if(!depth)adjust('y',bounded('y',base.y-dy*unit))
    }else{
      adjust('angle',bounded('angle',base.angle-dx*.35),false)
      adjust('pitch',bounded('pitch',base.pitch+dy*.28))
    }
  }
  box.onlostpointercapture=box.onpointercancel=box.onpointerup=finish
  box.onwheel=e=>{
    if(loading||controller)return
    e.preventDefault()
    if(ui.tab!==2)select(ui.index,2)
    adjust('zoom',bounded('zoom',s[page()].zoom-Math.sign(e.deltaY)*5))
    clearTimeout(wheelTimer)
    wheelTimer=setTimeout(finish,260)
  }
  function rename(save){
    pause();draw()
    dialog(save?'Сохранить сцену':'Имя сцены',`<form><input type="text" name="title" aria-label="Имя сцены" required maxlength="48" value="${escape(s.name)}"><button class="primary">${save?'Сохранить':'Готово'}</button></form>`)
    const form=$('.modal form')
    form.elements.title.select()
    form.onsubmit=e=>{
      e.preventDefault()
      const name=form.elements.title.value.trim()
      if(!name)return
      if(name!==s.name)change({name})
      modal.close()
      if(save)try{
        storeProject('scenes',name,snapshot())
        say('Сцена сохранена')
      }catch{say('Не удалось сохранить. Используйте экспорт JSON.')}
    }
  }
  $('#scName').onclick=()=>rename(false)
  function appendSaved(all){
    for(const [name,data] of Object.entries(all)){
      const b=document.createElement('button')
      b.innerHTML=icon('Clapperboard')+'Сцена · '+escape(name)
      b.onclick=()=>{try{open(data)}catch{modal.close();say('Не удалось открыть сцену')}}
      $('#saved').append(b)
    }
  }
  function open(data){
    const checked=readScene(data,readCharacter)
    activate(checked)
    modal.close()
  }
  function stopExport(){
    controller?.abort()
    controller=null
    if(active()&&!loading)busy()
  }
  $('#scCancel').onclick=()=>{stopExport();draw();say('Экспорт остановлен')}
  async function renderFile(kind){
    if(loading||controller)return
    pause();finish()
    const file=snapshot(),name=s.name
    if(kind==='json')return download(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}),name+'.json')
    if(s.actors.every(a=>a.hidden))return say('Покажите хотя бы одного героя')
    const job=controller=new AbortController()
    busy('Экспорт…',true)
    try{
      const out=document.createElement('canvas')
      let blob
      if(kind==='zip'||kind==='webp'){
        const files={},fps=kind==='webp'?24:12,count=s.seconds*fps
        let bytes=0,animation
        for(let i=0;i<count;i++){
          job.signal.throwIfAborted()
          busy('Кадр '+(i+1)+' / '+count,true)
          stage.draw(out,file,i*60/fps,960)
          if(kind==='webp'){
            animation??=webpSequence(out.width,out.height,fps,file.loop)
            await animation.add(out)
            continue
          }
          const data=new Uint8Array(await (await png(out)).arrayBuffer())
          bytes+=data.length
          if(bytes>192*1024**2)throw Error('Серия больше 192 МБ. Уменьшите длительность сцены.')
          files['frame_'+String(i).padStart(4,'0')+'.png']=data
        }
        job.signal.throwIfAborted()
        files['scene.json']=strToU8(JSON.stringify(file))
        files['frames.json']=strToU8(JSON.stringify({fps,count,width:out.width,height:out.height}))
        blob=animation?animation.finish():new Blob([zipSync(files,{level:0})],{type:'application/zip'})
      }else{
        stage.draw(out,file,frame,kind==='glb'?640:0)
        blob=kind==='glb'?await stage.glb(file):await png(out)
      }
      if(!job.signal.aborted)download(blob,name+'.'+kind)
    }catch(e){if(!job.signal.aborted)say(e.message)}
    finally{if(controller===job){stopExport();draw()}}
  }
  function exportMenu(){
    if(controller)return
    const choices=[['json','FileJson','Проект сцены · JSON'],['png','Image','Кадр сцены · PNG'],['glb','Box','Сцена в текущем кадре · GLB'],['webp','Play','Анимация · 24 кадра/с · WebP'],['zip','Clapperboard','Серия PNG · 12 кадров/с · ZIP']]
    dialog('Экспорт сцены',choices.map(([id,sym,label])=>button('scene'+id,label,sym,label,'option')).join('')+
      '<p class="importHint">GLB содержит статичный кадр и настройки проекта NOVA. WebP и серия PNG сохраняются в размере до 960 пикселей по длинной стороне.</p>')
    for(const [id] of choices)$('#scene'+id).onclick=()=>{modal.close();renderFile(id)}
  }
  $('#scPng').onclick=()=>renderFile('png')
  return {
    get active(){return active()},prev,next,history,open,appendSaved,exportMenu,save:()=>rename(true),
    enter(data){
      if(active()&&!data)return
      if(!active()){
        if(view.playing)view.toggle()
        if(view.rotating)$('#spin').click()
        if(view.req){cancelAnimationFrame(view.req);view.req=0}
        if(view.stage.classList.contains('expanded'))$('#expand').click()
        view.photoDraw=()=>{}
        $('main').hidden=true
        root.hidden=false
      }
      pause();finish();stopExport()
      if(data||!s){
        s=data||fresh(fromProject(current()))
        frame=s.frame
        prev.length=next.length=0
        ui.index=ui.tab=0
        ui.end=false
      }
      root.classList.remove('wide')
      refresh(true)
      prepare()
    },
    leave(){
      if(!active())return
      stopExport();pause();finish()
      cancelAnimationFrame(queued);queued=0
      root.hidden=true
      revision++
      stage.dispose()
      $('main').hidden=false
      view.photoDraw=null
      view.renderer.setDrawingBufferSize(view.stage.clientWidth,view.stage.clientHeight,view.pixelRatio)
      updateButtons()
      view.draw()
    },
    key(e){
      if(e.key==='Escape'){
        if(controller)return $('#scCancel').click()
        if(root.classList.contains('wide'))return $('#scExpand').click()
        return $('#editor').click()
      }
      if(controller||e.target.closest('input,select,textarea,#modes'))return
      if(e.code==='Space'){e.preventDefault();play()}
      if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();seek(frame+(e.code==='ArrowRight'?1:-1))}
    }
  }
}
