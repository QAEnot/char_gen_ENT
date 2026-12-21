import assert from 'node:assert/strict'

// Use the same WebGL context across replacements and teardown. Compare
// Three's geometry, texture and program counters, independent of GPU speed.
export default async function(p,fs){
  const scene=JSON.parse(fs.readFileSync('NOVA-scene.json'))
  const results=await p.evaluate(async scene=>{
    const {Viewer}=await import('/src/view.js')
    const {createStage}=await import('/src/scene/render.js')
    const host=document.createElement('div')
    host.append(document.createElement('canvas'))
    const view=new Viewer(host),{renderer}=view
    const canvas=document.createElement('canvas'),stage=createStage(view)
    const memory=()=>({...renderer.info.memory,programs:renderer.info.programs.length})
    const samples=[]
    try{
      for(let i=0;i<4;i++){
        const s=structuredClone(scene)
        s.actors=s.actors.slice(0,2)
        await stage.prepare(s)
        stage.portraits(new WeakMap())
        stage.draw(canvas,s,i*15,540)
        const loaded=memory()
        s.actors[0].hidden=true
        stage.draw(canvas,s,80,540)
        s.actors=s.actors.slice(1)
        await stage.prepare(s)
        stage.draw(canvas,s,120,540)
        const reduced=memory()
        stage.dispose()
        // Release runs on the resolved model-loading promise.
        await Promise.resolve()
        samples.push({loaded,reduced,released:memory()})
      }
    }finally{
      renderer.dispose()
      renderer.forceContextLoss()
    }
    return samples
  },scene)
  console.log(results)
  for(const sample of results){
    assert.ok(sample.loaded.geometries>sample.reduced.geometries)
    assert.ok(sample.reduced.textures>0)
    assert.equal(sample.released.geometries,0)
    assert.equal(sample.released.textures,0)
    assert.equal(sample.released.programs,0)
  }
}
