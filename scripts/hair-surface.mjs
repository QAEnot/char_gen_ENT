import assert from 'node:assert/strict'
export default async function(p){
  const rows=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {bodyCapsules,clearHair,penetration}=await import('/src/collisions.js')
    const c=new Character(),rows=[]
    for(const hair of [5,7,8,9]){
      const prefix='NOVA_'+(hair===8?'Braids':hair===9?'Waves':'Locks')+'_'
      let before=0,after=0,peak=0,total=0
      for(const size of [-25,50,125]){
        const s={...initial,hair,shoulders:size,head:100-size,muscleVolume:80,fatAmount:85,length:125}
        await c.set(s)
        const {b}=c.rig.motion
        const mesh=c.root.getObjectByName('HairLocks')
        const v=b.C_Hips.position.clone()
        const points=mesh.geometry.attributes.position
        const capsules=bodyCapsules(b,s,true)
        function measure(){
          c.root.updateMatrixWorld(true)
          let sum=0
          for(let i=4;i<points.count;i+=19){
            if(points.getY(i)>0)continue
            mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
            const overlap=Math.max(...capsules.map(c=>penetration(v,c,0)))
            sum+=overlap
            total++
          }
          return sum
        }
        let prev
        for(let i=0;i<30;i++){
          for(const side of ['L','R']){
            for(let j=0;j<4;j++)b[prefix+side+j].quaternion.identity()
            b[prefix+side+'0'].rotateX(.02*i)
          }
          before+=measure()
          clearHair(b,s)
          after+=measure()
          const qs=Object.keys(b).filter(k=>k.startsWith(prefix)).map(k=>b[k].quaternion.clone())
          if(prev)peak=Math.max(peak,...qs.map((q,j)=>q.angleTo(prev[j])))
          prev=qs
        }
      }
      rows.push({hair,total:total/2,before:+before.toFixed(2),after:+after.toFixed(2),peak:+(peak*180/Math.PI).toFixed(2)})
    }
    return rows
  })
  console.table(rows)
  for(const r of rows)assert.ok(r.after<r.before*.5&&r.peak<8,JSON.stringify(r))
}
