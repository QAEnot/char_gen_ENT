import {combatWeapons,fencingClip,seriesClip,seriesKey} from './fencing'
import {studioPanel,connectStudio,syncStudio} from './studio'
import {makeScore,readScore,customClip} from './keyframes'
import {asset} from './assets'
import '@fontsource-variable/manrope'
import '@fontsource-variable/space-grotesk'
import './style.css'
import { Viewer } from './view'
import { setupSky } from './sky'
import {motionTabs,motionPanel,connectPlayer,syncPlayer,restoreFamily} from './player'
import {library as motions} from './motion'
import {exportMotion} from './export-motion'
import { panel,tabs,button,icon,sets,sliders } from './panel'
import {modular,separate,modularStart} from './wardrobe'
import {firstLayer,isLayer,layerDefaults} from './underwear'
import { initial,names,jointDefaults,physiqueDefaults } from './data'
const $=q=>document.querySelector(q)
const stage=$('#stage'),modal=$('dialog')
const prev=[],next=[]
let tab=0,rack=0,state={...initial},timer,beforeEdit
let editorTab=0,group='basic',previewWeapon=1,editorWeapon=0
const inAnimations=()=>tab===6||tab===7
// Trying a clip with another weapon must not change the character's loadout.
function previewState(){
  const weapon=inAnimations()?(group==='armed'?previewWeapon:0):state.weapon
  return weapon===state.weapon?state:{...state,weapon}
}
const separator='<span class="divider"></span>'
$('#modes').innerHTML=button('editor','Редактор персонажа','UserRound','Редактор персонажа')+
  button('animations','Анимации','Clapperboard','Анимации')
for(const el of $('#modes').children){
  el.setAttribute('role','tab')
  el.setAttribute('aria-controls','workspace')
}
$('#modes').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault()
  const editor=e.key==='Home'||(e.key!=='End'&&inAnimations())
  const target=$(editor?'#editor':'#animations')
  target.click()
  target.focus()
}
$('#actions').innerHTML=button('undo','Отменить (Ctrl + Z)','Undo2')+button('redo','Повторить (Ctrl + Shift + Z)','Redo2')+separator+
  button('open','Открыть персонажа','FolderOpen')+button('save','Сохранить персонажа','Save','Сохранить','outline')+
  button('export','Экспорт','Download','Экспорт','primary')
$('#export').insertAdjacentHTML('beforeend',icon('ChevronDown'))
$('#rename').insertAdjacentHTML('beforeend',icon('Pencil'))
$('#corner').innerHTML=button('quickPlay','Пауза','Pause')+button('expand','На весь экран','Maximize')
$('#tools').innerHTML=button('full','В полный рост','frame')+button('face','Крупный план','ScanFace')+
  button('spin','Автовращение','Rotate3D')+separator+button('bg','Сменить фон','Image')+button('photo','Снимок в PNG','Camera')
$('#dock').innerHTML=button('left','Повернуть влево','RotateCcw')+separator+button('minus','Отдалить','Minus')+
  '<button id="zoomValue" title="Вернуть масштаб">100%</button>'+button('plus','Приблизить','Plus')+separator+
  button('right','Повернуть вправо','RotateCw')
$('#editorActions').innerHTML=button('random','Случайный образ','Dices','Случайный образ','outline')+
  button('reset','Сбросить всё','RefreshCcw','Сбросить всё','outline')
