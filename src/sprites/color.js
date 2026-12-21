const linear=Float64Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))
const rgb=(b,k)=>(b[k]<<16)|(b[k+1]<<8)|b[k+2]
const toHex=x=>'#'+x.toString(16).padStart(6,'0')
const toRGB=x=>parseInt(x.slice(1),16)
function put(b,k,x){
  b[k]=x>>16;b[k+1]=x>>8;b[k+2]=x;b[k+3]=255
}
function lab(x){
  const r=linear[x>>16],g=linear[x>>8&255],b=linear[x&255]
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
}
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
export {linear,srgb,rgb,toHex,toRGB,put,lab,distance}

const clamp=x=>Math.min(1,Math.max(0,x))
export function fromLab(L,a,b){
  const l=(L+.3963377774*a+.2158037573*b)**3
  const m=(L-.1055613458*a-.0638541728*b)**3
  const s=(L-.0894841775*a-1.291485548*b)**3
  return srgb(clamp(4.0767416621*l-3.3077115913*m+.2309699292*s))<<16|
    srgb(clamp(-1.2684380046*l+2.6097574011*m-.3413193965*s))<<8|
    srgb(clamp(-.0041960863*l-.7034186147*m+1.707614701*s))
}
