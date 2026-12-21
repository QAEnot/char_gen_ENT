import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
export default async function(p,fs){
  const dir=process.argv[4]||'.',errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(10000)
  await p.context().setOffline(true)
  if(dir!=='.')await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  await p.waitForSelector('#stage.ready')
  await p.click('#open')
  await p.setInputFiles('#file',resolve(dir,'NOVA-montage.json'))
  await p.waitForSelector('[data-segment="2"]')
  await p.waitForFunction(()=>document.querySelector('#frame')?.value==='0')
  await p.click('#studioPlay')
  await p.waitForFunction(()=>Number(document.querySelector('#frame').value)>10)
  await p.click('#studioPlay')
  assert.equal(await p.locator('[data-shot]').count(),3)
  await p.click('#export')
  const [file]=await Promise.all([p.waitForEvent('download',{timeout:35000}),p.click('#travel')])
  const data=fs.readFileSync(await file.path())
  const glb=JSON.parse(data.slice(20,20+data.readUInt32LE(12)))
  const root=glb.nodes.find(n=>n.name==='NOVA')
  assert.deepEqual(root.extras.clips.map(c=>c.base),['walk','run','wave'])
  assert.equal(root.extras.clips.at(-1).end,7.3)
  assert.equal(glb.animations[0].name,'montage')
  assert.deepEqual(errors,[])
  fs.writeFileSync('/tmp/NOVA-montage.glb',data)
  console.log('Offline · 3 shots · 7.3s · animated GLB and metadata OK')
}
