import {layerDefaults,firstLayer,layers} from './underwear.js'

// Append after the old separates. The IDs in 0.1–0.4 projects stay stable.
export const firstDesign=firstLayer+layers.length
export const designs=[
  {name:'Пилот',top:'Комбинезон',bottom:'Карго',outer:1,footwear:4,gloves:1,accent:'#54f2ef',coatColor:'#f6f4ea'},
  {name:'Камелия',top:'На запах',bottom:'Каскад',outer:2,footwear:2,accent:'#ffd48c',coatColor:'#a62e56'},
  {name:'Гран-при',top:'Джерси',bottom:'Велотрек',footwear:1,gloves:1,hosiery:1,accent:'#ff603f'},
  {name:'Полярис',top:'Водолазка',bottom:'Снежинка',outer:3,footwear:3,hosiery:3,accent:'#b1e9ff',coatColor:'#4469b3'},
  {name:'Зенит',top:'Созвездие',bottom:'Орбита',footwear:4,gloves:2,accent:'#ffe094'},
  {name:'Граффити',top:'Принт',bottom:'Джинсы',outer:4,footwear:1,accent:'#c0fc52',coatColor:'#39334e'}
]
export const designIds=designs.map((_,i)=>i+firstDesign)
export const options={
  outer:['Без куртки','Авиатор','Хаори','Болеро','Жилет'],
  footwear:['Базовая','Кроссовки','Ботинки','Сапоги','Броня'],
  hosiery:['Без слоя','Носки','Гольфы','Колготки'],
  gloves:['Без перчаток','Короткие','Длинные','Митенки'],
  weave:['Исходная','Сатин','Вязка','Деним','Техноткань'],
  motif:['Без печати','Клетка','Ромбы','Волны','Искры','Соты'],
  motifArea:['Верх и низ','Верх','Низ','Куртка']
}
export const tailorDefaults={
  outer:0,footwear:0,hosiery:0,gloves:0,coatColor:'#5661ae',accent:'#55e1db',
  sockColor:'#302d4d',gloveColor:'#30304d',weave:0,motif:0,motifArea:0,
  motifSize:100,motifOpacity:55,motifColor:'#fff2d6',
  coatLength:50,sleeveWidth:50,coatFit:50,skirtLength:50,skirtFlare:50,
  bootHeight:50,fabricWeight:50
}
export function designSettings(id){
  const design=designs[id-firstDesign]
  if(!design)return {...tailorDefaults}
  const {name,top,bottom,...details}=design
  return {...tailorDefaults,...details,cloth:'#ffffff',bottomColor:'#ffffff',shoes:'#ffffff'}
}
export const outfitKeys=['outfit','bottom','cloth','bottomColor','shoes',...Object.keys(layerDefaults()),...Object.keys(tailorDefaults)]
export const outfitOf=s=>Object.fromEntries(outfitKeys.map(k=>[k,s[k]]))
export const skirted=bottom=>[0,1,5,7,12,14,15].includes(bottom)
export const loose=top=>top===0||top===1||top===7
export const hex=value=>parseInt(value.slice(1),16)
const ink=0x20243c,cream=0xfff6df,plum=0x501f48,black=0x161929
const stripe=(a,b,w)=>Math.abs(a-b)<w
const frac=x=>x-Math.floor(x)
export function mix(a,b,t){
  const r=(a>>16)*(1-t)+(b>>16)*t
  const g=(a>>8&255)*(1-t)+(b>>8&255)*t
  const c=(a&255)*(1-t)+(b&255)*t
  return (r+.5)<<16|(g+.5)<<8|(c+.5)|0
}
function petal(x,y){
  const a=Math.atan2(y,x)
  return Math.hypot(x,y)<.022+.006*Math.sin(5*a)
}
function spark(x,y,r){
  return Math.sqrt(Math.abs(x)/r)+Math.sqrt(Math.abs(y)/r)<1
}
function checker(x,y,d){
  return (Math.floor(x/d)+Math.floor(y/d))&1
}
function cuffLine(y,a,b){
  return stripe(y,a,b)||stripe(y,a+.014,b*.45)
}

