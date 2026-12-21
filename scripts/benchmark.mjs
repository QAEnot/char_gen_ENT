import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

// Fixed viewport and input trace, with an explicit GPU readback at the end of each run.
export default async function(p,fs){
  const dir=process.argv[4]||'dist'
  const target=process.argv[4]?resolve(dir,'NOVA.html'):process.env.NOVA_TEST_HTML||resolve(dir,'NOVA.html')
  const offline=process.argv[3]==='portable'
  if(offline)await p.context().setOffline(true)
  await p.setViewportSize({width:1280,height:800})
  await p.addInitScript(()=>{
    window.stats={uploads:0,passes:0,draws:0,blits:0,pixels:0}
    const wrap=(proto,k,measure)=>{
      const fn=proto[k]
      proto[k]=function(...args){measure(this,args);return fn.apply(this,args)}
    }
    const gl=WebGL2RenderingContext.prototype
    wrap(gl,'bufferSubData',(_,a)=>stats.uploads+=a[2].byteLength||0)
    wrap(gl,'clear',()=>stats.passes++)
    wrap(gl,'drawElements',()=>stats.draws++)
    wrap(CanvasRenderingContext2D.prototype,'drawImage',(_,a)=>{stats.blits++;stats.pixels+=a[0].width*a[0].height})
  })
  if(offline)await p.goto(pathToFileURL(target).href)
  else await p.reload()
  await p.waitForSelector('#stage.ready')
  await p.evaluate(()=>document.fonts.ready)
  const metrics={version:await p.title()}
  const measure=async(kind,count,burst=1)=>{
    const data=await p.evaluate(async({kind,count,burst})=>{
      const wait=()=>new Promise(r=>requestAnimationFrame(r))
      const scene=kind==='scene'
      const canvas=document.querySelector(scene?'#scCanvas':'#stage canvas')
      const input=document.querySelector(scene?'#scTime':'[data-slider="'+kind+'"]')
      if(!input)throw Error('Missing input '+kind)
      function value(n){
        input.value=n
        input.dispatchEvent(new Event('input',{bubbles:true}))
      }
      value(scene?3:40)
      await wait();await wait()
      canvas.toDataURL()
      for(const k of Object.keys(stats))stats[k]=0
      const start=performance.now()
      for(let i=0;i<count;i++){
        for(let j=0;j<burst;j++)value(scene?10+i*burst+j:20+(i*burst+j)%65)
        await wait()
      }
      input.dispatchEvent(new Event('change',{bubbles:true}))
      await wait();await wait()
      const image=canvas.toDataURL()
      return {ms:Math.round(performance.now()-start),...stats,image}
    },{kind,count,burst})
    const {image,...result}=data
    fs.writeFileSync('/tmp/nova-bench-'+kind+'.png',Buffer.from(image.split(',')[1],'base64'))
    assert.ok(result.draws>0)
    metrics[kind]=result
  }
  await p.click('[data-tab="1"]')
  await measure('smile',24)
  await p.click('#open')
  await p.setInputFiles('#file',resolve('NOVA-scene.json'))
  await p.waitForSelector('#scCanvas[data-ready]')
  await measure('scene',12,3)
  const v=metrics.version.split(' ')[1]
  assert.match(v,/^\d+\.\d+\.\d+$/)
  fs.writeFileSync('/tmp/nova-benchmark-'+v+'.json',JSON.stringify(metrics,null,2))
  console.log(metrics)
  if(!process.argv[4]){
    assert.equal(metrics.smile.uploads,0,'Expression edit uploaded mesh data')
    assert.ok(metrics.scene.passes<=12,'Repeated renders while scrubbing')
    assert.ok(metrics.scene.blits<=24,'Redundant scene canvas copies')
  }
}
