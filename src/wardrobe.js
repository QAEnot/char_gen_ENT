import {prepareShell} from './garment-shell.js'
import {designs,firstDesign,skirted,loose,designedTop,designedBottom,designedSkirt,finishFabric,jacket,shoe,details as legwear,hex} from './atelier.js'
import {layers,isLayer,layerFabric} from './underwear.js'
import {DataTexture,RedFormat,NearestFilter,CanvasTexture,SRGBColorSpace,MathUtils} from 'three'

// All separates use the same skinned pattern block. Coordinates are in the
// unposed mesh, so prints stay attached when a joint or proportion changes.
export const modularStart=5
export const tops=['Бомбер','Морской','Вело','Аква','Гибискус','Рашгард','Майка','Сакура',...layers.map(l=>l.top),...designs.map(l=>l.top)]
export const bottoms=['Шотландка','Плиссе','Легинсы','Аква','Шорты','Сёрф','Деним','Полночь',...layers.map(l=>l.bottom),...designs.map(l=>l.bottom)]
export const collections=['Колледж','Круиз','Спринт','Океан','Малибу','Лагуна','Лимонад','Ханами',...layers.map(l=>l.name),...designs.map(l=>l.name)]
// The two native trouser suits have their own skinned meshes.
export const menswearStart=22
export const menswear=s=>s.outfit===menswearStart||s.outfit===menswearStart+1
export const modular=s=>s.outfit>=modularStart&&!menswear(s)
export const separate=(top,bottom)=>({outfit:modularStart+top,bottom})

