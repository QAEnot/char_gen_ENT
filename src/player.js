import {fencingMoves,seriesKey,action,seriesClip,maxSeries,fencingClip} from './fencing'
import {asset} from './assets'
import {icon,button,controls} from './panel'
import {library,motions} from './motion'
import {arsenal} from './weapons'

const $=q=>document.querySelector(q)

const categories=[
  ['basic','PersonStanding','Базовые'],
  ['armed','Swords','Оружейные'],
  ['states','HeartPulse','Состояния персонажа'],
  ['magic','Sparkles','Магия']
]
export const motionTabs=categories.map(([group,symbol,name])=>
  `<button data-group="${group}" aria-controls="panel">${icon(symbol)}<span>${name}</span></button>`).join('')

const families=[['attack','Атаки'],['guard','Защита'],['parry','Парирование']]
let family='attack'
export function restoreFamily(move){
  family=move?.family||move?.parts?.[0].family||'attack'
}

export function motionPanel(state,group){
  const armed=group==='armed'
  const clips=armed||group==='basic'?motions:library.filter(m=>m.group===group)
  const picker=armed?`<label class="motion-weapon">
    <img alt="" src="${asset('thumbs/weapon'+state.weapon+'.webp')}">
    <select id="motionWeapon" aria-label="Оружие для анимации">${arsenal.slice(1).map(([name],i)=>
      `<option value="${i+1}" ${i+1===state.weapon?'selected':''}>${name}</option>`).join('')}</select>
    ${icon('ChevronDown')}</label>`:''
  const card=({id,label,duration})=>
    `<button data-clip="${id}" aria-label="${label}"><img alt="" src="${asset('thumbs/'+id+(armed?'-'+state.weapon:'')+'.webp')}">
    <i>${icon('Check')}</i><span>${label}<small>${seconds(duration)} с</small></span></button>`
  const moves=`<div class="tiles clips">${clips.map(card).join('')}</div>`
  const moveset=armed?fencingMoves.filter(m=>m.weapon===state.weapon):[]
  const available=families.filter(([key])=>moveset.some(m=>m.family===key))
  const queue=state[seriesKey(state.weapon)]||[],combo=seriesClip(queue)
  const editor=moveset.length?`<div class="fencing-tabs" role="group" aria-label="Боевые приёмы">
    ${available.map(([key,label])=>`<button data-family="${key}">${label}</button>`).join('')}
    </div>
    ${available.map(([key])=>`<div data-moves="${key}" class="tiles clips attacks">${moveset.filter(a=>a.family===key).map(a=>
      `<div>${card(a)}<button data-append="${a.id}" title="Добавить в связку · ${a.label}" aria-label="Добавить в связку · ${a.label}" ${queue.length>=maxSeries?'disabled':''}>${icon('Plus')}</button></div>`).join('')}</div>`).join('')}
    <div class="series">
      <h2>Связка <small>${queue.length} / ${maxSeries}</small>
      <button id="sequence" ${combo?'':'disabled'}>${icon('Play')}Проиграть${combo?' · '+seconds(combo.duration)+' с':''}</button></h2>
      <div class="queue">${queue.map((id,i)=>`<button data-remove="${i}" title="Убрать из связки" aria-label="Убрать ${i+1} · ${fencingClip(id).label}">${i+1}. ${fencingClip(id).label}${icon('X')}</button>`).join('')||'Нажимайте «+» на карточках, чтобы собрать связку.'}</div>
    </div>`:''
  return `<section class="motion-section">${picker}${moveset.length?editor:moves}</section>
    <section class="player">
      <div class="transport">
        ${button('play','Воспроизвести','Play')}
        ${button('stop','Остановить и вернуть позу','Square')}
        <strong id="clipName"></strong>
        <span id="clock"></span>
        ${button('repeat','Повторять','Repeat')}
      </div>
      <input id="seek" aria-label="Позиция в анимации" type="range" min="0" max="1000" value="0">
      <div class="speed"><span>Скорость</span>${[.5,.75,1,1.5,2].map(n=>`<button data-rate="${n}">${String(n).replace('.',',')}×</button>`).join('')}</div>
    </section>${moveset.length?`<section class="motion-section"><h2>Движения</h2>${moves}</section>`:''}<section><h2>Динамика</h2>${controls('hairMotion fabricMotion softMotion bustMotion damping',state)}</section>`
}

