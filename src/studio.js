import {combatWeapons,fencingClip,seriesClip,seriesKey} from './fencing'
import {icon,button,controls} from './panel'
import {library as motions} from './motion'
import {tracks,types,evaluate,frameAt,emptyValues,makeScore} from './keyframes'
import './studio.css'

const $=q=>document.querySelector(q)
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const fmt=n=>Number(n.toFixed(2)).toString().replace('.',',')
const option=(id,label,selected)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+label+'</option>'
const groups=[['Корпус','C'],['Слева','L'],['Справа','R']]
let selected='C_Head',clipboard=null
const lineOf=score=>score.lines[selected]||[]
const current=(score,t)=>score.cyclic&&frameAt(score,t)===score.frames?0:frameAt(score,t)
const atKey=(score,f)=>lineOf(score).find(p=>p.f===f)
const withLine=(score,name,line)=>{
  const lines={...score.lines}
  if(line.length)lines[name]=line.slice().sort((a,b)=>a.f-b.f)
  else delete lines[name]
  return {...score,lines}
}
function setKey(score,f,v,e=atKey(score,f)?.e??0){
  const line=lineOf(score).filter(p=>p.f!==f)
  if(!line.length&&f>0)line.push({f:0,v:emptyValues(selected),e:0})
  line.push({f,v,e})
  return withLine(score,selected,line)
}
function retime(score,frames,cyclic=score.cyclic){
  const lines={}
  for(const [name,line] of Object.entries(score.lines)){
    const keys=new Map()
    for(const key of line){
      const f=Math.min(frames-Number(cyclic),Math.round(key.f*frames/score.frames))
      if(keys.has(f))return null
      keys.set(f,{...key,f})
    }
    lines[name]=[...keys.values()]
  }
  return {...score,frames,lines,cyclic}
}
function fields(){
  return tracks[selected][1].map(([label,min,max,unit='°'],i)=>
    `<label class="row"><span>${label}</span><output></output><input type="range" min="${min}" max="${max}" aria-label="${label}" data-axis="${i}" data-unit="${unit}" style="--default:${-min*100/(max-min)}%"></label>`).join('')
}
function rows(score){
  const names=[...new Set([...Object.keys(score.lines),selected])]
  return names.map(name=>{
    const diamonds=(score.lines[name]||[]).map(p=>`<button data-point="${p.f}" title="Кадр ${p.f} · ${types[p.e]}" aria-label="${tracks[name][0]}, кадр ${p.f}" style="left:${p.f*100/score.frames}%"></button>`).join('')
    return `<div class="lane" data-line="${name}" aria-current="${name===selected}"><button class="lane-name">${tracks[name][0]}</button><div class="strip">${diamonds}</div></div>`
  }).join('')
}
function timeline(score){
  return `<div class="studio-transport">
    ${button('first','В начало','ChevronsLeft')}${button('backFrame','Назад на кадр','StepBack')}
    ${button('studioPlay','Воспроизвести','Play')}${button('nextFrame','Вперёд на кадр','StepForward')}
    ${button('endFrame','В конец','ChevronsRight')}${button('studioLoop','Повтор воспроизведения','Repeat')}
    <label class="frame-number"><input type="number" id="frame" aria-label="Текущий кадр" min="0" max="${score.frames}"> / ${score.frames}</label>
    <span id="studioTime"></span>
    <select id="rate" aria-label="Скорость просмотра">${[.5,.75,1,1.5,2].map(n=>option(n,fmt(n)+'×')).join('')}</select>
    <small>60 FPS</small>
  </div>
  <div class="lanes">
    <div class="lane ruler"><span>Дорожки</span><div class="strip">${Array.from({length:7},(_,i)=>`<small style="left:${i*100/6}%">${Math.round(score.frames*i/6)}</small>`).join('')}</div></div>
    <div id="rows">${rows(score)}</div>
  </div>`
}
export function studioPanel(state){
  const {score}=state
  const choices=motions.filter(m=>!m.weapon||m.weapon===state.weapon)
  if(combatWeapons.includes(state.weapon)){
    const active=fencingClip(score.base),draft=seriesClip(state[seriesKey(state.weapon)])
    if(active?.parts)choices.push(active)
    if(draft&&draft.id!==active?.id)choices.push({...draft,label:'Текущая связка'})
  }
  return `<section class="builder">
    <h2>Конструктор <button id="library" class="reset">${icon('ArrowLeft')}К анимациям</button></h2>
    <div class="score-options">
      <label>Основа<select id="baseClip">${[{id:'pose',label:'Текущая поза'},...choices].map(m=>option(m.id,m.label,score.base)).join('')}</select></label>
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
    <div class="sliders" id="axes">${fields()}</div>
    <div class="key-tools">${button('addKey','Добавить ключ','DiamondPlus','Ключ')}
    ${button('deleteKey','Удалить ключ','Trash2')}
    <select id="easing" aria-label="Переход к следующему ключу">${types.map((s,i)=>option(i,s)).join('')}</select></div>
    <p id="trackHint">Передвиньте курсор и измените ползунок. Ключ добавится автоматически. Ромбы можно перетаскивать.</p>
  </section>
  <section class="physics"><h2>Динамика<button class="reset" data-reset="hairMotion fabricMotion softMotion bustMotion damping">${icon('RotateCcw')}Сбросить</button></h2>
  ${controls('hairMotion fabricMotion softMotion bustMotion damping',state)}</section>`
}

