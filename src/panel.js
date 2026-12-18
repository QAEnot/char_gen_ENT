import {layerIds,prints,isLayer,layerIcon} from './underwear'
import {tops,bottoms,modular,modularStart} from './wardrobe'
import {arsenal} from './weapons'
import {asset} from './assets'
import {names,styles,items,stances,suits,initial} from './data'
import {
  createElement, Swords,HeartPulse,Sparkles,Undo2,Redo2,FolderOpen,Save,Download,ChevronDown,Check,Shirt,Glasses,
  RotateCcw,RotateCw,Minus,Plus,Scan,ScanFace,Orbit,Image,Camera,Maximize,Minimize,
  Dices, Pencil,RefreshCcw,X,FileJson,Box,PersonStanding,ChevronRight,UserRound,
  Mouse, SwitchCamera,Focus,Pause,Play,Square,Repeat,Clapperboard,Fullscreen,Rotate3D,Diamond,DiamondPlus,Trash2,Copy,ClipboardPaste,StepForward,StepBack,SlidersHorizontal,FlipHorizontal2,ArrowLeft,KeyRound,ChevronsLeft,ChevronsRight
} from 'lucide'

const icons={Swords,HeartPulse,Sparkles,Undo2,Redo2,FolderOpen,Save,Download,ChevronDown,Check,Shirt,Glasses,
RotateCcw,RotateCw,Minus,Plus,Scan,ScanFace,Orbit,Image,Camera,Maximize,Minimize,
Dices,Pencil,RefreshCcw,X,FileJson,Box,PersonStanding,ChevronRight,UserRound,
Mouse,SwitchCamera,Focus,Pause,Play,Square,Repeat,Clapperboard,Fullscreen,Rotate3D,Diamond,DiamondPlus,Trash2,Copy,ClipboardPaste,StepForward,StepBack,SlidersHorizontal,FlipHorizontal2,ArrowLeft,KeyRound,ChevronsLeft,ChevronsRight}
const custom={
 body:'<circle cx="12" cy="4" r="2.35"/><path d="M4 20v-6l-1-3q0-2 2-2.5L9 8l3 2 3-2 4 .5q2 .5 2 2.5l-1 3v6M7 12l1 5-.5 5h9l-.5-5 1-5"/>',
 face:'<path d="M4 9Q4 2 12 2t8 7v4q0 5-6 8-2 1-4 0-6-3-6-8zM4 10Q11 10 14 5q2 4 6 4m-11 3v1m6-1v1m-5 4q2 1 4 0"/>',
 hair:'<path d="M4 20Q2 18 2.8 12C3 5 6 2 12 2q8 0 9 10 .8 6-1 8l-3-6 .1 7-3-2M7 14v7l3-2M5.5 12q5-2 6-7 1 4 6 6M6 4q-3 3-3 8"/>',
 pose:'<circle cx="13" cy="4" r="2.3"/><path d="m3 7 7 3 6-1 5-5M11 10l-1 5-5 6m5-6 6 1 2 6m-4-13-1 6"/>',
 frame:'<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4"/><circle cx="12" cy="6.5" r="1.5"/><path d="m7 10 5 1 5-1m-5 1v3l-2 4m2-4 2 4"/>'
}
export function icon(name){
  return custom[name]?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+custom[name]+'</svg>':createElement(icons[name],{width:'20',height:'20','stroke-width':1.8}).outerHTML
}
export const button=(id,title,symbol,label='',cls='')=>`<button id="${id}" title="${title}" aria-label="${title}" class="${cls}">${icon(symbol)}${label?'<span>'+label+'</span>':''}</button>`
const categories=[['body','Тело'],['face','Лицо'],['hair','Волосы'],['Shirt','Одежда'],['Glasses','Аксессуары'],['Swords','Оружие',8],['pose','Позы',5]]
// Keep the original value scale (50 is neutral) for existing projects.
const proportion=label=>[label,-25,125]
const facial=label=>[label,-15,115]
export const sliders={
  fabricMotion:['Свободная ткань',0,150,'%'],softMotion:['Мягкие ткани',0,150,'%'],
  bustMotion:['Колыхание груди',0,150,'%'],damping:['Затухание',0,100,'%'],
  muscleVolume:['Объём мускулатуры'],muscleLength:['Длина мышц'],
  fatAmount:['Количество подкожного жира'],fatDistribution:['Тип распределения жира'],
  printSize:['Масштаб узора',60,160,'%'],trimWidth:['Ширина отделки',0,100],
  height:['Рост',140,205,' см'],head:proportion('Размер головы'),shoulders:proportion('Ширина плеч'),
  waist:proportion('Талия'),hips:proportion('Ширина бёдер'),legs:proportion('Длина ног'),arms:proportion('Длина рук'),
  bustSize:proportion('Размер груди'),bustVolume:proportion('Объём груди'),
  gluteSize:proportion('Размер ягодиц'),gluteVolume:proportion('Объём ягодиц'),
  eyes:facial('Размер глаз'),eyeSpace:facial('Расстояние между глазами'),jaw:facial('Ширина челюсти'),
  emotion:['Интенсивность'],smile:['Улыбка'],mouth:['Открытие рта'],
  length:proportion('Длина прядей'),volume:['Объём волос',0,160],hairMotion:['Движение волос',0,150,'%'],
  rollL:['Поворот левой кисти',-110,110,'°'],rollR:['Поворот правой кисти',-110,110,'°'],
  bendL:['Сгиб левой кисти',-60,70,'°'],bendR:['Сгиб правой кисти',-60,70,'°'],
  gripL:['Сжатие левой руки'],gripR:['Сжатие правой руки'],fan:['Разведение пальцев',0,135],
  size:proportion('Размер'),offset:['Смещение по высоте',-25,25,' мм'],
  turn:['Поворот головы',-55,55,'°'],tilt:['Наклон вбок',-25,25,'°'],nod:['Наклон вперёд',-25,25,'°'],
  armsAngle:['Наклон рук',-30,10,'°'],stance:['Ширина стойки',0,18,'°']
}
export const sets={weapon:arsenal.map(a=>a[0]),print:prints,printArea:['Обе части','Только верх','Только низ'],base:names,outfit:suits,top:tops,bottom:bottoms,hair:styles,item:items,pose:stances,expression:['Нейтральное','Улыбка','Радость','Грусть','Злость','Удивление','Подмигивание']}
const common=['#ffffff','#d1d9ff','#a798fc','#6dcbff','#78f5cc','#ffdaad','#ff97b8','#f56b73','#625881']
const fabricColors=['#ffffff','#c3aeff','#869ff4','#53e0ce','#ffe2a4','#f193af','#bc4b73','#384365','#252c4c']
const shades={
  weaponColor:['#66faff','#ad9bff','#ff709d','#ff495d','#ffa250','#ffdf72','#8eff88','#ffffff','#65a4ff'],
  innerTop:fabricColors,innerBottom:fabricColors,trimColor:fabricColors,
  skin:['#ffffff','#fff1e0','#ffd8bd','#f2bf9e','#d39870','#af7456','#89533d','#5f3d37'],
  iris:common,cloth:common,bottomColor:common,shoes:common,metal:['#8fefff',...common.slice(1)],
  hairColor:['','#f8efff','#ecd7a5','#c4916c','#fc8fb8','#b8a1f5','#7aaafa','#5b495f','#25253d']
}
const selection=(k,s,i)=>s[k]===i?'aria-pressed="true"':'aria-pressed="false"'
function preview(k,i){
  if(k==='outfit'&&isLayer(i-modularStart))return layerIcon(k,i-modularStart)
  if((k==='top'||k==='bottom')&&isLayer(i))return layerIcon(k,i)
  return `<img alt="" src="${asset('thumbs/'+k+i+'.webp')}">`
}
function pictures(k,state,ids=sets[k].map((_,i)=>i)) {
  return `<div class="tiles ${k}">${ids.map(i=>`<button data-key="${k}" data-value="${i}" title="${sets[k][i]}" aria-label="${sets[k][i]}" ${selection(k,state,i)}>${preview(k,i)}<i>${icon('Check')}</i>${k==='base'?'':'<span>'+sets[k][i]+'</span>'}</button>`).join('')}</div>`
}
function section(title,html,keys=''){
  return `<section><h2>${title}${keys?`<button data-reset="${keys}" class="reset" title="Вернуть исходные значения">${icon('RotateCcw')}Сбросить</button>`:''}</h2>${html}</section>`
}
const limits={
  muscleLength:['Короткие','Длинные'],
  fatDistribution:['Мужской · талия','Женский · бёдра']
}
export function controls(keys,s){
  return `<div class="sliders">${keys.split(' ').map(k=>{
    const [label,min=0,max=100,unit='']=sliders[k]
    const endpoints=limits[k]?`<span class="endpoints"><span>${limits[k][0]}</span><span>${limits[k][1]}</span></span>`:''
    return `<label class="row"><span>${label}</span><output id="out-${k}">${s[k]+unit}</output><input type="range" min="${min}" max="${max}" value="${s[k]}" data-slider="${k}" aria-label="${label}" title="От ${min}${unit} до ${max}${unit}" style="--pct:${100*(s[k]-min)/(max-min)}%;--default:${100*(initial[k]-min)/(max-min)}%">${endpoints}</label>`
  }).join('')}</div>`
}
function palette(key,s) {
  const values=shades[key]
  return `<div class="palette ${key}">${values.map((hex,i)=>`<button data-key="${key}" data-value="${hex}" title="${!i&&values!==fabricColors?'Исходный цвет':hex}" aria-label="${!i&&values!==fabricColors?'Исходный цвет':hex}" style="--tone:${key==='skin'&&!i?'#ffe2d4':hex||'transparent'}" ${selection(key,s,hex)}>${!hex?icon('RotateCcw'):''}</button>`).join('')}<label title="Выбрать цвет" class="picker ${!values.includes(s[key])?'picked':''}"><input type="color" aria-label="Выбрать цвет" data-color="${key}" value="${s[key]||'#ffffff'}"></label></div>`
}
export const tabs=categories.map(([sym,n,id],i)=>`<button data-tab="${id??i}">${icon(sym)}${n}</button>`).join('')
const layerOutfits=layerIds.map(i=>modularStart+i)
function choices(k,ids,s){
  return `<div class="chips">${ids.map(i=>`<button data-key="${k}" data-value="${i}" ${selection(k,s,i)}>${sets[k][i]}</button>`).join('')}</div>`
}
function underwear(s){
  const upper=isLayer(s.top),lower=isLayer(s.bottom)
  const cards=section('Комплекты белья',pictures('outfit',s,layerOutfits))
  const cuts=section('Верх',choices('top',layerIds,s)+(upper?palette('innerTop',s):''))+
    section('Низ',choices('bottom',layerIds,s)+(lower?palette('innerBottom',s):''))
  if(!upper&&!lower)return cards+cuts
  const restore=`<button class="reset" data-restore-fabric="${upper?s.top:s.bottom}" title="Вернуть исходные цвета, узор и отделку">${icon('RotateCcw')}Сбросить</button>`
  const placement=s.print&&upper&&lower?choices('printArea',[0,1,2],s):''
  return cards+cuts+section('Отделка и узор'+restore,palette('trimColor',s)+
    choices('print',prints.map((_,i)=>i),s)+placement+controls(s.print?'trimWidth printSize':'trimWidth',s))
}
function wardrobe(s,rack) {
  const split=modular(s), top=split?s.outfit-modularStart:-1, bottom=split?s.bottom:-1
  const pair=tops[top]+' + '+bottoms[bottom]
  const swim={8:'Слитный купальник',9:'Танкини и шорты',10:'Рашгард и юбка'}
  const label=split?(rack||top!==bottom?pair:suits[s.outfit]+' · '+(swim[s.outfit]||pair)):
    (rack?'Выберите вещь, чтобы сменить цельный комплект':suits[s.outfit]+' · цельный комплект')
  const switcher=`<div class="rack"><div>${['Комплекты','Верх','Низ','Бельё'].map((name,i)=>`<button data-rack="${i}" aria-pressed="${i===rack}">${name}</button>`).join('')}</div><small>${label}</small></div>`
  const current={...s,top,bottom,outfit:top===bottom?s.outfit:-1}
  if(rack===3)return switcher+'<div class="underwear">'+underwear(current)+'</div>'
  const topKey=isLayer(top)?'innerTop':'cloth',bottomKey=isLayer(bottom)?'innerBottom':'bottomColor'
  const upper=section(split?'Оттенок верха':'Оттенок одежды',palette(topKey,s))
  const lower=split?section('Оттенок низа',palette(bottomKey,s)):''
  const shoes=section('Оттенок обуви',palette('shoes',s))
  if(rack){
    const part=rack===1?'top':'bottom'
    const tiles=pictures(part,current,sets[part].map((_,i)=>i).filter(i=>!isLayer(i)))
    const dye=split?palette(rack===1?topKey:bottomKey,s):''
    return switcher+section(rack===1?'Верх':'Низ',dye+tiles)+section('Бельё',pictures(part,current,layerIds))+
      (rack===1?lower:upper)+shoes
  }
  return switcher+section('Купальники',pictures('outfit',current,[8,9,10]))+
    section('Повседневные и спортивные',pictures('outfit',current,[5,6,7,11,12]))+
    section('Бельё',pictures('outfit',current,layerOutfits))+
    section('Базовые комплекты',pictures('outfit',current,[0,1,2,3,4]))+upper+lower+shoes
}
function armory(s,poses=false){
  const cards=(ids)=>`<div class="tiles weapon ${poses?'armed-poses':''}">${ids.map(i=>{
    const [label,pose]=arsenal[i]
    return `<button data-key="weapon" data-value="${i}" aria-label="${label}" title="${label} · ${pose}" ${selection('weapon',s,i)}>${preview(poses?'weaponPose':'weapon',i)}<i>${icon('Check')}</i><span>${label}</span></button>`
  }).join('')}</div>`
  const clear=`<button class="reset" data-key="weapon" data-value="0" ${s.weapon?'':'disabled'}>${icon('X')}Снять оружие</button>`
  if(poses)return section('Позы с оружием'+clear,cards([1,2,3,4,5,6,7,8,9,10]))
  const info=s.weapon?arsenal[s.weapon].join(' · '):'Выберите оружие, чтобы примерить стойку'
  return section('Оружие'+clear,`<div class="weapon-note">${icon('pose')}${info}</div>`)+
    section('Ближний бой',cards([1,2,3,4,5]))+
    section('Дальний бой',cards([6,7,8,9,10]))+
    section('Цвет подсветки',palette('weaponColor',s))
}
export function panel(index,s,rack=0) {
  const group=(title,keys)=>section(title,controls(keys,s),keys)
  switch(index){
    case 0:return section('Базовая модель<button id="toPhysique">Мышцы и жир'+icon('ChevronDown')+'</button>',pictures('base',s))+
      group('Пропорции','height head shoulders bustSize bustVolume waist hips gluteSize gluteVolume legs arms')+
      group('Мышцы','muscleVolume muscleLength')+group('Жир','fatAmount fatDistribution')+
      section('Тон кожи',palette('skin',s))
    case 1:return section('Выражение лица',`<div class="chips">${sets.expression.map((n,i)=>`<button data-key="expression" data-value="${i}" ${selection('expression',s,i)}>${n}</button>`).join('')}</div>`+controls((s.expression?'emotion ':'')+'smile mouth',s),'expression smile mouth emotion')+group('Черты лица','eyes eyeSpace jaw')+section('Оттенок глаз',palette('iris',s))
    case 2:return section('Причёска',pictures('hair',s))+section('Цвет волос',palette('hairColor',s))+group('Параметры волос','length volume hairMotion')
    case 3:return wardrobe(s,rack)
    case 4:return section('Аксессуары',pictures('item',s))+(s.item?section('Цвет акцента',palette('metal',s))+group('Посадка','size offset'):'')
    case 8:return armory(s)
    case 5:return section('Поза',pictures('pose',s.weapon?{...s,pose:-1}:s))+armory(s,true)+group('Положение головы','turn tilt nod')+(s.weapon?group('Положение тела','stance'):group('Положение тела','armsAngle stance')+group('Кисти и пальцы','rollL bendL gripL rollR bendR gripR fan'))
  }
}
