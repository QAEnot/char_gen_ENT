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

// All seven heads use the same normalized UV layout. Paint in atlas space
// so the colour follows the skin through expressions and both GLB exports.
export function makeup(material,s){
  let data=copies.get(material)
  if(!s.blush&&!s.freckles&&!s.lipTint&&!s.wrinkles){
    if(data)material.map=data.map
    return
  }
  if(!data){
    data=prepare(material.map)
    copies.set(material,data)
  }
  const {texture,map,ctx}=data
  material.map=texture
  const key=[s.blush,s.freckles,s.lipTint,s.makeupColor,s.wrinkles].join()
  if(data.key===key)return
  data.key=key
  ctx.save()
  ctx.setTransform(map.image.width/768,0,0,map.image.height/768,0,0)
  ctx.drawImage(map.image,0,0,768,768)
  if(s.wrinkles)ageLines(ctx,s.wrinkles)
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

// Taper strokes into the skin texture. The 768-unit face atlas is shared
// across both rigs, so the marks follow the eyelids, jaw and cheek morphs.
function ageLines(ctx,amount){
  const t=amount*.01
  ctx.save()
  function wash(x,y,w,h,opacity){
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(w,h)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'#853b42')
    g.addColorStop(1,'#853b4200')
    ctx.fillStyle=g
    ctx.globalAlpha=opacity*t
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  function line(x,y,a,b,u,v,opacity,width=2){
    ctx.save()
    const shade=ctx.createLinearGradient(x,y,u,v)
    for(const [at,color] of [[0,'#82363300'],[.32,'#793731'],[.64,'#893c35'],[1,'#983c3700']])
      shade.addColorStop(at,color)
    ctx.globalAlpha=t*opacity
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.quadraticCurveTo(a,b,u,v)
    ctx.strokeStyle=shade
    ctx.lineWidth=width
    ctx.stroke()
    ctx.globalAlpha=t*opacity*.16
    ctx.lineWidth=width*3
    ctx.stroke()
    ctx.restore()
  }
  for(const side of [-1,1]){
    ctx.save()
    ctx.translate(384,0)
    ctx.scale(side,1)
    wash(116,464,67,24,.25)
    wash(100,543,35,57,.15)
    wash(46,540,15,34,.11)
    line(61,454,105,490,164,462,.76,2.4)
    line(103,484,138,485,153,473,.43)
    line(156,436,179,446,202,441,.56)
    line(154,442,175,458,189,459,.65)
    line(27,512,55,526,60,571,.56,2.2)
    line(43,574,57,589,55,606,.37)
    line(35,596,45,598,49,603,.42)
    line(10,365,13,346,26,331,.32)
    ctx.restore()
  }
  line(296,313,383,321,472,313,.36)
  line(312,294,384,302,456,294,.24)
  line(349,621,384,627,419,621,.35)
  ctx.restore()
}

// Hair colours can live either in a material factor or inside the texture.
// Bake both into a reusable map to keep streaks visible on dark hair in GLB.
export function silverHair(material,percent){
  let data=copies.get(material)
  if(!percent){
    if(data)material.map=data.map
    return
  }
  if(!data){
    data=prepare(material.map)
    data.texture.flipY=data.map.flipY
    copies.set(material,data)
  }
  const {texture,original:src,pixels,ctx}=data
  const factor=material.color.clone().convertLinearToSRGB()
  const key=percent+':'+material.color.getHexString()
  material.map=texture
  material.color.set(0xffffff)
  if(data.key===key)return
  data.key=key
  const out=pixels.data,w=pixels.width,ratio=percent/100
  // Strand thresholds run along U. Their position never changes between frames.
  const blend=new Float32Array(w)
  for(let x=0;x<w;x++){
    const u=x/w
    const stripe=.5+.19*Math.sin(u*36+1.6*Math.cos(u*68))+.13*Math.sin(u*84)+.087*Math.cos(u*213)+.052*Math.cos(u*408)
    const k=clamp((ratio-stripe+.18)/.36)
    blend[x]=ratio*.74+.26*k*k*(3-2*k)
  }
  const dark=material.name.endsWith('_HAIR')&&!material.name.includes('HairBack')
  const depth=material.name.endsWith('02')?.82:1
  for(let i=0;i<out.length;i+=4){
    const t=blend[(i>>2)%w]
    const l=src[i]*.26+src[i+1]*.6+src[i+2]*.14
    const light=depth*(dark?Math.min(246,131+1.82*l):Math.min(244,49+l*.75))
    out[i]=src[i]*factor.r*(1-t)+light*.96*t
    out[i+1]=src[i+1]*factor.g*(1-t)+light*.97*t
    out[i+2]=src[i+2]*factor.b*(1-t)+(light*1.02+4)*t
  }
  ctx.putImageData(pixels,0,0)
  texture.needsUpdate=true
}