export function syncStudio(view){
  const root=$('#timeline')
  if(!root||!view.state?.score||view.motion?.id!=='custom')return
  const {progress,playing,speed,loop}=view,score=view.state.score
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
  const key=atKey(score,f)
  $('#keyStatus').textContent='Кадр '+f+(key?'  ·  Ключ':'')
  $('#keyStatus').classList.toggle('keyed',!!key)
  const values=evaluate(score,selected,f)
  for(const el of $('#axes').querySelectorAll('input')){
    const value=Math.round(values[+el.dataset.axis])
    el.value=value
    el.previousElementSibling.textContent=value+el.dataset.unit
    el.style.setProperty('--pct',(value-el.min)*100/(el.max-el.min)+'%')
  }
  $('#deleteKey').disabled=!key
  $('#addKey').disabled=!!key
  $('#easing').value=key?.e??0
  $('#pasteKey').disabled=!clipboard||clipboard.name.slice(2)!==selected.slice(2)
  $('#mirror').disabled=selected[0]==='C'||!lineOf(score).length
  for(const el of root.querySelectorAll('[data-point]'))el.classList.toggle('here',+el.dataset.point===f)
}

export function connectStudio(view,get,commit,say){
  const root=document.createElement('div')
  root.id='timeline'
  root.innerHTML=timeline(get())
  $('main').append(root)
  const hint=$('#trackHint').textContent
  const advise=()=>{$('#trackHint').textContent=selected==='C_Flow'?'Ползунки усиливают движение прядей, подола и свободных рукавов. Эффект зависит от причёски и комплекта.':selected==='C_Face'?'Ключи мимики заменяют автоматическое моргание. Улыбка и открытие рта прибавляются к настройкам лица.':hint}
  advise()
  const frame=()=>current(get(),view.progress)
  const seek=f=>view.seek(clamp(f,0,get().frames)/get().frames)
  const redraw=()=>{
    $('#rows').innerHTML=rows(get())
    syncStudio(view)
  }
  function select(name){
    selected=name
    advise()
    $('#track').value=name
    $('#axes').innerHTML=fields()
    redraw()
    $('#rows [aria-current=true]').scrollIntoView({block:'nearest'})
  }
  function write(score,f=frame(),history=true){
    commit(score,f,history)
    redraw()
  }
  const pause=()=>seek(frame())
  $('#track').onchange=e=>select(e.target.value)
  $('#first').onclick=()=>seek(0)
  $('#endFrame').onclick=()=>seek(get().frames)
  $('#backFrame').onclick=()=>seek(frameAt(get(),view.progress)-1)
  $('#nextFrame').onclick=()=>seek(frameAt(get(),view.progress)+1)
  $('#studioPlay').onclick=()=>view.toggle()
  $('#studioLoop').onclick=()=>{view.loop=!view.loop;syncStudio(view)}
  $('#rate').onchange=e=>{view.speed=+e.target.value;syncStudio(view)}
  $('#frame').onchange=e=>{const f=+e.target.value;e.target.blur();seek(f)}
  $('#addKey').onclick=()=>write(setKey(get(),frame(),evaluate(get(),selected,frame())))
  $('#deleteKey').onclick=()=>write(withLine(get(),selected,lineOf(get()).filter(k=>k.f!==frame())))
  $('#copyKey').onclick=()=>{
    pause()
    clipboard={name:selected,v:evaluate(get(),selected,frame()),e:atKey(get(),frame())?.e??0}
    syncStudio(view);say('Значения скопированы')
  }
  $('#pasteKey').onclick=()=>write(setKey(get(),frame(),clipboard.v.slice(),clipboard.e))
  $('#mirror').onclick=()=>{
    const opposite=(selected[0]==='L'?'R':'L')+selected.slice(1)
    write(withLine(get(),opposite,lineOf(get()).map(k=>({...k,v:k.v.slice()}))))
    select(opposite)
  }
  $('#easing').onchange=e=>write(setKey(get(),frame(),evaluate(get(),selected,frame()),+e.target.value))
  $('#axes').onpointerdown=pause
  $('#axes').oninput=e=>{
    const f=frame(),v=evaluate(get(),selected,f)
    v[+e.target.dataset.axis]=+e.target.value
    write(setKey(get(),f,v),f,false)
  }
  $('#axes').onchange=()=>commit(null)
  $('#axes').ondblclick=e=>{
    const el=e.target.closest('label')?.querySelector('input')
    if(!el)return
    const v=evaluate(get(),selected,frame())
    v[+el.dataset.axis]=0
    write(setKey(get(),frame(),v))
  }
  const replace=(score,progress=view.progress)=>{
    if(!score){say('Ключи совпадут. Сначала раздвиньте их.');score=get()}
    commit(score,Math.round(progress*score.frames),true,true)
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
  $('#clearClip').onclick=()=>{selected='C_Head';replace(makeScore(),0)}
  // Keep the captured pointer on the persistent timeline, even after a lane redraw.
  root.onpointerdown=e=>{
    const lane=e.target.closest('[data-line]'),strip=e.target.closest('.strip')
    if(!strip)return
    const rect=strip.getBoundingClientRect()
    const toFrame=x=>clamp(Math.round((x-rect.left)*get().frames/rect.width),0,get().frames)
    const point=e.target.closest('[data-point]')
    if(lane&&lane.dataset.line!==selected)select(lane.dataset.line)
    const start=point?+point.dataset.point:toFrame(e.clientX)
    seek(start)
    root.setPointerCapture(e.pointerId)
    let target=start
    const handle=point&&root.querySelector('[aria-current=true] [data-point="'+start+'"]')
    root.onpointermove=event=>{
      target=Math.min(get().frames-Number(point&&get().cyclic||false),toFrame(event.clientX))
      if(handle){
        handle.style.left=target*100/get().frames+'%'
        handle.classList.toggle('blocked',target!==start&&!!atKey(get(),target))
      }
      seek(target)
    }
    root.onpointerup=()=>{
      root.onpointermove=root.onpointerup=root.onpointercancel=null
      if(!point||target===start)return
      if(atKey(get(),target)){say('Этот кадр уже занят');seek(start);redraw();return}
      write(withLine(get(),selected,lineOf(get()).map(key=>key.f===start?{...key,f:target}:key)),target)
    }
    root.onpointercancel=()=>{root.onpointermove=root.onpointerup=root.onpointercancel=null;redraw()}
  }
  root.onclick=e=>{
    if(e.target.closest('.lane-name'))select(e.target.closest('[data-line]').dataset.line)
    if(e.detail===0&&e.target.matches('[data-point]')){
      select(e.target.closest('[data-line]').dataset.line)
      seek(+e.target.dataset.point)
    }
  }
  syncStudio(view)
}
