import assert from 'node:assert/strict'
export default async function(p){
  const summary=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {malePreset,initial,styles}=await import('/src/data.js')
    const {ageSettings}=await import('/src/age.js')
    const {sampleMotion}=await import('/src/motion.js')
    const {footHeights}=await import('/src/support.js')
    const c=new Character()
    let maxError=0,poses=0
    const diff=(a,b)=>a.reduce((n,x,i)=>Math.max(n,Math.abs(x-b[i])),0)
    for(let i=0;i<10;i++){
      const s=i<5?{...initial,base:i,outfit:i,hair:i}:malePreset(i)
      await c.set(s)
      const g=c.face.face.children[0].geometry
      const attributes=[g.attributes.position,g.attributes.uv,...g.morphAttributes.position]
      const original=attributes.map(a=>a.array.slice())
      const b=c.rig.motion.b
      const pose=()=>{
        c.root.updateMatrixWorld(true)
        const result=Object.values(b).flatMap(j=>j.matrixWorld.elements)
        if(!result.every(Number.isFinite))throw Error('Nonfinite joint '+i)
        return result
      }
      const neutral=pose()
      for(const age of [18,40,65,85]){
        const v={...s,...ageSettings(age),expression:6,blush:30,mouth:53}
        c.apply(v)
        if(!attributes.every(a=>a.array.every(Number.isFinite)))throw Error('Nonfinite shape '+i)
        if(diff(attributes[0].array,original[0])<.0005)throw Error('No face change')
        for(const id of ['run','walk','wave','dance']){
          const seek=t=>{sampleMotion(c,v,id,t);return pose()}
          const a=seek(.3)
          seek(.69)
          const b=seek(.3)
          maxError=Math.max(maxError,diff(a,b))
          if(!footHeights(c.rig.motion).every(Number.isFinite))throw Error('Invalid support')
          poses++
        }
      }
      c.apply({...s,...ageSettings()})
      maxError=Math.max(maxError,diff(neutral,pose()))
      attributes.forEach((a,j)=>{maxError=Math.max(maxError,diff(original[j],a.array))})
    }
    for(let hair=0;hair<styles.length;hair++){
      const s={...initial,hair,hairColor:'#7946d1'}
      await c.set(s)
      const get=()=>{
        const entries=[]
        c.mount.traverse(o=>{
          if(o.isMesh&&(o.name==='HairLocks'||o.material.name.includes('Hair')))
            entries.push([o.material.map,o.material.color.getHex()])
        })
        return entries
      }
      const start=get()
      c.apply({...s,grayHair:72})
      if(!get().some(([map],j)=>map!==start[j][0]))throw Error('No gray hair '+hair)
      c.apply(s)
      if(!get().every(([map,color],j)=>map===start[j][0]&&color===start[j][1]))throw Error('Hair restore '+hair)
    }
    return {poses,maxError,hair:styles.length}
  })
  console.log(summary)
  assert.ok(summary.maxError<.00001)
}
