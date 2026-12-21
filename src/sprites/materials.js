import {lab,fromLab,put,rgb} from './color.js'

export const materialCodes={fabric:1,metal:2,skin:3}
export const zoneColors=[0x554f69,0x68ddc2,0xffcb69,0xfa908d]
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t)}

// Prefer the actual garment mask over material names. A painted sleeve
// and the wrist beneath it share both a mesh and a material in NOVA.
export function paintGroup(r,m,name,external,metal){
  const label=m.name||''
  if(r.feature&&r.feature!=='face'||r.region==='eyes'||r.region==='features'||/Eye|Brow|Mouth/i.test(label))return
  if(m.emissiveIntensity>0&&m.emissive?.getHex()||m.emissiveMap||m.transparent&&m.opacity<.95)return
  if(!external){
    if(metal||name==='HairBands'||r.region==='accessory'&&m.metalness>=.25)return 'metal'
    if(r.region==='clothing')return 'fabric'
    if(r.region==='skin')return 'skin'
    return
  }
  // Unknown imports stay unclassified. Defaults for untextured glTF
  // materials can be both fully rough and fully metallic.
  if(r.region==='hair')return
  const text=label+' '+name
  if(/metal|steel|iron|brass|chrome|silver|gold|alloy|сталь|металл/i.test(text))return 'metal'
  if(/skin(?!ned|ning)|кожа/i.test(text))return 'skin'
  if(/cloth|fabric|cotton|linen|silk|denim|ткан/i.test(text))return 'fabric'
  if(!m.metalnessMap&&m.metalness>=.7&&m.roughness<.8)return 'metal'
}

function cloth(L,a,b,d,bend,level){
  // A broad flat light, a shadow plane and a narrow crest. Reduce
  // darkening on already dark dyes so that prints stay legible.
  const shadow=1-smooth((d+.16)/.43),light=smooth((d-.36)/.47)
  const fold=clamp(-bend*1.9),crest=clamp(bend*1.4)*light
  const power=level===2?1:.56
  const value=L+power*((.054*light+.062*crest)*(1-L*.67)-
    (.112*shadow+.108*fold)*clamp(L*2.7))
  const steps=level===2?6:9
  const block=Math.round(value*steps)/steps
  return fromLab(clamp(value+(block-value)*power*.55),a+.012*shadow*power,b-.033*(shadow+fold)*power)
}

function steel(L,a,b,x,y,z,d,level,blade){
  // Orthographic reflection of a bright strip against a dark environment.
  // The hard strip and cool grazing light move with the normal, not time.
  const reflection=2*z*(.86*y-.51*x)
  const bright=smooth((reflection-.18)/.12)*(1-smooth((reflection-.49)/.14))
  const dark=smooth((-reflection-.05)/.29)
  const rim=smooth((.43-z)/.32)
  const strength=level===2?1:.61
  const shine=Math.max(bright,rim*.79,smooth((d-.8)/.18)*.77)
  const shade=(.085+.135*dark)*(1-shine)
  let value=L+(shine*(1-L)*.94-shade*clamp(L*1.8))*strength
  // On the one-pixel blade the bevel and its highlight share a cell.
  // Preserve a readable strip of silver even when the bevel faces away.
  if(blade)value=Math.max(value,.66+.20*shine)
  const chroma=(1-.56*shine*strength)*(blade?.54:1)
  return fromLab(clamp(value),a*chroma+.007*shade,b*chroma-strength*(.015+.075*shade))
}

function skin(L,a,b,d,mean,level,face){
  // Use broad transitions and tint the terminator. Keep the face softer
  // and avoid replacing the character's own skin colour or makeup.
  const power=(level===2?1:.6)*(face?.68:1)
  const shadow=1-smooth((d+.48)/1.07)
  const warm=1-Math.min(1,Math.abs(d-.11)*1.45)
  const value=L+(mean-L)*.55+power*(.035*d-.059*shadow)
  return fromLab(clamp(value),a+power*(.019*warm+.014*shadow),b+power*(.026*warm+.017*d))
}

export function paintSurfaces(frame,p,regions,locked){
  const {normals,ids,raw}=frame,w=p.width
  if(!normals)return
  const original=raw.slice()
  for(let i=0;i<ids.length;i++){
    const id=ids[i]
    if(!id)continue
    const r=regions[id-1],kind=r.paint,level=p.art[kind]
    if(!level)continue
    const color=rgb(original,i*4)
    if(locked.has(color))continue
    const [L,a,b]=lab(color)
    let x=normals[i*3]-127.5,y=normals[i*3+1]-127.5,z=normals[i*3+2]-127.5
    let bend=0,mean=0,count=0
    if(kind!=='metal'){
      // Central difference of the projected normal field. Only smooth
      // skin inside the same surface and across similar shades.
      const col=i%w
      for(const offset of [-1,1,-w,w]){
        const j=i+offset
        if(ids[j]!==id||offset===-1&&!col||offset===1&&col===w-1)continue
        const nx=normals[3*j]-127.5,ny=normals[3*j+1]-127.5,nz=normals[3*j+2]-127.5
        if(x*nx+y*ny+z*nz<2800)continue
        if(kind==='skin'){
          const [l,u,v]=lab(rgb(original,j*4))
          if(Math.abs(l-L)>.13||Math.abs(a-u)+Math.abs(b-v)>.075)continue
          mean+=l
        }
        bend+=offset===1?nx-x:offset===-1?x-nx:offset===-w?ny-y:y-ny
        count++
      }
    }
    const length=Math.hypot(x,y,z)||1
    x/=length;y/=length;z/=length
    const diffuse=-.496*x+.744*y+.446*z
    let result
    if(kind==='metal')result=steel(L,a,b,x,y,Math.abs(z),diffuse,level,r.blade)
    else if(kind==='fabric')result=cloth(L,a,b,diffuse,bend/510,level)
    else result=skin(L,a,b,diffuse,(mean+2*L)/(count+2),level,r.feature==='face')
    put(raw,i*4,result)
  }
}
