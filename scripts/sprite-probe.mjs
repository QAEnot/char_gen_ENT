import assert from 'node:assert/strict'
import sharp from 'sharp'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
export default async function(p,fs){
 const data=await p.evaluate(async()=>{
    const {Viewer}=await import('/src/view.js'),{initial}=await import('/src/data.js')
    const {availableClips}=await import('/src/sprites/capture.js')
    const {generate,job}=await import('/src/sprites/jobs.js')
    const {plan,defaults,maps}=await import('/src/sprites/recipe.js')
    const parent=document.createElement('div')
    parent.innerHTML='<canvas></canvas><span id="zoomValue"></span>'
    const view=new Viewer(parent)
    await view.update({...initial,outfit:19,bottom:14,outer:3,hair:5})
    const p={...defaults,width:64,height:64,clips:['Neutral','walk'],directions:4,fps:4,maps:Object.keys(maps)}
    const signal=new AbortController().signal
    const result=await generate(view,p,plan(p,availableClips(view)),signal,()=>{})
    const {zip}=await job(signal,r=>r('pack',{result,p}))
    return await new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.readAsDataURL(new Blob([zip]))})
 })
 const zip=Buffer.from(data,'base64')
 const files=unzipSync(zip)
 fs.writeFileSync('/tmp/sprite-probe.zip',zip)
 const manifest=JSON.parse(new TextDecoder().decode(files['sprites.json']))
 console.log(manifest.metadata.clips,manifest.metadata.framing,Object.keys(files).length)
 assert.equal(manifest.frames.length,24)
 await sharp(files['sheet_000.png']).resize({width:980,kernel:'nearest'}).png().toFile('/tmp/sprite-probe.png')
}
