export default async function(p){
  await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {library,sampleMotion}=await import('/src/motion.js')
    const {seriesClip}=await import('/src/fencing.js')
    const {makeScore,customClip}=await import('/src/keyframes.js')
    const {exportMotion,canTravel}=await import('/src/export-motion.js')
    const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const c=new Character(),find=id=>library.find(m=>m.id===id)
    const score=makeScore(find('run'))
    score.cycles=2
    const roll=library.find(m=>m.weapon===7&&m.rollGuard)
    const shot=library.find(m=>m.weapon===7&&m.family==='attack')
    const combo=seriesClip([roll.id,shot.id,roll.id])
    if(canTravel(find('wave'),initial))throw Error('Stationary clip')
    for(const clip of [find('walk'),customClip(score),combo,...['lunge','spearLunge','jab','clawLunge','knifeDrop'].map(find)]){
      const s={...initial,score,weapon:clip.weapon||0,hair:9,muscleVolume:85}
      await c.set(s)
      sampleMotion(c,s,clip.id,.3)
      const blob=await exportMotion(c,s,clip,1.5,true)
      const {animations:[anim]}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
      if(clip.id==='walk'){
        for(const name of ['R_Calf','L_Biceps']){
          const track=anim.tracks.find(t=>t.name==='NOVA_'+name+'.scale')
          if(!track||Math.max(...track.values)<1.001)throw Error('Missing muscle response '+name)
        }
      }
      const track=anim.tracks.find(t=>t.name==='NOVA.position')
      if(!track||Math.abs(track.times.at(-1)-clip.duration/1.5)>1e-5)throw Error('Root time')
      const values=track.values.filter((_,i)=>i%3===2)
      const max=Math.max(...values),last=values.at(-1)
      console.log(clip.id,max,last)
      const step=clip.weapon<=5
      const travel=step?0:clip===combo?3.8:
        clip.id==='walk'?c.rig.motion.contact.walk.distance:2*c.rig.motion.contact.run.distance
      if(!(max>(step?.045:.25)&&Math.abs(values[0])<.0001&&Math.abs(last-travel*c.root.scale.z)<.0001))throw Error('Root distance')
      if(!step&&values.some((v,i)=>i&&v<values[i-1]))throw Error('Backtracking')
    }
  })
}
