import {ageSettings,ageChannels,ageMatches} from './age'
import {library,planRestore,storeProject} from './library'
import {setupScenes} from './scene/studio'
import {inspectGLB,projectGLB} from './glb'
import {readSource} from './sprites/source'
import {setupSprites} from './sprites/studio'
import {readSprites} from './sprites/recipe'
import {setupPhoto} from './photo'
import {readPhoto} from './photo-settings'
import {tailorDefaults,designSettings,designIds,outfitOf,outfitKeys} from './atelier'
import {readReel,layout,weaponOf,activeIndex} from './reel'
import {detailDefaults,presets} from './details'
import {setupRig} from './rig-overlay'
import {combatWeapons,fencingClip,seriesClip,seriesKey} from './fencing'
import {studioPanel,connectStudio,syncStudio} from './studio'
import {makeScore,readScore,customClip} from './keyframes'
import {asset} from './assets'
import '@fontsource-variable/manrope'
import '@fontsource-variable/space-grotesk'
import './style.css'
import './photo.css'
import './sprites/style.css'
import './scene/style.css'
import { Viewer } from './view'
import { setupSky } from './sky'
import {motionTabs,motionPanel,connectPlayer,syncPlayer,restoreFamily} from './player'
import {library as motions} from './motion'
import {exportMotion,canTravel} from './export-motion'
import { panel,tabs,button,icon,sets,sliders,formatValue } from './panel'
import {modular,separate,modularStart,menswear,menswearStart} from './wardrobe'
import {firstLayer,isLayer,layerDefaults} from './underwear'
import { editorInitial as initial,names,male,malePreset,jointDefaults,physiqueDefaults } from './data'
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
  button('animations','Анимации','Clapperboard','Анимации')+
  button('photoMode','Фоторежим','Camera','Фоторежим')+
  button('spriteMode','Спрайты','Grid3x3','Спрайты')+
  button('sceneMode','Сцены','Box','Сцены')
for(const el of $('#modes').children){
  el.setAttribute('role','tab')
  el.setAttribute('aria-controls',el.id==='sceneMode'?'sceneWorkspace':el.id==='spriteMode'?'spriteWorkspace':el.id==='photoMode'?'photoWorkspace':'workspace')
}
$('#modes').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault()
  const modes=[...$('#modes').children]
  const index=modes.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)
  const target=e.key==='Home'?modes[0]:e.key==='End'?modes.at(-1):modes[(index+modes.length)%modes.length]
  target.click()
  target.focus()
}
$('#actions').innerHTML=button('undo','Отменить (Ctrl + Z)','Undo2')+button('redo','Повторить (Ctrl + Shift + Z)','Redo2')+separator+
  button('open','Открыть персонажа','FolderOpen')+button('save','Сохранить персонажа','Save','Сохранить','outline')+
  button('export','Экспорт','Download','Экспорт','primary')
$('#export').insertAdjacentHTML('beforeend',icon('ChevronDown'))
$('#rename').insertAdjacentHTML('beforeend',icon('Pencil'))
$('#corner').innerHTML=button('rigToggle','Показать риг','Bone','Риг')+button('quickPlay','Пауза','Pause')+button('expand','На весь экран','Maximize')
$('#tools').innerHTML=button('full','В полный рост','frame')+button('face','Крупный план','ScanFace')+
  button('spin','Автовращение','Rotate3D')+separator+button('bg','Сменить фон','Image')+button('photo','Снимок в PNG','Camera')
$('#dock').innerHTML=button('left','Повернуть влево','RotateCcw')+separator+button('minus','Отдалить','Minus')+
  '<button id="zoomValue" title="Вернуть масштаб">100%</button>'+button('plus','Приблизить','Plus')+separator+
  button('right','Повернуть вправо','RotateCw')
$('#editorActions').innerHTML=button('random','Случайный образ','Dices','Случайный образ','outline')+
  button('reset','Сбросить всё','RefreshCcw','Сбросить всё','outline')