export function designedTop(id,x,y,z,accent){
  const u=Math.abs(x),arm=u>.126&&y>.268
  if(y>.414||u>.514)return 0
  if(id===11){
    if(arm){
      if(u>.485||stripe(u,.44,.004))return accent
      return u>.35?ink:0x353c59
    }
    const edge=y-.53*u
    if(cuffLine(edge,.221,.004)||u<.002)return accent
    if(y>.35-.53*u||u>.085)return 0x383e59
    return edge>.24?0x1e2945:0x10172d
  }
  if(id===12){
    if(arm)return 0
    if(y>.369+u*.72)return 0
    if(y<.132)return y<.089||y>.122?accent:plum
    const diagonal=y-.331+x*1.08
    if(z<0&&Math.abs(diagonal)<.024)return Math.abs(diagonal)<.012?plum:accent
    return z<0&&Math.abs(y-.346-x)<.011&&x<0?plum:cream
  }
  if(id===13){
    if(arm&&u>.246)return 0
    if(arm)return u>.209?(checker(u,y+z,.016)?black:cream):accent
    if(y>.362||stripe(y,.09,.009))return black
    if(y>.302+.28*x)return cream
    if(z<0&&stripe(u,.028,.018)&&Math.abs(y-.255)<.04)
      return stripe(u+.32*(y-.255),.028,.009)?cream:black
    if(y<.175+.31*x)return stripe(y,.143+.31*x,.017)?(checker(x,y-.31*x,.016)?black:cream):black
    return accent
  }
  if(id===14){
    if(y>.412||!arm&&y>.367)return 0x314166
    if(arm&&u>.454)return u>.501?accent:0x314166
    const v=y-.22*u
    if(cuffLine(v,.271,.004))return 0x38477b
    if(stripe(v,.257,.012))return accent
    return cream
  }
  if(id===15){
    if(arm||y>.36+u*.59)return 0
    const edge=y-.74*u
    if(z<0&&spark(x,y-.279,.038))return cream
    if(stripe(edge,.221,.005)||stripe(edge,.202,.002)||u>.104||y<.113)return accent
    return edge<.21?0x332259:0x6543a5
  }
  if(u>.236)return 0
  if(y>.368||arm&&u>.212||y<.113)return ink
  if(z<0){
    const dx=x+.022,dy=y-.26,r=Math.hypot(dx,dy)
    if(stripe(r,.065,.005)||r<.059&&stripe(dx+.4*dy,.022,.009))return ink
    if(r<.061)return accent
    if(spark(x-.064,y-.298,.019))return ink
  }
  return 0xe9e6f4
}

export function designedBottom(id,x,y,z,accent){
  const u=Math.abs(x)
  if([12,14,15].includes(id))return y>-.179?ink:0
  if(id===13&&y<-.283||y<-.776)return 0
  if(y>.037)return stripe(y,.049,.004)?accent:black
  if(id===11){
    if(stripe(y,-.373,.008)||stripe(y,-.615,.006)||stripe(y,-.71,.011))return accent
    if(y<-.67)return ink
    if(u>.087&&stripe(y,-.218,.078)){
      if(stripe(y,-.174,.006))return accent
      return y>-.174?0x62697c:0x393e58
    }
    return y<-.429?black:ink
  }
  if(id===13){
    if(y<-.237)return y<-.266?accent:cream
    if(u>.099)return checker(u,y,.024)?black:cream
    return stripe(y,.42*u-.22,.007)?accent:black
  }
  const seam=u-.088+.062*Math.max(0,-y-.22)
  if(y<-.73)return 0x93acd6
  if(stripe(seam,.034,.002)||stripe(y,-.99*u+.094,.004)&&u>.061)return 0xf3bd93
  if(z<0&&y<-.18&&u>.026&&stripe(y,.5*x-.31,.036))return stripe(y,.5*x-.31,.008)?accent:ink
  return y<-.46?0x456698:0x5778ab
}

export function designedSkirt(id,x,y,z,accent){
  const a=Math.atan2(x,z)
  if(y>.055)return y>.067&&y<.08?accent:ink
  if(id===12){
    if(cuffLine(y,-.174,.004))return accent
    const dx=frac(a*2.7+.3*Math.floor(y*14))-.5,dy=frac(y*14)-.5
    if(petal(dx*.12,dy*.12))return dx*dx+dy*dy<.007?accent:0xc44a67
    return Math.sin(a*24)>0?plum:0x442043
  }
  if(id===14){
    if(y<-.16||stripe(y,-.115,.003))return cream
    if(y<-.074&&Math.abs(frac(a*4.77)-.5)+Math.abs(y+.131)*8<.36)return accent
    return Math.sin(a*24)>0?0x244072:0x325488
  }
  const h=y-.015*Math.cos(a*12)
  if(cuffLine(h,-.156,.003))return accent
  if(spark((frac(a*3.82)-.5)*.11,h+.09,.018))return cream
  return mix(0x26193f,0x885add,Math.min(1,Math.max(0,-y*5)))
}

