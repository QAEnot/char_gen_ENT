import assert from 'node:assert/strict'
import {resolve} from 'node:path'

export default async function(p,fs){
  const dir=process.argv[4]||'.'
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
  const projects=['balance','portrait','wardrobe','montage','run','photo','sprites'].map(key=>read(resolve(dir,'NOVA-'+key+'.json')))
  const alpha=read('scripts/fixtures/alpha-run.json')
  const scene=read(resolve(dir,'NOVA-scene.json'))
  const backup={format:'NOVA-library',version:1,scenes:{[scene.name]:scene},characters:{}}
  for(const [index,project] of [alpha,...projects].entries()){
    const name='Проект '+index
    backup.characters[name]={...project,name}
  }
  await p.click('#open')
  await p.setInputFiles('#file',{name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))})
  await p.click('#restore',{timeout:10000})
  await p.waitForSelector('#backup')
  assert.equal(await p.locator('#saved button').count(),9)
  const [copy]=await Promise.all([p.waitForEvent('download'),p.click('#backup')])
  assert.deepEqual(read(await copy.path()),backup)
  await p.locator('#saved button').first().click()
  await p.waitForFunction(()=>Number(document.querySelector('#frame')?.value)>12,null,{timeout:10000})
  assert.equal(await p.inputValue('#baseClip'),'run')
  await p.click('#export')
  const [json]=await Promise.all([p.waitForEvent('download'),p.click('#json')])
  const restored=read(await json.path())
  assert.equal(restored.height,alpha.height)
  assert.equal(restored.hair,alpha.hair)
  assert.equal(restored.playback.id,alpha.playback.id)
  assert.equal(restored.score.base,alpha.score.base)
  assert.deepEqual(restored.score.lines,alpha.score.lines)
  console.log('Alpha run playback and eight bundled projects OK')
}
