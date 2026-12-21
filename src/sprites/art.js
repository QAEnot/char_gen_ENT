import {paintSurfaces} from './materials.js'
import {amount,profiles,paintProfile} from './profiles.js'
import {hasMaterials} from './recipe.js'
import {portrait} from './portrait.js'
import {lab,fromLab,rgb,toRGB,put,distance} from './color.js'

const clamp=x=>Math.min(1,Math.max(0,x))
// Shoulder colours for shade and light. Keep the character's own hue in
// midtones instead of replacing all hair or skin with a single colour.
const tints={
  vivid:[.014,-.032,.015,.012],
  sunset:[.052,-.046,.044,.065],
  moon:[.002,-.073,-.044,-.035]
}
function grade(color,kind,art,small){
  let [L,a,b]=lab(color)
  const hair=kind==='hair',skin=kind==='skin'
  const gain=hair?1.38:skin?1.14:1.24
  const shade=clamp((.76-L)*2),light=clamp((L-.54)*2)
  const [sa,sb,la,lb]=tints[art.tone]
  a=a*gain+shade*sa+light*la
  b=b*gain+shade*sb+light*lb
  const mid=hair?.69:skin?.71:.55
  L=clamp((L-mid)*(hair?1.35:1.13)+mid)
  if(art.blocks){
    const steps=(art.blocks===2?5:8)+(small?0:3)
    const target=Math.round(L*steps)/steps
    L+=(target-L)*(art.blocks===2?.86:.66)
  }
  return fromLab(L,a,b)
}

export function prepareArt(frames,p,regions){
  const kinds=[],caches=new Map(),shadows=new Set()
  for(const r of regions)kinds[r.id]=r.region
  // Use one size for the entire job. A moving weapon or a bent knee
  // must not change the outline strength from one frame to the next.
  let height=0
  for(const {ids} of frames){
    let lo=ids.length,hi=-1
    for(let i=0;i<ids.length;i++)if(ids[i]&&kinds[ids[i]]!=='weapon'){
      if(i<lo)lo=i
      hi=i
    }
    if(hi>=lo)height=Math.max(height,Math.floor(hi/p.width)-Math.floor(lo/p.width)+1)
  }
  const size=clamp(((height||p.height)-16)/80)
  const locked=new Set(p.locked.map(i=>toRGB(p.colors[i])))
  const bins=new Map(),accents=new Set()
  const softSkin=p.art.skin?{...p.art,blocks:0}:null
  for(const f of frames){
    for(let i=0;i<f.ids.length;i++){
      const id=f.ids[i]
      if(!id)continue
      const kind=kinds[id],x=rgb(f.raw,4*i)
      if(kind==='eyes'||kind==='features'||kind==='weapon'||locked.has(x))continue
      const soft=softSkin&&regions[id-1].paint==='skin'
      const key=soft?'softSkin':kind
      if(!caches.has(key))caches.set(key,new Map())
      const cache=caches.get(key)
      let y=cache.get(x)
      if(y===undefined){
        y=grade(x,soft?'skin':kind,soft?softSkin:p.art,size<.5)
        if(cache.size<32768)cache.set(x,y)
      }
      put(f.raw,4*i,y)
      if(p.mode!=='fixed'&&p.outline){
        // Bounded 4-bit histogram. Generate shadow swatches from the most
        // common colour families, not from individual highlights/noise.
        const bin=y&0xf0f0f0
        bins.set(bin,(bins.get(bin)||0)+1)
      }
    }
    if(hasMaterials(p))paintSurfaces(f,p,regions,locked)
    paintProfile(f,p,regions,locked,size)
    f.normals=null
    if(f.guide)portrait(f,p,regions,locked,accents)
  }
  for(const [color] of [...bins].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,16)){
    const [l,a,b]=lab(color|0x080808)
    shadows.add(fromLab(Math.max(.18,l-.19-size*.15),a*.92+.012,b*.91-.035))
  }
  return {size,kinds,shadows,locked,accents}
}

