import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {inspectGLB} from '../src/glb.js'
export default async function(p,fs){
  const dir=process.argv[4]||'.',errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(20000)
  if(process.argv[3]==='portable'){
    await p.context().setOffline(true)
    if(dir!=='.')await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  }
  await p.waitForSelector('#stage.ready')
  const click=q=>p.click(q)
  const ready=async()=>{
    try{await p.waitForSelector('#scCanvas[data-ready]',{timeout:18000})}
    catch(e){console.error(await p.textContent('#notice'),await p.textContent('#scBusy'),errors);throw e}
  }
  const open=async(file,glb=false)=>{
    await click('#open')
    await p.setInputFiles(glb?'#glbFile':'#file',file)
    await p.waitForSelector('dialog',{state:'hidden',timeout:30000})
    await ready()
  }
  const save=async kind=>{
    await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:90000}),click('#scene'+kind)])
    const data=fs.readFileSync(await download.path())
    fs.writeFileSync('/tmp/NOVA-scene.'+kind,data)
    await ready()
    return data
  }
  await open(resolve(dir,'NOVA-scene.json'))
  await p.screenshot({path:'/tmp/sc-demo.png'})
  const json=JSON.parse(await save('json'))
  assert.equal(json.actors.length,3)
  const image=await save('png')
  assert.equal((await sharp(image).metadata()).width,1920)
  const seek=f=>p.locator('#scTime').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},f)
  await seek(json.seconds*60)
  const end=await save('png')
  assert.ok(end.equals(image),'End differs from start')
  await seek(0)
  const glb=await save('glb')
  const {project,json:g}=inspectGLB(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length))
  assert.equal(project.kind,'scene')
  assert.deepEqual(project.settings,json)
  assert.ok(g.meshes.length>30)
  await click('#editor')
  await open('/tmp/NOVA-scene.glb',true)
  const restored=await save('png')
  assert.ok(image.equals(restored),'PNG changed after reloading scene')
  await click('[data-sc-tab="1"]')
  await click('#scPlay')
  await p.waitForFunction(()=>+document.querySelector('#scTime').value>70)
  await click('#scPlay')
  await p.screenshot({path:'/tmp/sc-motion.png'})
  assert.deepEqual(errors,[])
  console.log('Offline scene roundtrip 3 actors, PNG, GLB and motion',g.meshes.length,glb.length)
}
