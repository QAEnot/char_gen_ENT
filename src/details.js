// The same neutral values drive resets, migration and the preset boundaries.
export const bodyDetails={
  neckLength:'Длина шеи',neckWidth:'Толщина шеи',torsoLength:'Длина корпуса',
  ribWidth:'Ширина грудной клетки',ribDepth:'Глубина грудной клетки',belly:'Объём живота',
  bustLift:'Высота груди',bustSpacing:'Расстояние между грудями',gluteLift:'Высота ягодиц',
  upperArm:'Обхват руки выше локтя',forearm:'Обхват предплечья',thigh:'Обхват бедра',calf:'Обхват икры'
}
export const faceDetails={
  faceWidth:'Ширина лица',faceLength:'Длина лица',cheekbones:'Скулы',cheeks:'Полнота щёк',
  chinWidth:'Ширина подбородка',chinLength:'Длина подбородка',earSize:'Размер ушей',
  eyeWidth:'Ширина глаз',eyeLevel:'Высота глаз',eyeTilt:'Наклон уголков',
  browLevel:'Высота бровей',browTilt:'Изгиб бровей',browWidth:'Толщина бровей',
  noseLevel:'Высота носа',noseWidth:'Ширина носа',noseDepth:'Выступ носа',
  mouthWidth:'Ширина рта',mouthLevel:'Высота рта',lipCurve:'Уголки губ'
}
const neutral=keys=>Object.fromEntries(keys.map(k=>[k,50]))
export const detailDefaults={
  ...neutral([...Object.keys(bodyDetails),...Object.keys(faceDetails)]),
  irisSize:50,lookX:0,lookY:0,splitIris:0,irisRight:'#ffffff',
  blush:0,freckles:0,lipTint:0,makeupColor:'#dc5474'
}
const outline=neutral([...Object.keys(faceDetails),'eyes','eyeSpace','jaw','irisSize'])
const build={...neutral([...Object.keys(bodyDetails),'head','shoulders','bustSize','bustVolume','hips','gluteSize','gluteVolume','legs','arms']),waist:42,hips:55,legs:56,muscleVolume:0,muscleLength:50,fatAmount:0,fatDistribution:50}
function variants(defaults,list){
  return list.map(([name,values])=>({name,patch:{...defaults,...values}}))
}
export const presets={
  portrait:variants(outline,[
    ['Базовое',{}],
    ['Мягкое',{faceWidth:66,faceLength:29,cheeks:86,jaw:55,chinLength:31,eyes:87,eyeTilt:31,eyeSpace:65,irisSize:69,browLevel:69,noseDepth:26,mouthWidth:39,lipCurve:72}],
    ['Острое',{faceWidth:37,cheekbones:71,jaw:28,chinWidth:33,chinLength:61,eyes:32,eyeWidth:69,eyeTilt:88,irisSize:39,browTilt:75,browLevel:40,noseDepth:68,mouthWidth:67,lipCurve:62}],
    ['Строгое',{faceLength:78,jaw:73,chinWidth:79,eyes:17,eyeSpace:39,eyeLevel:61,browLevel:27,browWidth:91,browTilt:74,noseDepth:85,noseWidth:67,mouthLevel:35,lipCurve:23}]
  ]),
  figure:variants(build,[
    ['Базовая',{}],
    ['Стройная',{head:41,neckLength:77,neckWidth:27,shoulders:35,waist:27,hips:41,legs:91,arms:65,thigh:26,calf:27,ribWidth:35,bustSize:38,torsoLength:58}],
    ['Атлетичная',{shoulders:93,neckWidth:63,ribWidth:71,waist:45,upperArm:71,forearm:66,thigh:72,calf:64,muscleVolume:75,muscleLength:62,bustSize:42,gluteLift:69}],
    ['Округлая',{shoulders:48,ribDepth:58,hips:84,thigh:66,waist:49,bustSize:68,bustVolume:65,gluteVolume:67,fatAmount:64,fatDistribution:82,belly:66}]
  ])
}

// A neutral pectoral field is the men's native bind shape. Use the same
// persisted slider keys so clips, saved poses and the sculpt tools stay shared.
const maleBuild={...build,hips:49,waist:52,legs:50,fatDistribution:15,shoulders:55}
presets.maleFigure=variants(maleBuild,[
  ['Среднее',{muscleVolume:18,fatAmount:12}],
  ['Стройное',{head:46,neckLength:63,neckWidth:40,shoulders:39,waist:37,hips:38,legs:62,ribWidth:39,thigh:39,calf:42,muscleVolume:14}],
  ['Атлет',{head:45,shoulders:78,neckWidth:64,ribWidth:69,ribDepth:57,upperArm:73,forearm:66,muscleVolume:72,muscleLength:63,waist:40,thigh:61,calf:60,bustVolume:61}],
  ['Мощное',{head:44,shoulders:87,neckWidth:78,neckLength:37,waist:71,ribWidth:78,ribDepth:68,legs:42,thigh:70,calf:67,upperArm:78,forearm:71,muscleVolume:64,fatAmount:42,belly:61,bustSize:60}]
])
presets.malePortrait=variants(outline,[
  ['Базовое',{jaw:60,chinWidth:60,browWidth:63}],
  ['Тонкое',{faceWidth:38,cheeks:36,faceLength:67,chinLength:59,eyeWidth:60,eyeTilt:68,browTilt:62,noseDepth:63}],
  ['Угловатое',{faceLength:64,jaw:78,chinWidth:83,cheekbones:77,cheeks:33,eyes:28,eyeTilt:70,browWidth:90,browLevel:35,browTilt:68,noseWidth:63,noseDepth:75,mouthWidth:66}],
  ['Мягкое',{faceWidth:60,faceLength:41,cheeks:66,jaw:51,chinWidth:54,eyes:62,eyeTilt:41,irisSize:55,browWidth:69,mouthWidth:57,lipCurve:70}]
])
