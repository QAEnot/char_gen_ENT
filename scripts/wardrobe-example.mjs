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
  const open=async key=>{
    await p.click('#open')
    await p.setInputFiles('#file',resolve(dir,'NOVA-'+key+'.json'))
    await p.waitForSelector('dialog',{state:'hidden'})
  }
  const save=async ext=>{
    await p.click('#export')
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:35000}),p.click('#'+ext)])
    const data=fs.readFileSync(await download.path())
    return ext==='json'?JSON.parse(data):JSON.parse(data.slice(20,20+data.readUInt32LE(12)))
  }
  await open('wardrobe')
  await p.click('[data-tab="3"]')
  await p.click('[data-rack="7"]')
  assert.equal(await p.locator('.look-row').count(),3)
  for(const id of [1,0,2])await p.click('[data-wear="'+id+'"]')
  await p.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('#panel img'),i=>i.decode())))
  const project=await save('json')
  assert.deepEqual(project,JSON.parse(fs.readFileSync(resolve(dir,'NOVA-wardrobe.json'))))
  await open('montage')
  await p.waitForSelector('[data-segment="2"]')
  const original=await save('json')
  await open('outfit')
  const look=JSON.parse(fs.readFileSync(resolve(dir,'NOVA-outfit.json')))
  assert.deepEqual(await save('json'),{...original,...look.outfit})
  await p.click('#studioPlay')
  await p.waitForFunction(()=>Number(document.querySelector('#frame').value)>10)
  await p.click('#studioPlay')
  const glb=await save('travel')
  const root=glb.nodes.find(n=>n.name==='NOVA')
  assert.deepEqual(root.extras.clips.map(c=>c.base),['walk','run','wave'])
  for(const name of ['NOVA_Boots','NOVA_Cuffs'])assert.ok(glb.nodes.some(n=>n.name===name&&'skin' in n))
  assert.deepEqual(errors,[])
  console.log('Offline wardrobe · three looks · outfit transfer to montage · root motion GLB OK')
}