// The jacket occupies the existing outer shell. Transparent texels carve
// the opening and lapels in the same UV atlas used by the GLB exporter.
export function jacket(id,x,y,z,base,accent){
  const u=Math.abs(x),arm=u>.153&&y>.218
  const gap=id===1?.036+.076*Math.max(0,y-.21):id===2?.052-.082*y:id===3?.071:.038
  if(z<-.035&&u<gap||id===4&&arm&&u>.154||id===3&&y<.138)return null
  if(z<-.035&&u<gap+.016)return u<gap+.006?accent:id===2?cream:ink
  if(id===1){
    if(y<.046||arm&&u>.234||y>.408)return stripe(y,.024,.004)||stripe(u,.243,.003)?accent:ink
    if(arm&&stripe(u,.203,.013))return accent
    if(y>.327-.18*u||u>.144)return ink
    if(z<0&&stripe(y,.255,.016)&&stripe(u,.079,.023))return y>.25?accent:ink
    if(z>0&&spark(x,y-.249,.081))return accent
    return base
  }
  if(id===2){
    if(u>.226||y<.038)return stripe(u,.238,.003)||stripe(y,.027,.003)?accent:plum
    const dx=(frac((x+.48*z)*10+Math.floor(y*12)*.5)-.5)/10
    const dy=(frac(y*12)-.5)/12
    if(petal(dx,dy))return Math.hypot(dx,dy)<.005?accent:cream
    return mix(base,plum,Math.max(0,.65-y*2))
  }
  if(id===3){
    if(y<.17||arm&&u>.224||y>.398)return cream
    const band=y-.33*u
    if(cuffLine(band,.285,.004)||stripe(band,.26,.012)&&Math.abs(frac(x*33)-.5)<.2)return accent
    return base
  }
  if(y<.026||y>.392||arm)return ink
  if(Math.abs(y-.211-.47*x)<.014)return accent
  if(z<0&&stripe(y,.152,.04)&&stripe(u,.09,.024))return y>.176?accent:ink
  return base
}

// Pattern coordinates are measured on the undeformed garment in metres.
// Use a subdued weave under the printed design, never on uncovered skin.
export function finishFabric(s){
  const pitch=.079*s.motifSize/100,paint=hex(s.motifColor),opacity=s.motifOpacity/100
  return (color,x,y,z,area)=>{
    if(color===null||area===3&&!s.outer)return color
    const u=x+.46*z
    if(s.weave){
      const texture=s.weave===1?.5+.5*Math.sin(42*u+14*y+1.6*Math.cos(21*y)):
        s.weave===2?Math.sin(490*u+2*Math.cos(290*y))*.5+.5:
        s.weave===3?frac((u+.58*y)*116):Math.abs(Math.sin(u*275)*Math.cos(y*275))
      color=mix(color,s.weave===1?0xffffff:0x15122c,texture*(s.weave===1?.22:.18))
    }
    if(!s.motif||!opacity||(s.motifArea?s.motifArea!==area:area===3))return color
    const a=u/pitch,b=y/pitch
    const dx=frac(a+.5*Math.floor(b))-.5,dy=frac(b)-.5
    let mask
    if(s.motif===1)mask=frac(a)<.14||frac(b)<.14||stripe(frac(a),.24,.032)||stripe(frac(b),.24,.032)
    if(s.motif===2)mask=stripe(Math.abs(dx)+Math.abs(dy),.38,.05)
    if(s.motif===3)mask=frac(b*1.6+.24*Math.cos(a*6.283))<.22
    if(s.motif===4)mask=spark(dx,dy,.39)
    if(s.motif===5){
      const t=b/1.732
      const cell=(x,y)=>Math.max(x,x*.5+y*.866)
      mask=Math.min(cell(Math.abs(frac(a)-.5),Math.abs(frac(t)-.5)*1.732),
        cell(Math.abs(frac(a+.5)-.5),Math.abs(frac(t+.5)-.5)*1.732))>.446
    }
    return mask?mix(color,paint,opacity):color
  }
}
export function details(s){
  const glove=hex(s.gloveColor),sock=hex(s.sockColor),accent=hex(s.accent)
  return (x,y,z)=>{
    const u=Math.abs(x)
    if(s.gloves&&u>(s.gloves===2?.331:.482)&&y>.22){
      if(s.gloves===3&&u>.6)return null
      if(stripe(u,s.gloves===2?.369:.505,.009)||stripe(u,.555,.004))return accent
      if(s.gloves===2&&stripe(u,.414+.33*z,.004))return accent
      return glove
    }
    if(s.hosiery&&y<[0,-.653,-.427,.02][s.hosiery]){
      if(s.hosiery<3&&cuffLine(y,s.hosiery===1?-.691:-.462,.005))return accent
      return sock
    }
    return null
  }
}
export function shoe(id,x,y,z,accent){
  const u=Math.abs(x),v=u-.05
  if(y<.016)return 0x151628
  if(id===1){
    if(y<.032)return cream
    if(stripe(y,.065+.36*z,.006))return accent
    if(z<-.084)return ink
    if(z<-.015&&Math.abs(v)<.021&&frac(z*85)<.3)return ink
    return cream
  }
  if(id===2){
    if(y<.029)return 0x3c1f30
    if(stripe(z,.4*v-.061,.006)||stripe(y,.066,.005))return accent
    return 0x632943
  }
  if(id===3){
    if(y<.026)return ink
    if(stripe(y,.038,.004)||z<-.106)return accent
    return 0x405787
  }
  if(stripe(y,.026,.004)||stripe(z+.6*v,-.065,.009))return accent
  return z<-.085||u>.082?0x515570:ink
}