const white=0xfffaf0, ink=0x20243d, gold=0xffc763, coral=0xf15a77, mint=0x35e7cd
const ocean=0x17449a, teal=0x147690, blue=0x57cde4, violet=0x8364dc
const tintRGB=(c,r,g,b)=>Math.min(255,(c>>16)*r)<<16|Math.min(255,((c>>8)&255)*g)<<8|Math.min(255,(c&255)*b)
const dye=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
const stripe=(v,m,w)=>Math.abs(v-m)<w
const fract=v=>v-Math.floor(v)
function flower(x,y){
  const u=x*14,v=y*14
  const dx=fract(u+.5*Math.floor(v))-.5,dy=fract(v)-.5
  const a=Math.atan2(dy,dx)
  const d=dx*dx+dy*dy
  if(d<.006)return gold
  if(d<.079+.046*Math.cos(a*5+Math.floor(u)))return white
  if(stripe(dx-dy,.28,.05)&&d<.18)return 0xff9fa3
  return coral
}
function star(x,y,r){
  const a=Math.atan2(x,y)
  return Math.hypot(x,y)<r*(.7+.3*Math.cos(5*a))
}
function blazer(id,x,y,z){
  const u=Math.abs(x)
  if(id===7){
    if(y<.104)return stripe(y,.06,.007)?gold:0x952552
    if(u>.223)return stripe(u,.236,.004)?gold:0x441d4b
    if(z<0&&stripe(y-.307,x*1.35,.025))return stripe(y-.307,x*1.35,.012)?white:coral
    if(y<.21+1.07*x||u>.15){
      const petal=flower(x+.13*z,y+.2*x)
      if(petal===white||petal===gold)return petal===white?0xffb5cc:gold
    }
    return 0x44326e
  }
  if(id===0){
    if(y<.036||u>.218){
      const v=y<.036?y:u-.218
      return stripe(v,.016,.003)||stripe(v,.025,.002)?white:ink
    }
    if(u>.139&&y>.224)return stripe(u,.179,.005)?coral:white
    if(u<.004)return white
    if(u<.008)return ink
    if(z<0&&star(x+.072,y-.286,.032))return white
    if(y>.345&&u<(y-.345)*.65)return ink
    if(stripe(y+.7*u,.174,.004)&&u>.065)return ink
    return y>.305+.23*u?0xad284a:coral
  }
  if(y<.039||u>.207&&y>.208)return stripe(y,.022,.003)||stripe(u,.236,.004)?gold:ink
  const border=z<0?.29+u*.82:.255
  if(y>border&&u<.145)return stripe(y,border+.014,.004)?white:ink
  return white
}
function skirt(id,x,y,z){
  const angle=Math.atan2(x,z)
  if(id===7){
    if(stripe(y,-.176,.003)||stripe(y,-.15,.002))return gold
    if(y<-.12+.012*Math.sin(12*angle))return 0x86295e
    return Math.sin(angle*24)>0?0x392956:0x2d2244
  }
  if(y>.068)return stripe(y,.074,.003)?gold:ink
  if(id===0){
    const u=fract(angle*6.37),v=fract(y*23)
    if(stripe(u,.49,.024)||stripe(v,.49,.018))return 0xfbb0a6
    if(u<.14||v<.14)return 0x22243b
    return (u>.65)!==(v>.65)?0x853256:0x503358
  }
  if(id===1)return stripe(y,-.166,.005)||stripe(y,-.146,.002)?gold:0x252f53
  if(y<-.153)return stripe(y,-.179,.004)?teal:white
  if(y<-.135+.008*Math.cos(angle*12))return mint
  return Math.sin(angle*24)>0?0x178fa5:0x16a8b8
}
function fabricTop(id,x,y,z){
  const u=Math.abs(x)
  const arm=u>.127&&y>.27
  if(id<2||id===7)return y<.336&&u<.125?ink:0
  if(y>.405||arm&&u>.516)return 0
  if(id===2){
    if(arm&&u>.257)return 0
    if(arm)return u>.236?mint:ink
    if(stripe(y-.47*u,.223,.009))return mint
    if(y>.247+.47*u)return violet
    if(u<.003||stripe(u,.081,.003))return 0x9ca3c7
    return ink
  }
  if(id===5){
    if(arm){
      if(u>.484)return ink
      if(stripe(u,.463,.007)||stripe(u,.443,.003))return white
      return u>.34+.028*Math.sin((y+z)*75)?teal:mint
    }
    if(y>.36-.62*u)return teal
    if(stripe(y,.34-.62*u,.004))return mint
    if(star(x,y-.286,.029))return teal
    if(y<.126+.018*Math.sin(x*36))return blue
    return white
  }
  // High-neck athletic swim block, wide straps and a separate tankini band.
  if(arm)return 0
  const edge=.36+.045*Math.pow(Math.min(u/.065,1),2)-.102*Math.pow(Math.max(0,(u-.076)/.052),2)
  if(y>edge)return 0
  if(id===6){
    if(edge-y<.011||y<.098)return 0xffae36
    if(z<0&&star(x,y-.265,.046))return coral
    return fract(y*18)>.52?white:0xffe772
  }
  if(id===4){
    if(y<.104)return 0
    if(y<.124||edge-y<.01)return 0x902553
    if(y<.134||edge-y<.014)return white
    return flower(x,y)
  }
  if(edge-y<.009)return blue
  if(stripe(y-.52*u,.205,.007)||stripe(y-.52*u,.226,.003))return white
  if(star(x+.049,y-.301,.014))return white
  return lapSuit(u,y)
}
function lapSuit(u,y){
  const seam=.081+.014*Math.cos((y+.08)*15)
  return u>seam?blue:u>seam-.024?ocean:0x162c69
}
function fabricBottom(id,x,y,z){
  const u=Math.abs(x)
  if(id===6){
    if(y<-.231)return 0
    if(y<-.198)return 0xaacee9
    if(z<0&&Math.hypot(x,y-.056)<.008)return gold
    if(y>.041)return 0x2a4370
    if(u>.136)return 0x375983
    if(z<0&&stripe(y,.1-1.08*u,.003)&&u>.05)return 0xe9c9a5
    if(z>0&&stripe(y,-.112+.35*u,.003))return 0xf6d8b0
    return 0x4876a4
  }
  if(id===7)return y>-.76?0x382747:0
  if(id===0||id===1||id===5){
    if(y<-.345&&id!==5)return stripe(y,-.37,.005)||stripe(y,-.39,.003)?coral:id===0?ink:white
    return y>-.155?ink:0
  }
  if(id===2){
    if(y<-.758)return 0
    if(y>.044)return ink
    if(y<-.662&&y>-.74)return mint
    if(stripe(y+u*.72,-.44,.008))return mint
    if(u>.091&&y>-.32)return violet
    return 0x24243e
  }
  if(id===3){
    if(y<-.254)return 0
    if(y<-.239)return blue
    return lapSuit(u,y)
  }
  if(y<-.262)return 0
  if(y>.039||y<-.24||u>.131)return coral
  if(stripe(y,-.225,.005)||stripe(y,.028,.004))return white
  return 0x273555
}

