import {tailorDefaults} from './atelier.js'
import {detailDefaults} from './details.js'
import {layerDefaults} from './underwear.js'
import {collections} from './wardrobe.js'
export const names=['Акира','Рин','Юки','Рэй','Мэй']
export const suits=['Орбита','Академия','Аврора','Ноктюрн','Лицей',...collections]
export const styles=['Пикси','Прямые','Хвост','Каре','Боб','Два хвоста','Пучки','Высокий хвост','Косы','Волны','Набок']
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
