import {initial} from '../src/data.js'
export default async function(p,fs){
 const line=values=>values.map(([f,...v])=>({f,e:0,v}))
 const data={...initial,name:'Бег · поворот головы',base:2,hair:8,outfit:3,turn:0,tilt:0,
   fatAmount:68,fatDistribution:58,muscleVolume:36,hairMotion:96,fabricMotion:92,softMotion:100,damping:48,
   score:{base:'run',frames:188,cycles:4,cyclic:true,lines:{
     C_Head:line([[0,0,0,0],[32,2,-4,-1],[57,4,30,4],[78,-2,27,3],[98,1,18,2],[126,-1,-5,-3],[163,2,1,1]]),
     C_Chest:line([[0,0,0,0],[35,0,0,0],[61,2,7,3],[102,1,5,1],[137,0,-2,-1]]),
     C_Face:line([[0,0,0,0,6],[32,0,0,0,3],[36,100,0,0,0],[43,0,0,10,5],[68,0,0,52,15],[112,0,0,21,6],[158,0,0,0,8]]),
     C_Flow:line([[0,0,12,0,6,0],[44,-16,28,-10,14,16],[86,18,40,13,22,-12],[139,6,18,4,9,10]]),
     R_Fingers:line([[0,0,0,0,0,0,0],[53,-10,-20,-14,-8,0,8],[110,-3,-9,-6,-2,0,3],[146,0,0,0,0,0,0]])
   }},playback:{id:'custom',playing:false,progress:57/188,loop:true,speed:1}}
 const json=JSON.stringify(data,null,2)
 await p.click('#open')
 await p.setInputFiles('#file',{name:'run.json',mimeType:'application/json',buffer:Buffer.from(json)})
 await p.waitForSelector('#timeline')
 await p.waitForTimeout(600)
 await p.screenshot({path:'preview-studio.png'})
 await p.click('#export')
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:25000}),p.click('#animated')])
 await dl.saveAs('NOVA-run.glb')
 data.playback.playing=true
 data.playback.progress=0
 fs.writeFileSync('NOVA-run.json',JSON.stringify(data,null,2))
}
