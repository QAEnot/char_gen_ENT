// Fabric settings are independent of outerwear dyes. Keep the garment IDs
// stable for existing projects and for combinations across the two racks.
export const firstLayer=8
export const prints=['Без узора','Горошек','Полоски','Звёзды']
export const layers=[
  {name:'Хлопок',top:'Майка',bottom:'Шортики',innerTop:'#c3aeff',innerBottom:'#a28adf',trimColor:'#fff9f4',print:1,printSize:85,trimWidth:40},
  {name:'Пульс',top:'Спорт-топ',bottom:'Боксёры',innerTop:'#384365',innerBottom:'#252c4c',trimColor:'#53e0ce',print:0,printSize:100,trimWidth:70},
  {name:'Соната',top:'Футболка',bottom:'Велошорты',innerTop:'#849fe8',innerBottom:'#5366a4',trimColor:'#ffe2a4',print:3,printSize:105,trimWidth:50}
]
export const layerIds=layers.map((_,i)=>firstLayer+i)
export const isLayer=id=>id>=firstLayer&&id<firstLayer+layers.length
export function layerDefaults(id=firstLayer){
  const {innerTop,innerBottom,trimColor,print,printSize,trimWidth}=layers[id-firstLayer]
  return {innerTop,innerBottom,trimColor,print,printArea:0,printSize,trimWidth}
}

const rgb=hex=>parseInt(hex.slice(1),16)
const fract=x=>x-Math.floor(x)
function mix(a,b,t){
  const c=shift=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t)
  return (c(16)<<16)|(c(8)<<8)|c(0)
}

// Draw trim and motifs in bind-space metres. All cuts use opaque fabric.
// Null denotes the area outside a garment, so black is also a valid dye.
export function layerFabric(s,top,bottom){
  const upper=rgb(s.innerTop),lower=rgb(s.innerBottom),trim=rgb(s.trimColor)
  const band=.012+.00024*s.trimWidth
  const piping=.005+.000055*s.trimWidth
  const repeat=.055*s.printSize/100
  const seamTop=mix(upper,trim,.38),seamBottom=mix(lower,trim,.38)
  const both=isLayer(top)&&isLayer(bottom)
  function cloth(base,x,y,z,area){
    if(!s.print||(both&&s.printArea&&s.printArea!==area))return base
    const v=y/repeat
    if(s.print===2)return fract(v*1.6)<.17?trim:base
    const dx=fract((x+.38*z)/repeat+.5*Math.floor(v))-.5
    const dy=fract(v)-.5
    const r=s.print===1?.108:.153+.068*Math.cos(5*Math.atan2(dx,dy))
    return dx*dx+dy*dy<r*r?trim:base
  }
  return (x,y,z,above)=>{
    const u=Math.abs(x)
    if(above){
      const style=top-firstLayer
      const hem=[.079,.148,.098][style]
      if(y<hem||y>.405)return null
      if(style===2){
        if(u>.234)return null
        const neck=.364+.041*Math.min(1,(u/.056)**2)
        if(y>neck)return null
        if(neck-y<piping||u>.234-piping||y-hem<piping)return trim
      }else{
        if(u>.127&&y>.27)return null
        const neck=style===0?.34:.361
        const strap=style===0?.076:.062
        const edge=neck+(.405-neck)*Math.min(1,(u/strap)**2)-.102*(Math.max(0,u-.076)/.052)**2
        if(y>edge)return null
        if(edge-y<piping)return trim
        if(style===1){
          if(y<hem+band)return trim
          if(y<hem+band+.006||u>.105)return seamTop
          if(Math.abs(y-.225-u*.42)<.004)return trim
        }else if(y<hem+piping)return trim
      }
      return cloth(upper,x,y,z,1)
    }
    const style=bottom-firstLayer
    const hem=[-.189,-.232,-.292][style]
    if(y<hem)return null
    if(y>.079-band||y<hem+piping)return trim
    if(y>.075-band||y<hem+piping+.004)return seamBottom
    if(style===1&&u>.125)return u>.133?trim:seamBottom
    return cloth(lower,x,y,z,2)
  }
}

// Flat garment previews share the preset colors and prints with the model.
export function layerIcon(key,id){
  const style=id-firstLayer
  const {innerTop,innerBottom,trimColor,print}=layers[style]
  const uid=key+id
  const top=[
    'M38 6H49Q50 21 60 21T71 6H82Q79 24 90 31L87 64Q60 68 33 64L30 31Q41 24 38 6Z',
    'M38 10H51Q60 21 69 10H82Q81 25 91 31L89 54Q60 58 31 54L29 31Q39 25 38 10Z',
    'M46 7Q60 14 74 7L89 13L103 29L90 39L85 33L87 62Q60 66 33 62L35 33L30 39L17 29L31 13Z'
  ][style]
  const hem=[105,110,117][style]
  const bottom=`M32 73Q60 76 88 73L94 ${hem}L64 ${hem+2}L60 93L56 ${hem+2}L26 ${hem}Z`
  const motif=print===1?'<circle cx="3" cy="3" r="1.25"/>':'<path d="M5 0L6 3H9L7 5L8 8L5 6L2 8L3 5L1 3H4Z" transform="scale(.68)"/>'
  const tile=print===1?7:11
  const fill=(path,color)=>`<path d="${path}" fill="${color}"/><path d="${path}" fill="url(#${uid}print)"/><path d="${path}" fill="url(#${uid}shade)" stroke="${trimColor}" stroke-width="1.5"/>`
  const view=key==='top'?'11 -8 98 88':key==='bottom'?'12 49 96 87':'-6 0 132 126'
  return `<svg class="garment" aria-hidden="true" viewBox="${view}" stroke-linejoin="round">
    <defs>
      <pattern id="${uid}print" width="${tile}" height="${tile}" patternUnits="userSpaceOnUse" fill="${trimColor}">${print?motif:''}</pattern>
      <linearGradient id="${uid}shade"><stop stop-color="#08102c" stop-opacity=".29"/><stop offset=".4" stop-color="#fff" stop-opacity=".09"/><stop offset=".8" stop-color="#121732" stop-opacity=".08"/><stop offset="1" stop-color="#15142c" stop-opacity=".32"/></linearGradient>
    </defs>
    ${key==='bottom'?'':fill(top,innerTop)+(style===1?`<path d="M30 50Q60 53 90 50M30 36L60 45L90 36" stroke="${trimColor}" stroke-width="3" fill="none"/>`:'')}
    ${key==='top'?'':fill(bottom,innerBottom)+`<path d="M32 73Q60 76 88 73L89 80Q60 83 31 80Z" fill="${trimColor}"/>`}
  </svg>`
}
