import assert from 'node:assert/strict'
import {initial} from '../src/data.js'

export default async function(p,fs){
  const read=k=>p.inputValue('[data-slider="'+k+'"]')
  const set=async (k,v)=>{
    await p.locator('[data-slider="'+k+'"]').evaluate((el,val)=>{
      el.value=val
      for(const event of ['input','change'])el.dispatchEvent(new Event(event,{bubbles:true}))
    },v)
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
  }
  const download=async ext=>{
    await p.click('#export')
    const [file]=await Promise.all([p.waitForEvent('download'),p.click('#'+ext)])
    return fs.readFileSync(await file.path())
  }
  const load=async data=>{
    await p.click('#open')
    await p.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden',timeout:3000})
  }
  const legacy={...initial}
  const keys=['bustSize','bustVolume','gluteSize','gluteVolume']
  for(const k of keys) delete legacy[k]
  await set('gluteSize',70)
  await set('gluteVolume',30)
  await set('bustSize',25)
  await set('bustVolume',75)
  await p.click('#undo')
  assert.equal(await read('bustVolume'),'50')
  await p.click('#redo')
  const json=JSON.parse(await download('json'))
  assert.equal(json.bustSize,25)
  assert.equal(json.bustVolume,75)
  await load(legacy)
  for(const k of keys)assert.equal(await read(k),'50')
  await load(json)
  assert.equal(await read('bustSize'),'25')
  assert.equal(await read('bustVolume'),'75')
  assert.equal(await read('gluteSize'),'70')
  assert.equal(await read('gluteVolume'),'30')
  await p.click('[data-reset^=bustSize]')
  await p.click('[data-reset^=hips]')
  for(const k of keys)assert.equal(await read(k),'50')

  // Read only exported positions. Separate changes must affect independent axes.
  const positions=async()=>{
    const b=await download('glb')
    const end=20+b.readUInt32LE(12)
    const a=JSON.parse(b.subarray(20,end))
    return a.meshes.flatMap(m=>m.primitives).map(prim=>{
      const attr=a.accessors[prim.attributes.POSITION], view=a.bufferViews[attr.bufferView]
      return new Float32Array(b.buffer,b.byteOffset+end+8+(view.byteOffset||0)+(attr.byteOffset||0),attr.count*3)
    })
  }
  for(let id=0;id<5;id++){
    await p.click('[data-key="base"][data-value="'+id+'"]')
    await p.waitForFunction(i=>document.querySelector('#rename span').textContent===i, (await p.getAttribute('[data-key="base"][data-value="'+id+'"]','title')))
    await p.waitForTimeout(500)
    const baseline=await positions()
    for(const k of keys){
      for(const value of [-25,125]){
        await set(k,value)
        const current=await positions()
        const diff=[0,0,0]
        for(const [j,mesh] of current.entries()){
          assert.equal(mesh.length,baseline[j].length)
          for(let i=0;i<mesh.length;i++){
            const delta=Math.abs(mesh[i]-baseline[j][i])
            assert.ok(Number.isFinite(delta))
            diff[i%3]=Math.max(diff[i%3],delta)
          }
        }
        if(k.endsWith('Size'))assert.ok(diff[0]>.005&&diff[1]>.002&&diff[2]<.001, diff.join())
        else assert.ok(diff[2]>.01&&diff[0]<.001&&diff[1]<.001,diff.join())
      }
      await set(k,50)
    }
    assert.deepEqual(await positions(),baseline)
    console.log('Outfit',id,'OK')
  }
}
