export const maps={surface_id:'Поверхности',depth:'Глубина',normal:'Нормали',material_id:'Материалы',emission:'Свечение',shadow:'Тень'}
export const defaults={
  width:96,height:96,fps:12,directions:1,angle:0,oversample:3,style:'pixel',outline:1,protect:true,
  headScale:100,handScale:100,hipScale:100,stabilize:true,clean:true,bands:false,mode:'automatic',limit:32,colors:['#211c38','#403c68','#7362ad','#ad97e9','#dad0ff','#feecdb','#f3b39c','#a86579','#5ff5ed','#319bb9','#e04569','#ffffff'],
  locked:[],ramps:{skin:[],hair:[],clothing:[]},maps:[],clips:[],start:0,end:100,layout:'trimmed',texture:1024,sequence:true,patches:{}
}
export const asColor=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s)
export const limits={headScale:[85,160],handScale:[85,145],hipScale:[85,115],width:[16,512],height:[16,512],fps:[1,60],angle:[-180,180],oversample:[1,4],outline:[0,2],limit:[2,256],start:[0,99],end:[1,100]}
const options={cycle:['auto','loop','once'],directions:[1,4,8],style:['pixel','pbr'],mode:['fixed','limited','automatic'],layout:['trimmed','grid','sequence'],texture:[64,128,256,512,1024,2048,4096]}
export function readSprites(input){
  if(input==null)return null
  const p={...defaults}
  const ensure=ok=>{if(!ok)throw Error('Недопустимый параметр спрайта')}
  const list=(a,max,test)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(test)
  for(const key in defaults){
    const value=input[key]??defaults[key]
    if(limits[key])ensure(Number.isInteger(value)&&value>=limits[key][0]&&value<=limits[key][1])
    if(options[key])ensure(options[key].includes(value))
    if(typeof defaults[key]==='boolean')ensure(typeof value==='boolean')
    p[key]=value
  }
  ensure(p.start<p.end&&list(p.clips,8,id=>typeof id==='string'&&/^[\w.:+-]{1,120}$/.test(id)))
  ensure(list(p.maps,6,k=>Object.hasOwn(maps,k))&&(!p.maps.length||p.style==='pixel'&&p.oversample>=2))
  ensure(Array.isArray(p.colors)&&p.colors.length>0&&p.colors.length<=256&&p.colors.every(asColor))
  const valid=i=>Number.isInteger(i)&&i>=0&&i<p.colors.length
  ensure(list(p.locked,p.limit,valid))
  p.ramps=Object.fromEntries(Object.keys(defaults.ramps).map(k=>{
    const ids=p.ramps[k]
    ensure(list(ids,256,valid))
    return [k,ids]
  }))
  const patches={}
  let cells=0
  ensure(typeof p.patches==='object'&&!Array.isArray(p.patches))
  for(const [key,edits] of Object.entries(p.patches)){
    ensure(/^[\da-f]{64}$/.test(key))
    for(const [index,color] of Object.entries(edits)){
      ensure(++cells<=65536&&/^\d{1,6}$/.test(index)&&+index<512*512&&(color===null||asColor(color)))
    }
    patches[key]=edits
  }
  p.patches=patches
  // Keep old projects byte-compatible when no GLB override is set.
  if(input.cycle!=null){
    ensure(options.cycle.includes(input.cycle))
    p.cycle=input.cycle
  }
  return p
}
export function plan(p,available){
  const frames=[],clips=[],directions=Array.from({length:p.directions},(_,i)=>(360+p.angle+360*i/p.directions)%360)
  const pixels=p.width*p.height
  if(!p.clips.length)throw Error('Выберите позу или клип')
  for(const id of p.clips){
    const c=available.find(c=>c.id===id)
    if(!c)throw Error('Клип недоступен. Проверьте оружие и монтаж.')
    const seconds=c.duration*(p.end-p.start)/100,start=c.duration*p.start/100
    const override=id.startsWith('glb_')&&p.cycle&&p.cycle!=='auto'
    const loop=(override?p.cycle==='loop':!!c.loop)&&p.start===0&&p.end===100
    const n=Math.max(1,Math.ceil(seconds*p.fps-.00001))
    if(!Number.isFinite(n)||n*p.directions>4096)throw Error('Слишком длинный клип. Уменьшите диапазон или частоту кадров.')
    const times=Array.from({length:n},(_,i)=>i/p.fps)
    if(seconds&&!loop)times.push(seconds)
    clips.push({id,loop,length_seconds:seconds,start_seconds:start,frames_per_direction:times.length,...(id.startsWith('glb_')?{name:c.label}:{})})
    for(const direction_deg of directions)for(const [frame_index,t] of times.entries()){
      const duration=(times[frame_index+1]??seconds)-t
      frames.push({clip:id,direction_deg,frame_index,sample_time_seconds:start+t,duration_ms:1000*(duration||1/p.fps),progress:c.duration?(start+t)/c.duration:0})
    }
    const total=pixels*frames.length
    if(frames.length>4096||total>16*1024**2||total*p.oversample**2>128*1024**2||total*(16+4*p.maps.length)>256*1024**2)
      throw Error('Слишком много кадров. Уменьшите FPS, размер, сглаживание или число направлений.')
  }
  return {frames,clips,directions,pivot:[Math.round(p.width*.5),Math.round(p.height*.86)]}
}
