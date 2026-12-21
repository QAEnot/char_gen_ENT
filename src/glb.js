// Store editable NOVA settings in glTF extras. Preserve BIN chunks byte for
// byte, including texture data and accessor offsets relative to their chunk.
export function inspectGLB(buffer){
  const v=new DataView(buffer)
  const u32=i=>v.getUint32(i,true)
  const invalid=()=>{throw Error('Нужен файл GLB версии 2.0')}
  if(buffer.byteLength<20||u32(0)!==0x46546c67||u32(4)!==2||u32(8)!==buffer.byteLength||u32(16)!==0x4e4f534a)invalid()
  const size=u32(12),end=20+size
  if(end>buffer.byteLength||size>32*1024**2||size%4)invalid()
  for(let offset=end;offset<buffer.byteLength;){
    if(offset+8>buffer.byteLength||u32(offset)%4)invalid()
    offset+=8+u32(offset)
    if(offset>buffer.byteLength)invalid()
  }
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)))
  if(json.asset?.version!=='2.0')invalid()
  return {json,end,project:json.asset.extras?.NOVA}
}

export function projectGLB(buffer,kind,settings){
  const {json,end}=inspectGLB(buffer)
  json.asset.extras={...json.asset.extras,NOVA:{version:1,kind,settings}}
  const bytes=new TextEncoder().encode(JSON.stringify(json))
  const length=Math.ceil(bytes.length/4)*4
  const head=new Uint8Array(20+length)
  head.set(new Uint8Array(buffer,0,20))
  const view=new DataView(head.buffer)
  view.setUint32(8,head.length+buffer.byteLength-end,true)
  view.setUint32(12,length,true)
  head.fill(32,20)
  head.set(bytes,20)
  return new Blob([head,new Uint8Array(buffer,end)],{type:'model/gltf-binary'})
}
