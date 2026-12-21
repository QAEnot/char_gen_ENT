import assert from 'node:assert/strict'
export default async function(p){
  const report=await p.evaluate(async()=>{
    const {Viewer}=await import('/src/view.js'),{initial}=await import('/src/data.js')
    const {capture}=await import('/src/sprites/capture.js')
    const {plan,defaults,maps}=await import('/src/sprites/recipe.js')
    const parent=document.createElement('div')
    parent.innerHTML='<canvas></canvas><span id="zoomValue"></span>'
    const view=new Viewer(parent)
    const s={...initial,outfit:19,bottom:14,outer:3,weapon:1}
    await view.update(s)
    const p={...defaults,clips:['Neutral'],maps:Object.keys(maps)}
    const meta=plan(p,[{id:'Neutral',duration:0}])
    const c=capture(view,p,meta)
    c.measure(meta.frames[0])
    const buffers=c.render(meta.frames[0])
    const ids=new Set()
    for(let i=0;i<buffers.ids.length;i+=4)if(buffers.ids[i])ids.add(buffers.ids[i])
    c.restore();c.dispose()
    return {pixels: Object.fromEntries(Object.entries(buffers).map(([k,b])=>[k,b.filter(Boolean).length])),regions:[...new Set(c.regions.filter(r=>ids.has(r.id)).map(r=>r.region))],framing:c.framing()}
  })
  console.log(report)
  for(const name of ['skin','clothing','eyes','hair','weapon'])assert.ok(report.regions.includes(name),name)
  assert.ok(report.pixels.shadow>200&&report.pixels.normal>200)
}