// Rasterize bind-space surface positions into UV texels once per pattern.
// This avoids per-frame shader tricks and embeds the same texture in GLB.
export const fabricMasks=new WeakMap()
const SKIN=0x1000000
function pattern(mesh,hips,res,classify=false){
  const {geometry:g}=mesh
  const {position,uv}=g.attributes,idx=g.index.array
  const coords=new Float32Array(res*res*3)
  const occupied=new Uint8Array(res*res)
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const x=uv.getX(a)*res-.5,y=uv.getY(a)*res-.5
    const dx=uv.getX(b)*res-.5-x,dy=uv.getY(b)*res-.5-y
    const ex=uv.getX(c)*res-.5-x,ey=uv.getY(c)*res-.5-y
    const det=dx*ey-dy*ex
    if(Math.abs(det)<.00001)continue
    const x0=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),x1=Math.min(res-1,x+Math.max(0,dx,ex))
    const y0=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),y1=Math.min(res-1,y+Math.max(0,dy,ey))
    for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
      const v=((k-x)*ey-(j-y)*ex)/det,w=((j-y)*dx-(k-x)*dy)/det
      if(v<-.00001||w<-.00001||v+w>1.00001)continue
      const t=j*res+k
      occupied[t]=1
      for(let d=0;d<3;d++){
        const arr=position.array
        coords[t*3+d]=arr[3*a+d]*(1-v-w)+arr[3*b+d]*v+arr[3*c+d]*w-(d===1?hips:0)
      }
    }
  }
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=res
  const ctx=canvas.getContext('2d')
  const pixels=ctx.createImageData(res,res)
  const tex=new CanvasTexture(canvas)
  tex.flipY=false
  tex.anisotropy=4
  tex.colorSpace=SRGBColorSpace
  mesh.material.map=tex
  let mask
  if(classify){
    mask=new DataTexture(new Uint8Array(res*res),res,res,RedFormat)
    mask.magFilter=mask.minFilter=NearestFilter
    fabricMasks.set(mesh,mask)
  }
  // Precompute the gutters once. Only copy colors when dyes change.
  const filled=occupied.slice(), copies=[]
  for(let pass=1;pass<=4;pass++){
    for(let t=0;t<filled.length;t++){
      if(filled[t])continue
      const src=t%res&&filled[t-1]&&filled[t-1]<=pass?t-1:
        (t+1)%res&&filled[t+1]&&filled[t+1]<=pass?t+1:
        filled[t-res]&&filled[t-res]<=pass?t-res:
        filled[t+res]&&filled[t+res]<=pass?t+res:-1
      if(src<0)continue
      copies.push(t,src)
      filled[t]=pass+1
    }
  }
  const edges=new Uint32Array(copies)
  let last
  return (key,paint)=>{
    if(last===key)return
    const rgba=pixels.data
    for(let t=0;t<occupied.length;t++){
      if(!occupied[t])continue
      const i=t*3,k=t*4
      const col=paint(coords[i],coords[i+1],coords[i+2])
      if(mask)mask.image.data[t]=col&SKIN?0:255
      rgba[k]=col>>16&255;rgba[k+1]=col>>8&255;rgba[k+2]=col&255;rgba[k+3]=col===null?0:255
    }
    const words=new Uint32Array(rgba.buffer)
    for(let i=0;i<edges.length;i+=2)words[edges[i]]=words[edges[i+1]]
    if(mask){
      const ids=mask.image.data
      for(let i=0;i<edges.length;i+=2)ids[edges[i]]=ids[edges[i+1]]
      mask.needsUpdate=true
    }
    ctx.putImageData(pixels,0,0)
    tex.needsUpdate=true
    last=key
  }
}

