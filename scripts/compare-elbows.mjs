import sharp from 'sharp'
import greeting from './greeting.mjs'
export default async function(p,fs){
 const old=process.argv[3]
 const panels=[]
 for(const i of [0,1]){
   if(i===0)await p.route('**/src/joints.js*',async r=>{
     const src=await (await r.fetch()).text()
     await r.fulfill({contentType:'text/javascript',body:fs.readFileSync(old,'utf8').replaceAll('bindElbows','bindJoints').replaceAll('updateElbows','updateJoints').replace(/^import .*/,src.split('\n')[0])})
   })
   else await p.unroute('**/src/joints.js*')
   await p.reload()
   await p.waitForSelector('#stage.ready')
   await greeting(p)
   for(const [j,[left,top]] of [[0,0],[960,480],[960,960]].entries()){
     const input=await sharp('/tmp/greet.png').extract({left:left+48,top:top+110,width:372,height:300}).png().toBuffer()
     panels.push({input,top:64+j*312,left:14+i*384})
   }
 }
 panels.push({input:Buffer.from('<svg width="784" height="60" xmlns="http://www.w3.org/2000/svg"><g font-family="Arial, sans-serif" text-anchor="middle" font-weight="bold" font-size="24"><text x="200" y="41" fill="#d1cedd">До</text><text x="584" y="41" fill="#76f5da">После</text></g></svg>'),left:0,top:0})
 await sharp({create:{width:784,height:1002,channels:3,background:'#18182e'}}).composite(panels).png().toFile('preview-elbows.png')
}
