import assert from 'node:assert/strict'
export default async function(p){
  const cases=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {bodyCapsules,clearHair,penetration}=await import('/src/collisions.js')
    const c=new Character(),rows=[]
    for(const hair of [8,9]){
      const waves=hair===9
      for(const size of [-25,50,125]){
        const s={...initial,hair,shoulders:size,head:100-size,muscleVolume:80,fatAmount:85}
        await c.set(s)
        const {b}=c.rig.motion
        const base=waves?'NOVA_Waves_R':'NOVA_Braids_R'
        const scale=c.root.scale.y
        const caps=bodyCapsules(b,s,true)
        function depth(){
          let total=0
          for(let i=0;i<3;i++){
            // Sample between strand centres and the outer side of a lock.
            for(const x of waves?[.04,.10]:[.10]){
              const pt=b[base+i].localToWorld(b.C_Hips.position.clone().set(x,waves?-.122:-.095,waves?.073:.14))
              total+=Math.max(...caps.map(c=>penetration(pt,c,.022*scale)))
            }
          }
          return total/scale*1000
        }
        let start=0,end=0
        for(let angle=.1;angle<.56;angle+=.05){
          for(let i=0;i<4;i++)b[base+i].quaternion.identity()
          b[base+'0'].rotateX(angle)
          start+=depth()
          clearHair(b,s)
          end+=depth()
        }
        rows.push({hair,size,before:Math.round(start),after:Math.round(end)})
      }
    }
    return rows
  })
  console.table(cases)
  for(const row of cases)assert.ok(row.before>0&&row.after<row.before,JSON.stringify(row))
}
