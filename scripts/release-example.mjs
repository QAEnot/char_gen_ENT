import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// Import on a cold model cache. Loading the same avatar twice can hide
// a race between the first animation frame and asynchronous model loading.
export default async function(page){
  const dir=process.argv[4]
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.context().setOffline(true)
  if(dir){
    await page.goto(pathToFileURL(resolve(dir,'NOVA.html')).href)
    await page.waitForSelector('#stage.ready')
  }
  await page.click('#open')
  await page.setInputFiles('#file',resolve(dir||'.','NOVA-run.json'))
  await page.waitForSelector('dialog',{state:'hidden'})
  await page.waitForFunction(()=>Number(document.querySelector('#frame')?.value)>12,null,{timeout:10000})
  assert.equal(await page.inputValue('#baseClip'),'run')
  assert.deepEqual(errors,[])
  console.log('Offline example playback OK')
}