const seconds=value=>value.toFixed(1).replace('.',',')
function playIcon(el,playing){
  const title=playing?'Пауза':'Воспроизвести'
  if(el.dataset.playing===String(playing))return
  el.dataset.playing=playing
  el.innerHTML=icon(playing?'Pause':'Play')
  el.title=title
  el.setAttribute('aria-label',title)
}

export function syncPlayer(view){
  const {motion,progress,playing,loop,speed}=view
  const quick=$('#quickPlay')
  if(quick.hidden===Boolean(motion))quick.hidden=!motion
  if(motion)playIcon(quick,playing)
  const seek=$('#seek')
  if(!seek)return
  const duration=(motion?.duration||0)/speed
  const time=motion?seconds(duration*progress)+' / '+seconds(duration)+' с':''
  if($('#clock').textContent!==time)$('#clock').textContent=time
  seek.value=Math.round(progress*1000)
  seek.style.setProperty('--pct',progress*100+'%')
  const current=motion?.parts?action(motion,progress).index:-1
  const key=[motion?.id,playing,loop,speed,current].join('/')
  if(seek.dataset.status===key)return
  seek.dataset.status=key
  playIcon($('#play'),playing)
  for(const el of document.querySelectorAll('[data-remove]'))el.setAttribute('aria-current',+el.dataset.remove===current)
  $('#clipName').textContent=motion?.label||'Выберите движение'
  $('#repeat').setAttribute('aria-pressed',loop)
  $('#stop').disabled=seek.disabled=!motion
  for(const el of document.querySelectorAll('[data-clip]'))el.setAttribute('aria-pressed',el.dataset.clip===motion?.id)
  for(const el of document.querySelectorAll('[data-rate]'))el.setAttribute('aria-pressed',+el.dataset.rate===speed)
}

export function connectPlayer(view,chooseWeapon,queue=[],setQueue){
  if($('#sequence')){
    const tabs=document.querySelectorAll('[data-family]')
    const select=key=>{
      family=key
      for(const tab of tabs)tab.setAttribute('aria-pressed',tab.dataset.family===key)
      for(const grid of document.querySelectorAll('[data-moves]'))grid.hidden=grid.dataset.moves!==key
    }
    for(const tab of tabs)tab.onclick=()=>select(tab.dataset.family)
    select([...tabs].some(tab=>tab.dataset.family===family)?family:tabs[0].dataset.family)
    $('#sequence').onclick=()=>view.play(seriesClip(queue).id)
    const update=ids=>{
      if(view.motion?.parts)view.stop()
      setQueue(ids)
    }
    for(const el of document.querySelectorAll('[data-append]'))el.onclick=()=>update([...queue,el.dataset.append])
    for(const el of document.querySelectorAll('[data-remove]'))el.onclick=()=>update(queue.filter((_,i)=>i!==+el.dataset.remove))
  }
  const weapon=$('#motionWeapon')
  if(weapon)weapon.onchange=()=>chooseWeapon(+weapon.value)
  $('#play').onclick=()=>{
    if(view.motion)return view.toggle()
    const first=$('[data-moves]:not([hidden]) [data-clip]')||$('[data-clip]')
    view.play(first.dataset.clip)
  }
  $('#stop').onclick=()=>view.stop()
  $('#seek').oninput=e=>view.seek(+e.target.value/1000)
  $('#repeat').onclick=()=>{view.loop=!view.loop;syncPlayer(view)}
  for(const el of document.querySelectorAll('[data-clip]'))el.onclick=()=>{
    if(view.motion?.id===el.dataset.clip)view.toggle()
    else view.play(el.dataset.clip)
  }
  for(const el of document.querySelectorAll('[data-rate]'))el.onclick=()=>{view.speed=+el.dataset.rate;syncPlayer(view)}
}
