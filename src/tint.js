import {CanvasTexture} from 'three'

// Some beta models paint socks and gloves directly into their body map.
// Preserve that boundary while applying independent fabric and skin colors.
const copies=new WeakMap()
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
const clamp=x=>Math.min(1,Math.max(0,x))
function prepare(map){
  const canvas=document.createElement('canvas')
  const {width:w,height:h}=map.image
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(map.image,0,0)
  const pixels=ctx.getImageData(0,0,w,h)
  const original=pixels.data.slice()
  const texture=new CanvasTexture(canvas)
  texture.colorSpace=map.colorSpace
  texture.flipY=false
  texture.anisotropy=4
  texture.wrapS=map.wrapS
  texture.wrapT=map.wrapT
  return {texture,map,pixels,ctx,original,key:null}
}

export function tint(m,hex,mode,cloth='#ffffff'){
  let data=copies.get(m)
  if(hex==='#ffffff'&&cloth==='#ffffff'){
    if(data)m.map=data.map
    return
  }
  if(!data){
    data=prepare(m.map)
    copies.set(m,data)
  }
  m.map=data.texture
  if(data.key===hex+cloth)return
  data.key=hex+cloth
  const {pixels,original:src,ctx,texture}=data
  const out=pixels.data, dye=rgb(hex), fabric=rgb(cloth)
  for(let i=0;i<src.length;i+=4){
    if(!src[i+3])continue
    const r=src[i],g=src[i+1],b=src[i+2]
    const light=Math.max(r,g,b)
    if(mode==='body'){
      const skin=clamp((r-125)/35)*clamp((r-b-2)/11)
      for(let j=0;j<3;j++){
        const suit=cloth==='#ffffff'?src[i+j]:light*fabric[j]
        out[i+j]=skin*src[i+j]*dye[j]+(1-skin)*suit
      }
    }else{
      const shine=mode==='iris'?clamp((Math.min(r,g,b)-175)/65):0
      for(let j=0;j<3;j++)out[i+j]=light*(shine+(1-shine)*dye[j])
    }
  }
  ctx.putImageData(pixels,0,0)
  texture.needsUpdate=true
}
