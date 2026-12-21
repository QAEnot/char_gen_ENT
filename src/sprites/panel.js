import {createElement,Frame,Clapperboard,WandSparkles,Palette,Layers,Brush,Package,Lock,LockOpen} from 'lucide'
import {maps,limits} from './recipe.js'

export const icon=name=>createElement(name,{width:'20',height:'20','stroke-width':1.8}).outerHTML
const names=['Кадр','Клипы','Стиль','Цвета','Карты','Правки','Вывод']
export const tabs=[Frame,Clapperboard,WandSparkles,Palette,Layers,Brush,Package].map((sym,i)=>
  `<button data-sprite-tab="${i}">${icon(sym)}${names[i]}</button>`).join('')
const section=(title,html)=>`<section><h2>${title}</h2>${html}</section>`
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const note=t=>`<p class="sp-note">${t}</p>`
const pressed=x=>'aria-pressed="'+x+'"'
const check=(id,title,active,disabled=false)=>`<label class="sp-check"><input type="checkbox" data-flag="${id}" ${active?'checked':''} ${disabled?'disabled':''}>${title}</label>`
const swatch=(color,index,action,selected=false)=>`<button style="--sw:${color}" title="${color}" aria-label="${color}" ${pressed(selected)} data-${action}="${index}"></button>`
const groups={skin:'Кожа',hair:'Волосы',clothing:'Одежда'}

