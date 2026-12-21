// Indexed GIF89a. One global palette for the whole clip. Frame disposal
// clears moving limbs to the transparent index before the next image.
export function gif(width,height,frames,durations,repeat=true){
  const words=new Map(),table=new Uint8Array(768),chunks=[]
  const u16=v=>[v&255,v>>8]
  const append=(...v)=>chunks.push(new Uint8Array(v))
  append(71,73,70,56,57,97,...u16(width),...u16(height),247,0,0)
  chunks.push(table)
  if(repeat)append(33,255,11,...new TextEncoder().encode('NETSCAPE2.0'),3,1,0,0,0)
  let clock=0,ticks=0
  for(const [i,pixels] of frames.entries()){
    clock+=durations[i]/10
    const delay=Math.max(1,Math.round(clock)-ticks)
    ticks+=delay
    append(33,249,4,9,...u16(delay),0,0,44,0,0,0,0,...u16(width),...u16(height),0,8)
    const bytes=[],dict=new Map()
    let bits=0,size=9,next=258,buffer=0,previous=-1
    function send(code){
      buffer|=code<<bits
      bits+=size
      while(bits>=8){bytes.push(buffer&255);buffer>>>=8;bits-=8}
      if(next===1<<size&&size<12)size++
    }
    send(256)
    for(let k=0;k<pixels.length;k+=4){
      let index=0
      if(pixels[k+3]){
        const key=(pixels[k]<<16)|(pixels[k+1]<<8)|pixels[k+2]
        index=words.get(key)
        if(index===undefined){
          index=words.size+1
          if(index>255)throw Error('Для GIF оставьте до 255 видимых цветов')
          words.set(key,index)
          table.set(pixels.subarray(k,k+3),index*3)
        }
      }
      if(previous<0){previous=index;continue}
      const pair=previous*256+index,code=dict.get(pair)
      if(code!==undefined){previous=code;continue}
      send(previous)
      if(next<4096)dict.set(pair,next++)
      else{send(256);dict.clear();size=9;next=258}
      previous=index
    }
    send(previous)
    send(257)
    if(bits)bytes.push(buffer&255)
    for(let k=0;k<bytes.length;k+=255){
      const block=bytes.slice(k,k+255)
      append(block.length,...block)
    }
    append(0)
  }
  append(59)
  return new Blob(chunks,{type:'image/gif'})
}
