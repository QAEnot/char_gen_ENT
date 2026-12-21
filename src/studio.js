import {combatWeapons,fencingClip,seriesClip,seriesKey} from './fencing'
import {icon,button,controls} from './panel'
import {library as motions} from './motion'
import {activeIndex,clipsOf,layout} from './reel'
import {escapeText,cutPanel,cutTimeline,connectCut,syncCut} from './montage'
import {plot,curveEditor} from './graph'
import {keyId,locked,withLine,putKey,retime,pointsOf,transformKeys} from './key-tools'
import {tracks,types,evaluate,frameAt,defaultCurve,makeScore} from './keyframes'
import './studio.css'

const $=q=>document.querySelector(q)
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const fmt=n=>Number(n.toFixed(2)).toString().replace('.',',')
const option=(id,label,selected)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+label+'</option>'
const groups=[['Корпус','C'],['Слева','L'],['Справа','R']]
let selected='C_Head',clipboard=null,batch=null
let graph=false,axis=0,zoom=1,snap=1
const setKey=(score,f,v,e,curve)=>putKey(score,selected,f,v,e,curve)
const flags=(score,name=selected)=>score.settings?.[name]||{}
const isLocked=score=>locked(score,selected)
const lineOf=score=>score.lines[selected]||[]
const current=(score,t)=>score.cyclic&&frameAt(score,t)===score.frames?0:frameAt(score,t)
const atKey=(score,f)=>lineOf(score).find(p=>p.f===f)
function fields(){
  return tracks[selected][1].map(([label,min,max,unit='°'],i)=>
    `<label class="row"><span>${label}</span><output></output><input type="range" min="${min}" max="${max}" aria-label="${label}" data-axis="${i}" data-unit="${unit}" style="--default:${-min*100/(max-min)}%"></label>`).join('')
}
function rows(score){
  if(graph)return plot(score,selected,axis,isLocked(score))
  const names=[...new Set([...Object.keys(score.lines),selected])]
  return names.map(name=>{
    const info=flags(score,name)
    const diamonds=(score.lines[name]||[]).map(p=>`<button data-point="${p.f}" title="Кадр ${p.f} · ${types[p.e]}" aria-label="${tracks[name][0]}, кадр ${p.f}" style="left:${p.f*100/score.frames}%"></button>`).join('')
    return `<div class="lane ${info.muted?'muted':''}" data-line="${name}" aria-current="${name===selected}"><button class="lane-name">${info.locked?icon('KeyRound'):info.solo?'◆ ':''}${tracks[name][0]}</button><div class="strip">${diamonds}</div></div>`
  }).join('')
}
function markers(score){
  return (score.markers||[]).map(({f,label})=>`<button data-marker="${f}" title="${escapeText(label)}" aria-label="Метка ${f} · ${escapeText(label)}" style="left:${f*100/score.frames}%"></button>`).join('')
}
function ruler(score){
  return `<span>${graph?'Значение':'Дорожки'}</span><div class="strip">${Array.from({length:6*zoom+1},(_,i)=>
    `<small style="left:${i*100/(6*zoom)}%">${Math.round(score.frames*i/(6*zoom))}</small>`).join('')}${markers(score)}</div>`
}
function timeline(score,state){
  return `<div class="studio-transport">
    ${button('first','В начало','ChevronsLeft')}${button('backFrame','Назад на кадр','StepBack')}
    ${button('studioPlay','Воспроизвести','Play')}${button('nextFrame','Вперёд на кадр','StepForward')}
    ${button('endFrame','В конец','ChevronsRight')}${button('studioLoop','Повтор воспроизведения','Repeat')}
    <label class="frame-number"><input type="number" id="frame" aria-label="Текущий кадр" min="0" max="${score.frames}"> / ${score.frames}</label>
    <div class="interval">
      <button id="rangeStart" title="Начало предпросмотра · I" aria-label="Начало предпросмотра">I</button>
      <button id="rangeEnd" title="Конец предпросмотра · O" aria-label="Конец предпросмотра">O</button>
      <button id="clearRange" title="Снять границы предпросмотра" aria-label="Снять границы предпросмотра" disabled>${icon('X')}</button>
    </div>
    <span id="studioTime"></span>
    <select id="rate" aria-label="Скорость просмотра">${[.5,.75,1,1.5,2].map(n=>option(n,fmt(n)+'×')).join('')}</select>
    <small>60 FPS</small>
  </div>
  ${state?cutTimeline(state):`<div class="edit-bar">
    <button id="graphMode" title="Показать кривую выбранного параметра" aria-pressed="${graph}">${icon('SlidersHorizontal')}${graph?'Ключи':'Кривые'}</button>
    <select id="axis" aria-label="Ось графика" ${graph?'':'hidden'}></select>
    <button id="multiMode" title="Выбирать несколько ключей · Shift" aria-pressed="false">${icon('Diamond')}Выбор</button>
    <span id="batchCount"></span>
    <select id="groupTime" title="Изменить время выделенных ключей" aria-label="Изменить время группы">
      <option value="">Время</option><option value="reverse">В обратном порядке</option>
      <option value="0.5">Сжать вдвое</option><option value="2">Растянуть вдвое</option>
      <option value="-1">На кадр назад</option><option value="1">На кадр вперёд</option>
    </select>
    ${button('copyMany','Копировать выделение','Copy')}${button('pasteMany','Вставить с текущего кадра','ClipboardPaste')}${button('dropMany','Удалить выделение','Trash2')}
    <select id="snap" aria-label="Привязка в кадрах" title="Шаг привязки">${[1,2,3,5,10,15,30].map(n=>option(n,n+' к.',snap)).join('')}</select>
    <select id="zoomTime" aria-label="Масштаб шкалы">${[1,2,4,8].map(n=>option(n,n+'×',zoom)).join('')}</select>
    ${button('mark','Добавить или убрать метку','KeyRound')}
  </div>
  <div class="lanes"><div class="zoom-lanes" style="width:${zoom*100}%">
    <div class="lane ruler">${ruler(score)}</div>
    <div id="rows"></div>
  </div></div>`}`
}
export function studioPanel(state,montage){
  const {score}=state
  const choices=motions.filter(m=>!m.weapon||m.weapon===state.weapon)
  if(combatWeapons.includes(state.weapon)){
    const active=fencingClip(score.base),draft=seriesClip(state[seriesKey(state.weapon)])
    if(active?.parts)choices.push(active)
    if(draft&&draft.id!==active?.id)choices.push({...draft,label:'Текущая связка'})
  }
  const sources=[{id:'pose',label:'Текущая поза'},...choices]
  const header=`<section class="builder">
    <h2>Конструктор <button id="library" class="reset">${icon('ArrowLeft')}К анимациям</button></h2>
    <div class="cut-tabs"><button id="keysMode" aria-pressed="${!montage}">${icon('Diamond')}Ключи</button>
    <button id="cutMode" aria-pressed="${montage}">${icon('Clapperboard')}Монтаж <small>${clipsOf(state).length}</small></button></div>`
  if(montage)return header+'</section>'+cutPanel(state,sources)
  return header+`
    <div class="score-options">
      <label>Основа<select id="baseClip">${sources.map(m=>option(m.id,m.label,score.base)).join('')}</select></label>
      <label>Секунды<input id="duration" type="number" min=".5" max="12" value="${+(score.frames/60).toFixed(3)}" step="any"></label>
      <label>Циклы<input id="cycles" type="number" min="1" max="8" value="${score.cycles}"></label>
    </div>
    <div class="studio-flags"><label><input id="seam" type="checkbox" ${score.cyclic?'checked':''}>Замкнуть ключи</label>
    <button id="clearClip" class="reset">${icon('Plus')}С чистого листа</button></div>
  </section>
  <section class="track-editor">
    <h2>Дорожка <span id="keyStatus"></span></h2>
    <div class="track-tools">
    <select id="track" aria-label="Часть тела">${groups.map(([label,side])=>`<optgroup label="${label}">${Object.entries(tracks).filter(([id])=>id[0]===side).map(([id,[text]])=>option(id,text,selected)).join('')}</optgroup>`).join('')}</select>
    ${button('mirror','Отразить дорожку на другую сторону','FlipHorizontal2')}
    ${button('copyKey','Копировать значения','Copy')}${button('pasteKey','Вставить ключ','ClipboardPaste')}
    </div>
    <div class="mixer"><button id="muted" title="Отключить дорожку">Выкл.</button><button id="solo" title="Оставить только сольные дорожки">Соло</button><button id="locked" title="Защитить ключи от изменений">${icon('KeyRound')}Замок</button>
    <label>Вес <input id="weight" type="number" min="0" max="100" step="1"> %</label></div>
    <div class="sliders" id="axes">${fields()}</div>
    <div class="key-tools">${button('addKey','Добавить ключ','DiamondPlus','Ключ')}
    ${button('deleteKey','Удалить ключ','Trash2')}
    <select id="easing" aria-label="Переход к следующему ключу">${types.map((s,i)=>option(i,s)).join('')}</select></div>
    <div id="handles"></div>
    <p id="trackHint">Передвиньте курсор и измените ползунок. Ключ добавится автоматически. Ромбы можно перетаскивать.</p>
  </section>
  <section class="cue-editor"><h2>Метки <button id="newMarker" class="reset">${icon('Plus')}На текущем кадре</button></h2>
    <div id="cueList">${(score.markers||[]).map(m=>`<div><button data-cue="${m.f}">${m.f}</button><input maxlength="36" data-label="${m.f}" aria-label="Метка ${m.f}" value="${escapeText(m.label)}"><button data-drop="${m.f}" aria-label="Убрать метку">${icon('X')}</button></div>`).join('')}</div>
  </section>
  <section class="physics"><h2>Динамика<button class="reset" data-reset="hairMotion fabricMotion softMotion bustMotion damping">${icon('RotateCcw')}Сбросить</button></h2>
  ${controls('hairMotion fabricMotion softMotion bustMotion damping',state)}</section>`
}

