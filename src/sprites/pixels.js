// Browser implementation of the T069 semantic raster and palette pipeline.
// WebGL readback is bottom first. All subsequent arrays start at top left.
import {linear,srgb,rgb,toHex,toRGB,put,lab,distance} from './color.js'
import {prepareArt,artFinish} from './art.js'
import {eyeCells} from './portrait.js'
import {trackFrames} from './temporal.js'
import {hasMaterials,needsNormals} from './recipe.js'
import {paletteLimit} from './profiles.js'
import {materialCodes} from './materials.js'
// Jobs handle frames serially. Reuse the two surface lookup tables. Every
// touched weight is cleared during winner selection, even for discarded IDs.
export function rasterTables(p,regions){
  const weights=new Uint32Array(65536),priority=new Uint8Array(65536)
  if(p.protect)for(const r of regions)priority[r.id]=r.region==='eyes'?2:r.protected_region?1:0
  const features=regions.some(r=>r.feature)?Object.fromEntries(regions.map(r=>[r.id,r.feature])):null
  return {weights,priority,features,paint:needsNormals(p),spans:new Uint32Array(p.oversample**2)}
}
export function raster(source,p,regions,tables=rasterTables(p,regions)){
  const frame=sample(source,p,regions,tables,!source.rect&&source.guide)
  if(source.guide)frame.guide=source.guide
  if(!source.rect)return frame
  const [x,y,width,oversample]=source.rect
  const maps=p.maps.filter(k=>k!=='shadow')
  const crop={color:source.face_color,ids:source.face_ids,anchors:source.face_anchors,units:source.units,normal:source.face_normal}
  for(const name of maps)crop[name]=source['face_'+name]
  const hi=sample(crop,{width,height:width,oversample,maps},regions,
    {...tables,spans:new Uint32Array(oversample**2)},source.guide)
  // Keep the original silhouette. All maps follow the same winning sample.
  for(let j=0;j<hi.ids.length;j++){
    const u=x+j%width,v=y+Math.floor(j/width),i=u+v*p.width
    if(u<0||u>=p.width||v<0||v>=p.height||!hi.ids[j]||!tables.features[frame.ids[i]])continue
    frame.ids[i]=hi.ids[j]
    frame.solid[i]=hi.solid[j]
    if(frame.anchors){
      frame.anchors[i]=hi.anchors[j]
      frame.cover[i]=hi.cover[j]
    }
    frame.raw.set(hi.raw.subarray(4*j,4*j+4),4*i)
    if(frame.normals)frame.normals.set(hi.normals.subarray(3*j,3*j+3),3*i)
    for(const k of maps)frame.maps[k].set(hi.maps[k].subarray(4*j,4*j+4),4*i)
  }
  return frame
}
function sample(source,p,regions,tables,guide){
  const {width:w,height:h,oversample:q}=p,size=w*h,count=q*q
  const {color,ids:labels}=source
  const raw=new Uint8Array(size*4),ids=new Uint16Array(size),solid=new Uint8Array(size)
  const anchors=source.anchors?new Uint32Array(size):null,cover=anchors?new Uint8Array(size):null
  const maps=Object.fromEntries(p.maps.map(k=>[k,new Uint8Array(size*4)]))
  const {weights,priority,spans,features}=tables
  const normals=tables.paint&&source.normal?new Uint8Array(size*3):null
  const eyes=guide&&features?eyeCells(labels,regions,w,h,q,guide[2]):null
  for(let i=0;i<size;i++){
    const start=((h-1-Math.floor(i/w))*q+q-1)*w*q+i%w*q
    let total=0,shadow=0
    for(let j=0;j<count;j++){
      const k=(start-Math.floor(j/q)*w*q+j%q)*4
      spans[j]=k
      const id=labels?labels[k]+256*labels[k+1]:1
      if(id){
        const alpha=color[k+3]
        weights[id]+=alpha
        total+=alpha
      }else if(source.shadow&&(source.shadow[k]||source.shadow[k+1]))shadow++
    }
    const offset=i*4
    if(!total){
      if(shadow)maps.shadow[offset+3]=Math.round(255*shadow/count)
      continue
    }
    let best=0,weight=0,winning=0
    for(const k of spans){
      const id=labels?labels[k]+256*labels[k+1]:1
      const sum=weights[id]
      weights[id]=0
      if(!sum||labels&&total*2<count*255&&!priority[id])continue
      let rank=priority[id]
      if(eyes){
        const part=features[id]
        if(part==='iris'||part==='glint')rank=eyes.get(i)===id?3:0
        if(part==='lash'||part==='brow'||part==='mouth'||part==='lip'){
          const threshold=part==='lash'?.16:part==='mouth'?.08:part==='lip'?.14:.24
          if(sum>=total*threshold)rank=2
        }
      }
      if(rank>winning||rank===winning&&(sum>weight||sum===weight&&id<best)){
        best=id;weight=sum;winning=rank
      }
    }
    if(!best){
      if(shadow)maps.shadow[offset+3]=Math.round(255*shadow/count)
      continue
    }
    let r=0,g=0,b=0,front=-1,depth=65536,nearest=Infinity,nx=0,ny=0,nz=0
    for(let j=0;j<count;j++){
      const k=spans[j]
      if(labels&&labels[k]+256*labels[k+1]!==best)continue
      const a=color[k+3]
      if(!a)continue
      r+=linear[color[k]]*a;g+=linear[color[k+1]]*a;b+=linear[color[k+2]]*a
      if(normals){
        nx+=source.normal[k]*a;ny+=source.normal[k+1]*a;nz+=source.normal[k+2]*a
      }
      if(labels){
        const d=labels[k+2]+labels[k+3]*256
        if(d<depth){front=k;depth=d}
        if(anchors){
          const error=(2*(j%q)+1-q)**2+(2*Math.floor(j/q)+1-q)**2
          if(error<nearest){
            const v=source.anchors,hi=v[k+3]
            anchors[i]=v[k]|(hi&3)<<8|v[k+1]<<10|(hi&12)<<16|v[k+2]<<20|(hi&48)<<24
            nearest=error
          }
        }
      }
    }
    raw[offset]=srgb(r/weight);raw[offset+1]=srgb(g/weight);raw[offset+2]=srgb(b/weight)
    raw[offset+3]=labels?255:Math.round(total/count)
    ids[i]=best;solid[i]=Number(weight===255*count)
    // Lighting averages the winning surface. Exported maps still use the
    // frontmost sample of that surface, including on the face crop.
    if(normals){
      normals[3*i]=Math.round(nx/weight)
      normals[3*i+1]=Math.round(ny/weight)
      normals[3*i+2]=Math.round(nz/weight)
    }
    if(cover)cover[i]=Math.round(weight/count)
    for(const name of p.maps){
      if(name==='shadow')continue
      const dest=maps[name]
      if(name==='depth'||name==='surface_id'||anchors&&name==='material_id'){
        const code=name==='depth'?depth:name==='surface_id'?best:regions[best-1].material
        dest[offset]=code;dest[offset+1]=code>>8
      }else dest.set(source[name].subarray(front,front+3),offset)
      dest[offset+3]=255
    }
  }
  return {raw,ids,solid,maps,normals,...(anchors?{anchors,cover,units:source.units[0]}:{})}
}

