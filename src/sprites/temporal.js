import {rgb,toRGB,put,distance} from './color.js'

// Nearest point on the same visible mesh in its undeformed local space.
// Quantize the search grid, not the output. Look across the wrap of the
// packed 10-bit axes. Opposite sides of an occluder have different IDs.
const delta=(a,b)=>((a-b+512)&1023)-512
export function lookup(frame,w,h){
  const {ids,anchors,units}=frame
  const radius=Math.max(1.6,units*1.35)
  const shift=Math.min(10,Math.ceil(Math.log2(2*radius)))
  const mask=(1024>>shift)-1
  const key=(id,x,y,z)=>id*1073741824+((x&mask)<<20)+((y&mask)<<10)+(z&mask)
  const heads=new Map(),next=new Int32Array(ids.length)
  for(let i=0;i<ids.length;i++)if(ids[i]){
    const a=anchors[i]
    const k=key(ids[i],a>>shift,a>>(10+shift),a>>(20+shift))
    next[i]=heads.get(k)??-1
    heads.set(k,i)
  }
  const maxJump=Math.max(6,Math.max(w,h)*.42)
  return (id,point,i)=>{
    const x=point&1023,y=point>>10&1023,z=point>>20
    const l=(x-radius)>>shift,r=(x+radius)>>shift
    const t=(y-radius)>>shift,b=(y+radius)>>shift
    const near=(z-radius)>>shift,far=(z+radius)>>shift
    let best=-1,min=radius*radius
    for(let u=l;u<=r;u++)for(let v=t;v<=b;v++)for(let d=near;d<=far;d++){
      let j=heads.get(key(id,u,v,d))
      // Reject ambiguous matches on collapsed or unusually scaled meshes.
      let candidates=0
      for(;j>=0;j=next[j]){
        if(++candidates>96)return -1
        const a=anchors[j]
        const diff=delta(x,a)**2+delta(y,a>>10)**2+delta(z,a>>20)**2
        if(diff>min)continue
        const jump=(i%w-j%w)**2+(Math.floor(i/w)-Math.floor(j/w))**2
        if(jump>maxJump*maxJump)continue
        const score=diff+jump*units*units*.0009
        if(score<min){min=score;best=j}
      }
    }
    return best
  }
}

// The cross section of a narrow rod often covers two almost empty pixels.
// Measure its typical width over the take. Keep a connected run centred on
// the most covered cells. Never cut into a crossing hand, garment or guard.
function strokes(frames,p,regions,locked){
  const w=p.width
  const types=new Set(regions.map(r=>r.stroke).filter(Boolean))
  for(const type of types){
    const members=new Set(regions.filter(r=>r.stroke===type).map(r=>r.id))
    const widths=[],runs=[]
    for(const f of frames){
      let left=w,right=0,top=p.height,bottom=0
      const points=[]
      for(let i=0;i<f.ids.length;i++)if(members.has(f.ids[i])){
        const x=i%w,y=Math.floor(i/w)
        left=Math.min(x,left);right=Math.max(x,right)
        top=Math.min(y,top);bottom=Math.max(y,bottom)
        points.push(i)
      }
      const dx=right-left,dy=bottom-top
      if(Math.max(dx,dy)<6)continue
      const horizontal=dx>=dy,lines=new Map()
      for(const i of points){
        const pos=horizontal?i%w:Math.floor(i/w)
        if(!lines.has(pos))lines.set(pos,[])
        lines.get(pos).push(i)
      }
      const slope=Math.hypot(dx,dy)/Math.max(dx,dy)
      const area=points.reduce((sum,i)=>sum+f.cover[i]/255,0)
      widths.push(area/lines.size/slope)
      runs.push({f,lines,slope,step:horizontal?w:1})
    }
    if(!runs.length)continue
    widths.sort((a,b)=>a-b)
    const width=widths[Math.floor(widths.length/2)]
    for(const {f,lines,slope,step} of runs){
      const target=Math.max(1,Math.round(width*slope))
      const keep=new Set()
      for(const row of lines.values()){
        if(row.length<=target||row.at(-1)-row[0]!==step*(row.length-1)){
          for(const i of row)keep.add(i)
          continue
        }
        let best=0,high=-1
        for(let j=0;j<=row.length-target;j++){
          let sum=0
          for(let k=0;k<target;k++)sum+=f.cover[row[j+k]]
          if(sum>high){best=j;high=sum}
        }
        for(const i of row.slice(best,best+target))keep.add(i)
      }
      for(const [pos,row] of lines)for(const i of row){
        if(keep.has(i)||f.cover[i]>=192||locked.has(rgb(f.pixels,i*4)))continue
        const cross=j=>step===w?Math.floor(j/w):j%w
        const connected=adj=>!adj||adj.some(j=>keep.has(j)&&row.some(k=>keep.has(k)&&Math.abs(cross(j)-cross(k))<=1))
        if(!connected(lines.get(pos-1))||!connected(lines.get(pos+1)))continue
        if([i-w,i+w,i-1,i+1].some(j=>f.ids[j]&&!members.has(f.ids[j])))continue
        f.ids[i]=0;f.solid[i]=0
        f.pixels.fill(0,i*4,i*4+4)
        for(const map of Object.values(f.maps))map.fill(0,i*4,i*4+4)
      }
    }
  }
}