export function syncStudio(view){
  const root=$('#timeline')
  if(!root||!view.state?.score||!['custom','montage'].includes(view.motion?.id))return
  const {progress,playing,speed,loop}=view
  const montage=view.motion.id==='montage'
  if(montage!==!!root.querySelector('.cut-track'))return
  const score=montage?view.motion:view.state.score
  const frame=frameAt(score,progress),f=current(score,progress)
  if(document.activeElement!==$('#frame'))$('#frame').value=frame
  root.style.setProperty('--time',progress*100+'%')
  $('#studioTime').textContent=fmt(frame/60)+' / '+fmt(score.frames/60)+' с'
  const play=$('#studioPlay')
  if(play.dataset.active!==String(playing)){
    play.dataset.active=playing
    play.innerHTML=icon(playing?'Pause':'Play')
    play.title=playing?'Пауза':'Воспроизвести'
    play.setAttribute('aria-label',play.title)
  }
  $('#studioLoop').setAttribute('aria-pressed',loop)
  $('#rate').value=speed
  if(montage){syncCut(score,progress);return}
  const key=atKey(score,f),settings=flags(score),lock=isLocked(score)
  for(const id of ['locked','muted','solo'])$('#'+id).setAttribute('aria-pressed',!!settings[id])
  if(document.activeElement!==$('#weight'))$('#weight').value=settings.weight??100
  $('#weight').disabled=!!lock
  $('#mark').setAttribute('aria-pressed',!!score.markers?.some(m=>m.f===frame))
  const handles=$('#handles')
  const curve=key?.e===6&&!lock?JSON.stringify(key.curve||defaultCurve):''
  if(handles.dataset.curve!==curve){
    handles.dataset.curve=curve
    handles.innerHTML=curve?curveEditor(key):''
  }
  $('#keyStatus').textContent='Кадр '+f+(key?'  ·  Ключ':'')
  $('#keyStatus').classList.toggle('keyed',!!key)
  const values=evaluate(score,selected,f)
  for(const el of $('#axes').querySelectorAll('input')){
    const value=Math.round(values[+el.dataset.axis])
    el.disabled=!!lock
    el.value=value
    el.previousElementSibling.textContent=value+el.dataset.unit
    el.style.setProperty('--pct',(value-el.min)*100/(el.max-el.min)+'%')
  }
  $('#easing').disabled=!!lock
  $('#deleteKey').disabled=!!lock||!key
  $('#addKey').disabled=!!lock||!!key
  $('#easing').value=key?.e??0
  $('#pasteKey').disabled=!!lock||!clipboard||clipboard.name.slice(2)!==selected.slice(2)
  $('#mirror').disabled=selected[0]==='C'||locked(score,(selected[0]==='L'?'R':'L')+selected.slice(1))||!lineOf(score).length
  for(const el of root.querySelectorAll('.here'))el.classList.remove('here')
  for(const el of root.querySelectorAll('[data-point="'+f+'"]'))el.classList.add('here')
  if(playing&&zoom>1){
    const scroller=$('.lanes'),strip=$('.ruler .strip').getBoundingClientRect()
    const offset=strip.left+strip.width*progress-scroller.getBoundingClientRect().left
    if(offset>scroller.clientWidth-8||offset<85)scroller.scrollLeft+=offset-scroller.clientWidth*.5
  }
}