function palette(frames,p,art){
  if(p.mode==='fixed')return p.colors.map(toRGB)
  const out=p.colors.filter((_,i)=>p.mode==='limited'||p.locked.includes(i)).map(toRGB)
  const skip=new Set(out),freq=new Map()
  const step=Math.ceil(frames.length*p.width*p.height/32768)
  let index=0
  for(const {raw} of frames){
    for(;index<raw.length;index+=step*4){
      if(!raw[index+3])continue
      const col=rgb(raw,index)
      if(!skip.has(col))freq.set(col,1+(freq.get(col)||0))
    }
    index-=raw.length
  }
  // Reserve candidates for material shadows even in a uniformly lit clip.
  if(art)for(const x of art.shadows)if(!skip.has(x)&&!freq.has(x))freq.set(x,1)
  // Sparse sampling on long clips can miss both eyes entirely.
  if(art)for(const x of art.accents)if(!skip.has(x)&&!freq.has(x))freq.set(x,1)
  const candidates=Array.from(freq,([x,n])=>({x,n,lab:lab(x),d:Infinity}))
  const update=value=>{
    const ref=lab(value)
    for(const c of candidates)c.d=Math.min(c.d,distance(c.lab,ref))
  }
  out.forEach(update)
  const limit=paletteLimit(p)
  while(out.length<limit){
    let best=null,high=-1
    for(const c of candidates){
      if(c.d<=0)continue
      const score=out.length?c.d*(1+Math.min(c.n,64)/1024):c.n
      if(score>high||score===high&&c.x<best.x){best=c;high=score}
    }
    if(!best)break
    out.push(best.x)
    update(best.x)
  }
  if(!out.length)throw Error('В кадре не найден персонаж')
  return out
}

