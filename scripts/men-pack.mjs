import {malePreset} from '../src/data.js'
import {inspectGLB} from '../src/glb.js'
import {zipSync,unzipSync} from 'three/addons/libs/fflate.module.js'
import assert from 'node:assert/strict'

// Export through the same file dialog as the editor, including editable
// settings and a sampled animation with the bound character in each GLB.
export default async function(p,fs){
  p.setDefaultTimeout(45000)
  const files={'credits.txt':fs.readFileSync('public/credits.txt')}
  const names=['Ren','Haru','Kai','Daichi','Sora']
  const actions=['wave','walk','idle','run','dance']
  const open=async(name,buffer,glb)=>{
    await p.click('#open')
    await p.setInputFiles(glb?'#glbFile':'#file',{name,buffer,mimeType:glb?'model/gltf-binary':'application/json'})
    await p.waitForSelector('dialog',{state:'hidden'})
    await p.waitForSelector('#seek')
  }
  const save=async id=>{
    await p.click('#export')
    const [download]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)])
    return fs.readFileSync(await download.path())
  }
  for(const [i,name] of names.entries()){
    const s=malePreset(i+5),id=actions[i]
    files[name+'.json']=Buffer.from(JSON.stringify(s,null,2)+'\n')
    const settings={...s,playback:{id,weapon:0,speed:1,loop:true,progress:0,playing:false}}
    await open(name+'.json',Buffer.from(JSON.stringify(settings)),false)
    const glb=await save('projectGLB')
    const {json,project}=inspectGLB(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength))
    assert.deepEqual(project.settings,settings)
    assert.equal(json.animations[0].name,id)
    assert.ok(json.skins.length>=2)
    assert.ok(json.nodes.some(n=>n.name==='J_Bip_R_Index3'))
    assert.ok(json.nodes.some(n=>n.name==='J_Bip_C_Head'))
    if(i===0)assert.ok(json.animations[0].channels.some(c=>json.nodes[c.target.node].name==='J_Sec_L_HoodString2'))
    files[name+'.glb']=glb
    console.log(name,id,glb.length)
  }
  for(const name of names.toReversed()){
    await open(name+'.glb',files[name+'.glb'],true)
    const saved=JSON.parse(await save('json'))
    const {playback,...s}=saved
    assert.deepEqual(s,JSON.parse(files[name+'.json']))
    assert.equal(playback.id,actions[names.indexOf(name)])
  }
  const version=JSON.parse(fs.readFileSync('package.json')).version
  const destination='dist/NOVA-'+version+'-men.zip'
  files['START.txt']=Buffer.from('NOVA '+version+' · Мужские персонажи\n\n'+
    'Откройте JSON в редакторе для настройки персонажа в спокойной позе.\n'+
    'GLB содержит 3D-модель, скелет, клип и настройки проекта. Через «Открыть GLB» в NOVA можно вернуться к редактированию. Для просмотра движения нажмите ▶.\n\n'+
    'Ren — приветствие\nHaru — ходьба\nKai — покой\nDaichi — бег\nSora — танец\n')
  const archive=zipSync(files,{level:6,mtime:new Date(2020,0,1)})
  const extracted=unzipSync(archive)
  for(const [key,data] of Object.entries(files))assert.ok(data.equals(extracted[key]))
  fs.mkdirSync('dist',{recursive:true})
  fs.writeFileSync(destination,archive)
  console.log(destination,archive.length)
}
