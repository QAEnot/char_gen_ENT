import {lab,fromLab,put,rgb} from './color.js'

// Allocate pixel area separately to each visible eye. An iris that straddles
// four cells at low resolution should leave one readable mark, not four dots.
export function eyeCells(labels,regions,w,h,q,scale){
  const marks=new Map(),eyes=new Map()
  for(const r of regions)if(r.side)eyes.set(r.id,{...r,cells:new Map(),area:0})
  for(let k=0;k<labels.length;k+=4){
    const eye=eyes.get(labels[k]+256*labels[k+1])
    if(!eye)continue
    const x=Math.floor(k/4/q)%w,y=h-1-Math.floor(k/4/(w*q*q)),i=x+w*y
    eye.cells.set(i,(eye.cells.get(i)||0)+1)
    eye.area++
  }
  for(const eye of eyes.values()){
    const area=eye.area/(q*q),glint=eye.feature==='glint'
    if(area<(glint?.45:Math.min(.2,.00012*scale**2)))continue
    const cells=[...eye.cells].sort((a,b)=>b[1]-a[1]||a[0]-b[0])
    const count=Math.max(1,Math.round(area*(glint?1:1.15)))
    for(const [i,n] of cells.slice(0,count)){
      if(n<cells[0][1]*.19)break
      if(glint||!marks.has(i))marks.set(i,eye.id)
    }
  }
  return marks
}

// A tiny eye gets one dark, coloured mark. On larger eyes the lid, pupil,
// reflected light and catchlight share the footprint of the visible iris.
function drawEye(points,tint,bold,paint){
  if(!points.length)return
  let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity
  let a=0,b=0
  for(const pt of points){
    top=Math.min(top,pt.y);bottom=Math.max(bottom,pt.y)
    left=Math.min(left,pt.x);right=Math.max(right,pt.x)
    const [,u,v]=lab(pt.color)
    a+=u;b+=v
  }
  if(tint!==0xffffff){
    const ref=lab(tint)
    a=ref[1];b=ref[2]
  }else{
    a/=points.length;b/=points.length
  }
  const gain=Math.min(bold?2.1:1.35,(bold?.18:.12)/Math.max(.001,Math.hypot(a,b)))
  a*=gain;b*=gain
  const height=bottom-top+1,width=right-left+1
  const spark=bold&&points.length>=5&&width>=1.8&&height>=1.8
  let glint=null,nearest=Infinity
  for(const pt of points){
    const u=(pt.x-left+.5)/width,v=(pt.y-top+.5)/height
    const d=(u-.26)**2+(v-.32)**2+(pt.glint?0:.3)
    if(d<nearest){nearest=d;glint=pt}
  }
  for(const pt of points){
    const u=(pt.x-left+.5)/width,v=(pt.y-top+.5)/height
    const pupil=((u-.5)/.23)**2+((v-.43)/.34)**2<=1
    let color
    if(spark&&pt===glint)color=0xfffbff
    else if(!bold){
      const [l,x,y]=lab(pt.color)
      color=fromLab(Math.min(height<1.6?.44:.97,l*.94),x*1.25,y*1.25)
    }else if(height<1.6)color=fromLab(.34,a*.8,b*.8)
    else if(v<.25||pupil)color=fromLab(.23,a*.43,b*.43-.02)
    else color=fromLab(v>.68?.73:.51,a,b)
    paint(pt.i,color)
  }
}

export function portrait(frame,p,regions,locked,accents){
  const {raw,ids,guide}=frame,w=p.width
  const [cx,cy,scale,ux,uy,left,right]=guide
  const length=Math.hypot(ux,uy)||1
  const project=(x,y)=>[(y*ux-x*uy)/length,-(x*ux+y*uy)/length]
  const eyes={left:[],right:[]},bold=p.art.face===2
  const isSkin=i=>regions[ids[i]-1]?.region==='skin'
  function paint(i,color){
    if(locked.has(rgb(raw,i*4)))return
    put(raw,i*4,color)
    if(accents.size<512)accents.add(color)
  }
  for(let i=0;i<ids.length;i++){
    if(!ids[i])continue
    const r=regions[ids[i]-1]
    const part=r.feature,x=i%w,y=Math.floor(i/w)
    if(r.side){
      const [u,v]=project(x,y)
      eyes[r.side].push({i,x:u,y:v,color:rgb(raw,4*i),glint:part==='glint'})
    }else if(part==='lash'||part==='brow'||part==='lip'||part==='mouth'){
      const [l,a,b]=lab(rgb(raw,i*4))
      if(part==='lip'||part==='mouth'){
        paint(i,fromLab(Math.min(bold?.53:.64,l*.85),Math.max(.065,a),b*.75))
      }else{
        const shade=part==='lash'?(bold?.29:.42):(bold?.52:.6)
        paint(i,fromLab(Math.min(shade,l),a*.8,b*.8-.015))
      }
    }else if(r.region==='hair'&&p.art.hair){
      const color=rgb(raw,i*4)
      if(locked.has(color))continue
      const [tx,ty]=project(x+.5-cx,y+.5-cy)
      const u=tx/scale,v=-ty/scale
      const [l,a,b]=lab(color)
      const fringe=isSkin(i+w)||x>0&&isSkin(i-1)||x+1<w&&isSkin(i+1)
      const seam=x+1<w&&ids[i+1]!==ids[i]&&regions[ids[i+1]-1]?.region==='hair'
      // Follow the curved crown, with short gaps between groups of locks.
      const band=.136-1.25*u*u+.004*Math.cos(u*113)
      const half=Math.max(.49/scale,.009)
      const shine=p.art.hair===2&&scale>=22&&Math.abs(u)<.11&&Math.abs(v-band)<half&&
        (scale<50||Math.cos(u*164+.6)>-.78)
      if(fringe||seam){
        put(raw,i*4,fromLab(Math.max(.12,l-(fringe?.145:.08)),a+.014,b-.024))
      }else if(shine){
        put(raw,i*4,fromLab(Math.min(1,l+.19),a*.58,b*.5-.012))
      }
    }
  }
  drawEye(eyes.left,left,bold,paint)
  drawEye(eyes.right,right,bold,paint)
}