function stabilize(a,b,c,width,protectedId){
  const copy=b.pixels.slice(),w=width
  const A=new Uint32Array(a.pixels.buffer),B=new Uint32Array(b.pixels.buffer),C=new Uint32Array(c.pixels.buffer)
  for(let i=w+1;i<B.length-w-1;i++){
    if(i%w===0||i%w===w-1||!B[i]||B[i]===A[i]||A[i]!==C[i]||protectedId.has(b.ids[i]))continue
    let ok=true,anchor=false,error=0
    for(let k=i*4;k<i*4+3;k++){
      const e=Math.abs(b.raw[k]-a.pixels[k])
      if(e>40)ok=false
      error+=e-Math.abs(b.raw[k]-b.pixels[k])
    }
    if(!ok||error>9)continue
    for(let y=-w;y<=w&&ok;y+=w)for(let j=i+y-1;j<=i+y+1;j++){
      if(!b.solid[j]||!a.solid[j]||!c.solid[j]||b.ids[j]!==b.ids[i]||a.ids[j]!==b.ids[i]||c.ids[j]!==b.ids[i]){ok=false;break}
      if(B[j]===A[i]&&B[j]===A[j]&&B[j]===C[j])anchor=true
      for(let k=j*4;k<j*4+3;k++)if(Math.abs(a.raw[k]-b.raw[k])>3||Math.abs(c.raw[k]-b.raw[k])>3)ok=false
    }
    if(ok&&anchor)copy.set(a.pixels.subarray(i*4,i*4+4),i*4)
  }
  return copy
}
function cleanup(f,p,protectedId,outline){
  const {ids,solid}=f,w=p.width,h=p.height
  const pixels=f.smooth||f.pixels,words=new Uint32Array(pixels.buffer),data=pixels.slice(),out=new Uint32Array(data.buffer)
  const neighbours=[1,-1,w,-w]
  for(let i=0;i<ids.length;i++){
    if(!ids[i]||protectedId.has(ids[i]))continue
    const x=i%w,y=Math.floor(i/w)
    if(p.clean&&solid[i]&&x>0&&x<w-1&&y>0&&y<h-1&&neighbours.every(j=>ids[i+j]===ids[i]&&solid[i+j]&&words[i+j]===words[i+1]))out[i]=words[i+1]
    if(p.bands&&solid[i]&&x>0&&x<w-1&&y>0&&y<h-1){
      const votes=new Map()
      for(const d of [1,-1,w,-w,w+1,w-1,-w+1,-w-1]){
        if(!solid[i+d]||ids[i+d]!==ids[i])continue
        const n=(votes.get(words[i+d])||0)+1
        votes.set(words[i+d],n)
        if(n>=6&&distance(lab(rgb(pixels,i*4)),lab(rgb(pixels,(i+d)*4)))<.009)out[i]=words[i+d]
      }
    }
    edge:for(let radius=1;radius<=p.outline;radius++)for(let dx=-radius;dx<=radius;dx++){
      const dy=radius-Math.abs(dx)
      if(x+dx<0||x+dx>=w||y-dy<0||y+dy>=h||!ids[i+dx-dy*w]||!ids[i+dx+dy*w]){
        put(data,i*4,outline)
        break edge
      }
    }
  }
  return data
}

