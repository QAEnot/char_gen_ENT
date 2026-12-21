import assert from 'node:assert/strict'
export default async function(p){
  const stats=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {sampleMotion}=await import('/src/motion.js')
    const {initial}=await import('/src/data.js')
    const {footMatrix,lowest}=await import('/src/support.js')
    const c=new Character(),rows=[]
    for(const legs of [-25,56,125]){
      const s={...initial,legs,weapon:legs===56?0:10,hair:legs===56?8:9,head:100-legs,shoulders:legs,fatAmount:70,muscleVolume:85}
      await c.set(s)
      const motion=c.rig.motion
      const mesh=c.rig.body.children[0]
      const {skinIndex,skinWeight}=mesh.geometry.attributes
      const muscles=Object.values(motion.b).filter(j=>/_(Biceps|Calf)$/.test(j.name))
      for(const bone of muscles){
        const index=mesh.skeleton.bones.indexOf(bone)
        const valid=skinIndex.array.filter((v,j)=>v===index&&skinWeight.array[j]>.1)
        if(valid.length<8)throw Error('Missing weights '+bone.name+' '+valid.length)
      }
      for(const id of ['wave','idle','tired','summon','walk','run']){
        const gait=id==='walk'||id==='run'
        const scale=c.root.scale.y*1000
        let angle=0,previous,at,min=0,yMax=0,slide=0,slip=0,n=0,first,prev,repeat
        for(let i=0;i<=120;i++){
          sampleMotion(c,s,id,i/120)
          const q=motion.toes.flatMap(({foot})=>[foot,foot.parent,foot.parent.parent]).map(b=>b.quaternion.clone())
          if(previous)q.forEach((v,j)=>{
            const a=v.angleTo(previous[j])*180/Math.PI
            if(a>angle){angle=a;at=i+' '+j}
          })
          previous=q
          const feet=motion.toes.map(({foot})=>footMatrix(foot))
          if(!i)first=feet
          feet.forEach((m,j)=>{
            const {points}=motion.toes[j],{point,y}=lowest(m,points)
            min=Math.min(min,y*scale)
            if(!gait){
              slide=Math.max(slide,Math.hypot(m.elements[12]-first[j].elements[12],m.elements[14]-first[j].elements[14])*scale)
              yMax=Math.max(yMax,y*scale)
            }else if(prev&&y<.003&&lowest(prev[j],points).y<.003){
              const d=point.clone().applyMatrix4(m).sub(point.clone().applyMatrix4(prev[j]))
              slip+=Math.hypot(d.x,d.z-motion.contact[id].distance/120)*scale
              n++
            }
          })
          if(id==='walk')yMax=Math.max(yMax,scale*Math.min(...feet.map((m,j)=>lowest(m,motion.toes[j].points).y)))
          prev=feet
          if(i===41)repeat=Object.values(motion.b).map(b=>b.quaternion.clone())
        }
        c.root.rotation.y+=.8
        sampleMotion(c,s,id,41/120)
        const err=Math.max(...Object.values(motion.b).map((b,j)=>b.quaternion.angleTo(repeat[j])))
        if(err>1e-5)throw Error('Seek / rotation mismatch '+id+' '+err)
        rows.push({id,legs,peak:Math.round(angle),at,min:+min.toFixed(2),yMax:+yMax.toFixed(2),slide:+slide.toFixed(2),
          slip:n?+(slip/n).toFixed(2):0,n,travel:gait?Math.round(motion.contact[id].distance*scale):0})
      }
    }
    return rows
  })
  console.table(stats)
  for(const r of stats){
    assert.ok(r.peak<=9&&r.min> -1&&r.yMax<1&&r.slide<1,JSON.stringify(r))
    if(r.travel)assert.ok(r.travel>500&&r.n>22&&r.slip<4,JSON.stringify(r))
  }
}
