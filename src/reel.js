import {travelRoute} from './travel'
import {fencingClip} from './fencing'
import {readScore} from './keyframes'

// Keep the open clip at state.score for single-clip projects and tools.
// Neighbours never duplicate the active score in project files or history.
export const maxClips=12
export const clipsOf=state=>[...(state.reel?.before||[]),state.score,...(state.reel?.after||[])]
export const activeIndex=state=>state.reel?.before.length||0
export const selectClip=(clips,i)=>({score:clips[i],reel:{before:clips.slice(0,i),after:clips.slice(i+1)}})
export const weaponOf=state=>clipsOf(state).map(s=>fencingClip(s?.base)?.weapon).find(Boolean)
export function readReel(reel,score,motions){
  if(!reel)return null
  const {before,after}=reel
  if(!score||!Array.isArray(before)||!Array.isArray(after)||before.length+after.length>=maxClips)throw Error('reel')
  const parse=s=>{
    if(!s)throw Error('blank clip')
    return readScore(s,motions)
  }
  const clips=[...before.map(parse),score,...after.map(parse)]
  const weapons=new Set(clips.map(s=>fencingClip(s.base)?.weapon).filter(Boolean))
  if(weapons.size>1)throw Error('mixed weapons')
  return selectClip(clips,before.length).reel
}

// Bound each overlap by half of either shot. Protect the inverted part
// of a shoulder roll even in a shortened or repeated attack series.
function margin(score){
  const combat=fencingClip(score.base)
  const roll=combat&&(combat.parts||[combat]).some(m=>m.rollGuard)
  return Math.floor(roll?score.frames*10/(combat.frames*score.cycles):score.frames/2)
}
export const maxMix=(a,b)=>a&&b?Math.min(60,margin(a),margin(b)):0
const cache=new WeakMap()
export function layout(state){
  if(cache.has(state))return cache.get(state)
  let frames=0
  const clips=clipsOf(state)
  const shots=clips.map((score,i)=>{
    const fade=Math.min(score.fade??12,maxMix(score,clips[i+1]))
    const start=frames,end=start+score.frames
    frames=end-fade
    return {start,end,fade,score,i,route:travelRoute({id:'custom'},{score})}
  })
  const plan={shots,frames,id:'montage',duration:frames/60,label:'Монтаж',
    combat:!!weaponOf(state),floating:clips.some(s=>s.base==='levitate')}
  cache.set(state,plan)
  return plan
}
export function shotAt(plan,frame){
  const first=plan.shots.find(s=>s.end>frame)||plan.shots.at(-1)
  const second=plan.shots[first.i+1]
  const u=second&&frame>second.start&&first.fade?(frame-second.start)/first.fade:0
  const mix=u*u*u*(10+u*(6*u-15))
  return {first,second,mix}
}