export function connectStudio(view,get,commit,say,state,changeReel){
  const root=document.createElement('div')
  const montage=!!$('.cut-panel')
  const clock=()=>montage?layout(state):get()
  const tick=()=>frameAt(clock(),view.progress)
  const seek=f=>view.seek(clamp(f,0,clock().frames)/clock().frames)
  const frame=()=>current(get(),view.progress)
  root.id='timeline'
  root.innerHTML=timeline(clock(),montage?state:null)
  $('main').append(root)
  function setRange(side){
    const n=clock().frames
    let start=view.review?.start??0,end=view.review?.end??1
    if(side==='start')start=tick()/n
    if(side==='end')end=tick()/n
    if(!side){start=0;end=1}
    if(start>=end)return say('Начало должно быть раньше конца')
    view.review=start||end!==1?{start,end}:null
    root.style.setProperty('--in',start*100+'%')
    root.style.setProperty('--out',end*100+'%')
    $('#rangeStart').textContent=start?'I · '+Math.round(start*n):'I'
    $('#rangeEnd').textContent=end!==1?'O · '+Math.round(end*n):'O'
    $('#clearRange').disabled=!view.review
    root.classList.toggle('bounded',!!view.review)
  }
  $('#rangeStart').onclick=()=>setRange('start')
  $('#rangeEnd').onclick=()=>setRange('end')
  $('#clearRange').onclick=()=>setRange(null)
  const transportKey=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return false
    const id={KeyI:'rangeStart',KeyO:'rangeEnd',Home:'first',End:'endFrame'}[e.code]
    if(!id)return false
    e.preventDefault();$('#'+id).click();return true
  }
  root.handleKey=transportKey
  $('#first').onclick=()=>seek(0)
  $('#endFrame').onclick=()=>seek(clock().frames)
  $('#backFrame').onclick=()=>seek(tick()-1)
  $('#nextFrame').onclick=()=>seek(tick()+1)
  $('#studioPlay').onclick=()=>view.toggle()
  $('#studioLoop').onclick=()=>{view.loop=!view.loop;syncStudio(view)}
  $('#rate').onchange=e=>{view.speed=+e.target.value;syncStudio(view)}
  $('#frame').onchange=e=>{const f=+e.target.value;e.target.blur();seek(f)}
  if(montage){
    connectCut(view,state,changeReel,seek)
    syncStudio(view)
    return
  }
  $('#cutMode').onclick=()=>{
    const plan=layout({...state,score:get()})
    changeReel({},false,true,plan.shots[activeIndex(state)].start+tick())
  }
  const hint=$('#trackHint').textContent
  const advise=()=>{$('#trackHint').textContent=selected==='C_Support'?'Фиксация удерживает стопы в точках опоры базового движения. В полёте фиксация отключается.':selected==='C_Flow'?'Ползунки усиливают движение прядей, подола и свободных рукавов. Эффект зависит от причёски и комплекта.':selected==='C_Face'?'Ключи мимики заменяют автоматическое моргание. Улыбка и открытие рта прибавляются к настройкам лица.':selected==='C_Emotion'?'Смешивайте эмоции. При сумме выше 100 % их вклад нормируется. В бою сохраняется концентрация.':hint}
  let selection=new Set(),multi=false
  const points=()=>pointsOf(get(),selection)
  function showSelection(){
    const n=selection.size
    $('#batchCount').textContent=n?String(n):''
    $('#groupTime').hidden=n<2
    $('#copyMany').disabled=$('#dropMany').disabled=!n
    $('#pasteMany').disabled=!batch
    $('#multiMode').setAttribute('aria-pressed',multi)
    for(const el of root.querySelectorAll('[data-point]')){
      const id=keyId(el.closest('[data-line]').dataset.line,el.dataset.point)
      el.classList.toggle('picked',selection.has(id))
    }
  }
  function redraw(){
    const lanes=$('.lanes'),top=lanes.scrollTop
    $('#rows').innerHTML=rows(get())
    lanes.scrollTop=top
    showSelection()
    syncStudio(view)
  }
  function axes(){
    $('#axis').innerHTML=tracks[selected][1].map(([label],i)=>option(i,label,axis)).join('')
    $('#axis').hidden=!graph
    $('#graphMode').setAttribute('aria-pressed',graph)
    $('#graphMode').lastChild.textContent=graph?'Ключи':'Кривые'
    $('.ruler>span').textContent=graph?'Значение':'Дорожки'
    root.classList.toggle('graphing',graph)
  }
  function reveal(){
    const lanes=$('.lanes'),row=$('#rows [aria-current=true]')
    if(!row)return
    const box=row.getBoundingClientRect(),wrap=lanes.getBoundingClientRect()
    if(box.bottom>wrap.bottom)lanes.scrollTop+=box.bottom-wrap.bottom
    if(box.top<wrap.top+30)lanes.scrollTop+=box.top-wrap.top-30
  }
  function select(name){
    selected=name;axis=0
    advise()
    $('#track').value=name
    $('#axes').innerHTML=fields()
    axes();redraw();reveal()
  }
  function write(score,f=frame(),history=true){
    commit(score,f,history)
    redraw()
  }
  function replace(score,progress=view.progress){
    if(!score){say('Ключи или метки совпадут. Раздвиньте их.');score=get()}
    commit(score,Math.round(progress*score.frames),true,true)
  }
  $('#track').onchange=e=>select(e.target.value)
  $('#addKey').onclick=()=>write(setKey(get(),frame(),evaluate(get(),selected,frame())))
  $('#deleteKey').onclick=()=>{
    selection.delete(keyId(selected,frame()))
    write(withLine(get(),selected,lineOf(get()).filter(k=>k.f!==frame())))
  }
  $('#copyKey').onclick=()=>{
    seek(frame())
    const k=atKey(get(),frame())
    batch=null
    showSelection()
    clipboard={name:selected,v:evaluate(get(),selected,frame()),e:k?.e??0,curve:k?.curve}
    syncStudio(view);say('Значения скопированы')
  }
  $('#pasteKey').onclick=()=>write(setKey(get(),frame(),clipboard.v.slice(),clipboard.e,clipboard.curve))
  $('#mirror').onclick=()=>{
    const opposite=(selected[0]==='L'?'R':'L')+selected.slice(1)
    selection.clear()
    write(withLine(get(),opposite,lineOf(get()).map(k=>({...k,v:k.v.slice()}))))
    select(opposite)
  }
  $('#easing').onchange=e=>write(setKey(get(),frame(),evaluate(get(),selected,frame()),+e.target.value))
  $('#axes').onpointerdown=()=>seek(frame())
  $('#axes').oninput=e=>{
    if(isLocked(get()))return
    const f=frame(),v=evaluate(get(),selected,f)
    v[+e.target.dataset.axis]=+e.target.value
    write(setKey(get(),f,v),f,false)
  }
  $('#axes').onchange=()=>commit(null)
  $('#axes').ondblclick=e=>{
    const el=e.target.closest('label')?.querySelector('input')
    if(!el||isLocked(get()))return
    const v=evaluate(get(),selected,frame())
    v[+el.dataset.axis]=0
    write(setKey(get(),frame(),v))
  }
  function mixer(patch){
    const score=get()
    selection.clear()
    write({...score,settings:{...score.settings,[selected]:{...flags(score),...patch}}})
  }
  for(const field of ['muted','solo','locked'])$('#'+field).onclick=()=>mixer({[field]:!flags(get())[field]})
  $('#weight').onchange=e=>{
    const weight=clamp(Math.round(+e.target.value),0,100)
    e.target.value=weight
    mixer({weight})
  }
  $('#baseClip').onchange=e=>{
    const base=fencingClip(e.target.value)||motions.find(m=>m.id===e.target.value)
    const score=get(),frames=base?Math.round(base.duration*60):180
    replace({...retime(score,frames)||score,base:base?.id||'pose',cycles:1},0)
  }
  $('#duration').onchange=e=>replace(retime(get(),clamp(Math.round(+e.target.value*60),30,720)))
  $('#cycles').disabled=get().base==='pose'
  $('#cycles').onchange=e=>replace({...get(),cycles:clamp(Math.round(+e.target.value),1,8)})
  $('#seam').onchange=e=>replace(retime(get(),get().frames,e.target.checked))
  $('#clearClip').onclick=()=>{
    const {title,fade}=get()
    selected='C_Head';axis=0
    replace({...makeScore(),title,fade},0)
  }
  const cueList=()=>get().markers||[]
  function marker(f,remove){
    const rest=cueList().filter(m=>m.f!==f)
    if(!remove&&rest.length===cueList().length){
      if(rest.length>=64)return say('В клипе уже 64 метки')
      rest.push({f,label:'Метка '+f})
    }
    replace({...get(),markers:rest.sort((a,b)=>a.f-b.f)})
  }
  $('#mark').onclick=()=>marker(tick())
  $('#newMarker').onclick=()=>{
    const f=tick()
    if(!cueList().some(m=>m.f===f))marker(f)
    $('[data-label="'+f+'"]')?.select()
  }
  for(const el of document.querySelectorAll('[data-cue]'))el.onclick=()=>seek(+el.dataset.cue)
  for(const el of document.querySelectorAll('[data-drop]'))el.onclick=()=>marker(+el.dataset.drop,true)
  for(const el of document.querySelectorAll('[data-label]'))el.onchange=()=>{
    const markers=cueList().map(m=>m.f===+el.dataset.label?{...m,label:el.value.trim()||'Метка '+m.f}:m)
    write({...get(),markers},tick())
    el.value=markers.find(m=>m.f===+el.dataset.label).label
    root.querySelector('[data-marker="'+el.dataset.label+'"]').title=el.value
  }
  $('#multiMode').onclick=()=>{multi=!multi;if(!multi)selection.clear();showSelection()}
  $('#graphMode').onclick=()=>{graph=!graph;axes();redraw();reveal()}
  $('#axis').onchange=e=>{axis=+e.target.value;redraw()}
  $('#snap').onchange=e=>{snap=+e.target.value}
  $('#zoomTime').onchange=e=>{
    zoom=+e.target.value
    $('.zoom-lanes').style.width=zoom*100+'%'
    const scroller=$('.lanes')
    $('.ruler').innerHTML=ruler(get())
    scroller.scrollLeft=view.progress*scroller.scrollWidth-scroller.clientWidth/2
  }
  function apply(result,f=frame()){
    if(!result){say('Проверьте замки, границы клипа и занятые кадры');redraw();return}
    selection=result.selection
    write(result.score,f)
  }
  $('#groupTime').onchange=e=>{
    const value=e.target.value,group=points(),times=group.map(p=>p.key.f)
    e.target.value=''
    if(!value||!group.length)return
    const a=Math.min(...times),b=Math.max(...times)
    const project=f=>value==='reverse'?a+b-f:Math.abs(+value)===1?f+Number(value):a+Math.round((f-a)*Number(value))
    apply(transformKeys(get(),group,project),clamp(project(frame()),0,get().frames))
  }
  $('#copyMany').onclick=()=>{
    batch=points()
    say('Скопировано ключей · '+batch.length)
    showSelection()
  }
  $('#pasteMany').onclick=()=>{
    const offset=frame()-Math.min(...batch.map(p=>p.key.f))
    apply(transformKeys(get(),batch,f=>f+offset,true))
  }
  $('#dropMany').onclick=()=>apply(transformKeys(get(),points()))
  root.handleKey=e=>{
    if(transportKey(e))return true
    if(e.code==='BracketLeft'||e.code==='BracketRight'){
      e.preventDefault()
      const keys=lineOf(get())
      const next=e.code==='BracketRight'?keys.find(k=>k.f>tick())||keys[0]:keys.findLast(k=>k.f<tick())||keys.at(-1)
      if(next)seek(next.f)
      return true
    }
    const modifier=e.metaKey||e.ctrlKey
    if(e.target.closest('[data-handle]'))return false
    const command=modifier?{KeyC:selection.size?'copyMany':'copyKey',KeyV:batch?'pasteMany':'pasteKey'}[e.code]:
      {Delete:selection.size?'dropMany':'deleteKey',KeyM:'mark',KeyK:'addKey'}[e.code]
    if(command){e.preventDefault();$('#'+command).click();return true}
    if(e.key==='Escape'){selection.clear();multi=false;showSelection();return true}
    if(modifier&&e.code==='KeyA'){
      e.preventDefault()
      for(const [name,line] of Object.entries(get().lines))if(!locked(get(),name)&&(!graph||name===selected))
        for(const k of line)selection.add(keyId(name,k.f))
      showSelection();return true
    }
    if(['ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault()
      const d=(e.code==='ArrowLeft'?-1:1)*(e.shiftKey?10:1)
      if(e.altKey&&selection.size)apply(transformKeys(get(),points(),f=>f+d),clamp(frame()+d,0,get().frames))
      else seek(tick()+d)
      return true
    }
  }
  // Pointer capture belongs to the persistent host, not the redrawn SVG.
  const handles=$('#handles')
  handles.onpointerdown=e=>{
    const handle=e.target.closest('[data-handle]')
    if(!handle)return
    seek(frame())
    const f=frame(),key=atKey(get(),f),i=+handle.dataset.handle,box=$('#bezier').getBoundingClientRect()
    const curve=[...(key.curve||defaultCurve)]
    handles.setPointerCapture(e.pointerId)
    handles.onpointermove=ev=>{
      curve[i]=clamp((ev.clientX-box.left)/box.width,0,1)
      curve[i+1]=clamp((box.bottom-ev.clientY)/box.height,0,1)
      write(setKey(get(),f,key.v,6,curve.slice()),f,false)
    }
    handles.onpointerup=handles.onpointercancel=()=>{
      handles.onpointermove=handles.onpointerup=handles.onpointercancel=null;commit(null)
    }
  }
  handles.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault();e.stopPropagation()
    seek(frame())
    const f=frame(),k=atKey(get(),f),curve=[...(k.curve||defaultCurve)]
    const n=+e.target.dataset.handle,i=n+Number(/Up|Down/.test(e.key))
    curve[i]=clamp(curve[i]+(/Up|Right/.test(e.key)?.02:-.02),0,1)
    write(setKey(get(),f,k.v,6,curve))
    $('[data-handle="'+n+'"]').focus()
  }
  root.onpointerdown=e=>{
    const lane=e.target.closest('[data-line]'),strip=e.target.closest('.strip')
    if(!strip||e.button!==0)return
    if(e.target.dataset.marker!==undefined){seek(+e.target.dataset.marker);return}
    const rect=strip.getBoundingClientRect()
    const toFrame=x=>clamp(snap*Math.round((x-rect.left)*get().frames/(rect.width*snap)),0,get().frames)
    const point=e.target.closest('[data-point]')
    const start=point?+point.dataset.point:toFrame(e.clientX)
    if(lane&&lane.dataset.line!==selected)select(lane.dataset.line)
    seek(start)
    const id=keyId(selected,start),toggle=multi||e.shiftKey||e.ctrlKey||e.metaKey
    if(point&&isLocked(get()))return
    const remove=point&&toggle&&selection.has(id)
    if(!toggle&&(!point||!selection.has(id)))selection.clear()
    if(point)selection.add(id)
    showSelection()
    const items=point?points():[]
    const handles=[...root.querySelectorAll('.picked')],vertical=graph&&point&&items.length===1
    const [,low,high]=tracks[selected][1][axis]
    const initial=vertical?items[0].key.v[axis]:0
    let target=start,value=initial,result,moved=false
    root.setPointerCapture(e.pointerId)
    root.onpointermove=ev=>{
      if(!moved&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return
      moved=true
      target=toFrame(ev.clientX)
      if(!point){seek(target);return}
      if(get().cyclic)target=Math.min(target,get().frames-1)
      if(vertical){
        value=Math.round(clamp(initial+(e.clientY-ev.clientY)*(high-low)/rect.height,low,high))
        handles[0].style.top=100*(high-value)/(high-low)+'%'
      }
      result=transformKeys(get(),items,f=>f+target-start)
      for(const el of handles){
        el.style.left=(+el.dataset.point+target-start)*100/get().frames+'%'
        el.classList.toggle('blocked',!result)
      }
      seek(target)
    }
    function done(){root.onpointermove=root.onpointerup=root.onpointercancel=null}
    root.onpointerup=()=>{
      done()
      if(!point)return
      if(!moved){
        if(remove)selection.delete(id)
        else if(!toggle)selection=new Set([id])
        showSelection()
        return
      }
      if(!result)seek(start)
      else if(vertical){
        const v=items[0].key.v.slice()
        v[axis]=value
        result.score=setKey(result.score,target,v)
      }
      apply(result,target)
    }
    root.onpointercancel=()=>{done();redraw();seek(start)}
  }
  root.onclick=e=>{
    if(e.target.closest('.lane-name'))select(e.target.closest('[data-line]').dataset.line)
    if(e.detail===0&&e.target.matches('[data-point]')){
      select(e.target.closest('[data-line]').dataset.line)
      seek(+e.target.dataset.point)
    }
    if(e.detail===0&&e.target.matches('[data-marker]'))seek(+e.target.dataset.marker)
  }
  advise();axes();redraw();reveal()
}
