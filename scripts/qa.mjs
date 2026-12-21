import {build,createServer} from 'vite'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {bundle,saveRelease} from './release.mjs'

const release=process.argv.includes('--release')
const full=release||process.argv.includes('--full')
const useExamples=new Set(['drawn-ui','portrait-sprites','temporal-ui','materials-ui','profiles-ui','men-ui','compatibility','release-example','sprite-example','scene-example','wardrobe-example','montage-example','interchange-demo','photo-ui','balance-ui','scene-sequence'])
let packaged
const smoke=['library','compatibility','flow','release-example','benchmark','photo-ui','sprite-example','scene-example','stability']
const more=[
  'drawn-ui','portrait-sprites','temporal-ui','materials-ui','profiles-ui','men-ui','age-ui','montage-example','wardrobe-example','portrait-ui','proportions','physique-controls','slider-ranges','hand-controls','wardrobe','underwear','atelier-ui',
  'animation-tabs','playback','weapon-ui','armed-ui','attack-ui','attack-ui defense','attack-ui spear','attack-ui boxing',
  'attack-ui claws','attack-ui knives','ranged-ui','rig-ui','studio','balance-ui','montage-ui','sky',
  'sprite-motion','sprite-ui','interchange','interchange-demo','scene-ui','scene-sequence'
]
const dev=[
  'check-rigs','men-rigs','age-rig','sculpt','dynamics','kinematics','detail-rig','joints','physics','balance','montage',
  'root-motion','roll-transition','limits','transitions','physique','bust-motion','neck','elbow','knife-grip','resources'
]
const version=JSON.parse(readFileSync('package.json','utf8')).version
const out=mkdtempSync(join(tmpdir(),'nova-test-'))
const exec=promisify(execFile)
const rows=[],start=Date.now()
const env={...process.env,NOVA_TEST_HTML:join(out,'NOVA.html')}
async function run(name,args){
  const before=Date.now()
  let error=''
  try{
    await exec(process.execPath,args,{env,timeout:300000,maxBuffer:4*1024**2})
  }catch(e){
    error=(e.stderr||e.stdout||e.message).slice(-2600)
    process.exitCode=1
  }
  const elapsed=Date.now()-before
  rows.push({name,ms:elapsed,passed:!error,...(error?{error}:{})})
  console.log(error?'FAIL':'PASS',name,(elapsed/1000).toFixed(1)+'s')
  if(error)console.error(error)
}
async function group(cases,portable){
  const jobs=cases.slice()
  async function next(){
    while(jobs.length){
      const name=jobs.shift(),[test,...args]=name.split(' ')
      if(packaged&&useExamples.has(test))args.push(packaged.dir)
      await run(name,['scripts/check.mjs',test,...(portable?['portable']:[]),...args])
    }
  }
  await Promise.all([next(),next()])
}
let server
try{
  // Build into an isolated folder so tests never replace a release or use a stale HTML file.
  await build({logLevel:'error',build:{outDir:out,emptyOutDir:false}})
  await exec(process.execPath,['scripts/portable.mjs',out])
  if(!readFileSync(env.NOVA_TEST_HTML,'utf8').includes('<title>NOVA '+version+' '))throw Error('Incorrect portable version')
  if(release){
    packaged=bundle(out,version)
    env.NOVA_TEST_HTML=join(packaged.dir,'NOVA.html')
  }
  await group(full?[...smoke,...more]:smoke,true)
  const bundles=['sprite-example','sprite-ui','sprite-motion','interchange-demo'].map((name,i)=>
    rows.some(r=>r.name===name&&r.passed)?'/tmp/NOVA-'+['sprite-demo','sprites','armed','run-sprites'][i]+'.zip':null)
  if(rows.some(r=>r.name==='drawn-ui'&&r.passed))bundles.push('/tmp/NOVA-drawn.zip','/tmp/NOVA-drawn-maps.zip')
  if(rows.some(r=>r.name==='portrait-sprites'&&r.passed))bundles.push('/tmp/NOVA-anime.zip','/tmp/NOVA-anime-maps.zip')
  if(rows.some(r=>r.name==='temporal-ui'&&r.passed))bundles.push('/tmp/NOVA-motion.zip','/tmp/NOVA-motion-maps.zip')
  if(rows.some(r=>r.name==='materials-ui'&&r.passed))bundles.push('/tmp/NOVA-materials.zip','/tmp/NOVA-materials-maps.zip')
  if(rows.some(r=>r.name==='profiles-ui'&&r.passed))bundles.push('/tmp/NOVA-styles.zip','/tmp/NOVA-styles-maps.zip')
  await run('sprite-data',['scripts/sprite-data.mjs',...bundles.filter(Boolean)])
  if(full){
    server=await createServer({server:{host:'127.0.0.1',port:0,open:false,hmr:false,watch:null},logLevel:'error'})
    await server.listen()
    env.NOVA_DEV_URL=server.resolvedUrls.local[0]
    await group(dev,false)
  }
  const report={version,full,ms:Date.now()-start,passed:rows.filter(r=>r.passed).length,total:rows.length,rows}
  const dest=join(tmpdir(),'nova-qa-'+(full?'full':'smoke')+'.json')
  writeFileSync(dest,JSON.stringify(report,null,2))
  if(release&&report.passed===report.total&&!process.exitCode)saveRelease(packaged,report)
  console.log(report.passed+'/'+report.total,'passed',dest)
}finally{
  await server?.close()
  rmSync(out,{recursive:true,force:true})
}
