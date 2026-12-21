import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {zipSync,unzipSync} from 'three/addons/libs/fflate.module.js'
import assert from 'node:assert/strict'

const examples=['run','balance','portrait','montage','wardrobe','outfit','photo','sprites','drawn','anime','motion','materials','styles','ren','run-preset','scene']
const hash=data=>createHash('sha256').update(data).digest('hex')

export function bundle(out,version){
  const files={'NOVA.html':readFileSync(join(out,'NOVA.html'))}
  for(const name of ['START.txt','NOVA-run.glb',...examples.map(key=>'NOVA-'+key+'.json')]){
    files[name]=readFileSync(name)
    if(name.endsWith('.json'))JSON.parse(files[name])
  }
  assert.equal(files['START.txt'].toString().split(/\r?\n/)[0],'NOVA '+version)
  assert.equal(JSON.parse(readFileSync('package-lock.json')).packages[''].version,version)
  const archive=zipSync(files,{level:6,mtime:new Date(2020,0,1)})
  const extracted=unzipSync(archive)
  const dir=join(out,'unpacked')
  mkdirSync(dir)
  for(const [name,data] of Object.entries(files)){
    assert.ok(data.equals(extracted[name]),name+' changed in ZIP')
    writeFileSync(join(dir,name),extracted[name])
  }
  return {dir,archive}
}

export function saveRelease({archive,dir},report){
  const base='NOVA-'+report.version
  const files={'NOVA.html':readFileSync(join(dir,'NOVA.html')),[base+'.zip']:archive}
  const manifest=Object.entries(files).map(([name,data])=>hash(data)+'  '+name+'\n').join('')
  mkdirSync('dist',{recursive:true})
  for(const [name,data] of Object.entries(files))writeFileSync(join('dist',name),data)
  writeFileSync(join('dist',base+'.sha256'),manifest)
  writeFileSync(join('dist',base+'-qa.json'),JSON.stringify({...report,zipSha256:hash(archive)},null,2))
  console.log('Release ready in dist/',base,manifest)
}
