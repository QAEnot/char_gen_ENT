import assert from 'node:assert/strict'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
export default async function(p,fs){
  const dir=process.argv[4]||'.',errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(11000)
  if(process.argv[3]==='portable'){
    await p.context().setOffline(true)
    if(dir!=='.')await p.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
  }
  await p.waitForSelector('#stage.ready')
  const click=q=>p.click(q)
  const part=n=>click('[data-sprite-tab="'+n+'"]')
  const choice=(k,v)=>click(`[data-sp-choice="${k}"][data-val="${v}"]`)
  const open=async data=>{
    await click('#open')
    await p.setInputFiles('#file',typeof data==='string'?resolve(dir,'NOVA-'+data+'.json'):{name:'sprite.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await p.waitForSelector('dialog',{state:'hidden'})
    await p.waitForTimeout(320)
  }
  const save=async ext=>{
    if(ext==='json')await click('#export')
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:65000}),click('#'+ext)])
    const data=fs.readFileSync(await download.path())
    return ext==='json'?JSON.parse(data):data
  }
  const ready=async()=>{
    try{await p.waitForSelector('#spCanvas[data-key]',{timeout:50000})}
    catch(e){console.log(await p.textContent('#spStatus'),errors);throw e}
  }
  const snap=async n=>{
    await p.waitForTimeout(200)
    await p.screenshot({path:'/tmp/sp-'+n+'.png'})
    assert.equal(await p.evaluate(()=>document.body.scrollWidth-innerWidth),0)
    assert.equal(await p.evaluate(()=>document.querySelector('#spPanel').scrollWidth-document.querySelector('#spPanel').clientWidth),0)
  }
  await open('wardrobe')
  await click('#spriteMode')
  await ready()
  await snap('initial')
  await p.fill('[data-sp-number=headScale]','129')
  await p.locator('[data-sp-number=headScale]').press('Enter')
  await click('[data-resolution="64"]')
  await choice('directions',4)
  await part(1)
  await p.fill('[data-sp-number=fps]','4')
  await p.locator('[data-sp-number=fps]').press('Enter')
  await p.locator('[data-sp-number=fps]').blur()
  await click('[data-sp-clip=walk]')
  await part(4)
  for(const name of ['surface_id','depth','normal','emission','material_id','shadow'])await click('[data-flag="'+name+'"]')
  await ready()
  await p.selectOption('#spLayer','normal')
  await snap('normals')
  await p.selectOption('#spLayer','color')
  assert.equal(await p.textContent('#spCounter'),'1 / 5')
  await click('[data-direction="1"]')
  await click('#spNext')
  await part(3)
  await snap('palette')
  await click('[data-direction="0"]')
  await snap('front')
  await click('[data-direction="1"]')
  const project=await save('json')
  assert.deepEqual(project.sprites.clips,['Neutral','walk'])
  fs.writeFileSync('/tmp/NOVA-sprites.json',JSON.stringify(project,null,2))
  const zip=await save('spExport')
  fs.writeFileSync('/tmp/NOVA-sprites.zip',zip)
  const files=unzipSync(zip)
  const manifest=JSON.parse(new TextDecoder().decode(files['sprites.json']))
  assert.equal(manifest.frames.length,24)
  assert.equal(manifest.recipe.maps.length,6)
  assert.equal(manifest.metadata.palette.colors.length,32)
  await sharp(files['sheet_000.png']).resize({width:980,kernel:'nearest'}).png().toFile('/tmp/sp-atlas.png')
  console.log('Atlas',zip.length,manifest.frames.length)
  await part(5)
  await click('#spGrid')
  await click('[data-brush="1"]')
  const target=await p.locator('#spCanvas').evaluate(c=>{
    const pix=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    for(let i=3;i<pix.length;i+=4)if(pix[i])return [(i>>2)%c.width,Math.floor((i>>2)/c.width)]
  })
  const box=await p.locator('#spCanvas').boundingBox()
  await p.mouse.click(box.x+(target[0]+.5)*box.width/64,box.y+(target[1]+.5)*box.height/64)
  const read=()=>p.locator('#spCanvas').evaluate((c,[x,y])=>c.getContext('2d').getImageData(x,y,1,1).data[3],target)
  assert.equal(await read(),0)
  await click('#undo')
  assert.equal(await read(),255)
  await click('#redo')
  assert.equal(await read(),0)
  await snap('edits')
  const modified=await save('json')
  assert.equal(Object.keys(modified.sprites.patches).length,1)
  await open(modified)
  await click('#spriteMode')
  await ready()
  await p.selectOption('#spClip','1')
  await click('[data-direction="1"]')
  if(await p.textContent('#spCounter')!=='2 / 5')await click('#spNext')
  assert.equal(await read(),0)
  await part(6)
  await choice('layout','grid')
  await choice('texture',128)
  const grid=unzipSync(await save('spExport'))
  assert.ok(grid['sheet_005.png'])
  await choice('layout','sequence')
  const sequence=unzipSync(await save('spExport'))
  assert.ok(sequence['frame_0023.png']&&!sequence['sheet_000.png'])
  for(const [width,height] of [[1280,720],[1024,768],[761,660],[640,560],[390,844],[320,670]]){
    await p.setViewportSize({width,height})
    await snap(width)
  }
  await click('#photoMode')
  await p.waitForSelector('#shotCanvas[data-ready]')
  await click('#editor')
  await p.waitForSelector('#stage.ready')
  assert.deepEqual(errors,[])
  console.log('Sprites OK')
}
