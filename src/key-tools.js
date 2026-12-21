import {emptyValues} from './keyframes'

export const keyId=(name,f)=>name+':'+f
export const locked=(score,name)=>!!score.settings?.[name]?.locked
export function withLine(score,name,line){
  const lines={...score.lines}
  if(line.length)lines[name]=line.slice().sort((a,b)=>a.f-b.f)
  else delete lines[name]
  return {...score,lines}
}
export function putKey(score,name,f,v,e,curve){
  const line=score.lines[name]||[],previous=line.find(p=>p.f===f)
  const keys=line.filter(p=>p!==previous)
  if(!keys.length&&f>0)keys.push({f:0,v:emptyValues(name),e:0})
  const key={f,v,e:e??previous?.e??0}
  if(key.e===6&&(curve||previous?.curve))key.curve=curve||previous.curve
  return withLine(score,name,[...keys,key])
}
export function retime(score,frames,cyclic=score.cyclic){
  const lines={}
  function convert(list,last){
    const moved=list.map(p=>({...p,f:Math.min(last,Math.round(p.f*frames/score.frames))}))
    return moved.some((p,i)=>i&&moved[i-1].f===p.f)?null:moved
  }
  for(const [name,line] of Object.entries(score.lines)){
    const moved=convert(line,frames-Number(cyclic))
    if(!moved)return null
    lines[name]=moved
  }
  const result={...score,frames,lines,cyclic}
  if(score.markers){
    result.markers=convert(score.markers,frames)
    if(!result.markers)return null
  }
  return result
}
export function pointsOf(score,selection){
  const points=[]
  for(const [name,keys] of Object.entries(score.lines)){
    for(const key of keys)if(selection.has(keyId(name,key.f)))points.push({name,key})
  }
  return points
}
// Remove sources before testing destinations, so a group can slide through
// its own old slots. Any conflict cancels the entire operation.
export function transformKeys(score,points,project,copy=false){
  if(points.some(p=>locked(score,p.name)))return null
  const lines=new Map(),selection=new Set()
  for(const {name,key} of points){
    if(!lines.has(name))lines.set(name,new Map((score.lines[name]||[]).map(p=>[p.f,p])))
    if(!copy)lines.get(name).delete(key.f)
  }
  if(project)for(const {name,key} of points){
    const f=project(key.f),line=lines.get(name)
    if(f<0||f>score.frames-Number(score.cyclic)||line.has(f))return null
    line.set(f,{...key,f})
    selection.add(keyId(name,f))
  }
  for(const [name,line] of lines)score=withLine(score,name,[...line.values()])
  return {score,selection}
}
