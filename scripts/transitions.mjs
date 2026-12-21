import assert from 'node:assert/strict'
export default async function(p){
  const rows=await p.evaluate(async()=>{
    const {Viewer}=await import('/src/view.js')
    const {Character}=await import('/src/model.js')
    const {sampleMotion,library}=await import('/src/motion.js')
    const {initial}=await import('/src/data.js')
    const {footMatrix,lowest}=await import('/src/support.js')
    const character=new Character(),rows=[]
    const view=Object.assign(Object.create(Viewer.prototype),{character,speed:1,loop:true,schedule(){}})
    const feet=()=>character.rig.motion.toes.map(({foot,points})=>lowest(footMatrix(foot),points).y)
    for(const [a,b,weapon] of [['walk','run',0],['run','walk',0],['walk','idle',0],['wave','tired',0],['dance','walk',0],['walk','wave',2],['wave','lunge',1],['idle','levitate',0]]){
      let shaft=0,min=0,float=0,peak=0,seam=0
      for(const legs of [-25,56,125]){
        const s=view.state={...initial,legs,weapon,hair:8}
        await character.set(s)
        const {b:bones}=character.rig.motion
        for(const phase of [.05,.32,.54,.79]){
          view.motion=library.find(m=>m.id===a)
          view.progress=phase
          view.playing=true
          sampleMotion(character,s,a,phase)
          view.play(b)
          let prev
          for(let i=0;i<24;i++){
            const dt=i?1/60:0
            view.progress=(view.progress+dt/view.motion.duration)%1
            view.sample(dt)
            if(weapon===2){
              const tip=character.props[0].getObjectByName('SpearFoot')
              tip.updateWorldMatrix(true,false)
              const e=tip.matrixWorld.elements
              shaft=Math.min(shaft,1000*(e[13]-.7115*e[5]))
            }
            const ground=Math.min(...feet())*1000
            min=Math.min(min,ground)
            if(!['run','levitate','dance'].includes(a)&&!['run','levitate'].includes(b))float=Math.max(float,ground)
            const y=bones.C_Hips.position.y
            if(prev!==undefined)peak=Math.max(peak,Math.abs(y-prev)*1000)
            prev=y
          }
          const q=Object.values(bones).map(j=>j.quaternion.clone())
          sampleMotion(character,s,b,view.progress)
          seam=Math.max(seam,...Object.values(bones).map((j,i)=>j.quaternion.angleTo(q[i])))
        }
      }
      rows.push({a,b,weapon,shaft:Math.round(shaft),min:+min.toFixed(2),float:+float.toFixed(2),peak:+peak.toFixed(2),seam})
    }
    return rows
  })
  console.table(rows)
  for(const r of rows)assert.ok(r.shaft>=-1&&r.min> -1&&r.peak<32&&r.float<2&&r.seam<1e-5,JSON.stringify(r))
}
