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
      // The right iris occupies the first half of the shared eye atlas.
      const right=mode==='iris'&&(i/4)%pixels.width<pixels.width/2
      const tone=right?fabric:dye
      if(mode==='iris'&&(right?cloth:hex)==='#ffffff'){
        out[i]=r;out[i+1]=g;out[i+2]=b
        continue
      }
      const shine=mode==='iris'?clamp((Math.min(r,g,b)-175)/65):0
      for(let j=0;j<3;j++)out[i+j]=light*(shine+(1-shine)*tone[j])
    }
  }
  ctx.putImageData(pixels,0,0)
  texture.needsUpdate=true
}

// All five heads use the same normalized UV layout. Paint in atlas space
// so the colour follows the skin through expressions and both GLB exports.
export function makeup(material,s){
  let data=copies.get(material)
  if(!s.blush&&!s.freckles&&!s.lipTint){
    if(data)material.map=data.map
    return
  }
  if(!data){
    data=prepare(material.map)
    copies.set(material,data)
  }
  const {texture,map,ctx}=data
  material.map=texture
  const key=[s.blush,s.freckles,s.lipTint,s.makeupColor].join()
  if(data.key===key)return
  data.key=key
  ctx.save()
  ctx.setTransform(map.image.width/768,0,0,map.image.height/768,0,0)
  ctx.drawImage(map.image,0,0,768,768)
  function stain(x,y,w,h,opacity){
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(w,h)
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,s.makeupColor)
    gradient.addColorStop(1,s.makeupColor+'00')
    ctx.globalAlpha=opacity
    ctx.fillStyle=gradient
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  for(const x of [271,497])stain(x,506,75,47,s.blush*.0058)
  stain(384,504,30,20,s.blush*.0024)
  stain(384,578,45,11,s.lipTint*.0085)
  stain(384,582,33,8,s.lipTint*.006)
  // Deterministic clusters, stable while dragging or reloading a project.
  let seed=127
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#883824'
  for(let i=0;i<100;i++){
    const bridge=i%5===0
    const x=bridge?384: i%2?289:479
    const u=(random()+random()-1)*(bridge?58:71)
    const v=(random()+random()-1)*(bridge?15:31)
    ctx.globalAlpha=s.freckles*(.0025+.004*random())
    ctx.beginPath()
    ctx.arc(x+u,(bridge?503:509)+v,.9+random()*1.7,0,Math.PI*2)
    ctx.fill()
  }
  ctx.restore()
  texture.needsUpdate=true
}
