import {fencingClip,rollTravel} from './fencing'

// Distances are in rig space, with forward mapped to world +Z by the
// editor's half-turn. The preview and GLB use the same phase and loop count.
export function travelRoute(clip,state){
  if(!clip)return null
  if(clip.id==='montage'){
    if(!clip.shots.some(s=>s.route))return null
    return {shots:clip.shots,frames:clip.frames}
  }
  const score=clip.id==='custom'?state.score:null
  const id=score?.base||clip.id,cycles=score?.cycles||1
  if(id==='walk'||id==='run')return {id,cycles}
  const combat=fencingClip(id)
  if(!combat)return null
  const parts=combat.parts||[combat]
  if(parts.some(a=>a.rollGuard))return {combat,cycles}
  if(parts.some(a=>a.step||a.id==='jab'||a.id==='withdraw'||a.id==='spearRetreat')){
    return {extract:true,cycles}
  }
  return null
}

export function travelAt(route,motion,t){
  if(route.shots){
    // Integrate forward velocity with the same smootherstep used by the
    // pose crossfade. Include completed segments when seeking backwards.
    const integral=x=>x**4*(2.5+x*(-3+x))
    return route.shots.reduce((sum,{score,start,fade,route:segment},i)=>{
      if(!segment||segment.extract)return sum
      const x=Math.max(0,Math.min(score.frames,t*route.frames-start))
      if(segment.combat)return sum+travelAt(segment,motion,x/score.frames)
      const enter=route.shots[i-1]?.fade||0
      const leave=Math.max(0,x-score.frames+fade)
      let frames=x
      if(enter)frames-=x<enter?x-enter*integral(x/enter):enter/2
      if(fade)frames-=fade*integral(leave/fade)
      return sum+(motion.contact?.[score.base]?.distance||0)*frames/score.frames*score.cycles
    },motion.shotShift||0)
  }
  const phase=t*route.cycles
  if(route.id)return (motion.contact?.[route.id]?.distance||0)*phase
  if(route.extract){
    const hips=motion.b.C_Hips
    return hips.userData.rest.z-hips.position.z
  }
  return Math.floor(phase)*rollTravel(route.combat,1)+rollTravel(route.combat,phase%1)
}
