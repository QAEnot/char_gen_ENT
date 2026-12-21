import {ageSettings} from './age.js'
import {tailorDefaults,designSettings} from './atelier.js'
import {detailDefaults,presets} from './details.js'
import {layerDefaults} from './underwear.js'
import {collections,menswearStart} from './wardrobe.js'
export const names=['Акира','Рин','Юки','Рэй','Мэй','Рэн','Хару','Кай','Дайчи','Сора']
export const suits=['Орбита','Академия','Аврора','Ноктюрн','Лицей',...collections,'Стрит','Формал']
export const styles=['Пикси','Прямые','Хвост','Каре','Боб','Два хвоста','Пучки','Высокий хвост','Косы','Волны','Набок','Каскад','Пробор']
export const items=['Без деталей','Очки','Нимб','Ушки','Наушники','Серьги']
export const stances=['Спокойная','На бедре','Приветствие','Открытая','Вперёд','Т-поза']
export const jointDefaults={fabricMotion:75,softMotion:85,bustMotion:100,damping:52,rollL:0,rollR:0,bendL:0,bendR:0,gripL:15,gripR:15,fan:12,hairMotion:72}
export const physiqueDefaults={muscleVolume:0,muscleLength:50,fatAmount:0,fatDistribution:50}
export const initial={
  weapon:0,weaponColor:'#66faff',
  ...detailDefaults,...physiqueDefaults,...tailorDefaults,
  ...jointDefaults,...layerDefaults(),
  name:names[0],base:0,outfit:0,hair:0,item:0,pose:1,
  height:168,head:50,shoulders:50,bustSize:50,bustVolume:50,waist:42,hips:55,legs:56,arms:50,skin:'#ffffff',
  gluteSize:50,gluteVolume:50,
  bottom:0,bottomColor:'#ffffff',
  expression:0,emotion:80,smile:22,mouth:0,eyes:50,eyeSpace:50,jaw:50,iris:'#ffffff',
  length:50,volume:50,hairColor:'',cloth:'#ffffff',shoes:'#ffffff',
  size:50,offset:0,metal:'#8fefff',tilt:3,turn:13,nod:0,armsAngle:0,stance:4
}

// Neutral age is optional in character files created before 1.7.
export const editorInitial={...initial,...ageSettings()}
export const male=s=>s.base>=5
// Keep model IDs independent from the five character cards and garment IDs.
export const men=[
  {model:6,build:0,face:0,height:178,hair:11,hairColor:'#484469',iris:'#6dcbff',cloth:'#888ced',bottomColor:'#515578'},
  {model:7,build:1,face:1,height:182,hair:12,hairColor:'#ffe4b2',iris:'#8be6bf',item:1,metal:'#ffcb7c'},
  {model:7,build:2,face:2,height:187,hair:0,hairColor:'#dce4ff',skin:'#ffd8bd',iris:'#fd9c57',...designSettings(11),outfit:16,bottom:11,coatColor:'#454878',accent:'#83eeff'},
  {model:6,build:3,face:2,height:190,hair:11,hairColor:'#763e3b',skin:'#d39870',iris:'#f2b768',cloth:'#df6449',bottomColor:'#34364a',item:4,metal:'#ffc965'},
  {model:6,build:1,face:3,height:174,hair:12,hairColor:'#63baa9',iris:'#ab97ff',...designSettings(16),outfit:21,bottom:16,accent:'#79ffd8',item:5,metal:'#9dffed'}
]
export const faceSource=s=>men[s.base-5]?.model??s.base
export function malePreset(base){
  const {model,build,face,...look}=men[base-5]
  return {...initial,base,name:names[base],pose:0,stance:8,tilt:0,turn:5,smile:10,bustMotion:15,
    outfit:menswearStart+model-6,...presets.maleFigure[build].patch,...presets.malePortrait[face].patch,...look}
}
