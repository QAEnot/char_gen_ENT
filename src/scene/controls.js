import {createElement,Users,Clapperboard,Camera,Sun,Eye,EyeOff,Plus,Copy,Trash2,ArrowRight} from 'lucide'
import {formats,scenes,lights} from '../photo-settings'
import {asset} from '../assets'
import {limits,clipsOf,maxActors,camera,transform,shots} from './settings'

const icon=s=>createElement(s,{width:18,height:18,'stroke-width':1.8}).outerHTML
export const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pressed=value=>'aria-pressed="'+value+'"'
export const tabs=['Герои','Движение','Камера','Мир'].map((name,i)=>`<button data-sc-tab="${i}">${icon([Users,Clapperboard,Camera,Sun][i])}${name}</button>`).join('')
const section=(label,content)=>'<section><h2>'+label+'</h2>'+content+'</section>'
const hint=text=>'<p class="sc-note">'+text+'</p>'
const command=(id,title,symbol,disabled=false)=>`<button id="${id}" title="${title}" aria-label="${title}" ${disabled?'disabled':''}>${icon(symbol)}</button>`
const check=(key,label,value)=>`<label class="sc-check"><input type="checkbox" data-sc-check="${key}" ${value?'checked':''}>${label}</label>`
export const display=(k,n)=>n/(limits[k][4]||1)+limits[k][3]
export const percent=(k,n)=>100*(n-limits[k][1])/(limits[k][2]-limits[k][1])+'%'
const initial={...camera,...transform,...shots,speed:100,delay:0,offset:0,seconds:6}
function sliders(obj,keys){
  return '<div class="sliders">'+keys.split(' ').map(k=>{
    const [label,min,max]=limits[k]
    return `<label class="row"><span>${label}</span><output>${display(k,obj[k])}</output><input type="range" min="${min}" max="${max}" data-sc-range="${k}" aria-label="${label}" value="${obj[k]}" style="--pct:${percent(k,obj[k])};--default:${percent(k,initial[k])}"></label>`
  }).join('')+'</div>'
}
function options(key,current,labels){
  return '<div class="chips">'+labels.map((v,i)=>`<button data-sc-option="${key}" data-index="${i}" ${pressed(i===current)}>${v}</button>`).join('')+'</div>'
}
const chip=(i,label)=>`<i style="--actor:var(--actor${i})">${i+1}</i>${escape(label)}`
export function panel(s,ui){
  const {tab,index,end}=ui,a=s.actors[index],full=s.actors.length>=maxActors
  const picker='<div class="sc-pick">'+s.actors.map(({state,hidden},i)=>`<button data-person="${i}" ${pressed(i===index)} class="${hidden?'sc-dim':''}">${chip(i,state.name)}</button>`).join('')+'</div>'
  const endpoints=target=>'<div class="chips sc-ends"><button data-end="0" '+pressed(!end)+'>Начало</button>'+icon(ArrowRight)+'<button data-end="1" '+pressed(end)+'>'+(target?tab===2&&s.roundTrip?'Середина':'Конец':'Добавить конец')+'</button>'+(target?command('scDropEnd','Убрать конечную точку',Trash2):'')+'</div>'
  if(tab===0){
    const cards=s.actors.map(({state,hidden,clip},i)=>{
      const label=clipsOf(state).find(c=>c.id===clip).label
      return `<div class="sc-card ${hidden?'sc-dim':''}" ${pressed(i===index)}><button data-person="${i}"><img src="${ui.portraits.get(state)||asset('thumbs/base'+state.base+'.webp')}" alt=""><span><b>${chip(i,state.name)}</b><small>${escape(label)}</small></span></button>
        <button data-visible="${i}" title="${hidden?'Показать':'Скрыть'}" aria-label="${hidden?'Показать':'Скрыть'}">${icon(hidden?EyeOff:Eye)}</button></div>`
    }).join('')
    return section('Состав · '+s.actors.length+' / '+maxActors,'<div class="sc-list">'+cards+'</div><div class="chips sc-actions">'+
      '<button id="scAdd" '+(full?'disabled':'')+'>'+icon(Plus)+'Добавить</button>'+command('scCopy','Дублировать',Copy,full)+
      '<button id="scReplace">Заменить</button>'+command('scRemove','Убрать из сцены',Trash2,s.actors.length===1)+'</div>')+
      section('Положение',endpoints(a.to)+sliders(end&&a.to?a.to:a.from,'x z y yaw scale'))+
      (s.actors.length>1?section('Расстановка',options('layout',-1,['В ряд','Полукруг','Лицом к лицу'])+hint('Расстановка заменит позиции и маршруты всех героев.')):'')+
      section('Проект','<button id="scNew" class="outline">Новая сцена из редактора</button>'+hint('Текущую сцену можно вернуть кнопкой отмены.'))
  }
  if(tab===1)return section('Движение героя',picker+
      '<select aria-label="Движение героя" id="scClip">'+clipsOf(a.state).map(c=>`<option value="${c.id}" ${c.id===a.clip?'selected':''}>${escape(c.label)}${c.duration?' · '+c.duration.toFixed(2)+' с':''}</option>`).join('')+'</select>'+
      (a.clip!=='Neutral'?check('loop','Повторять клип',a.loop)+sliders(a,'speed offset delay'):sliders(a,'delay'))+
      hint('Задержка сдвигает старт клипа и движение по маршруту. До старта герой виден в начальной фазе.'))+
      section('Вся сцена',sliders(s,'seconds')+check('repeat','Повторять сцену',s.loop))
  if(tab===2)return section('Формат',options('format',s.look.format,formats.map(x=>x.join(':'))))+
    section('Камера',endpoints(s.end)+(s.end?check('roundTrip','Вернуться к началу во второй половине',s.roundTrip):'')+sliders(end&&s.end?s.end:s.camera,'angle pitch zoom pan level')+
      '<button id="scReset" class="outline">Общий план</button>'+hint('Перетаскивайте фон для поворота камеры. Колесо меняет масштаб. Между двумя ракурсами камера движется плавно.'))
  return section('Окружение','<div class="scenes photo-scenes">'+scenes.map((label,i)=>
    `<button data-sc-option="scene" data-index="${i}" data-photo-bg="${i}" ${pressed(s.look.scene===i)}><i></i>${label}</button>`).join('')+'</div>')+
    section('Свет','<div class="photo-lights">'+lights.map(([name,az,,, ,key,rim],i)=>
      `<button data-sc-option="light" data-index="${i}" ${pressed(s.look.light===i)}><i style="--key:${key};--rim:${rim};--source:${50+az*.39}%"></i>${name}</button>`).join('')+'</div>')+
    section('Настройки',sliders(s.look,([0,1,4,5].includes(s.look.scene)?'blur ':'')+(s.look.scene===8?'':'shade shadow ')+'rim'))
}
