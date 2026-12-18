import data from './motion-data.json'

// Circular filtering keeps the first and last strides continuous. Align
// quaternion hemispheres before averaging so q and -q never cancel.
export function smoothLoop(values,sigma) {
  const size=Math.ceil(3*sigma),kernel=[]
  for(let i=-size;i<=size;i++)kernel.push(Math.exp(-.5*(i/sigma)**2))
  const sum=kernel.reduce((a,b)=>a+b)
  return values.map((_,i)=>kernel.reduce((s,w,k)=>s+w*values[(i+k-size+values.length)%values.length],0)/sum)
}

function prepare(frames,id){
  const curves=frames[0].map((_,i)=>frames.map(f=>f[i]))
  for(let j=2;j<curves.length;j+=4){
    const axes=curves.slice(j,j+4)
    for(let i=1;i<frames.length;i++){
      if(axes.reduce((dot,v)=>dot+v[i]*v[i-1],0)<0)for(const v of axes)v[i]*=-1
    }
  }
  return curves.map(v=>smoothLoop(v,id==='run'?1.28:1.16))
}
export const clips=Object.fromEntries(Object.entries(data.clips).map(([id,f])=>[id,prepare(f,id)]))

// Uniform cubic B-spline, with continuous velocity and acceleration even
// at the repeat boundary. The control points are samples on the circle.
export function at(curve,t){
  const n=curve.length,x=(t%1)*n,i=Math.floor(x),u=x-i,v=1-u
  return (v*v*v*curve[(i+n-1)%n]+(4-6*u*u+3*u*u*u)*curve[i]+
    (4-6*v*v+3*v*v*v)*curve[(i+1)%n]+u*u*u*curve[(i+2)%n])/6
}
export function readPose(b,id,t){
  const curves=clips[id]
  for(let i=0;i<data.joints.length;i++){
    const k=2+i*4
    b[data.joints[i]].quaternion.set(at(curves[k],t),at(curves[k+1],t),
      at(curves[k+2],t),at(curves[k+3],t)).normalize()
  }
}