$('#motionActions').innerHTML=`<button id="studio" class="studio-link">${icon('SlidersHorizontal')}<span>Конструктор анимаций</span>${icon('ChevronRight')}</button>`
$('#studio').onclick=openStudio
const view=new Viewer(stage)
view.onMotion=()=>{syncPlayer(view);syncStudio(view)}
$('#quickPlay').onclick=()=>view.toggle()
function switchPanel(target){
  if(stage.classList.contains('expanded'))$('#expand').click()
  const previous=view.state?.weapon
  tab=target
  if(!inAnimations())editorTab=tab
  const equip=previous!==previewState().weapon
  if(equip||tab===5||tab===8)view.stop()
  refresh(true)
  if(equip)render()
  frame([1,2,4].includes(tab))
}
$('#editor').onclick=()=>{
  if(inAnimations())switchPanel(editorTab)
}
$('#animations').onclick=()=>{
  if(inAnimations())return
  if(editorWeapon!==state.weapon){
    editorWeapon=state.weapon
    group=state.weapon?'armed':'basic'
    if(state.weapon)previewWeapon=state.weapon
  }
  switchPanel(6)
}
const sky=setupSky(stage)
function say(text){
  clearTimeout(timer)
  $('#notice').textContent=text
  $('#notice').classList.add('show')
  timer=setTimeout(()=>$('#notice').classList.remove('show'),2800)
}
function updateButtons(){
  $('#undo').disabled=!prev.length
  $('#redo').disabled=!next.length
}
let scoreBefore
function commitScore(score,f,history,replace){
  if(!score){
    if(scoreBefore)remember(scoreBefore)
    scoreBefore=null
    return
  }
  const old=state
  if(!history)scoreBefore??=old
  state={...state,score}
  if(history)remember(old)
  view.edit(previewState(),f/score.frames)
  if(replace)refresh()
}
function openStudio(){
  const clip=view.motion
  const resume=clip?.id==='custom'
  if(!state.score||clip?.weapon&&!Object.keys(state.score.lines).length&&state.score.base!==clip.id){
    const score=makeScore(clip||motions[1],!clip)
    state={...state,score}
  }
  const weapon=fencingClip(state.score.base)?.weapon
  const equip=weapon&&view.state.weapon!==weapon
  tab=7
  if(equip){
    group='armed'
    previewWeapon=weapon
    view.stop()
    view.update(previewState()).then(()=>{if(tab===7)view.edit(previewState(),0)})
    frame()
  }else view.edit(previewState(),resume?view.progress:0)
  refresh(true)
}
function refresh(toTop=false){
  $('#timeline')?.remove()
  if(tab===7&&!state.score)tab=6
  $('main').classList.toggle('editing',tab===7)
  const animation=inAnimations(),mode=animation?'animations':'editor'
  for(const el of $('#modes').children){
    el.setAttribute('aria-selected',el.id===mode)
    el.tabIndex=el.id===mode?0:-1
  }
  $('#workspace').setAttribute('aria-labelledby',mode)
  $('#editorActions').hidden=animation
  $('#motionActions').hidden=tab!==6
  const nav=$('#tabs')
  if(nav.dataset.mode!==mode){
    nav.dataset.mode=mode
    nav.innerHTML=animation?motionTabs:tabs
    nav.setAttribute('aria-label',animation?'Категории анимаций':'Параметры персонажа')
  }
  for(const el of nav.children)el.setAttribute('aria-pressed',animation?el.dataset.group===group:+el.dataset.tab===tab)
  const area=$('#panel'), y=area.scrollTop
  area.innerHTML=tab===7?studioPanel(previewState()):tab===6?motionPanel(previewState(),group):panel(tab,state,rack)
  if(tab===7){
    connectStudio(view,()=>state.score,commitScore,say)
    $('#library').onclick=()=>switchPanel(6)
  }
  if(tab===6)connectPlayer(view,weapon=>{
    if(view.motion?.weapon||view.motion?.id==='custom'&&fencingClip(state.score?.base))view.stop()
    previewWeapon=weapon
    refresh()
    render()
    frame()
    $('#motionWeapon').focus({preventScroll:true})
  },state[seriesKey(previewWeapon)],series=>{
    const old=state
    state={...state,[seriesKey(previewWeapon)]:series}
    remember(old)
    refresh()
  })
  syncPlayer(view)
  area.scrollTop=toTop?0:y
  $('#rename span').textContent=state.name
  updateButtons()
}
function render(resume=false){
  view.update(previewState(),resume).catch(e=>{
    console.error(e)
    $('#loading').textContent='Не удалось открыть модель'
    say('Ошибка загрузки 3D-модели')
  })
}
function remember(old){
  if(JSON.stringify(old)===JSON.stringify(state))return
  prev.push(old)
  if(prev.length>100)prev.shift()
  next.length=0
  updateButtons()
}
function change(patch,resume=false){
  const old=state
  state={...old,...patch}
  remember(old)
  refresh();render(resume)
}
function historyStep(source,target){
  if(!source.length)return
  target.push(state)
  state=source.pop()
  if(view.motion?.parts&&view.motion.id!==seriesClip(state[seriesKey(previewWeapon)])?.id)view.stop()
  refresh();render()
}
$('#undo').onclick=()=>historyStep(prev,next)
$('#redo').onclick=()=>historyStep(next,prev)
function frame(face=false){
  view.frame(face,previewState().weapon)
  if(view.rotating)$('#spin').click()
}
$('#tabs').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.group){
    if(group===btn.dataset.group&&tab===6)return
    if(group!==btn.dataset.group)view.stop()
    group=btn.dataset.group
    switchPanel(6)
  }else switchPanel(+btn.dataset.tab)
}
$('#panel').onclick=e=>{
  const btn=e.target.closest('button')
  if(btn?.id==='toPhysique'){
    const target=$('[data-slider="muscleVolume"]')
    target.closest('section').scrollIntoView({block:'start'})
    target.focus({preventScroll:true})
    return
  }
  if(btn?.dataset.rack!==undefined){rack=+btn.dataset.rack;refresh(true);return}
  if(!btn)return
  const {key,value,reset}=btn.dataset
  if(btn.dataset.restoreFabric)return change(layerDefaults(+btn.dataset.restoreFabric))
  if(reset)return change(Object.fromEntries(reset.split(' ').map(k=>[k,initial[k]])))
  if(!key)return
  const patch={[key]:sets[key]?+value:value}
  if(key==='weapon'||key==='pose'){
    if(key==='pose')patch.weapon=0
    view.stop()
    change(patch)
    frame()
    return
  }
  if(key==='top'||key==='bottom'){
    const top=state.outfit-modularStart
    const pair=key==='top'?separate(+value,modular(state)?state.bottom:+value):
      separate(modular(state)?top:+value,+value)
    if(isLayer(+value)&&!(modular(state)&&(isLayer(top)||isLayer(state.bottom))))
      Object.assign(pair,layerDefaults(+value))
    return change(pair)
  }
  if(key==='outfit'){
    patch.bottom=modular(patch)?+value-modularStart:0
    if(isLayer(patch.bottom)){
      Object.assign(patch,layerDefaults(patch.bottom))
      rack=3
      $('#panel').scrollTop=0
    }
  }
  if(key==='base')Object.assign(patch,{...layerDefaults(),outfit:+value,bottom:0,bottomColor:initial.bottomColor,hair:+value,hairColor:'',skin:initial.skin,iris:initial.iris,cloth:initial.cloth,shoes:initial.shoes,name:names.includes(state.name)?names[value]:state.name})
  change(patch)
}
$('#panel').oninput=e=>{
  const el=e.target,{slider,color}=el.dataset
  if(!slider&&!color)return
  beforeEdit??=state
  state={...state,[slider||color]:slider?+el.value:el.value}
  if(slider){
    $('#out-'+slider).textContent=el.value+(sliders[slider][3]||'')
    el.style.setProperty('--pct',(el.value-el.min)*100/(el.max-el.min)+'%')
  }
  render()
}
$('#panel').onchange=e=>{
  if(beforeEdit)remember(beforeEdit)
  beforeEdit=null
  if(e.target.dataset.color)refresh()
}
$('#panel').ondblclick=e=>{
  const k=e.target.closest('.row')?.querySelector('input').dataset.slider
  if(k)change({[k]:initial[k]})
}
$('#full').onclick=()=>frame()
$('#face').onclick=()=>frame(true)
$('#spin').onclick=()=>{
  const playing=view.spin()
  $('#spin').classList.toggle('active',playing)
  $('#spin').innerHTML=icon(playing?'Pause':'Rotate3D')
}
$('#minus').onclick=()=>view.zoomTo(view.zoom-.15)
$('#plus').onclick=()=>view.zoomTo(view.zoom+.15)
$('#zoomValue').onclick=()=>frame()
$('#left').onclick=()=>{view.yaw-=Math.PI/6;view.draw()}
$('#right').onclick=()=>{view.yaw+=Math.PI/6;view.draw()}
$('#expand').onclick=()=>{
  const expanded=stage.classList.toggle('expanded')
  $('#expand').innerHTML=icon(expanded?'Minimize':'Maximize')
  $('#expand').title=expanded?'Вернуться к редактору':'На весь экран'
}
function dialog(title,html){
  $('.modal').innerHTML='<div class="heading"><h2>'+title+'</h2>'+button('close','Закрыть','X')+'</div>'+html
  $('#close').onclick=()=>modal.close()
  if(!modal.open)modal.showModal()
}
modal.onclick=e=>{if(e.target===modal)modal.close()}
$('#bg').onclick=()=>{
  const labels=['Закат','Сумерки','Студия','Светлый','Лес','Пляж']
  const current=Number(stage.dataset.scene||0)
  dialog('Фон сцены','<div class="scenes">'+[0,1,4,5,2,3].map(i=>`<button data-scene="${i}" aria-pressed="${i===current}"><i></i>${labels[i]}</button>`).join('')+'</div>'+
    '<label class="sky-option"><input type="checkbox" id="skyMotion">Анимация пейзажей</label>')
  $('#skyMotion').checked=sky.active
  $('#skyMotion').onchange=e=>{sky.active=e.target.checked}
  $('.scenes').onclick=e=>{
    const b=e.target.closest('button')
    if(b){stage.dataset.scene=b.dataset.scene;modal.close()}
  }
}
function rename(save=false){
  dialog(save?'Сохранить персонажа':'Имя персонажа',`<form><input type="text" name="title" maxlength="32" aria-label="Имя персонажа" required pattern=".*\\S.*"><button class="primary">${save?'Сохранить':'Готово'}</button></form>`)
  const input=$('form input')
  input.value=state.name
  input.select()
  $('form').onsubmit=e=>{
    e.preventDefault()
    const name=input.value.trim()
    change({name})
    if(save) {
      try {
        const all=saved()
        all[name]=project()
        localStorage.setItem('nova-characters',JSON.stringify(all))
        say('Персонаж сохранён в этом браузере')
      }catch{say('Не удалось сохранить. Используйте экспорт JSON.')}
    }
    modal.close()
  }
}
function project(){
  const {motion,speed,loop,progress,playing}=view
  return motion?{...state,playback:{id:motion.id,speed,loop,progress,playing,weapon:previewState().weapon}}:state
}
const saved=()=>Object.assign(Object.create(null),JSON.parse(localStorage.getItem('nova-characters')||'{}'))
$('#rename').onclick=()=>rename()
$('#save').onclick=()=>rename(true)
function load(data){
  // Keep the original geometry for projects saved before each slider existed.
  data={weapon:0,weaponColor:initial.weaponColor,...physiqueDefaults,...jointDefaults,...layerDefaults(),bottom:0,bottomColor:initial.bottomColor,bustSize:initial.bustSize,bustVolume:initial.bustVolume,
    gluteSize:initial.gluteSize,gluteVolume:initial.gluteVolume,...data}
  const patch={score:readScore(data.score,motions)}
  for(const weapon of combatWeapons){
    const key=seriesKey(weapon),ids=data[key]
    const clip=Array.isArray(ids)&&(ids.length===1?fencingClip(ids[0]):seriesClip(ids))
    patch[key]=clip?.weapon===weapon&&!(ids.length===1&&clip.parts)?ids:[]
  }
  for(const [k,v] of Object.entries(initial)){
    const x=data[k]
    if(typeof x!==typeof v)throw Error(k)
    if(sets[k]){
      if(!Number.isInteger(x)||!sets[k][x])throw Error(k)
    }else if(sliders[k]){
      const [,min=0,max=100]=sliders[k]
      if(!Number.isInteger(x)||x<min||x>max)throw Error(k)
    }else if(k==='name'){
      if(!x.trim()||x.length>32)throw Error(k)
    }else if(!/^#[a-f0-9]{6}$/i.test(x)&&!(k==='hairColor'&&x===''))throw Error(k)
    patch[k]=x
  }
  view.stop()
  const playback=data.playback
  const custom=playback?.id==='custom'&&patch.score
  if(custom||fencingClip(playback?.id)||motions.some(m=>m.id===playback?.id)){
    const weapon=Number.isInteger(playback.weapon)&&sets.weapon[playback.weapon]?playback.weapon:patch.weapon
    const base=custom?patch.score.base:playback.id
    const combat=fencingClip(base)
    restoreFamily(combat)
    group=combat?.group||motions.find(m=>m.id===base)?.group||(weapon?'armed':'basic')
    previewWeapon=combat?.weapon||weapon||1
    if(combat?.parts&&!custom)patch[seriesKey(combat.weapon)]=combat.parts.map(a=>a.id)
    editorWeapon=patch.weapon
    view.speed=[.5,.75,1,1.5,2].includes(playback.speed)?playback.speed:1
    view.loop=playback.loop!==false
    // Keep the imported clip paused until its model, weapon and score
    // are installed together. Sampling the previous rig here can fail.
    view.motion=custom?customClip(patch.score):combat||motions.find(m=>m.id===base)
    view.progress=Number.isFinite(playback.progress)?Math.max(0,Math.min(1,playback.progress)):0
    view.playing=false
    tab=custom?7:6
  }else if(inAnimations())tab=editorTab
  change(patch,!!view.motion&&playback?.playing===true);frame();modal.close()
}
$('#open').onclick=()=>{
  dialog('Открыть персонажа','<div id="saved"></div>'+button('import','Загрузить из JSON','FileJson','Загрузить из JSON','outline'))
  let all={}
  try{all=saved()}catch{}
  for(const [name,data] of Object.entries(all)){
    const row=document.createElement('button')
    const img=new Image()
    img.src=asset('thumbs/base'+Number(data.base)+'.webp')
    row.append(img,document.createTextNode(name))
    row.onclick=()=>{try{load(data)}catch{say('Не удалось открыть сохранение')}}
    $('#saved').append(row)
  }
  if(!Object.keys(all).length)$('#saved').textContent='В этом браузере пока нет сохранённых персонажей.'
  $('#import').onclick=()=>$('#file').click()
}
$('#file').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  try{load(JSON.parse(await f.text()))}catch{modal.close();say('Выберите файл персонажа NOVA в формате JSON')}
  e.target.value=''
}
async function download(ext){
  modal.close()
  const name=state.name
  try{
    const blob=ext==='animated'?await exportMotion(view.character,view.state,view.motion,view.speed):ext==='json'?new Blob([JSON.stringify(project(),null,2)],{type:'application/json'}):await view[ext]()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=ext==='animated'?name+'-motion.glb':name+'.'+ext
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){console.error(e);say('Не удалось экспортировать файл')}
}
$('#export').onclick=()=>{
  const animated=view.motion?button('animated','Модель с анимацией','Clapperboard','Модель с анимацией · GLB','option'):''
  dialog('Экспорт',animated+button('glb','3D-модель в текущей позе','Box','3D-модель в текущей позе · GLB','option')+button('png','Снимок без фона','Camera','Снимок без фона · PNG','option')+button('json','Проект для редактора','FileJson','Проект для редактора · JSON','option'))
  if(view.motion)$('#animated').onclick=()=>download('animated')
  for(const id of ['glb','png','json'])$('#'+id).onclick=()=>download(id)
}
$('#photo').onclick=()=>download('png')
$('#random').onclick=()=>{
  view.stop()
  if(tab===7)tab=6
  const rnd=n=>Math.floor(Math.random()*n)
  const base=rnd(5)
  change({...initial,base,name:names.includes(state.name)?names[base]:state.name,hair:rnd(sets.hair.length),outfit:rnd(modularStart+firstLayer),bottom:rnd(firstLayer),item:rnd(6),pose:rnd(5),height:155+rnd(26),head:30+rnd(40),shoulders:25+rnd(50),
    bustSize:25+rnd(51),bustVolume:25+rnd(51),gluteSize:25+rnd(51),gluteVolume:25+rnd(51),
    waist:20+rnd(61),hips:25+rnd(51),legs:25+rnd(55),smile:rnd(71),expression:rnd(4),emotion:25+rnd(40),turn:rnd(24)-6,tilt:rnd(17)-8})
  frame()
}
$('#reset').onclick=()=>{view.stop();change({...initial,score:null,...Object.fromEntries(combatWeapons.map(w=>[seriesKey(w),[]]))});frame()}
document.onkeydown=e=>{
  if(modal.open)return
  if(e.code==='Space'&&view.motion&&e.target===document.body){e.preventDefault();view.toggle();return}
  if(e.key==='Escape'&&stage.classList.contains('expanded'))$('#expand').click()
  if(tab===7&&e.target===document.body&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault()
    $(e.code==='ArrowLeft'?'#backFrame':'#nextFrame').click()
    return
  }
  if(!e.ctrlKey&&!e.metaKey)return
  const key=e.key.toLowerCase()
  if(e.code==='KeyZ'||key==='y'||e.code==='KeyS'){
    e.preventDefault()
    $(e.code==='KeyS'?'#save':e.shiftKey||key==='y'?'#redo':'#undo').click()
  }
}
refresh()
render()
