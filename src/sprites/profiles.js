import {lab,fromLab,put,rgb} from './color.js'

// Profiles are an optional finishing pass. None of their defaults overwrite
// the underlying recipe, even when switching from one look to another.
export const profiles={
  retro:{name:'Retro 16-bit',label:'Крупные пятна',cap:16,ink:1.28,
    note:'Ступенчатые тени и общая тёмная линия объединяют мелкие детали.'},
  jrpg:{name:'JRPG',label:'Тёплый свет',cap:32,ink:.74,
    note:'Мягкий свет сверху, персиковые полутона и ягодные тени.'},
  fighting:{name:'Fighting',label:'Резкий рельеф',cap:40,ink:1.4,
    note:'Боковой свет подчёркивает форму мышц, складки и грани оружия.'},
  modern:{name:'Modern Pixel Art',label:'Цветной край',ink:.8,
    note:'Холодный контровой свет и сливовые тени на поворотах формы.'},
  cel:{name:'Anime Cel',label:'Чёткие тени',cap:32,ink:1.1,
    note:'Разделение света и тени на плоскости, тонкие линии между деталями.'}
}
export const amount=art=>art?.profile?(art.strength??100)/100:0
export function paletteLimit(p){
  const cap=profiles[p.art?.profile]?.cap
  if(!cap||!amount(p.art)||p.mode!=='automatic')return p.limit
  return Math.max(p.locked.length,Math.min(p.limit,cap))
}
const clamp=v=>Math.min(1,Math.max(0,v))
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)}
const mix=(x,y,t)=>x+(y-x)*t

// Discretize hue as well as value. The same small set of shadow colours
// can serve more than one costume material in the shared animation palette.
function retro(L,a,b,skin){
  const band=clamp(Math.round((L-.13)*5)/4)
  const angle=Math.round(Math.atan2(b,a)*6/Math.PI)*Math.PI/6
  const chroma=Math.min(.205,Math.round(Math.hypot(a,b)*12)*.095)
  const light=skin?.22+band*.76:.17+band*.78
  return [light,Math.cos(angle)*chroma+.024*(1-band),Math.sin(angle)*chroma-.067*(1-band)+.016*band]
}
function jrpg(L,a,b,skin,x,y,z){
  const key=smooth((-.4*x+.72*y+.54*z+.34)*.84)
  const blush=skin?.033:.013,shadow=1-key
  return [.14+L*.8+key*.085, a*.87+blush+.022*shadow,
    b*.79+.058*key-.036*shadow]
}
function fighting(L,a,b,skin,x,y,z,bend){
  const key=-.79*x+.46*y+.4*z
  const shadow=1-smooth((key+.15)*3.2)
  const rim=smooth((.42-z)*3.6)*smooth((x+.08)*2.5)
  const low=clamp((L-.08)*3)
  const value=(L-.51)*1.24+.52+(.065-.226*shadow)*low+
    Math.max(-.12,Math.min(.10,bend*.21))+rim*.24
  return [value,a*1.04+.031*shadow+.022*rim,
    b*1.08-(skin?.026:.067)*shadow+.07*rim]
}
function modern(L,a,b,skin,x,y,z){
  const key=clamp(.5-.28*x+.43*y+.18*z)
  const rim=smooth((.63-z)*2.1)*smooth((x+.35)*1.8)
  const shadow=1-smooth((L-.16)/.59)
  const glow=(skin?.42:1)*rim
  return [L*.94+.02+.055*key+.18*glow,
    a*(1-.46*glow)+.042*shadow-.124*glow-.016*key,
    b*(1-.62*glow)-.068*shadow-.045*glow+.008*key]
}

// Smooth within a colour family before splitting light and shade. Darken
// just one side of an internal seam, leaving thin lines and prints intact.
function cel(L,a,b,skin,x,y,z,mean,seam){
  const key=-.54*x+.72*y+.435*z
  const base=mix(L,mean,.72)
  const flat=Math.round(base*6)/6
  const shade=key<.08?1:0
  const value=mix(base,flat,.78)+(.035-.15*shade)*clamp(base*3)-seam*.17
  return [value,a*.9+.019*shade,b*.86-(skin?.014:.045)*shade]
}

export function paintProfile(f,p,regions,locked,size){
  const strength=amount(p.art)
  if(!strength)return
  const {ids,raw,normals}=f,w=p.width,style=p.art.profile
  const celShading=style==='cel',relief=style==='fighting'
  const original=celShading?raw.slice():raw
  const offsets=[-1,1,-w,w]
  for(let i=0;i<ids.length;i++){
    const id=ids[i]
    if(!id)continue
    const r=regions[id-1],kind=r.region
    if(kind==='eyes'||kind==='features'||r.feature&&r.feature!=='face')continue
    const c=rgb(original,i*4)
    if(locked.has(c))continue
    const [L,a,b]=lab(c),skin=(r.paint||kind)==='skin'
    let x=0,y=0,z=1
    if(normals){
      x=normals[3*i]-127.5;y=normals[3*i+1]-127.5;z=normals[3*i+2]-127.5
      const len=Math.hypot(x,y,z)||1
      x/=len;y/=len;z=Math.abs(z)/len
    }
    let bend=0,sum=2*L,count=2,seam=0
    if(relief||celShading){
      const col=i%w
      let inside=0
      for(const d of offsets){
        if(!col&&d===-1||col===w-1&&d===1)continue
        const j=i+d,other=ids[j]
        if(!other)continue
        if(other!==id){
          const adj=regions[other-1]
          if(d>0&&adj.region!==kind&&adj.region!=='features'&&adj.region!=='eyes')seam=1
          continue
        }
        inside++
        if(celShading){
          const [l,u,v]=lab(rgb(original,j*4))
          if(Math.abs(l-L)<.18&&Math.abs(u-a)+Math.abs(v-b)<.11){sum+=l;count++}
        }else if(normals){
          const axis=Math.abs(d)===1?0:1
          const diff=normals[j*3+axis]-normals[i*3+axis]
          bend+=(d===1||d===-w?diff:-diff)/510
        }
      }
      seam=inside>=3&&p.outline&&kind!=='weapon'?seam*size:0
    }
    let target
    switch(style){
      case 'retro':target=retro(L,a,b,skin);break
      case 'jrpg':target=jrpg(L,a,b,skin,x,y,z);break
      case 'fighting':target=fighting(L,a,b,skin,x,y,z,bend);break
      case 'modern':target=modern(L,a,b,skin,x,y,z);break
      case 'cel':target=cel(L,a,b,skin,x,y,z,sum/count,seam);break
    }
    // Preserve the eye sockets, the thin blade and the value of dark skin.
    const t=strength*(r.feature==='face'?.56:skin?.78:kind==='weapon'?.55:1)
    put(raw,i*4,fromLab(clamp(mix(L,target[0],t)),mix(a,target[1],t),mix(b,target[2],t)))
  }
}
