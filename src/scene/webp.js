// Wrap complete browser-encoded WebP bitstreams in a RIFF animation.
// Every frame replaces the previous one, including transparent pixels.
const text=s=>new TextEncoder().encode(s)
const le24=n=>Uint8Array.of(n,n>>>8,n>>>16)
function chunk(name,...parts){
  const payload=new Blob(parts)
  const size=new Uint8Array(4)
  new DataView(size.buffer).setUint32(0,payload.size,true)
  return new Blob([text(name),size,payload,new Uint8Array(payload.size%2)])
}
export function webpSequence(width,height,fps,loop){
  const frames=[]
  let alpha=false
  async function add(canvas){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.88))
    if(blob?.type!=='image/webp')throw Error('Браузер не поддерживает запись WebP')
    const bytes=await blob.arrayBuffer(),view=new DataView(bytes)
    const parts=[]
    for(let i=12;i+8<=view.byteLength;){
      const id=view.getUint32(i),size=view.getUint32(i+4,true)
      const end=i+8+size+size%2
      if(id===0x414c5048||id===0x5650384c)alpha=true // ALPH or VP8L
      if([0x414c5048,0x5650384c,0x56503820].includes(id))parts.push(new Uint8Array(bytes,i,end-i))
      i=end
    }
    if(!parts.length)throw Error('Не удалось записать WebP')
    const i=frames.length
    const dt=Math.round(1000*(i+1)/fps)-Math.round(1000*i/fps)
    frames.push(chunk('ANMF',new Uint8Array(6),le24(width-1),le24(height-1),le24(dt),Uint8Array.of(2),...parts))
  }
  function finish(){
    const flags=Uint8Array.of(alpha?18:2,0,0,0)
    const header=chunk('VP8X',flags,le24(width-1),le24(height-1))
    const play=chunk('ANIM',new Uint8Array(4),Uint8Array.of(loop?0:1,0))
    return new Blob([chunk('RIFF',text('WEBP'),header,play,...frames)],{type:'image/webp'})
  }
  return {add,finish}
}