export async function finish(frames,p,plan,regions){
  const protectedId=new Set(regions.filter(r=>p.protect&&r.protected_region||r.feature&&r.feature!=='face').map(r=>r.id))
  const art=p.art?prepareArt(frames,p,regions):null
  const colors=p.style==='pixel'?palette(frames,p,art):[]
  const labs=colors.map(lab),cache=new Map()
  let outline,draw
  if(colors.length){
    outline=colors[labs.reduce((best,c,i)=>c[0]<labs[best][0]?i:best,0)]
    const all=colors.map((_,i)=>i)
    const ramps=regions.map(r=>{
      if(p.mode!=='fixed')return all
      const zone=r.paint==='metal'&&p.ramps.metal?.length>=2?'metal':r.paint==='fabric'?'clothing':r.paint==='skin'?'skin':r.region
      return p.ramps[zone]?.length>=2?p.ramps[zone]:all
    })
    if(art)draw=artFinish(p,art,colors,labs,ramps,protectedId)
    for(const f of frames){
      f.pixels=f.raw.slice()
      for(let i=0;i<f.ids.length;i++){
        const id=f.ids[i]
        if(!id)continue
        const x=rgb(f.raw,4*i),choices=ramps[id-1]||all,key=x+(choices===all?0:id*16777216)
        let pick=cache.get(key)
        if(pick===undefined){
          const ref=lab(x)
          let min=Infinity
          for(const j of choices){
            const d=distance(ref,labs[j])
            if(d<min){pick=colors[j];min=d}
          }
          if(cache.size<262144)cache.set(key,pick)
        }
        put(f.pixels,i*4,pick)
      }
    }
    let start=0
    for(const clip of plan.clips)for(const angle of plan.directions){
      const n=clip.frames_per_direction
      if(p.stabilize&&n>=3&&!p.tracking)for(let i=0;i<n;i++){
        if(!clip.loop&&(i===0||i===n-1))continue
        frames[start+i].smooth=stabilize(frames[start+(i+n-1)%n],frames[start+i],frames[start+(i+1)%n],p.width,protectedId)
      }
      start+=n
    }
  }
  const render=f=>draw?draw(f):colors.length?cleanup(f,p,protectedId,outline):f.raw
  if(p.tracking&&p.stabilize&&colors.length)trackFrames(frames,p,plan,regions,render,colors,labs)
  const output=[]
  const zones=hasMaterials(p)?[0,...regions.map(r=>materialCodes[r.paint]||0)]:null
  for(const [i,f] of frames.entries()){
    const data=f.tracked||render(f)
    const desc=plan.frames[i]
    const tag=new TextEncoder().encode([p.width,p.height,desc.clip,desc.direction_deg,desc.frame_index,desc.sample_time_seconds].join('/'))
    const signed=new Uint8Array(data.length+tag.length)
    signed.set(data);signed.set(tag,data.length)
    const hash=await crypto.subtle.digest('SHA-256',signed)
    const key=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    const frame={key,data,maps:f.maps}
    if(zones)frame.zones=Uint8Array.from(f.ids,id=>zones[id])
    output.push(frame)
    frames[i]=null
  }
  return {frames:output,colors:colors.map(toHex),outline:colors.length&&!art?toHex(outline):null}
}

export function edited(frame,p,colors){
  const edits=p.patches[frame.key]
  if(!edits)return frame.data
  const data=frame.data.slice()
  for(const [i,value] of Object.entries(edits)){
    if(value===null)data.fill(0,i*4,i*4+4)
    else if((!colors.length||colors.includes(value))&&(!p.maps.length||frame.data[i*4+3]))put(data,i*4,toRGB(value))
  }
  return data
}