export function prepareWardrobe(rig){
  const [body,shirt,bow,pleats,shoes]=rig.body.children
  const boots=prepareShell(body,false),cuffs=prepareShell(body,true)
  shirt.material.alphaTest=.5
  const y=rig.bone('Hips').position.y
  const baseMap=pattern(body,y,1024,true),shirtMap=pattern(shirt,y,768)
  const skirtMap=pattern(pleats,y,768),shoeMap=pattern(shoes,y,384)
  const vertices=mesh=>Array.from(new Set(mesh.geometry.index.array),v=>3*v)
  const upper=vertices(shirt),lower=vertices(pleats),legs=vertices(body),sole=vertices(shoes)
  const smooth=MathUtils.smoothstep
  rig.fit=(s,base,pos)=>{
    const top=s.outfit-modularStart
    // Work on the same position attribute as the body morphs. Shape sleeves,
    // waistband and hem in bind space without changing the joint weights.
    const outer=s.outer
    const width=(s.sleeveWidth-50)/50,fit=(s.coatFit-50)/50
    for(const i of upper){
      const u=Math.abs(base[i]),h=base[i+1]-y
      if(outer||loose(top)){
        const arm=smooth(u,.123,.175)*smooth(h,.19,.272)
        const bulk=(outer?[0,.22,.59,.31,0][outer]:0)+width*.23
        const flare=arm*smooth(u,.14,.251)*bulk
        pos[i+1]+=(h-.35)*flare
        pos[i+2]*=1+flare
        const taper=(1-smooth(h,.153,.351))*(1-arm)
        const room=taper*(.093*fit+(outer?.055:0))
        pos[i]*=1+room
        pos[i+2]*=1+room
        const hem=1-smooth(h,0,.263)
        pos[i+1]+=hem*((outer?[0,.056,-.028,.018,.009][outer]:0)-.071*(s.coatLength-50)/50)
      }
      if(!outer&&(top===7||top===0)){
        if(u>.144&&h>.22){
          const flare=smooth(u,.144,.247)*(top===7?.49:.13)
          pos[i+1]+=(h-.35)*flare
          pos[i+2]*=1+flare
        }else if(h<.24){
          const puff=.073*(1-smooth(h,.13,.24))*smooth(h,0,.065)
          pos[i]*=1+puff;pos[i+2]*=1+puff
        }
      }
    }
    for(const i of lower){
      const hem=smooth(y-base[i+1],0,.2)
      const extra=s.bottom===12?.078+.068*Math.sin(base[i]*7):s.bottom===14?.125:s.bottom===15?.024:s.bottom===7?.084:0
      const length=extra+.11*(s.skirtLength-50)/50
      const flare=hem*((s.bottom===7?.19:s.bottom===5?.10:.04)+.25*(s.skirtFlare-50)/50+.8*Math.max(0,length))
      pos[i]*=1+flare;pos[i+2]*=1+flare
      pos[i+1]-=hem*length
    }
    if(s.footwear){
      for(const i of sole){
        const h=base[i+1],side=Math.sign(base[i])
        const rise=s.footwear===1?.011:.018
        pos[i+1]+=rise*smooth(h,.015,.089)
        pos[i]+=(base[i]-side*.049)*(s.footwear===1?.07:.12)
        pos[i+2]+=Math.min(0,base[i+2])*.044
      }
    }
    if(s.bottom===4||s.bottom===6||s.bottom===11||s.bottom===16){
      for(const i of legs){
        const h=y-base[i+1]
        const puff=smooth(h,.06,.19)*(1-smooth(h,.225,s.bottom>=11?.405:.293))
        pos[i]+=puff*base[i]*.087
        pos[i+2]*=1+.22*puff
      }
    }
    boots(s,base)
    cuffs(s,base)
  }
  const attach=(mesh,show)=>{
    if(show&&!mesh.parent)rig.body.add(mesh)
    if(!show&&mesh.parent)mesh.removeFromParent()
  }
  let previous=''
  return s=>{
    const top=s.outfit-modularStart, bottom=s.bottom
    const inner=isLayer(top)||isLayer(bottom)
    const details=inner?[s.innerTop,s.innerBottom,s.trimColor,s.print,s.printArea,s.printSize,s.trimWidth]:[]
    const weaveKey=[s.weave,s.motif,s.motifArea,s.motifSize,s.motifOpacity,s.motifColor].join('/')
    const fabricKey=[top,bottom,s.skin,s.cloth,s.bottomColor,s.accent,s.hosiery,s.sockColor,s.gloves,s.gloveColor,!!s.outer,...details,weaveKey].join('/')
    const coatKey=[top,s.cloth,s.outer,s.coatColor,s.accent,weaveKey].join('/')
    const shoeKey=[top,s.shoes,s.footwear,s.accent].join('/')
    const key=[fabricKey,coatKey,shoeKey].join('/')
    if(previous===key)return
    const a=dye(s.cloth),b=dye(s.bottomColor),skin=dye(s.skin),shoeDye=dye(s.shoes)
    const hasSkirt=skirted(bottom),accent=hex(s.accent),coat=hex(s.coatColor)
    const finish=finishFabric(s),accessory=legwear(s)
    attach(shirt,loose(top)||s.outer)
    attach(bow,top===1&&!s.outer)
    attach(pleats,hasSkirt)
    if(shirt.parent)shirtMap(coatKey,(x,y,z)=>{
      const shade=s.outer?jacket(s.outer,x,y,z,coat,accent):tintRGB(blazer(top,x,y,z),...a)
      return finish(shade,x,y,z,s.outer?3:1)
    })
    if(hasSkirt)skirtMap([bottom,s.bottomColor,s.accent,weaveKey].join('/'),(x,y,z)=>{
      const shade=bottom>=firstDesign?designedSkirt(bottom,x,y,z,accent):skirt(bottom,x,y,z)
      return finish(tintRGB(shade,...b),x,y,z,2)
    })
    bow.material.color.set('#ffffff')
    const seam=top===3&&bottom===3 ? .015 : .079
    const layer=inner&&layerFabric(s,top,bottom)
    baseMap(fabricKey,(x,y,z)=>{
      const upper=y>seam,id=upper?top:bottom
      if(upper&&s.gloves){
        const glove=accessory(x,y,z)
        if(glove!==null)return glove
      }
      if(isLayer(id)){
        const color=layer(x,y,z,upper)
        if(color!==null)return color
      }else{
        let shade
        if(upper){
          if(id>=firstDesign)shade=designedTop(id,x,y,z,accent)
          else if(s.outer&&loose(id))shade=y<=.398&&Math.abs(x)<.229?blazer(id,x,y,z):0
          else shade=fabricTop(id,x,y,z)
        }else{
          shade=id>=firstDesign?designedBottom(id,x,y,z,accent):fabricBottom(id,x,y,z)
          if(s.hosiery&&[0,1,7].includes(id)&&y<-.155)shade=0
        }
        if(shade)return finish(tintRGB(shade,...(upper?a:b)),x,y,z,upper?1:2)
      }
      if(!upper&&s.hosiery){
        const sock=accessory(x,y,z)
        if(sock!==null)return sock
      }
      const blush=1-smooth(Math.abs(y+.46),0,.085)
      const warm=0xff0000|(224-10*blush)<<8|(208-8*blush)
      return SKIN|tintRGB(warm,...skin)
    })
    shoeMap(shoeKey,(x,y,z)=>{
      const h=y+rig.bone('Hips').userData.rest.y
      if(s.footwear)return tintRGB(shoe(s.footwear,x,h,z,accent),...shoeDye)
      const trim=[coral,gold,violet,blue,coral,mint,gold,coral,0xa28adf,mint,0x849fe8][top]??accent
      const c=h<.021?ink:h<.032?white:stripe(z-.44*h,-.07,.009)?trim:top>=3&&top!==6?ink:white
      return tintRGB(c,...shoeDye)
    })
    previous=key
  }
}
