import sharp from 'sharp'
import fs from 'node:fs'
const arr=[]
for(const [row,key] of ['base','item','pose','hair','outfit'].entries()){
for(let i=0;i<6;i++) {
const path='public/thumbs/'+key+i+'.webp'
if(fs.existsSync(path))arr.push({input:await sharp(path).resize(175).png().toBuffer(),top:row*190,left:175*i})
}}
await sharp({create:{width:1050,height:950,channels:3,background:'#44405b'}}).composite(arr).png().toFile('/tmp/sheet.png')