function edge(f,i,w){
  return i%w===0||i%w===w-1||!f.ids[i-1]||!f.ids[i+1]||!f.ids[i-w]||!f.ids[i+w]
}

// Votes come from the original three frames, never from earlier corrections.
// This makes the first frame of a loop equivalent to every other frame.
function correct(a,b,c,prev,next,p,regions,swatches,locked){
  const w=p.width,out=b.pixels.slice(),ink=p.tracking===2
  for(let i=0;i<b.ids.length;i++){
    const id=b.ids[i]
    if(!id)continue
    const region=regions[id-1]
    if(region.region==='features'||region.region==='eyes'||region.feature&&region.feature!=='face')continue
    const here=rgb(b.pixels,i*4)
    if(locked.has(here)||locked.has(rgb(b.raw,i*4)))continue
    const boundary=edge(b,i,w)
    if(!ink&&(boundary||!b.solid[i]))continue
    const j=prev(id,b.anchors[i],i)
    if(j<0)continue
    const x=rgb(a.pixels,j*4)
    if(x===here)continue
    const k=next(id,b.anchors[i],i)
    if(k<0)continue
    const y=rgb(c.pixels,k*4)
    if(y===here||locked.has(x)||locked.has(y))continue
    // Do not drag a silhouette line through an interior region.
    if(edge(a,j,w)!==boundary||edge(c,k,w)!==boundary)continue
    const A=swatches.get(x),B=swatches.get(here),C=swatches.get(y)
    const ac=distance(A,C),ab=distance(A,B),bc=distance(B,C)
    if(ac>.004||ac*3>Math.min(ab,bc))continue
    // A real flash, a dividing line or a passing highlight should survive.
    const limit=ink?(boundary?.085:.052):.024
    if(Math.max(ab,bc)>limit)continue
    if(Math.abs(B[1]-A[1])+Math.abs(B[2]-A[2])>.145)continue
    put(out,i*4,ab<=bc?x:y)
  }
  return out
}

export function trackFrames(frames,p,plan,regions,render,colors,labs){
  const locked=new Set(p.locked.map(i=>toRGB(p.colors[i])))
  const swatches=new Map(colors.map((c,i)=>[c,labs[i]]))
  let start=0
  for(const clip of plan.clips)for(const angle of plan.directions){
    const n=clip.frames_per_direction
    const group=frames.slice(start,start+n)
    start+=n
    if(n<3||!group[0].anchors)continue
    if(p.tracking===2&&p.protect)strokes(group,p,regions,locked)
    // Resolve the normal material ramps and outline before comparing tones.
    for(const f of group)f.pixels=render(f)
    const index=i=>lookup(group[(i+n)%n],p.width,p.height)
    let prev=index(-1),now=index(0)
    for(let i=0;i<n;i++){
      const next=index(i+1),f=group[i]
      f.tracked=!clip.loop&&(i===0||i===n-1)?f.pixels:
        correct(group[(i+n-1)%n],f,group[(i+1)%n],prev,next,p,regions,swatches,locked)
      prev=now;now=next
    }
    for(const f of group){
      f.pixels=null;f.anchors=null;f.cover=null
    }
  }
}

// Compare edited colour frames, excluding the empty background. Report the
// seam separately so that it cannot bias the median of ordinary transitions.
export function transitionStats(frames){
  if(frames.length<3)return null
  const words=frames.map(f=>new Uint32Array(f.buffer,f.byteOffset,f.length/4))
  const changes=words.map((a,i)=>{
    const b=words[(i+1)%words.length]
    let area=0,changed=0
    for(let j=0;j<a.length;j++){
      if(!a[j]&&!b[j])continue
      area++
      if(a[j]!==b[j])changed++
    }
    return changed/Math.max(1,area)
  })
  const seam=changes.pop()
  changes.sort((a,b)=>a-b)
  const m=changes.length>>1
  const usual=changes.length%2?changes[m]:(changes[m-1]+changes[m])/2
  return {seam,usual}
}