export function spritePanel(p,part,clips,result,ui){
  const pixel=p.style==='pixel'
  const number=(k,title)=>`<label>${title}<input type="number" data-sp-number="${k}" min="${limits[k][0]}" max="${limits[k][1]}" value="${p[k]}"></label>`
  const choices=(k,options)=>`<div class="chips">${options.map(item=>{
    const [value,name]=Array.isArray(item)?item:[item,item]
    return `<button data-sp-choice="${k}" data-val="${value}" ${pressed((p[k]??(k==='cycle'?'auto':null))===value)}>${name}</button>`
  }).join('')}</div>`
  const toggle=(k,label)=>check(k,label,p[k])
  const size=()=>`<div class="sp-fields">${number('width','Ширина')}${number('height','Высота')}</div>`
  const palette=result?.colors||[]
  if(part===0)return section('Модель',`<div class="sp-source"><strong>${escape(ui.external||'Персонаж NOVA')}</strong><button class="outline" id="spImport">Открыть GLB</button></div>`+
    (ui.external?'<button class="outline" id="spNative">Вернуться к персонажу NOVA</button>':ui.last?'<button class="outline" id="spLast">Вернуться к '+escape(ui.last)+'</button>':''))+
    section('Размер спрайта',`<div class="chips">${[32,48,64,96,128,256,512].map(n=>`<button data-resolution="${n}" ${pressed(p.width===n&&p.height===n)}>${n}</button>`).join('')}</div>`+size())+
    section('Направления',choices('directions',[[1,'Один ракурс'],[4,'4 стороны'],[8,'8 сторон']])+
      `<div class="sp-fields">${number('angle','Начальный угол, °')}${number('fps','Кадров в секунду')}</div>`)+
    section('Качество',choices('oversample',[[1,'1×'],[2,'2×'],[3,'3×'],[4,'4×']])+note('Для каждого пикселя берётся до 16 образцов. Камера и точка опоры общие для всех клипов.'))+
    (ui.external?'':section('Пропорции спрайта',`<div class="sp-fields">${number('headScale','Голова, %')}${number('handScale','Кисти, %')}${number('hipScale','Бёдра, %')}</div>`+note('Эти настройки применяются только при подготовке спрайтов.')))+
    section('Режим',choices('style',[['pixel','Пиксельный'],['pbr','Полный цвет']]))
  if(part===1)return section('Диапазон анимации',`<div class="sp-fields">${number('start','Начало, %')}${number('end','Конец, %')}${number('fps','Кадров/с')}</div>`)+
    (ui.external?section('Повтор клипов',choices('cycle',[['auto','Авто'],['loop','Цикл'],['once','Один раз']])+note('В режиме «Авто» метки Loop и Cycle в названии задают цикл. Для полного цикла последний кадр исключается.')):'')+
    section('Движения · '+p.clips.length+' / 8',`<div class="sp-clips">${clips.map(c=>`<button data-sp-clip="${c.id}" ${pressed(p.clips.includes(c.id))}><b>${p.clips.includes(c.id)?p.clips.indexOf(c.id)+1:'+'}</b>${escape(c.label)}<small>${c.duration?c.duration.toFixed(2)+' с':'1 кадр'}</small></button>`).join('')}</div>`+note(ui.external?'Движения загружены из GLB. Выбор задаёт порядок в атласе.':'Выбор задаёт порядок в атласе. Для боевых приёмов сначала экипируйте оружие.'))
  if(part===2)return section('Режим',choices('style',[['pixel','Пиксельный'],['pbr','Полный цвет']]))+
    (pixel?section('Внутренний контур',choices('outline',[[0,'Без контура'],[1,'1 пиксель'],[2,'2 пикселя']]))+
    section('Обработка пикселей',toggle('protect','Сохранять глаза и тонкое оружие')+toggle('clean','Убирать одиночные пиксели')+toggle('stabilize','Сглаживать мерцание между кадрами')+toggle('bands','Объединять близкие оттенки')+note('Стабилизация работает внутри одного клипа и ракурса. Соседние кадры учитываются только на устойчивых участках поверхности.')):
    note('Полноцветный рендер сохраняет освещение NOVA и сглаженные края. Палитры, контуры и карты доступны в пиксельном режиме.'))
  if(part===3){
    if(!pixel)return note('Выберите пиксельный режим во вкладке «Стиль».')
    const fixed=p.mode==='fixed',zone=ui.zone
    const base=section('Палитра',choices('mode',[['automatic','Авто'],['limited','С опорными'],['fixed','Фиксированная']])+
      (!fixed?`<div class="sp-fields">${number('limit','Лимит цветов')}</div>`+note(p.mode==='limited'?'К выбранным цветам добавляются оттенки персонажа.':'Палитра общая для всех ракурсов. Закрепите нужные цвета замком.'):'')+
      (!fixed&&palette.length?`<div class="sp-swatches">${palette.map((c,i)=>swatch(c,i,'sample')).join('')}</div><button class="outline" id="fixPalette">Зафиксировать · ${palette.length} цветов</button>`:''))
    const edit=section('Образцы · '+p.colors.length,`<div class="sp-swatches">${p.colors.map((c,i)=>swatch(c,i,'swatch',i===ui.index)).join('')}</div>
      <div class="sp-paint"><input id="swatchColor" type="color" aria-label="Цвет образца" value="${p.colors[ui.index]}"><span>${p.colors[ui.index]}</span>
      <button id="lockColor" title="Закрепить цвет" ${pressed(p.locked.includes(ui.index))}>${icon(p.locked.includes(ui.index)?Lock:LockOpen)}</button>
      <button id="addColor" title="Добавить цвет">+</button><button id="removeColor" title="Удалить цвет">−</button></div>
      <div class="chips"><button id="importPalette">Открыть палитру</button><button id="exportPalette">Скачать JSON</button></div>`)
    return base+edit+(fixed?section('Палитры областей',`<div class="chips">${Object.entries(groups).map(([k,v])=>`<button data-zone="${k}" ${pressed(k===zone)}>${v}</button>`).join('')}</div><div class="sp-swatches">${p.colors.map((c,i)=>swatch(c,i,'ramp',p.ramps[zone].includes(i))).join('')}</div>`+note('Выберите минимум два оттенка для области. Без ограничений используется вся палитра.')):'')
  }
  if(part===4)return section('Дополнительные карты',Object.entries(maps).map(([k,v])=>check(k,v,p.maps.includes(k),!pixel||p.oversample<2)).join('')+
    (!pixel||p.oversample<2?'<button class="outline" id="enableMaps">Включить пиксели и 2×</button>':note('Для просмотра выберите слой над кадром. Карты сохраняются вместе с цветными кадрами. Для тени камера наклоняется на 12°.')))
  if(part===5)return section('Пиксельный редактор',`<div class="chips">${['Кисть','Ластик','Пипетка','Вернуть'].map((n,i)=>`<button data-brush="${i}" ${pressed(ui.brush===i)}>${n}</button>`).join('')}</div>`+
      (pixel?`<div class="sp-swatches">${palette.map((c,i)=>swatch(c,i,'ink',c===ui.ink)).join('')}</div>`:`<input type="color" id="inkColor" aria-label="Цвет кисти" value="${ui.ink}">`)+
      note('Рисуйте на увеличенном кадре. Правки сохраняются в проекте и применяются при совпадении исходного кадра.'+(p.maps.length?' С картами рисовать можно только в пределах исходного силуэта.':''))+
      '<button class="outline" id="resetPixels">Сбросить правки кадра</button>')
  return section('Настройки спрайтов','<div class="chips"><button id="spReadPreset">Открыть JSON</button><button id="spWritePreset">Скачать JSON</button></div>'+note('Можно открыть настройки NOVA, рецепт T069 или sprites.json из атласа.'))+
    section('Упаковка',choices('layout',[['trimmed','Обрезка'],['grid','Сетка'],['sequence','По кадрам']])+
    (p.layout!=='sequence'?toggle('sequence','Добавить PNG каждого кадра')+note(p.layout==='trimmed'?'Прозрачные поля обрезаются. Смещения, размеры и точки опоры записываются в sprites.json.':'Все ячейки имеют исходный размер спрайта.'):'') )+
    (p.layout!=='sequence'?section('Размер страницы до',choices('texture',[64,128,256,512,1024,2048,4096])):'')+
    section('Файлы','<button class="outline" id="currentPng">Скачать текущий слой · PNG</button>'+(pixel?'<button class="outline" id="clipGif">Клип в выбранном ракурсе · GIF</button>':'')+note('В ZIP входят выбранные PNG и sprites.json. Проект для продолжения работы сохраняется отдельно через «Экспорт».'))
}
