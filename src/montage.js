import {button,icon} from './panel'
import {asset} from './assets'
import {fencingClip} from './fencing'
import {makeScore} from './keyframes'
import {layout,activeIndex,selectClip,maxClips,maxMix,shotAt} from './reel'
import {library} from './motion'

const $=q=>document.querySelector(q)
export const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const seconds=f=>+(f/60).toFixed(2)+' с'
const baseOf=id=>library.find(m=>m.id===id)||fencingClip(id)
const label=s=>escapeText(s.title||baseOf(s.base)?.label||'Поза')
const image=(s,state)=>{
  const move=baseOf(s.base)
  const id=move?.parts?.[0].id||move?.id
  const armed=state.weapon&&['run','walk','dance','wave'].includes(id)
  return asset('thumbs/'+(id?armed?id+'-'+state.weapon:id:'pose'+state.pose)+'.webp')
}
export function cutPanel(state,choices){
  const plan=layout(state),i=activeIndex(state),{shots}=plan
  const {score,fade}=shots[i],limit=maxMix(score,shots[i+1]?.score)
  return `<section class="cut-panel">
    <h2>Клипы <small>${shots.length} / ${maxClips} · ${seconds(plan.frames)}</small></h2>
    <div class="cut-add"><select id="newSource" aria-label="Основа нового клипа">${choices.map(m=>`<option value="${m.id}">${m.label}</option>`).join('')}</select>
      ${button('insertShot','Добавить после выбранного клипа','Plus','Добавить')}</div>
    <div class="shot-list">${shots.map(({i:j,score:s,start},idx)=>
      `<button data-shot="${j}" aria-pressed="${i===j}"><img alt="" src="${image(s,state)}"><span>${idx+1}. ${label(s)}<small>Кадр ${start} · ${seconds(s.frames)}</small></span>${icon('ChevronRight')}</button>`).join('')}</div>
    <div class="cut-tools">
      ${button('earlier','Переместить выше','ArrowLeft')}${button('later','Переместить ниже','ChevronRight')}
      ${button('cloneShot','Сделать копию','Copy')}${button('removeShot','Удалить клип','Trash2')}
      ${button('editShot','Открыть ключи выбранного клипа','Diamond','Править ключи')}
    </div>
    <label class="shot-name">Название клипа<input id="shotName" maxlength="36" placeholder="${label({...score,title:''})}" value="${escapeText(score.title||'')}"></label>
    ${shots[i+1]?`<label class="row"><span>Переход к следующему</span><output id="fadeLabel">${fade} кадр.</output>
      <input id="fade" type="range" min="0" max="${limit}" value="${fade}" style="--pct:${100*fade/(limit||1)}%" ${limit?'':'disabled'}></label>`:''}
    <p>Выберите клип и откройте его ключи, чтобы изменить движение и длительность. На шкале цветом отмечено перекрытие. Ноль кадров даёт прямую склейку.</p>
    <p>Кнопка «Экспорт» сохраняет весь монтаж в GLB. В режиме «Ключи» экспортируется только открытый клип. JSON хранит весь проект.</p>
  </section>`
}
export function cutTimeline(state){
  const {shots,frames}=layout(state)
  return `<div class="cut-scroll"><div class="cut-track" style="min-width:${Math.max(300,shots.length*128)}px">
    <div class="cut-ruler">${Array.from({length:7},(_,i)=>`<span>${Math.round(frames*i/6)}</span>`).join('')}</div>
    <div class="cut-strip">${shots.map(({score,start,fade,i})=>`<div data-segment="${i}" style="left:${100*start/frames}%;width:${100*score.frames/frames}%;--overlap:${100*fade/score.frames}%">
      <strong>${i+1} · ${label(score)}</strong><small>${seconds(score.frames)}</small></div>`).join('')}</div>
    <i class="cut-head"></i></div></div>`
}
export function syncCut(plan,progress){
  const {first,second,mix}=shotAt(plan,progress*plan.frames)
  const root=$('#timeline')
  const id=mix>=.5?second.i:first.i
  if(root.dataset.current!==String(id)){
    root.dataset.current=id
    for(const el of document.querySelectorAll('[data-segment],[data-shot]'))
      el.classList.toggle('running',+(el.dataset.segment??el.dataset.shot)===id)
  }
  const scroller=$('.cut-scroll'),x=$('.cut-head').getBoundingClientRect().left-scroller.getBoundingClientRect().left
  if(x<0||x>scroller.clientWidth)scroller.scrollLeft+=x-scroller.clientWidth*.3
}
export function connectCut(view,state,change,seek){
  const {shots,frames}=layout(state),clips=shots.map(s=>s.score)
  const i=activeIndex(state),score=clips[i]
  function update(index,record=true,edit=false,at){
    const patch=selectClip(clips,index)
    change(patch,record,!edit,at??(edit?0:layout(patch).shots[index].start))
  }
  function insert(clip){
    clips.splice(i+1,0,clip)
    update(i+1)
  }
  const full=shots.length===maxClips
  $('#insertShot').disabled=$('#cloneShot').disabled=full
  $('#removeShot').disabled=clips.length===1
  $('#earlier').disabled=!i
  $('#later').disabled=i===clips.length-1
  $('#newSource').value=score.base==='wave'?'walk':'wave'
  $('#insertShot').onclick=()=>insert(makeScore(baseOf($('#newSource').value)))
  $('#cloneShot').onclick=()=>insert({...score,title:((score.title||baseOf(score.base)?.label||'Поза')+' · копия').slice(0,36)})
  $('#removeShot').onclick=()=>{clips.splice(i,1);update(Math.min(i,clips.length-1))}
  function move(j){
    clips.splice(j,0,...clips.splice(i,1))
    update(j)
  }
  $('#earlier').onclick=()=>move(i-1)
  $('#later').onclick=()=>move(i+1)
  $('#shotName').onchange=e=>{
    clips[i]={...score,title:e.target.value.trim()}
    update(i,true,false,Math.round(view.progress*frames))
  }
  if($('#fade')){
    $('#fade').oninput=e=>{
      $('#fadeLabel').textContent=e.target.value+' кадр.'
      e.target.style.setProperty('--pct',100*e.target.value/e.target.max+'%')
    }
    $('#fade').onchange=e=>{
      clips[i]={...score,fade:+e.target.value}
      update(i,true,false,shots[i].end-Math.round(+e.target.value/2))
    }
  }
  const edit=()=>update(i,false,true,Math.max(0,Math.min(score.frames,Math.round(view.progress*frames)-shots[i].start)))
  $('#editShot').onclick=edit
  $('#keysMode').onclick=()=>{
    const f=Math.round(view.progress*frames),{first,second,mix}=shotAt(layout(state),f)
    const shot=mix>=.5?second:first
    update(shot.i,false,true,f-shot.start)
  }
  for(const el of document.querySelectorAll('[data-shot]'))el.onclick=()=>update(+el.dataset.shot,false)
  const list=$('.shot-list'),active=list.querySelector('[aria-pressed=true]')
  list.scrollTop=active.offsetTop-list.clientHeight+active.offsetHeight
  const track=$('.cut-track')
  track.onpointerdown=e=>{
    const f=x=>Math.round((x-track.getBoundingClientRect().left)*frames/track.clientWidth)
    const segment=e.target.closest('[data-segment]')
    track.setPointerCapture(e.pointerId)
    seek(f(e.clientX))
    track.onpointermove=ev=>seek(f(ev.clientX))
    track.onpointercancel=()=>{track.onpointermove=null}
    track.onpointerup=ev=>{
      track.onpointermove=null
      if(segment&&Math.abs(ev.clientX-e.clientX)<4&&+segment.dataset.segment!==i)
        update(+segment.dataset.segment,false,false,Math.max(0,Math.min(frames,f(ev.clientX))))
    }
  }
}