// Work from an immutable pass. A decision at x must not change the vote at x+1.
function clusters(f,p,art,protectedId,swatches){
  const pixels=f.smooth||f.pixels,data=pixels.slice()
  if(!p.art.blocks&&!p.clean&&!p.bands)return data
  const w=p.width,{ids,solid}=f
  const offsets=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
  const votes=new Uint32Array(8),counts=new Uint8Array(8)
  const threshold=[0,.011,.024][p.art.blocks]
  for(let i=w+1;i<ids.length-w-1;i++){
    const id=ids[i]
    if(!id||!solid[i]||i%w===0||i%w===w-1||protectedId.has(id)||art.kinds[id]==='features')continue
    const here=rgb(pixels,4*i)
    if(art.locked.has(here))continue
    let best=0,score=0,used=0,match=0
    for(let j=0;j<8;j++){
      const at=i+offsets[j]
      if(ids[at]!==id||!solid[at])continue
      const c=rgb(pixels,4*at)
      if(c===here){match++;continue}
      let slot=0
      while(slot<used&&votes[slot]!==c)slot++
      if(slot===used){used++;votes[slot]=c;counts[slot]=0}
      const count=++counts[slot]
      if(count>score){best=c;score=count}
    }
    if(score<4||match>=3)continue
    const delta=distance(swatches.get(here),swatches.get(best))
    if(p.clean&&!match&&score>=5&&delta<.035||
       p.bands&&score>=6&&delta<.009||
       p.art.blocks&&score>=(p.art.blocks===2?4:5)&&delta<threshold)put(data,i*4,best)
  }
  return data
}

export function artFinish(p,art,colors,labs,ramps,protectedId){
  const {size,kinds,locked}=art,w=p.width,h=p.height
  const swatches=new Map(colors.map((c,i)=>[c,labs[i]]))
  const levels=[.04+.095*size,.14+.23*size,.07+.1*size,.26+.22*size]
  const strength=amount(p.art),style=p.art.profile
  if(strength)for(let i=0;i<levels.length;i++)levels[i]*=1+(profiles[style].ink-1)*strength
  const inks=new Map()
  // Cache by allowed palette, colour and pressure. Fixed material ramps
  // constrain the ink as well as the fill.
  function shade(color,id,level){
    const choices=ramps[id-1]
    if(!inks.has(choices))inks.set(choices,new Map())
    const cache=inks.get(choices),key=color+level*16777216
    if(cache.has(key))return cache.get(key)
    const [L,a,b]=swatches.get(color)
    const common=style==='retro'&&level!==0?strength:0
    const tint=style==='jrpg'?strength:0,cool=style==='modern'?strength:0
    let pick=color,min=Infinity
    for(const j of choices){
      const [l,u,v]=labs[j]
      if(l>L)continue
      const d=(l-L+levels[level]+common*.24)**2+
        1.6*((u-a*(1-common)-.01-tint*.038+cool*.032)**2+(v-b*(1-common)+.02+cool*.04)**2)
      if(d<min){pick=colors[j];min=d}
    }
    cache.set(key,pick)
    return pick
  }
  return f=>{
    const {ids}=f
    const data=clusters(f,p,art,protectedId,swatches)
    if(!p.outline)return data
    const outside=p.art.edge==='outside'
    for(let i=0;i<ids.length;i++){
      const id=ids[i]
      if(!id||protectedId.has(id)||kinds[id]==='features')continue
      const color=rgb(data,i*4)
      if(locked.has(color))continue
      const x=i%w,y=Math.floor(i/w)
      const left=!x||!ids[i-1],right=x===w-1||!ids[i+1]
      const up=!y||!ids[i-w],down=y===h-1||!ids[i+w]
      if(outside){
        // Only cast to the lower/right side. Require a clear channel on
        // the far side so the stroke can't fill a narrow slit between limbs.
        if(!right&&!down)continue
        const ink=shade(color,id,3)
        if(right&&x+3<w&&!ids[i+2]&&!ids[i+3]&&(!y||!ids[i+2-w])&&(y===h-1||!ids[i+2+w]))put(data,4*(i+1),ink)
        if(down&&y+3<h&&!ids[i+2*w]&&!ids[i+3*w]&&(!x||!ids[i+2*w-1])&&(x===w-1||!ids[i+2*w+1]))put(data,4*(i+w),ink)
        continue
      }
      if(left&&right||up&&down)continue
      // A two-pixel section gets ink on the shadow side only.
      let level
      if(right||down)level=1
      else if(left||up){
        if(left&&(x+2>=w||!ids[i+2])||up&&(y+2>=h||!ids[i+2*w]))continue
        level=0
      }else if(p.outline===2&&size>.4&&x>=2&&x<w-2&&y>=2&&y<h-2&&
        (!ids[i+2]&&ids[i-2]||!ids[i+2*w]&&ids[i-2*w]))level=2
      else continue
      put(data,i*4,shade(color,id,level))
    }
    return data
  }
}
