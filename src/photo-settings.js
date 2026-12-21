export const formats=[[4,5],[1,1],[9,16],[16,9],[3,2],[2,3]]
export const sizes=[1280,1920,2560,3840]
export function dimensions({format,size}){
  const [w,h]=formats[format],scale=sizes[size]/Math.max(w,h)
  return [Math.round(w*scale),Math.round(h*scale)]
}
export const lights=[
  ['Мягкий',-32,32,90,100,'#ffe7df','#c4bcff',65,72],
  ['Закат',51,18,119,76,'#ffb979','#ff865e',123,44],
  ['Луна',-66,42,99,66,'#b7d9ff','#80bfff',130,55],
  ['Неон',64,14,126,60,'#ff87cc','#53e9ff',145,29],
  ['Драма',-83,24,128,40,'#ffdfbd','#ecabff',90,12],
  ['Пленэр',23,57,104,97,'#fff6d2','#eeffbb',57,60]
]
export function lightPreset(i){
  const [,azimuth,elevation,key,fill,keyColor,rimColor,rim,softness]=lights[i]
  return {azimuth,elevation,key,fill,keyColor,rimColor,rim,softness}
}
export const scenes=['Закат','Сумерки','Студия','Светлый','Лес','Пляж','Градиент','Цвет','Без фона']
export const optics=['Орто','35 мм','50 мм','85 мм','135 мм']
export const shots=['В рост','По пояс','Портрет']
export const ranges={
  zoom:['Масштаб',35,300,'%'],yaw:['Поворот',-180,180,'°'],pitch:['Высота камеры',-60,60,'°'],roll:['Наклон кадра',-45,45,'°'],
  panX:['По горизонтали',-100,100,'%'],panY:['По вертикали',-100,100,'%'],
  azimuth:['Направление',-180,180,'°'],elevation:['Высота света',-45,90,'°'],key:['Основной свет',0,200,'%'],
  fill:['Заполнение',0,180,'%'],rim:['Контровой свет',0,200,'%'],softness:['Мягкость теней',0,100,'%'],
  blur:['Размытие фона',0,100,'%'],shade:['Яркость фона',25,150,'%'],shadow:['Тень под ногами',0,100,'%'],
  exposure:['Экспозиция',-20,20,' EV'],contrast:['Контраст',45,160,'%'],saturation:['Насыщенность',0,180,'%'],
  halo:['Свечение',0,100,'%'],line:['Толщина контура',0,100,'%'],vignette:['Виньетка',0,100,'%']
}
export const defaults={
  format:0,size:1,shot:0,lens:3,zoom:100,yaw:-15,pitch:0,roll:0,panX:0,panY:0,
  ...lightPreset(0),scene:0,backColor:'#524687',secondColor:'#f6acbc',blur:16,shade:90,shadow:50,
  exposure:0,contrast:100,saturation:100,halo:12,line:0,lineColor:'#251730',vignette:24
}
const lengths={scene:scenes.length,lens:optics.length,format:formats.length,size:sizes.length,shot:shots.length}
export function readPhoto(input){
  if(input==null)return null
  const p={}
  for(const [k,value] of Object.entries(defaults)){
    const x=input[k]
    if(typeof value==='string'){
      if(typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x))throw Error(k)
    }else{
      const [,min,max]=ranges[k]||['',0,lengths[k]-1]
      if(!Number.isInteger(x)||x<min||x>max)throw Error(k)
    }
    p[k]=x
  }
  return p
}
