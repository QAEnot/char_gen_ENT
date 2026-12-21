import {availableClips} from '../sprites/capture'
import {initial,names,malePreset} from '../data'
import {lightPreset,defaults} from '../photo-settings'

export const maxActors=4
export const limits={
  x:['Горизонталь',-500,500,' см'],z:['Глубина',-500,500,' см'],y:['Высота',-100,300,' см'],
  yaw:['Разворот',-180,180,'°'],scale:['Масштаб',50,160,'%'],
  speed:['Скорость',0,200,'%'],offset:['Начальная фаза',0,100,'%'],delay:['Задержка',0,300,' с',10],
  seconds:['Длительность',1,30,' с'],angle:['Поворот',-180,180,'°'],pitch:['Наклон',-35,65,'°'],
  zoom:['Приближение',25,350,'%'],pan:['По горизонтали',-400,400,' см'],level:['Высота цели',-50,350,' см'],
  blur:['Размытие',0,100,'%'],shade:['Яркость фона',25,150,'%'],shadow:['Тени',0,100,'%'],rim:['Контровой свет',0,200,'%']
}
export const camera={angle:0,pitch:6,zoom:100,pan:0,level:92}
export const transform={x:0,z:0,y:0,yaw:0,scale:100}
export const shots={format:3,size:1,scene:0,light:0,blur:16,shade:90,shadow:70,rim:65}
// The project of a cast member is immutable. Replacing the member supplies
// a new object, while moving it or sampling the timeline keeps this list.
const clipLists=new WeakMap()
export function clipsOf(state){
  if(!clipLists.has(state))clipLists.set(state,availableClips({state}).map(c=>c.id==='Neutral'?{...c,label:'Поза персонажа'}:c))
  return clipLists.get(state)
}
export function makeActor(state,playback){
  const c=clipsOf(state).find(c=>c.id===playback?.id)
  return {state,clip:c?.id||'Neutral',speed:Math.round((playback?.speed||1)*100),offset:Math.round((playback?.progress||0)*100),
    loop:playback?.loop!==false,delay:0,hidden:false,from:{...transform},to:null}
}
export const fresh=actor=>({format:'NOVA-scene',version:1,name:'Новая сцена',actors:[actor],seconds:6,frame:0,loop:true,roundTrip:false,
  camera:{...camera},end:null,look:{...shots}})
export function arrange(actors,layout){
  const n=actors.length
  return actors.map((a,i)=>{
    const t=i-(n-1)/2
    const pose=layout===0?{x:t*94,z:0,yaw:0}:layout===1?{x:t*110,z:-Math.abs(t)*55,yaw:-Math.sign(t)*25}:
      {x:t*140,z:0,yaw:-Math.sign(t)*78}
    return {...a,from:{...transform,...pose,x:Math.round(pose.x),z:Math.round(pose.z)},to:null}
  })
}
export function sampleCharacter(i){
  if(i>=5)return {...malePreset(i),turn:0}
  return {...initial,name:names[i],base:i,hair:[0,5,7,9,8][i],outfit:i,pose:[1,0,2,1,0][i],turn:0,tilt:0,
    height:[168,161,172,166,176][i]}
}
export function photoSettings(look){
  return {...defaults,...lightPreset(look.light),...look,halo:0,vignette:18}
}
export function interpolate(a,b,t){
  if(!b)return a
  return Object.fromEntries(Object.keys(a).map(k=>{
    let d=b[k]-a[k]
    if((k==='angle'||k==='yaw')&&Math.abs(d)>180)d-=360*Math.sign(d)
    return [k,a[k]+d*t]
  }))
}
export function evaluateScene(s,frame){
  const t=frame/(s.seconds*60)
  const k=s.roundTrip?1-Math.abs(2*t-1):t
  return {camera:interpolate(s.camera,s.end,k*k*(3-2*k)),actors:s.actors.map(a=>{
    const clip=clipsOf(a.state).find(c=>c.id===a.clip)
    const elapsed=Math.max(0,frame/60-a.delay/10)
    const phase=a.offset/100+(clip.duration?elapsed*a.speed/100/clip.duration:0)
    return {pose:interpolate(a.from,a.to,elapsed/Math.max(.001,s.seconds-a.delay/10)),
      progress:a.loop?phase%1:Math.min(1,phase)}
  })}
}

export function readScene(data,readCharacter){
  const check=ok=>{if(!ok)throw Error('Неверные данные сцены')}
  const integer=(n,min,max)=>{check(Number.isInteger(n)&&n>=min&&n<=max);return n}
  const bool=value=>{check(typeof value==='boolean');return value}
  const group=(input,example)=>Object.fromEntries(Object.keys(example).map(k=>{
    const [,lo,hi]=limits[k]||[null,0,({scene:8,light:5,format:5,size:3})[k]]
    return [k,integer(input[k],lo,hi)]
  }))
  check(data?.format==='NOVA-scene'&&data.version===1&&typeof data.name==='string'&&data.name.trim()&&data.name.length<=48)
  check(Array.isArray(data.actors)&&data.actors.length>0&&data.actors.length<=maxActors)
  const actors=data.actors.map(a=>{
    const state=readCharacter(a.state)
    check(clipsOf(state).some(c=>c.id===a.clip))
    return {state,clip:a.clip,...group(a,{speed:0,offset:0,delay:0}),loop:bool(a.loop),hidden:bool(a.hidden),
      from:group(a.from,transform),to:a.to==null?null:group(a.to,transform)}
  })
  const seconds=integer(data.seconds,1,30)
  return {format:data.format,version:1,name:data.name.trim(),actors,seconds,frame:integer(data.frame,0,seconds*60),
    loop:bool(data.loop),roundTrip:bool(data.roundTrip??false),camera:group(data.camera,camera),end:data.end==null?null:group(data.end,camera),look:group(data.look,shots)}
}
