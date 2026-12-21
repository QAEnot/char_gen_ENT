import assert from 'node:assert/strict'
export default async function(p){
  const rows=await p.evaluate(async()=>{
    const {Viewer}=await import('/src/view.js')
    const {Character}=await import('/src/model.js')
    const {sampleMotion,library}=await import('/src/motion.js')
    const {initial}=await import('/src/data.js')
    const {footHeights}=await import('/src/support.js')
    const character=new Character(),rows=[]
    const view=Object.assign(Object.create(Viewer.prototype),{character,speed:1,loop:true,schedule(){}})
    for(const weapon of [7,8,9]){
      const s=view.state={...initial,weapon}
      await character.set(s)
      const motion=character.rig.motion,b=motion.b
      const roll=library.find(m=>m.rollGuard&&m.weapon===weapon)
      const shot=library.find(m=>m.weapon===weapon&&m.family==='attack')
      for(const start of [34,52,68]){
        view.motion=roll
        view.progress=start/roll.frames
        view.playing=start!==52
        sampleMotion(character,s,roll.id,view.progress)
        view.play(shot.id)
        let prev=b.C_Hips.quaternion.clone(),max=0,low=1,n=0
        while(view.blend&&n<90){
          if(start===34&&n===6)view.play(shot.id)
          view.progress+=1/60/shot.duration
          view.sample(1/60)
          max=Math.max(max,prev.angleTo(b.C_Hips.quaternion)*180/Math.PI)
          prev.copy(b.C_Hips.quaternion)
          low=Math.min(low,...footHeights(motion))
          n++
        }
        rows.push({weapon,start,n,max,low})
      }
    }
    return rows
  })
  console.table(rows)
  for(const row of rows)assert.ok(row.n<85&&row.max<15&&row.low>-.002,JSON.stringify(row))
}
