import assert from 'node:assert/strict'

export default async function(p,fs){
  p.setDefaultTimeout(16000)
  const click=q=>p.click(q)
  const closed=()=>p.waitForSelector('dialog',{state:'hidden'})
  const read=()=>p.evaluate(()=>[localStorage.getItem('nova-characters'),localStorage.getItem('nova-scenes')])
  const send=async data=>{
    await click('#open')
    await p.setInputFiles('#file',{name:'library.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  }
  const save=async name=>{
    await click('#save')
    await p.fill('form input',name)
    await click('form button')
    await closed()
  }
  await save('Лето')
  await save('__proto__')
  await click('#sceneMode')
  await p.waitForSelector('#scCanvas[data-ready]')
  await save('Площадь')
  const original=await read()
  const [characters,scenes]=original.map(x=>JSON.parse(x))
  await click('#editor')
  await click('#open')
  const [download]=await Promise.all([p.waitForEvent('download'),click('#backup')])
  const data=JSON.parse(fs.readFileSync(await download.path()))
  assert.deepEqual(data,{format:'NOVA-library',version:1,characters,scenes})
  await click('#close')
  await p.evaluate(()=>localStorage.clear())
  const invalid=structuredClone(data)
  invalid.scenes['Площадь'].actors[0].from.x=501
  await send(invalid)
  await closed()
  assert.deepEqual(await read(),[null,null])
  await send(data)
  await p.waitForSelector('#restore')
  await click('#close')
  assert.deepEqual(await read(),[null,null])
  await send(data)
  await p.waitForSelector('#restore')
  await p.evaluate(()=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(key,value){
      if(key==='nova-scenes'){
        Storage.prototype.setItem=write
        throw new DOMException('Full','QuotaExceededError')
      }
      return write.call(this,key,value)
    }
  })
  await click('#restore')
  await closed()
  assert.deepEqual(await read(),[null,null])
  await send(data)
  await p.waitForSelector('#restore')
  const newer={...characters['Лето'],height:181}
  const local=JSON.stringify({'Лето':newer,broken:null})
  await p.evaluate(text=>localStorage.setItem('nova-characters',text),local)
  await click('#restore')
  await closed()
  assert.deepEqual(await read(),[local,null])
  await send(data)
  assert.match(await p.textContent('#restore'),/2$/)
  await click('#restore')
  await p.waitForSelector('#backup')
  assert.equal(await p.locator('#saved button').count(),3)
  assert.match(await p.textContent('#saved'),/пропущены/)
  assert.deepEqual((await read()).map(x=>JSON.parse(x)),[{...characters,'Лето':newer,broken:null},scenes])
  await click('#close')
  await send(data)
  await p.getByText('Новых проектов нет.').waitFor()
  assert.equal(await p.locator('#restore').count(),0)
  await click('#close')
  await p.reload()
  await p.waitForSelector('#stage.ready')
  await click('#open')
  await p.locator('#saved button').filter({hasText:'Лето'}).click()
  assert.equal(await p.inputValue('[data-slider=height]'),'181')
  await click('#open')
  await p.locator('#saved button').filter({hasText:'Площадь'}).click()
  await p.waitForSelector('#scCanvas[data-ready]')
  assert.equal(await p.textContent('#scName'),'Площадь')
  console.log('Library export, validation, conflicts, quota rollback and reopening OK')
}
