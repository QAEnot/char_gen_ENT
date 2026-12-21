import {Grid3x3,Crosshair,Play,Pause,StepBack,StepForward,Download,Maximize} from 'lucide'
import {spritePanel,tabs,icon} from './panel.js'
import {artDefaults,materialDefaults,hasMaterials,maps,defaults,limits,readSprites,plan} from './recipe.js'
import {zoneColors} from './materials.js'
import {put} from './color.js'
import {generate,job} from './jobs.js'
import {availableClips} from './capture.js'
import {preset,readPreset,paletteSettings} from './preset.js'
import {projectGLB} from '../glb.js'
import {edited} from './pixels.js'
import {transitionStats} from './temporal.js'

const $=q=>document.querySelector(q)
const button=(id,label,sym)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(sym)}</button>`
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function save(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function mapPreview(frame,layer,color){
  if(layer==='color')return color
  if(layer==='zones'){
    const data=new Uint8Array(color.length)
    for(let i=0;i<frame.zones.length;i++)if(color[4*i+3])put(data,4*i,zoneColors[frame.zones[i]])
    return data
  }
  const b=frame.maps[layer].slice()
  for(let i=0;i<b.length;i+=4){
    if(layer!=='shadow'&&!color[i+3])b.fill(0,i,i+4)
    if(!b[i+3])continue
    const code=b[i]+256*b[i+1]
    if(layer==='depth')b[i]=b[i+1]=b[i+2]=clamp(Math.round(128+(32564-code)*.023),0,255)
    if(layer.endsWith('_id')){
      b[i]=65+(code*83)%185;b[i+1]=55+(code*149)%196;b[i+2]=75+(code*57)%178
    }
  }
  return b
}
export function setupSprites(view,say,commit,updateButtons){
  const root=document.createElement('div')
  root.id='sprites'
  root.hidden=true
  root.innerHTML=`<div id="spriteStage">
    <div class="sp-bar"><select id="spLayer" aria-label="Слой"></select><button id="spSize" title="Масштаб 1:1 или вписать в окно"></button>
      <div class="sp-tools">${button('spGrid','Пиксельная сетка',Grid3x3)}${button('spPivot','Опорная точка',Crosshair)}<button id="spMinus" title="Отдалить">−</button>${button('spFit','Вписать',Maximize)}<button id="spPlus" title="Приблизить">+</button></div></div>
    <div id="spViewport"><div id="spPaper"><canvas id="spCanvas" aria-label="Спрайт"></canvas><i></i></div></div>
    <div id="spAngles"></div>
    <div class="sp-strip"><select id="spClip" aria-label="Клип"></select>${button('spPrev','Предыдущий кадр',StepBack)}${button('spPlay','Воспроизведение',Play)}${button('spNext','Следующий кадр',StepForward)}
      <input id="spTime" type="range" min="0" aria-label="Кадр спрайта"><output id="spCounter"></output></div>
    <div id="spStatus" role="status"></div>
  </div><aside id="spriteWorkspace" role="tabpanel" aria-labelledby="spriteMode">
    <nav id="spTabs">${tabs}</nav><div id="spPanel"></div>
    <footer><button class="outline" id="spBuild">Собрать</button><button class="primary" id="spExport">${icon(Download)}Скачать ZIP</button></footer>
    <input type="file" id="spFile" accept=".json,application/json" hidden>
  </aside>`
  $('main').after(root)
  const canvas=$('#spCanvas'),paper=$('#spPaper'),panel=$('#spPanel'),port=$('#spViewport')
  const ctx=canvas.getContext('2d')
  const ui={paper:0,zone:'skin',brush:0,ink:'#ffffff',index:0}
  let source,lastSource,nativeSettings
  const modelName=()=>source?.name||view.state.name
  let p,clips,part=0,result,controller,timer,playing,stroke,zoom=0,frame=0,direction=0,clip=0,layer='color',grid=false,pivot=false
  const running=()=>!!controller
  const status=text=>$('#spStatus').textContent=text
  const message=e=>{status(e.message);say(e.message)}
  const current=()=>result?.frames[index()]
  function index(){
    if(!result)return 0
    const {clips,directions}=result.plan
    let pos=0
    for(let i=0;i<clip;i++)pos+=clips[i].frames_per_direction*directions.length
    return pos+direction*clips[clip].frames_per_direction+frame
  }
  function fit(){
    if(root.hidden||!p)return
    const max=Math.min((port.clientWidth-26)/p.width,(port.clientHeight-20)/p.height)
    const scale=zoom||(max>=1?Math.floor(max):Math.max(.1,max))
    paper.style.width=p.width*scale+'px'
    paper.style.height=p.height*scale+'px'
    paper.style.setProperty('--step',scale+'px')
    paper.style.setProperty('--pivot-x',Math.round(p.width*.5)*scale+'px')
    paper.style.setProperty('--pivot-y',Math.round(p.height*.86)*scale+'px')
    paper.classList.toggle('grid',grid&&scale>=4)
    paper.classList.toggle('pivot',pivot)
    $('#spGrid').setAttribute('aria-pressed',grid)
    $('#spPivot').setAttribute('aria-pressed',pivot)
    $('#spSize').setAttribute('aria-pressed',zoom===1)
    $('#spSize').textContent=p.width+' × '+p.height+'  ·  '+Number(scale.toFixed(2))+'×'
  }
  new ResizeObserver(fit).observe(port)
  function scaleBy(n){
    zoom=n?clamp(Math.round(paper.clientWidth/p.width)+n,1,48):0
    center()
  }
  function center(){
    fit()
    port.scrollLeft=(paper.clientWidth-port.clientWidth)/2
    port.scrollTop=(paper.clientHeight-port.clientHeight)/2
  }
  $('#spSize').onclick=()=>{
    zoom=zoom===1?0:1
    center()
  }
  $('#spMinus').onclick=()=>scaleBy(-1)
  $('#spPlus').onclick=()=>scaleBy(1)
  $('#spFit').onclick=()=>scaleBy(0)
  $('#spGrid').onclick=()=>{grid=!grid;fit()}
  $('#spPivot').onclick=()=>{pivot=!pivot;fit()}
  function paint(){
    const f=current()
    if(!f)return
    const data=mapPreview(f,layer,edited(f,p,result.colors))
    $('#spZones')?.setAttribute('aria-pressed',layer==='zones')
    ctx.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),p.width,p.height),0,0)
    $('#spTime').value=frame
    const n=result.plan.clips[clip].frames_per_direction
    $('#spTime').style.setProperty('--pct',(frame/Math.max(1,n-1)*100)+'%')
    $('#spCounter').textContent=(frame+1)+' / '+n
    canvas.dataset.frame=index()
    canvas.dataset.key=f.key
  }
  function stop(){
    clearTimeout(playing);playing=null
    $('#spPlay').innerHTML=icon(Play)
  }
  function showSeam(){
    const button=$('#spSeam')
    if(!button)return
    const take=result?.plan.clips[clip],n=take?.frames_per_direction||0
    button.disabled=running()||n<3
    const note=$('#spSeamInfo')
    if(n<3){
      note.textContent='Выберите и соберите клип из трёх или более кадров.'
      return
    }
    const start=index()-frame
    const {seam,usual}=transitionStats(result.frames.slice(start,start+n).map(f=>edited(f,p,result.colors)))
    const pct=v=>(100*v).toLocaleString('ru-RU',{maximumFractionDigits:1})+'%'
    note.textContent=(take.loop?'Цикл':'Разовый клип · проба повтора')+' · '+result.plan.directions[direction]+'°. На стыке меняется '+pct(seam)+' пикселей фигуры, между соседними кадрами обычно '+pct(usual)+'.'
    button.textContent='Посмотреть стык  '+n+' → 1'
  }
  function previewSeam(){
    stop()
    const n=result.plan.clips[clip].frames_per_direction
    const span=Math.min(3,Math.floor(n/2))
    frame=n-span
    layer='color';$('#spLayer').value=layer
    paint()
    let remaining=2*span-1
    function next(){
      playing=setTimeout(()=>{
        step(1)
        if(--remaining)next()
        else stop()
      },Math.max(145,result.plan.frames[index()].duration_ms))
    }
    $('#spPlay').innerHTML=icon(Pause)
    next()
  }
  function step(d){
    if(!result)return
    const n=result.plan.clips[clip].frames_per_direction
    frame=(frame+d+n)%n
    paint()
  }
  function play(){
    if(playing||!result||result.plan.clips[clip].frames_per_direction===1)return stop()
    if(part===5)selectTab(0)
    const once=source&&p.cycle==='once'
    const last=result.plan.clips[clip].frames_per_direction-1
    if(once&&frame===last){frame=0;paint()}
    const next=()=>{playing=setTimeout(()=>{
      if(once&&frame===last)return stop()
      step(1);next()
    },result.plan.frames[index()].duration_ms)}
    $('#spPlay').innerHTML=icon(Pause)
    next()
  }
  $('#spPlay').onclick=play
  $('#spPrev').onclick=()=>{stop();step(-1)}
  $('#spNext').onclick=()=>{stop();step(1)}
  $('#spTime').oninput=e=>{stop();frame=+e.target.value;paint()}
  $('#spLayer').onchange=e=>{layer=e.target.value;paint()}
  $('#spClip').onchange=e=>{stop();clip=+e.target.value;frame=0;transport();paint()}
  $('#spAngles').onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    stop();direction=+b.dataset.direction
    transport();paint()
  }
  function transport(){
    const plan=result?.plan
    const n=plan?.clips[clip]?.frames_per_direction||1
    for(const id of ['spPrev','spNext','spPlay','spTime'])$('#'+id).disabled=n===1
    $('#spTime').max=n-1
    $('#spAngles').innerHTML=plan?plan.directions.map((a,i)=>`<button data-direction="${i}" aria-pressed="${i===direction}">${a}°</button>`).join(''):''
    $('#spClip').replaceChildren(...(plan?.clips||[]).map(({id},i)=>new Option(clips.find(c=>c.id===id)?.label||id,i)))
    $('#spClip').value=clip
    const layers=['color',...(hasMaterials(p)?['zones']:[]),...p.maps]
    $('#spLayer').replaceChildren(...layers.map(k=>new Option(k==='zones'?'Зоны рисунка':maps[k]||'Цвет',k)))
    if(!layers.includes(layer))layer='color'
    $('#spLayer').value=layer
    showSeam()
    if(!result)$('#spCounter').textContent='—'
  }
  function refresh(reset=false){
    if(!p.art&&ui.zone==='metal')ui.zone='skin'
    ui.index=clamp(ui.index,0,p.colors.length-1)
    if(result?.colors.length&&!result.colors.includes(ui.ink))ui.ink=result.colors[0]
    const scroll=panel.scrollTop
    for(const b of $('#spTabs').children)b.setAttribute('aria-pressed',+b.dataset.spriteTab===part)
    const focused=panel.contains(document.activeElement)?document.activeElement:null
    const key=focused?.dataset.spNumber,slider=focused?.id==='spStrength'
    ui.external=source?.name
    ui.zones=layer==='zones'
    ui.last=lastSource?.name
    panel.innerHTML=spritePanel(p,part,clips,result,ui)
    showSeam()
    if(slider)$('#spStrength')?.focus({preventScroll:true})
    if(key)panel.querySelector('[data-sp-number="'+key+'"]')?.focus({preventScroll:true})
    panel.scrollTop=reset?0:scroll
    paper.classList.toggle('drawing',part===5)
    $('#spLayer').disabled=part===5
    $('#spBuild').textContent=running()?'Отменить':'Собрать'
    $('#spExport').disabled=running()
    fit()
  }
  function selectTab(n){
    part=n
    if(n===5){stop();layer='color';$('#spLayer').value=layer;paint()}
    refresh(true)
  }
  $('#spTabs').onclick=e=>{
    const b=e.target.closest('button')
    if(b)selectTab(+b.dataset.spriteTab)
  }
  function cancel(){
    clearTimeout(timer)
    controller?.abort()
    controller=null
    stop()
  }
  function summary(){
    status('Кадры · '+result.frames.length+'　 Ракурсы · '+result.plan.directions.length+(result.colors.length?'　 Цвета · '+result.colors.length:'　 Полный цвет'))
  }
  function invalidate(){
    cancel()
    result=null;stroke=null
    canvas.width=p.width;canvas.height=p.height
    delete canvas.dataset.key
    transport()
    refresh()
    try{
      const meta=plan(p,clips)
      status('В наборе '+meta.frames.length+' кадр. · '+meta.directions.length+' ракурс.')
      if(meta.frames.length<=64&&meta.frames.length*p.width*p.height*p.oversample**2<=8000000)
        timer=setTimeout(()=>run(false),260)
      else status('План · '+meta.frames.length+' кадр. Нажмите «Собрать» для предпросмотра.')
    }catch(e){status(e.message)}
  }
  async function run(pack){
    cancel()
    const active=controller=new AbortController(),signal=active.signal
    refresh()
    try{
      if(!result){
        const meta=plan(p,clips)
        status('Расчёт общего кадра…')
        await wait(20)
        signal.throwIfAborted()
        const built=await generate(source?{...source,renderer:view.renderer}:view,p,meta,signal,(i,n)=>status(n?'Рендер · '+i+' / '+n:'Обработка палитры и кадров…'))
        signal.throwIfAborted()
        result=built
        clip=clamp(clip,0,meta.clips.length-1)
        frame=clamp(frame,0,meta.clips[clip].frames_per_direction-1)
        direction=clamp(direction,0,meta.directions.length-1)
        transport();paint()
      }
      if(pack){
        status('Упаковка PNG и sprites.json…')
        const {zip}=await job(signal,r=>r('pack',{result,p}))
        signal.throwIfAborted()
        save(new Blob([zip],{type:'application/zip'}),modelName()+'-sprites.zip')
      }
      summary()
    }catch(e){if(!signal.aborted)message(e)}
    finally{if(controller===active){controller=null;refresh()}}
  }
  $('#spBuild').onclick=()=>{
    if(running()){cancel();status('Остановлено');refresh()}
    else run(false)
  }
  $('#spExport').onclick=()=>run(true)
  function change(patch,render=true){
    try{
      const next={...p,...patch}
      if(next.style!=='pixel'||next.oversample<2)next.maps=[]
      if(next.maps.length&&next.art?.edge==='outside')next.art={...next.art,edge:'inside'}
      if(next.mode==='limited')next.limit=Math.max(next.limit,next.colors.length)
      if(next.layout==='sequence')next.sequence=true
      const old=p
      p=readSprites(next)
      if(source){
        source.prev.push(old)
        if(source.prev.length>100)source.prev.shift()
        source.next.length=0
        source.p=p
        updateButtons()
      }else commit(p)
      if(render)invalidate()
      else{refresh();paint()}
    }catch(e){message(e);refresh()}
  }
  const toggle=(a,v)=>a.includes(v)?a.filter(x=>x!==v):[...a,v]
  function replaceColors(colors,locked=[]){
    ui.index=0
    change({colors,mode:'fixed',limit:Math.max(p.limit,colors.length),locked,ramps:defaults.ramps})
  }
  function setColors(){
    const colors=result?.colors
    if(colors?.length)replaceColors(colors,colors.flatMap((c,i)=>p.locked.some(k=>p.colors[k].toLowerCase()===c)?[i]:[]))
  }
  panel.onkeydown=e=>{
    if(e.key==='Enter'&&e.target.dataset.spNumber)e.target.blur()
  }
  panel.oninput=({target})=>{
    if(target.id!=='spStrength')return
    target.style.setProperty('--pct',target.value+'%')
    target.nextElementSibling.value=target.value+'%'
  }
  panel.onchange=e=>{
    const el=e.target,{spNumber:k,flag}=el.dataset
    if(el.id==='spStrength')return change({art:{...p.art,strength:+el.value}})
    if(k){
      if(!el.value)return refresh()
      let v=clamp(Math.round(+el.value),...limits[k])
      if(k==='start')v=Math.min(v,p.end-1)
      if(k==='end')v=Math.max(v,p.start+1)
      if(k==='width'||k==='height')zoom=0
      return change({[k]:v})
    }
    if(flag){
      if(Object.hasOwn(maps,flag))return change({maps:toggle(p.maps,flag)})
      return change({[flag]:el.checked},flag!=='sequence')
    }
    if(el.id==='swatchColor')change({colors:p.colors.map((c,i)=>i===ui.index?el.value:c)})
    if(el.id==='inkColor')ui.ink=el.value
  }
  async function animation(){
    if(!result||running())return say('Сначала соберите кадры')
    stop()
    const active=controller=new AbortController()
    try{
      const start=index()-frame,end=start+result.plan.clips[clip].frames_per_direction
      const times=result.plan.frames.slice(start,end).map(f=>f.duration_ms)
      const frames=result.frames.slice(start,end).map(({key,data})=>({key,data}))
      const name=result.plan.clips[clip].id+'-'+result.plan.directions[direction]+'.gif'
      refresh()
      const {blob}=await job(active.signal,r=>r('gif',{p,colors:result.colors,frames,times}))
      if(!active.signal.aborted)save(blob,name)
    }catch(e){if(!active.signal.aborted)message(e)}
    finally{if(controller===active){controller=null;refresh()}}
  }
  function png(){
    if(!result)return say('Сначала соберите кадры')
    const f=current(),color=edited(f,p,result.colors)
    const data=layer==='color'||layer==='zones'?mapPreview(f,layer,color):f.maps[layer].slice()
    if(layer!=='color'&&layer!=='shadow')for(let k=0;k<data.length;k+=4)if(!color[k+3])data.fill(0,k,k+4)
    const image=document.createElement('canvas')
    image.width=p.width;image.height=p.height
    image.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),p.width,p.height),0,0)
    const name=layer+'-'+index()+'.png'
    image.toBlob(blob=>save(blob,name))
  }
  panel.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const {resolution,spChoice:k,val,spClip:id,swatch,ramp,sample,zone,brush,ink}=b.dataset
    if(b.id==='spSeam')return previewSeam()
    if(b.id==='spZones'){
      layer=layer==='zones'?'color':'zones'
      $('#spLayer').value=layer
      paint()
      return
    }
    if(b.dataset.paper!==undefined){
      ui.paper=+b.dataset.paper
      paper.style.background=['','#fff2dd','#171427','#587c6c'][ui.paper]
      return refresh()
    }
    if(resolution){zoom=0;return change({width:+resolution,height:+resolution})}
    if(k==='style'){
      const style={...artDefaults,...materialDefaults,...(source?{}:{face:2,hair:1})}
      return change({style:val==='art'?'pixel':val,art:val==='art'?p.art||style:undefined})
    }
    if(k==='profile'){
      if(val===(p.art.profile||'base'))return
      const art={...p.art}
      if(val==='base'){
        delete art.profile
        delete art.strength
      }else{
        art.profile=val
        art.strength=art.strength||100
      }
      return change({art})
    }
    if(['tone','blocks','edge','face','hair'].includes(k)||Object.hasOwn(materialDefaults,k)){
      const art={...p.art,[k]:k==='tone'||k==='edge'?val:+val}
      return change({art,outline:art.edge==='outside'?Math.min(p.outline,1):p.outline})
    }
    if(k)return change({[k]:k==='cycle'||typeof p[k]==='string'?val:+val},!['texture','layout'].includes(k))
    if(id){
      const ids=toggle(p.clips,id)
      if(!ids.length)return say('Оставьте хотя бы один клип')
      if(ids.length>8)return say('В одном наборе до восьми клипов')
      clip=ids.includes(id)?ids.indexOf(id):0;frame=0
      return change({clips:ids})
    }
    if(swatch!==undefined)ui.index=+swatch
    if(zone)ui.zone=zone
    if(brush!==undefined)ui.brush=+brush
    if(ink!==undefined){ui.ink=result.colors[+ink];ui.brush=0}
    if(ramp!==undefined)return change({ramps:{...p.ramps,[ui.zone]:toggle(p.ramps[ui.zone]||[],+ramp)}})
    if(sample!==undefined){
      const c=result.colors[+sample],i=p.colors.indexOf(c)
      if(i<0&&p.colors.length>=256)return say('Палитра заполнена')
      ui.index=i<0?p.colors.length:i
      const locked=[...new Set([...p.locked,ui.index])]
      return change({colors:i<0?[...p.colors,c]:p.colors,locked,limit:Math.max(p.limit,locked.length)})
    }
    if(b.id==='enableMaps')return change({style:'pixel',oversample:Math.max(2,p.oversample)})
    if(b.id==='fixPalette')return setColors()
    if(b.id==='lockColor'){
      const locked=toggle(p.locked,ui.index)
      return change({locked,limit:Math.max(p.limit,locked.length)})
    }
    if(b.id==='addColor'&&p.colors.length<256){
      ui.index=p.colors.length
      return change({colors:[...p.colors,'#808080']})
    }
    if(b.id==='removeColor'&&p.colors.length>1){
      const remove=a=>a.filter(i=>i!==ui.index).map(i=>i>ui.index?i-1:i)
      return change({colors:p.colors.filter((_,i)=>i!==ui.index),locked:remove(p.locked),
        ramps:Object.fromEntries(Object.entries(p.ramps).map(([k,a])=>[k,remove(a)]))})
    }
    if(b.id==='resetPixels'&&current()){
      const patches={...p.patches}
      delete patches[current().key]
      return change({patches},false)
    }
    if(b.id==='spImport')return $('#glbFile').click()
    if(b.id==='spNative')return switchSource(null)
    if(b.id==='spLast')return switchSource(lastSource)
    if(b.id==='spWritePreset')return save(new Blob([JSON.stringify(preset(p,clips),null,2)],{type:'application/json'}),modelName()+'-preset.json')
    if(b.id==='spReadPreset'||b.id==='importPalette'){
      $('#spFile').dataset.mode=b.id
      return $('#spFile').click()
    }
    if(b.id==='exportPalette'){
      const data={schema_version:1,id:'nova.palette',mode:p.mode,alpha_policy:'binary',max_colors:Math.max(p.limit,p.colors.length),
        colors:p.colors.map((rgb,i)=>({rgb,id:'c'+i,locked:p.locked.includes(i)}))}
      return save(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'palette.json')
    }
    if(b.id==='currentPng')return png()
    if(b.id==='clipGif')return animation()
    refresh()
  }
  $('#spFile').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    const isPreset=e.target.dataset.mode==='spReadPreset',currentSource=source
    try{
      if(file.size>8*1024**2)throw Error('Размер настроек превышает 8 МБ')
      const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
      if(root.hidden||source!==currentSource)return
      const next=isPreset?readPreset(data,clips,p):paletteSettings(data)
      if(isPreset){
        // A complete classic preset must clear the previous artistic settings.
        if(!next.art)next.art=undefined
        if(!Object.hasOwn(next,'tracking'))next.tracking=undefined
        if(source){
          next.headScale=next.handScale=next.hipScale=100
          next.cycle??='auto'
        }else delete next.cycle
        frame=clip=direction=zoom=0
      }
      change(next)
    }catch(e){say(e instanceof SyntaxError||e instanceof TypeError?'Не удалось прочитать файл JSON':e.message)}
  }
  function draw(e){
    if(!stroke||!result)return
    const box=canvas.getBoundingClientRect()
    const x=Math.floor((e.clientX-box.x)*p.width/box.width),y=Math.floor((e.clientY-box.y)*p.height/box.height)
    if(x<0||y<0||x>=p.width||y>=p.height)return
    const f=current(),at=y*p.width+x
    if(ui.brush===2){
      const data=edited(f,p,result.colors)
      if(!data[at*4+3])return
      ui.ink='#'+Array.from(data.subarray(at*4,at*4+3),v=>v.toString(16).padStart(2,'0')).join('')
      ui.brush=0;stroke=null;refresh();return
    }
    const dx=x-(stroke.x??x),dy=y-(stroke.y??y),steps=Math.max(1,Math.abs(dx),Math.abs(dy))
    for(let i=0;i<=steps;i++){
      const index=Math.round(y-dy*i/steps)*p.width+Math.round(x-dx*i/steps)
      if(ui.brush===3)delete stroke.edits[index]
      else if(!p.maps.length||f.data[index*4+3])stroke.edits[index]=ui.brush===1?null:ui.ink
    }
    stroke.x=x;stroke.y=y
    const preview=edited(f,{...p,patches:{[f.key]:stroke.edits}},result.colors)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(preview.buffer),p.width,p.height),0,0)
  }
  canvas.onpointerdown=e=>{
    if(part!==5||!result||running()||stroke)return
    stop()
    canvas.setPointerCapture(e.pointerId)
    stroke={key:current().key,edits:{...p.patches[current().key]}}
    draw(e)
  }
  canvas.onpointermove=draw
  canvas.onlostpointercapture=()=>{
    if(!stroke||!result)return
    const {key,edits}=stroke
    stroke=null
    const patches={...p.patches}
    if(Object.keys(edits).length)patches[key]=edits
    else delete patches[key]
    change({patches},false)
  }
  function restore(settings){
    clips=source?.clips||availableClips(view)
    const allowed=settings?.clips.filter(id=>clips.some(c=>c.id===id))||[]
    p={...(settings||{...defaults,tracking:2}),clips:allowed.length?allowed:[view.motion?.id||'Neutral']}
    invalidate()
  }
  function switchSource(next){
    cancel()
    if(!source)nativeSettings=p
    if(next&&lastSource!==next){
      lastSource?.dispose()
      lastSource=next
    }
    source=next
    part=frame=direction=clip=zoom=0
    layer='color'
    restore(source?.p||nativeSettings)
    panel.scrollTop=0
    updateButtons()
  }
  function restoreSettings(settings){
    if(settings&&result&&Object.keys({...settings,...p}).every(k=>['patches','texture','layout','sequence'].includes(k)||JSON.stringify(p[k])===JSON.stringify(settings[k]))){
      p=settings;paint();refresh()
    }else restore(settings)
  }
  return {
    get external(){return source},
    switchSource,
    saveSource(){
      save(projectGLB(source.buffer,'sprites',p),source.name.replace(/-sprites$/i,'')+'-sprites.glb')
    },
    history(undo){
      const from=undo?source.prev:source.next,to=undo?source.next:source.prev
      if(!from.length)return
      to.push(p)
      source.p=from.pop()
      restoreSettings(source.p)
      updateButtons()
    },
    get active(){return !root.hidden},
    get settings(){return p},
    enter(settings){
      if(!root.hidden||!view.state)return
      if(view.playing)view.toggle()
      if(view.rotating)$('#spin').click()
      if(view.req){cancelAnimationFrame(view.req);view.req=0}
      if(view.stage.classList.contains('expanded'))$('#expand').click()
      if(view.blend&&view.motion)view.seek(view.progress)
      view.photoDraw=()=>{}
      $('main').hidden=true
      root.hidden=false
      part=frame=direction=clip=zoom=0
      layer='color'
      restore(settings)
    },
    leave(){
      if(root.hidden)return
      cancel()
      result=null;stroke=null
      root.hidden=true
      source=null
      updateButtons()
      $('main').hidden=false
      view.photoDraw=null
      view.renderer.setDrawingBufferSize(view.stage.clientWidth,view.stage.clientHeight,view.pixelRatio)
      view.draw()
    },
    restore:restoreSettings,
    step,play,pack:()=>run(true),png
  }
}
