import sharp from 'sharp'
import assert from 'node:assert/strict'
const u24=n=>Buffer.from([n&255,n>>8&255,n>>16&255])
function chunk(name,...parts){
  const payload=Buffer.concat(parts)
  const head=Buffer.alloc(8)
  head.write(name)
  head.writeUInt32LE(payload.length,4)
  return Buffer.concat([head,payload,Buffer.alloc(payload.length%2)])
}
export async function animatedWebp(frames,width,height,fps){
 // Assemble the browser's opaque WebP frames with exact per-frame timing.
 const chunks=[chunk('VP8X',Buffer.from([2,0,0,0]),u24(width-1),u24(height-1)),chunk('ANIM',Buffer.alloc(6))]
 for(const [i,src] of frames.entries()){
   const image=Buffer.from(src,'base64')
   let start=12
   while(start<image.length&&image.toString('ascii',start,start+4)!=='VP8 '){
     const n=image.readUInt32LE(start+4)
     start+=8+n+n%2
   }
   assert.ok(start<image.length)
   const size=image.readUInt32LE(start+4)
   const dt=Math.round(1000*(i+1)/fps)-Math.round(1000*i/fps)
   chunks.push(chunk('ANMF',Buffer.alloc(6),u24(width-1),u24(height-1),u24(dt),Buffer.from([2]),image.subarray(start,start+8+size+size%2)))
 }
 const out=chunk('RIFF',Buffer.from('WEBP'),...chunks)
 const info=await sharp(out,{animated:true}).metadata()
 assert.equal(info.pages,frames.length)
 assert.equal(info.pageHeight,height)
 return out
}
