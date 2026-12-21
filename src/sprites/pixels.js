// Browser implementation of the T069 semantic raster and palette pipeline.
// WebGL readback is bottom first. All subsequent arrays start at top left.
const linear=Float64Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
const rgb=(b,k)=>(b[k]<<16)|(b[k+1]<<8)|b[k+2]
const toHex=x=>'#'+x.toString(16).padStart(6,'0')
const toRGB=x=>parseInt(x.slice(1),16)
function put(b,k,x){
  b[k]=x>>16;b[k+1]=x>>8;b[k+2]=x;b[k+3]=255
}
// Jobs handle frames serially. Reuse the two surface lookup tables. Every
// touched weight is cleared during winner selection, even for discarded IDs.
export function rasterTables(p,regions){
  const weights=new Uint32Array(65536),priority=new Uint8Array(65536)
  if(p.protect)for(const r of regions)priority[r.id]=r.region==='eyes'?2:r.protected_region?1:0
  return {weights,priority,spans:new Uint32Array(p.oversample**2)}
}
export function raster(source,p,regions,tables=rasterTables(p,regions)){
  const {width:w,height:h,oversample:q}=p,size=w*h,count=q*q
  const {color,ids:labels}=source
  const raw=new Uint8Array(size*4),ids=new Uint16Array(size),solid=new Uint8Array(size)
  const maps=Object.fromEntries(p.maps.map(k=>[k,new Uint8Array(size*4)]))
  const {weights,priority,spans}=tables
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
    let best=0,weight=0
    for(const k of spans){
      const id=labels?labels[k]+256*labels[k+1]:1
      const sum=weights[id]
      weights[id]=0
      if(!sum||labels&&total*2<count*255&&!priority[id])continue
      if(priority[id]>priority[best]||priority[id]===priority[best]&&(sum>weight||sum===weight&&id<best)){
        best=id;weight=sum
      }
    }
    if(!best){
      if(shadow)maps.shadow[offset+3]=Math.round(255*shadow/count)
      continue
    }
    let r=0,g=0,b=0,front=-1,depth=65536
    for(const k of spans){
      if(labels&&labels[k]+256*labels[k+1]!==best)continue
      const a=color[k+3]
      if(!a)continue
      r+=linear[color[k]]*a;g+=linear[color[k+1]]*a;b+=linear[color[k+2]]*a
      if(labels){
        const d=labels[k+2]+labels[k+3]*256
        if(d<depth){front=k;depth=d}
      }
    }
    raw[offset]=srgb(r/weight);raw[offset+1]=srgb(g/weight);raw[offset+2]=srgb(b/weight)
    raw[offset+3]=labels?255:Math.round(total/count)
    ids[i]=best;solid[i]=Number(weight===255*count)
    for(const name of p.maps){
      if(name==='shadow')continue
      const dest=maps[name]
      if(name==='depth'||name==='surface_id'){
        const code=name==='depth'?depth:best
        dest[offset]=code;dest[offset+1]=code>>8
      }else dest.set(source[name].subarray(front,front+3),offset)
      dest[offset+3]=255
    }
  }
  return {raw,ids,solid,maps}
}

function lab(x){
  const r=linear[x>>16],g=linear[x>>8&255],b=linear[x&255]
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
}
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
function palette(frames,p){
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
  const candidates=Array.from(freq,([x,n])=>({x,n,lab:lab(x),d:Infinity}))
  const update=value=>{
    const ref=lab(value)
    for(const c of candidates)c.d=Math.min(c.d,distance(c.lab,ref))
  }
  out.forEach(update)
  while(out.length<p.limit){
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
  const protectedId=new Set(regions.filter(r=>p.protect&&r.protected_region).map(r=>r.id))
  const colors=p.style==='pixel'?palette(frames,p):[]
  const labs=colors.map(lab),cache=new Map()
  let outline
  if(colors.length){
    outline=colors[labs.reduce((best,c,i)=>c[0]<labs[best][0]?i:best,0)]
    const all=colors.map((_,i)=>i)
    const ramps=regions.map(r=>p.mode==='fixed'&&p.ramps[r.region]?.length>=2?p.ramps[r.region]:all)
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
      if(p.stabilize&&n>=3)for(let i=0;i<n;i++){
        if(!clip.loop&&(i===0||i===n-1))continue
        frames[start+i].smooth=stabilize(frames[start+(i+n-1)%n],frames[start+i],frames[start+(i+1)%n],p.width,protectedId)
      }
      start+=n
    }
  }
  const output=[]
  for(const [i,f] of frames.entries()){
    const data=colors.length?cleanup(f,p,protectedId,outline):f.raw
    const desc=plan.frames[i]
    const tag=new TextEncoder().encode([p.width,p.height,desc.clip,desc.direction_deg,desc.frame_index,desc.sample_time_seconds].join('/'))
    const signed=new Uint8Array(data.length+tag.length)
    signed.set(data);signed.set(tag,data.length)
    const hash=await crypto.subtle.digest('SHA-256',signed)
    const key=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
    output.push({key,data,maps:f.maps})
    frames[i]=null
  }
  return {frames:output,colors:colors.map(toHex),outline:colors.length?toHex(outline):null}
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
