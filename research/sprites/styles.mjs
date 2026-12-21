const lin=Array.from({length:256},(_,c)=>c<11?c/3294.6:((c/255+.055)/1.055)**2.4)
const lab=([R,G,B])=>{
 const r=lin[R],g=lin[G],b=lin[B]
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
 return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
}
const rgb=hex=>Buffer.from(hex.replace('#',''),'hex')
const distance=([l,a,b],[L,A,B])=>(l-L)**2+1.6*((a-A)**2+(b-B)**2)
const nearest=(v,list)=>{let best=1e6,pick;for(const c of list){const d=distance(v,c.lab);if(d<best){best=d;pick=c.rgb}}return pick}
const swatches=names=>names.map(name=>({rgb:rgb(name),lab:lab(rgb(name))}))
const ramp=s=>swatches(s.split(' '))
const ink='241934'
const skin='b25374 e6898a fbb59e ffdfbf fff1d9'
const cold='272044 393268 454c8a 597abe 8ab9f3 d2e6ff fffafd'
const general='231b39 3e315f 535693 6750a1 954fba bd80e4 eab1ff 5993d0 9cc9fa 77eff8 fff8f2'
const ramps={clothing:ramp(general),accessory:ramp('a54b43 e58f46 ffde75'),weapon:ramp('2c1f46 483e80 8184d5 bcddff 6cffff ecc14d fffaff'),skin:ramp(skin),hair:ramp('6a389b 9352ce b47ef7 d599ff ffb8fb'),hair2:ramp('7577b8 a0b2ec d0dfff ffffff'),features:ramp('73345a c86076 fea08a'),eyes:ramp('372044 794441 05a597 328acb 6bf5dd ffc261 fff6e2')}
const others=ramp(cold+' '+skin+' 65f6ee 17bccb')
export function variants(s){
 const {n,regions,frames,key}=s
 const pal=swatches(s.palette),shade=new Map()
 for(const f of frames){
  const {ids,none,raw}=f
  const C=f.c=Buffer.from(none),D=f.d=Buffer.alloc(none.length)
  const region=i=>regions[ids[i]-1]
  function paint(buf,i,px){buf.set(px,4*i);buf[4*i+3]=255}
  for(let i=0;i<ids.length;i++){
    const x=i%n,y=Math.floor(i/n),k=4*i
    const adj=[x>0?i-1:-1,y>0?i-n:-1,x+1<n?i+1:-1,y+1<n?i+n:-1]
    if(!ids[i]){
      if(n>=24&&adj.some(j=>ids[j]))paint(D,i,rgb(ink))
      continue
    }
    const kind=region(i),eye=kind==='eyes',weapon=kind==='weapon'
    const edge=adj.map(j=>!ids[j])
    const thin=edge[0]&&edge[2]||edge[1]&&edge[3]
    const lit=(edge[1]||edge[0])&&!(edge[2]||edge[3])
    const active=edge.some(Boolean)
    if(active&&!weapon&&!eye){
      const size=Math.max(0,Math.min(1,(n-20)/88))
      const q=thin?0:lit?.055+.14*size:.14+.3*size
      if(q>0){
        const idx=none.readUIntBE(k,3)+q*2**25
        if(!shade.has(idx)){
          const [l,a,b]=lab(none.subarray(k,k+3))
          shade.set(idx,nearest([l-q,a,b],pal))
        }
        paint(C,i,shade.get(idx))
      }
    }
    const body=key==='run'
    const [l,a,b]=lab(raw.subarray(k,k+3))
    const group=body&&kind==='hair'?ramps.hair2:body&&(kind==='skin'||kind==='clothing')?others:ramps[kind]||pal
    const seam=adj.slice(0,2).some(j=>ids[j]&&region(j)!==kind&&region(j)==='hair'&&kind==='skin')
    const chroma=kind==='hair'?1.5:kind==='skin'?1.35:1.28
    let L=kind==='hair'?(l-.68)*1.48+.65:(l-.55)*1.12+.55
    if(active&&!thin&&!lit&&!weapon)L-=.105
    if(seam&&n>=64)L-=.11
    if(eye)L-=n<=64?.32:.12
    if(kind==='features')L-=.15
    const pix=nearest([L,chroma*a,chroma*b],group)
    paint(D,i,pix)
  }
 }
}