$('#motionActions').innerHTML=`<button id="studio" class="studio-link">${icon('SlidersHorizontal')}<span>Конструктор анимаций</span>${icon('ChevronRight')}</button>`
$('#studio').onclick=openStudio
function startViewer(){
  try{return new Viewer(stage)}
  catch(error){
    document.body.innerHTML='<section id="startupError" role="alert"><h2>Не удалось запустить 3D-превью</h2><p>Для NOVA нужен WebGL 2. Проверьте, включено ли графическое ускорение в Chrome, и перезапустите браузер.</p><button class="primary">Повторить запуск</button></section>'
    $('#startupError button').onclick=()=>location.reload()
    throw error
  }
}
const view=startViewer()
setupRig(view)
const photo=setupPhoto(view,say,settings=>{
  const old=state
  state={...state,photo:settings}
  remember(old)
},download)
const sprites=setupSprites(view,say,settings=>{
  const old=state
  state={...state,sprites:settings}
  remember(old)
},updateButtons)
const scenes=setupScenes(view,{say,dialog,readCharacter,current:project,saved:()=>library(readCharacter).backup.characters,updateButtons,activate:activateScene})
function activateScene(data){
  if(!view.state)return
  sprites.leave();photo.leave()
  scenes.enter(data)
  syncMode()
}
$('#sceneMode').onclick=()=>activateScene()
$('#spriteMode').onclick=()=>{
  if(sprites.active||!view.state)return
  scenes.leave();photo.leave()
  sprites.enter(state.sprites)
  state={...state,sprites:sprites.settings}
  syncMode()
}
function syncMode(){
  const mode=scenes.active?'sceneMode':sprites.active?'spriteMode':photo.active?'photoMode':inAnimations()?'animations':'editor'
  for(const el of $('#modes').children){
    el.setAttribute('aria-selected',el.id===mode)
    el.tabIndex=el.id===mode?0:-1
  }
}
$('#photoMode').onclick=()=>{
  if(photo.active||!view.state)return
  scenes.leave();sprites.leave()
  photo.enter(state.photo)
  state={...state,photo:photo.settings}
  syncMode()
}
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
  scenes.leave();sprites.leave();photo.leave();syncMode()
  if(inAnimations())switchPanel(editorTab)
}
$('#animations').onclick=()=>{
  scenes.leave();sprites.leave();photo.leave();syncMode()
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
  const source=scenes.active?scenes:sprites.external
  $('#undo').disabled=!(source?.prev||prev).length
  $('#redo').disabled=!(source?.next||next).length
  $('#save').title=scenes.active?'Сохранить сцену':source?'Скачать проект спрайтов GLB':'Сохранить персонажа'
  $('#save').setAttribute('aria-label',$('#save').title)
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
function commitReel(patch,record,montage,f){
  const old=state
  state={...state,...patch}
  if(record)remember(old)
  const duration=montage?layout(state).frames:state.score.frames
  view.edit(previewState(),f/duration,montage)
  refresh(!record&&old.score===state.score)
}
function openStudio(){
  const clip=view.motion
  const montage=clip?.id==='montage'
  const resume=clip?.id==='custom'||montage
  if(!state.score||!state.reel&&!state.score.title&&!state.score.markers?.length&&clip?.weapon&&!Object.keys(state.score.lines).length&&state.score.base!==clip.id){
    const score=makeScore(clip||motions[1],!clip)
    state={...state,score}
  }
  const weapon=weaponOf(state)
  const equip=weapon&&view.state.weapon!==weapon
  tab=7
  if(equip){
    group='armed'
    previewWeapon=weapon
    view.stop()
    view.update(previewState()).then(()=>{if(tab===7)view.edit(previewState(),0)})
    frame()
  }else view.edit(previewState(),resume?view.progress:0,montage)
  refresh(true)
}
function refresh(toTop=false){
  view.review=null
  $('#timeline')?.remove()
  if(tab===7&&!state.score)tab=6
  $('main').classList.toggle('editing',tab===7)
  const animation=inAnimations(),mode=animation?'animations':'editor'
  syncMode()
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
  area.innerHTML=tab===7?studioPanel(previewState(),view.motion?.id==='montage'):tab===6?motionPanel(previewState(),group):panel(tab,state,rack)
  if(tab===7){
    connectStudio(view,()=>state.score,commitScore,say,previewState(),commitReel)
    $('#library').onclick=()=>switchPanel(6)
  }
  if(tab===6)connectPlayer(view,weapon=>{
    if(view.motion?.weapon||view.motion?.id==='montage'||view.motion?.id==='custom'&&weaponOf(state))view.stop()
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
  if(tab===0||tab===1)syncSections()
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
  const previous=state
  target.push(state)
  state=source.pop()
  const onlySprites=Object.keys({...previous,...state}).every(k=>k==='sprites'||previous[k]===state[k])
  if(onlySprites){
    if(sprites.active)sprites.restore(state.sprites)
    updateButtons()
    return
  }
  sprites.leave()
  const onlyPhoto=Object.keys({...previous,...state}).every(k=>k==='photo'||previous[k]===state[k])
  if(onlyPhoto){
    if(photo.active)photo.restore(state.photo)
    updateButtons()
    return
  }
  if(photo.active)photo.leave()
  if(tab===7&&state.score){
    const weapon=weaponOf(state)
    if(weapon){group='armed';previewWeapon=weapon}
    if(view.motion?.id==='montage')view.progress=layout(state).shots[activeIndex(state)].start/layout(state).frames
  }
  if(view.motion?.parts&&view.motion.id!==seriesClip(state[seriesKey(previewWeapon)])?.id)view.stop()
  refresh();render()
}
$('#undo').onclick=()=>scenes.active?scenes.history(true):sprites.external?sprites.history(true):historyStep(prev,next)
$('#redo').onclick=()=>scenes.active?scenes.history(false):sprites.external?sprites.history(false):historyStep(next,prev)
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
function syncSections(){
  const area=$('#panel'),nav=area.querySelector('.subnav')
  if(!nav)return
  const top=nav.getBoundingClientRect().bottom+3
  const blocks=[...area.querySelectorAll('[data-block]')]
  const active=blocks.findLastIndex(el=>el.getBoundingClientRect().top<=top)
  for(const el of nav.children)el.setAttribute('aria-pressed',+el.dataset.jump===Math.max(0,active))
}
$('#panel').addEventListener('scroll',syncSections)
$('#panel').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const {jump,shape,angle,modelFamily,age,ageView}=btn.dataset
  if(age!==undefined)return change(ageSettings(+age))
  if(ageView){
    frame(ageView==='face')
    if(ageView!=='full'){
      view.yaw=(ageView==='face'?-state.turn:90)*Math.PI/180
      view.draw()
    }
    return
  }
  if(modelFamily!==undefined){
    if(+modelFamily!==Number(male(state)))selectBase(+modelFamily*5)
    return
  }
  if(jump!==undefined||btn.id==='toPhysique'){
    const block=$('[data-block="'+(jump??3)+'"]')
    const area=$('#panel')
    area.scrollTop+=block.getBoundingClientRect().top-$('.subnav').getBoundingClientRect().bottom
    syncSections()
    if(!jump)block.querySelector('input').focus({preventScroll:true})
    return
  }
  if(shape)return change(presets[shape][+btn.dataset.index].patch)
  if(angle!==undefined){
    frame(tab===1)
    view.yaw=(+angle-(tab===1?state.turn:0))*Math.PI/180
    view.draw()
    return
  }
  if(btn?.dataset.rack!==undefined){rack=+btn.dataset.rack;refresh(true);return}
  if(btn.id==='keepLook')return saveLook()
  if(btn.id==='writeLook')return download('outfit')
  if(btn.id==='readLook')return $('#lookFile').click()
  const {wear,renameLook,deleteLook,key,value,reset}=btn.dataset
  if(wear!==undefined)return change(state.looks[+wear].outfit)
  if(renameLook!==undefined)return saveLook(+renameLook)
  if(deleteLook!==undefined)return change({looks:state.looks.filter((_,i)=>i!==+deleteLook)})
  if(btn.dataset.restoreFabric)return change(layerDefaults(+btn.dataset.restoreFabric))
  if(reset){
    const patch=Object.fromEntries(reset.split(' ').map(k=>[k,initial[k]]))
    if(patch.outer===0&&state.motifArea===3)patch.motifArea=0
    return change(patch)
  }
  if(!key)return
  const patch={[key]:sets[key]?+value:value}
  if(key==='outer'&&!patch.outer&&state.motifArea===3)patch.motifArea=0
  if(key==='splitIris'&&+value&&!state.splitIris&&state.irisRight===initial.irisRight)patch.irisRight=state.iris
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
    if(!modular(state))Object.assign(pair,designSettings(+value))
    if(isLayer(+value)&&!(modular(state)&&(isLayer(top)||isLayer(state.bottom))))
      Object.assign(pair,layerDefaults(+value))
    return change(pair)
  }
  if(key==='outfit'){
    patch.bottom=modular(patch)?+value-modularStart:0
    Object.assign(patch,designSettings(patch.bottom))
    if(menswear(patch))Object.assign(patch,{cloth:'#ffffff',bottomColor:'#ffffff',shoes:'#ffffff'})
    if(isLayer(patch.bottom)){
      Object.assign(patch,layerDefaults(patch.bottom))
      rack=3
      $('#panel').scrollTop=0
    }
  }
  if(key==='base')return selectBase(+value)
  change(patch)
}
function selectBase(base){
  const name=names.includes(state.name)?names[base]:state.name
  // Change the appearance as one undoable edit. Preserve equipped weapons
  // and project-level work (animations, looks, sprite and photo settings).
  if(base>=5||male(state)){
    const look=base>=5?malePreset(base):{...initial,base,hair:base,outfit:base}
    const ages=Object.fromEntries(['age',...ageChannels].map(k=>[k,state[k]]))
    change({...look,...ages,name,weapon:state.weapon,weaponColor:state.weaponColor})
    return
  }
  change({...tailorDefaults,...layerDefaults(),base,outfit:base,bottom:0,bottomColor:initial.bottomColor,hair:base,hairColor:'',skin:initial.skin,iris:initial.iris,irisRight:initial.irisRight,splitIris:0,cloth:initial.cloth,shoes:initial.shoes,name})
}
$('#panel').oninput=e=>{
  const el=e.target,{slider,color}=el.dataset
  if(!slider&&!color)return
  beforeEdit??=state
  state=slider==='age'?{...state,...ageSettings(+el.value)}:{...state,[slider||color]:slider?+el.value:el.value}
  if(slider){
    for(const button of $('#panel').querySelectorAll('[data-shape]')){
      const {shape,index}=button.dataset
      const {patch}=presets[shape][index]
      button.setAttribute('aria-pressed',Object.keys(patch).every(k=>state[k]===patch[k]))
    }
    if(slider==='age'||ageChannels.includes(slider)){
      for(const button of $('#panel').querySelectorAll('[data-age]'))
        button.setAttribute('aria-pressed',ageMatches(state,+button.dataset.age))
    }
    for(const key of slider==='age'?['age',...ageChannels]:[slider]){
      const input=key===slider?el:$('[data-slider="'+key+'"]')
      input.value=state[key]
      $('#out-'+key).textContent=formatValue(key,state[key])
      input.style.setProperty('--pct',(input.value-input.min)*100/(input.max-input.min)+'%')
    }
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
  if(k)change(k==='age'?ageSettings():{[k]:initial[k]})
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
    if(sprites.active){
      const old=state
      state={...state,name}
      view.state={...view.state,name}
      $('#rename span').textContent=name
      remember(old)
    }else change({name})
    if(save) {
      try {
        storeProject('characters',name,project())
        say('Персонаж сохранён в этом браузере')
      }catch{say('Не удалось сохранить. Используйте экспорт JSON.')}
    }
    modal.close()
  }
}
function saveLook(index){
  const looks=[...(state.looks||[])]
  const edit=index!==undefined
  if(!edit&&looks.length>=12)return say('В проекте уже 12 нарядов. Уберите один, чтобы добавить новый.')
  dialog(edit?'Переименовать наряд':'Запомнить наряд',`<form id="lookForm"><input type="text" name="title" maxlength="32" aria-label="Название наряда" required pattern=".*\\S.*"><button class="primary">Сохранить</button></form>`)
  const input=$('#lookForm input')
  let n=1
  while(looks.some(l=>l.title==='Наряд '+n))n++
  input.value=edit?looks[index].title:'Наряд '+n
  input.select()
  $('#lookForm').onsubmit=e=>{
    e.preventDefault()
    const title=input.value.trim()
    if(edit)looks[index]={...looks[index],title}
    else looks.push({title,outfit:outfitOf(state)})
    change({looks})
    modal.close()
  }
}
function readField(k,x){
  const v=initial[k]
  if(typeof x!==typeof v)throw Error(k)
  if(sets[k]){
    if(!Number.isInteger(x)||!sets[k][x])throw Error(k)
  }else if(sliders[k]){
    const [,min=0,max=100]=sliders[k]
    if(!Number.isInteger(x)||x<min||x>max)throw Error(k)
  }else if(k==='name'){
    if(!x.trim()||x.length>32)throw Error(k)
  }else if(!/^#[a-f0-9]{6}$/i.test(x)&&!(k==='hairColor'&&x===''))throw Error(k)
  return x
}
const readLook=o=>Object.fromEntries(outfitKeys.map(k=>[k,readField(k,o[k])]))
function applyLook(data){
  if(data?.format!=='NOVA-outfit'||data.version!==1)throw Error('format')
  const look=readLook(data.outfit)
  scenes.leave();sprites.leave()
  change(look);syncMode()
  modal.close()
  say('Наряд применён')
}
function project(){
  const {motion,speed,loop,progress,playing}=view
  const data={...state}
  // Keep old projects byte-compatible if none of the age controls changed.
  if(ageMatches(state,initial.age))for(const k of ['age',...ageChannels])delete data[k]
  if(sprites.active)data.sprites=sprites.settings
  if(!data.sprites)delete data.sprites
  if(photo.active)data.photo=photo.settings
  if(!data.photo)delete data.photo
  for(const k of ['score','reel'])if(!data[k])delete data[k]
  for(const k of ['looks',...combatWeapons.map(seriesKey)])if(!data[k]?.length)delete data[k]
  return motion?{...data,playback:{id:motion.id,speed,loop,progress,playing,weapon:previewState().weapon}}:data
}
$('#rename').onclick=()=>rename()
$('#save').onclick=()=>scenes.active?scenes.save():sprites.external?sprites.saveSource():rename(true)
function readCharacter(data){
  // Keep the original geometry for projects saved before each slider existed.
  data={...ageSettings(Number.isInteger(data.age)?data.age:undefined),...tailorDefaults,...detailDefaults,weapon:0,weaponColor:initial.weaponColor,...physiqueDefaults,...jointDefaults,...layerDefaults(),bottom:0,bottomColor:initial.bottomColor,bustSize:initial.bustSize,bustVolume:initial.bustVolume,
    gluteSize:initial.gluteSize,gluteVolume:initial.gluteVolume,...data}
  const patch={score:readScore(data.score,motions),photo:readPhoto(data.photo),sprites:readSprites(data.sprites)}
  patch.reel=readReel(data.reel,patch.score,motions)
  for(const weapon of combatWeapons){
    const key=seriesKey(weapon),ids=data[key]
    const clip=Array.isArray(ids)&&(ids.length===1?fencingClip(ids[0]):seriesClip(ids))
    patch[key]=clip?.weapon===weapon&&!(ids.length===1&&clip.parts)?ids:[]
  }
  for(const k of Object.keys(initial))patch[k]=readField(k,data[k])
  const looks=data.looks??[]
  if(!Array.isArray(looks)||looks.length>12)throw Error('looks')
  patch.looks=looks.map(({title,outfit})=>({title:readField('name',title).trim(),outfit:readLook(outfit)}))
  return patch
}
function load(data){
  if(data?.format==='NOVA-outfit')return applyLook(data)
  if(data?.format==='NOVA-scene')return scenes.open(data)
  const patch=readCharacter(data)
  scenes.leave()
  sprites.leave()
  photo.leave()
  view.stop()
  const playback=data.playback
  const montage=playback?.id==='montage'
  const custom=(playback?.id==='custom'||montage)&&patch.score
  if(custom||fencingClip(playback?.id)||motions.some(m=>m.id===playback?.id)){
    const weapon=(custom&&weaponOf(patch))||(Number.isInteger(playback.weapon)&&sets.weapon[playback.weapon]?playback.weapon:patch.weapon)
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
    view.motion=custom?(montage?layout(patch):customClip(patch.score)):combat||motions.find(m=>m.id===base)
    view.progress=Number.isFinite(playback.progress)?Math.max(0,Math.min(1,playback.progress)):0
    view.playing=false
    tab=custom?7:6
  }else if(inAnimations())tab=editorTab
  change(patch,!!view.motion&&playback?.playing===true);frame(tab===1);modal.close()
}
$('#open').onclick=()=>{
  dialog('Открыть проект','<div id="saved"></div>'+button('import','Загрузить из JSON','FileJson','Загрузить из JSON','outline')+button('importGLB','Открыть GLB','Box','Открыть GLB','outline')+
    '<p class="importHint">Проект NOVA откроется в редакторе. Другую модель с её анимациями можно обработать в «Спрайтах».</p>')
  $('#importGLB').onclick=()=>$('#glbFile').click()
  const {backup,skipped,unavailable}=library(readCharacter)
  for(const [name,data] of Object.entries(backup.characters)){
    const row=document.createElement('button')
    const img=new Image()
    img.src=asset('thumbs/base'+Number(data.base)+'.webp')
    row.append(img,document.createTextNode(name))
    row.onclick=()=>{try{load(data)}catch{say('Не удалось открыть сохранение')}}
    $('#saved').append(row)
  }
  scenes.appendSaved(backup.scenes)
  const list=$('#saved'),count=list.children.length
  if(unavailable||skipped){
    const warning=document.createElement('p')
    warning.textContent=unavailable?'Не удалось прочитать все сохранения браузера. Используйте экспорт JSON.':'Повреждённые сохранения пропущены · '+skipped
    list.append(warning)
  }else if(!count)list.textContent='В этом браузере пока нет сохранённых проектов.'
  if(count){
    $('.modal').insertAdjacentHTML('beforeend','<div class="backupRow">'+button('backup','Скачать резервную копию сохранений','Download','Скачать копию · '+count)+
      '<span>Все сохранения браузера в одном JSON. Загрузите его для переноса.</span></div>')
    $('#backup').onclick=()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}))
      a.download='NOVA-library-'+new Date().toISOString().slice(0,10)+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }
  }
  $('#import').onclick=()=>$('#file').click()
}
$('#glbFile').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  const fromPanel=!modal.open
  const name=file.name.replace(/\.glb$/i,'').slice(0,100)||'GLB'
  const progress='<p id="glbProgress">Чтение модели и анимаций…</p>'
  dialog('Открыть GLB',progress)
  const notice=$('#glbProgress')
  const active=()=>modal.open&&notice.isConnected
  try{
    if(file.size>128*1024**2)throw Error('Размер GLB превышает 128 МБ')
    const buffer=await file.arrayBuffer()
    if(!active())return
    const {json,project}=inspectGLB(buffer)
    if(project&&project.version!==1)throw Error('Неизвестная версия проекта NOVA')
    if(!fromPanel&&project?.kind==='scene')return scenes.open(project.settings)
    if(!fromPanel&&project?.kind==='character'){
      try{load(project.settings)}catch{throw Error('Повреждены настройки персонажа NOVA')}
      say('Проект NOVA открыт')
      return
    }
    const source=await readSource(buffer,json,name,project?.kind==='sprites'?project.settings:null)
    if(!active()||!view.state){source.dispose();return}
    if(!sprites.active)$('#spriteMode').click()
    sprites.switchSource(source)
    modal.close()
  }catch(err){
    if(!active())return
    modal.close()
    say(err instanceof SyntaxError||err instanceof TypeError?'Не удалось прочитать модель GLB':err.message)
  }
}
$('#lookFile').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{applyLook(JSON.parse(await file.text()))}catch{say('Выберите JSON наряда NOVA')}
}
$('#file').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  e.target.value=''
  const request=$('#import')
  try{
    const text=await f.text()
    if(!modal.open||!request?.isConnected)return
    const data=JSON.parse(text)
    if(data?.format!=='NOVA-library')return load(data)
    const {counts,apply}=planRestore(data,readCharacter)
    const total=counts.characters+counts.scenes
    dialog('Перенос сохранений','<p>Персонажей для добавления · '+counts.characters+'</p><p>Сцен для добавления · '+counts.scenes+'</p>'+
      '<p class="importHint">Совпадений по имени · '+counts.skipped+'. Существующие сохранения и открытый проект останутся без изменений.</p>'+
      (total?'<button class="primary" id="restore">Добавить в браузер · '+total+'</button>':'<p>Новых проектов нет.</p>'))
    if(total)$('#restore').onclick=()=>{
      try{apply();$('#open').click()}
      catch(err){
        modal.close()
        say(err.message==='changed'?'Сохранения изменились. Откройте копию ещё раз.':'Не удалось перенести проекты. Проверьте место в браузере.')
      }
    }
  }catch{modal.close();say('Проверьте файл проекта или резервной копии NOVA')}
}
async function download(ext){
  modal.close()
  const name=state.name
  const shot=ext==='shot'
  if(shot){
    if($('#capture').disabled)return
    $('#capture').disabled=true
    $('#capture span').textContent='Рендер…'
  }
  try{
    const editable=ext==='projectGLB'
    const settings=editable?project():null
    const animated=ext==='animated'||ext==='travel'||editable&&view.motion
    const json=ext==='outfit'?{format:'NOVA-outfit',version:1,outfit:outfitOf(state)}:ext==='json'?project():null
    let blob=shot?await photo.png():animated?await exportMotion(view.character,view.state,view.motion,view.speed,ext==='travel'):json?new Blob([JSON.stringify(json,null,2)],{type:'application/json'}):await view[editable?'glb':ext]()
    if(editable)blob=projectGLB(await blob.arrayBuffer(),'character',settings)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=editable?name+'-nova.glb':shot?name+'-photo.png':ext==='outfit'?name+'-outfit.json':ext==='travel'?name+'-root-motion.glb':ext==='animated'?name+'-motion.glb':name+'.'+ext
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){console.error(e);say(shot?'Не удалось создать PNG. Попробуйте меньший размер.':'Не удалось экспортировать файл')}
  finally{
    if(shot){
      $('#capture').disabled=false
      $('#capture span').textContent='Скачать PNG'
    }
  }
}
$('#export').onclick=()=>{
  if(scenes.active)return scenes.exportMenu()
  if(sprites.active){
    const projectOption=sprites.external?button('saveSource','Проект спрайтов','Box','Проект спрайтов · GLB','option'):button('json','Проект для редактора','FileJson','Проект для редактора · JSON','option')
    dialog('Экспорт',button('spritesZip','Набор спрайтов','Grid3x3','Набор спрайтов · ZIP','option')+button('spritePng','Текущий слой','Image','Текущий слой · PNG','option')+projectOption)
    $('#spritesZip').onclick=()=>{modal.close();sprites.pack()}
    $('#spritePng').onclick=()=>{modal.close();sprites.png()}
    if(sprites.external)$('#saveSource').onclick=()=>{modal.close();sprites.saveSource()}
    else $('#json').onclick=()=>download('json')
    return
  }
  if(photo.active){
    dialog('Экспорт',button('shot','Снимок фоторежима','Camera','Снимок фоторежима · PNG','option')+button('json','Проект для редактора','FileJson','Проект для редактора · JSON','option'))
    for(const id of ['shot','json'])$('#'+id).onclick=()=>download(id)
    return
  }
  const animated=view.motion?button('animated','Модель с анимацией','Clapperboard','Модель с анимацией · GLB','option'):''
  const travel=view.motion&&canTravel(view.motion,view.state)?button('travel','Перемещение корневого узла · Root Motion','Rotate3D','С перемещением · GLB','option'):''
  dialog('Экспорт',animated+travel+button('projectGLB','Модель и настройки проекта','Box','Проект NOVA · GLB','option')+button('glb','3D-модель в текущей позе','Box','3D-модель в текущей позе · GLB','option')+button('png','Снимок без фона','Camera','Снимок без фона · PNG','option')+button('json','Проект для редактора','FileJson','Проект для редактора · JSON','option'))
  if(travel)$('#travel').onclick=()=>download('travel')
  if(view.motion)$('#animated').onclick=()=>download('animated')
  for(const id of ['glb','png','json','projectGLB'])$('#'+id).onclick=()=>download(id)
}
$('#photo').onclick=()=>download('png')
$('#random').onclick=()=>{
  view.stop()
  if(tab===7)tab=6
  const rnd=n=>Math.floor(Math.random()*n)
  const base=rnd(5)+(male(state)?5:0)
  if(male(state)){
    const appearance=malePreset(base)
    change({...appearance,...ageSettings(),name:names.includes(state.name)?names[base]:state.name,
      outfit:menswearStart+rnd(2),hair:[11,12,0,3][rnd(4)],pose:rnd(5),height:168+rnd(27),
      item:rnd(6),turn:rnd(25)-12,tilt:rnd(11)-5,smile:rnd(42),expression:rnd(4),emotion:25+rnd(40)})
    frame()
    return
  }
  const variants=[...Array.from({length:modularStart+firstLayer},(_,i)=>i),...designIds.map(i=>modularStart+i)]
  const outfit=variants[rnd(variants.length)],id=outfit-modularStart
  change({...initial,base,name:names.includes(state.name)?names[base]:state.name,hair:rnd(sets.hair.length),outfit,bottom:designIds.includes(id)?id:rnd(firstLayer),...designSettings(id),item:rnd(6),pose:rnd(5),height:155+rnd(26),head:30+rnd(40),shoulders:25+rnd(50),
    bustSize:25+rnd(51),bustVolume:25+rnd(51),gluteSize:25+rnd(51),gluteVolume:25+rnd(51),
    waist:20+rnd(61),hips:25+rnd(51),legs:25+rnd(55),smile:rnd(71),expression:rnd(4),emotion:25+rnd(40),turn:rnd(24)-6,tilt:rnd(17)-8})
  frame()
}
$('#reset').onclick=()=>{view.stop();change({...initial,sprites:null,photo:null,score:null,reel:null,...Object.fromEntries(combatWeapons.map(w=>[seriesKey(w),[]]))});frame()}
document.onkeydown=e=>{
  if(modal.open)return
  if(scenes.active){
    if(!e.ctrlKey&&!e.metaKey)return scenes.key(e)
    if(e.code==='KeyS'||!e.target.matches('input:not([type=range])')&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault()
      $(e.code==='KeyS'?'#save':e.shiftKey||e.code==='KeyY'?'#redo':'#undo').click()
    }
    return
  }
  if(sprites.active){
    if(e.key==='Escape')$(inAnimations()?'#animations':'#editor').click()
    if(!e.target.closest('input,select,textarea,#modes')&&!e.ctrlKey&&!e.metaKey){
      if(e.code==='Space'){e.preventDefault();sprites.play()}
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();sprites.step(e.code==='ArrowLeft'?-1:1)}
    }
    if(!e.ctrlKey&&!e.metaKey)return
  }
  if(photo.active){
    if(e.key==='Escape'){
      $(inAnimations()?'#animations':'#editor').click()
      return
    }
    if(!e.target.closest('input,select,textarea')&&['ArrowLeft','ArrowRight'].includes(e.code)&&!e.target.closest('#modes')){
      e.preventDefault()
      photo.step(e.code==='ArrowLeft'?-1:1)
      return
    }
    if(!e.ctrlKey&&!e.metaKey)return
  }
  if(e.code==='Space'&&view.motion&&(e.target===document.body||tab===7&&e.target.closest('button'))){e.preventDefault();view.toggle();return}
  if(e.key==='Escape'&&stage.classList.contains('expanded'))$('#expand').click()
  if(tab===7&&!e.target.closest('input,select,textarea')&&$('#timeline')?.handleKey?.(e))return
  if(tab===7&&e.target===document.body&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault()
    $(e.code==='ArrowLeft'?'#backFrame':'#nextFrame').click()
    return
  }
  if(!e.ctrlKey&&!e.metaKey)return
  const key=e.key.toLowerCase()
  if(e.target.matches('input:not([type=range])')&&e.code!=='KeyS')return
  if(e.code==='KeyZ'||key==='y'||e.code==='KeyS'){
    e.preventDefault()
    $(e.code==='KeyS'?'#save':e.shiftKey||key==='y'?'#redo':'#undo').click()
  }
}
refresh()
render()
