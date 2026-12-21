import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,MeshStandardMaterial,SkinnedMesh,DoubleSide,Color} from 'three'

// Slice the original triangles at each change of profile. Each new vertex
// remembers its interpolation on a source edge, including the skin weights.
function build(source,rest,arm,rings){
  const {skinIndex,skinWeight}=source.geometry.attributes
  const idx=source.geometry.index.array
  const at=i=>arm?Math.abs(rest[i*3]):rest[i*3+1]
  const vertices=[],faces=[],bones=[],weights=[],bands=[]
  function clip(polygon,h,keep){
    const out=[]
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length]
      const inside=keep*(a.h-h)>=0
      if(inside)out.push(a)
      if((a.h-h)*(b.h-h)<0){
        const edge=new Set([a.i,a.j,b.i,b.j])
        const [i,j]=edge
        out.push({i,j,h,t:(h-at(i))/(at(j)-at(i))})
      }
    }
    return out
  }
  function push(v,low,high){
    const {i,j,t,h}=v
    const radius=low[1]+(high[1]-low[1])*(h-low[0])/(high[0]-low[0])
    vertices.push({i:i*3,j:j*3,t,radius})
    bands.push(low[2])
    const map=new Map()
    for(const [id,mix] of [[i,1-t],[j,t]])for(let k=id*4;k<id*4+4;k++){
      const bone=skinIndex.array[k],w=skinWeight.array[k]*mix
      if(w>0)map.set(bone,(map.get(bone)||0)+w)
    }
    const influences=[...map].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const sum=influences.reduce((n,p)=>n+p[1],0)
    for(let a=0;a<4;a++){
      bones.push(influences[a]?.[0]??0)
      weights.push((influences[a]?.[1]??0)/sum)
    }
  }
  for(let k=0;k<idx.length;k+=3){
    const a=at(idx[k]),b=at(idx[k+1]),c=at(idx[k+2])
    const lo=Math.min(a,b,c),hi=Math.max(a,b,c)
    if(lo>=rings.at(-1)[0]||hi<=rings[0][0])continue
    for(let r=1;r<rings.length;r++){
      const low=rings[r-1],high=rings[r]
      if(lo>=high[0]||hi<=low[0])continue
      const tri=[a,b,c].map((h,n)=>({h,i:idx[k+n],j:idx[k+n],t:0}))
      const poly=clip(clip(tri,low[0],1),high[0],-1)
      if(poly.length<3)continue
      const base=vertices.length
      for(const v of poly)push(v,low,high)
      for(let j=2;j<poly.length;j++)faces.push(base,base+j-1,base+j)
    }
  }
  const geo=new BufferGeometry()
  geo.setIndex(faces)
  for(const name of ['position','normal','color'])
    geo.setAttribute(name,new Float32BufferAttribute(new Float32Array(vertices.length*3),3))
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(bones,4))
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.65,metalness:.1})
  const mesh=new SkinnedMesh(geo,material)
  mesh.name=arm?'NOVA_Cuffs':'NOVA_Boots'
  mesh.bind(source.skeleton,source.bindMatrix)
  mesh.frustumCulled=false
  return {mesh,vertices,bands}
}

function profile(s,arm){
  if(arm){
    const x=s.gloves===2?.342:.485
    return [[x,-.001,1],[x+.004,.007,0],[x+.011,.008,1],[x+.019,.009,0],[x+.031,.007,1],[x+.036,-.001]]
  }
  const h=[0,0,.215,.39,.47][s.footwear]+(s.bootHeight-50)*(s.footwear===2?.0008:.00125)
  const r=s.footwear===4?.011:.007
  return [[.058,-.001,0],[.079,.007,2],[.106,.011,1],[.116,.01,0],[.13,r,2],
    [h-.04,r,0],[h-.034,r+.004,1],[h-.027,r+.006,0],[h-.01,r+.006,1],[h-.004,r+.005,2],[h,-.001]]
}

export function prepareShell(source,arm){
  let active,last
  return (s,rest)=>{
    const style=arm?s.gloves:s.footwear
    const key=arm?style:style+'/'+s.bootHeight
    if(last!==key){
      if(active){
        active.mesh.removeFromParent()
        active.mesh.geometry.dispose()
        active.mesh.material.dispose()
        active=null
      }
      if(arm?style:style>=2){
        active=build(source,rest,arm,profile(s,arm))
        source.parent.add(active.mesh)
      }
      last=key
    }
    if(!active)return
    const {mesh,vertices,bands}=active
    const {normal,position,color}=mesh.geometry.attributes
    const src=source.geometry.attributes
    const base=arm?new Color(s.gloveColor):new Color([0,0,0x632943,0x405787,0x303553][style]).multiply(new Color(s.shoes))
    const colors=[base,new Color(s.accent),base.clone().multiplyScalar(.46)]
    const p=src.position.array,n=src.normal.array
    for(let k=0;k<vertices.length;k++){
      const {i,j,t,radius}=vertices[k]
      const nx=n[i]+(n[j]-n[i])*t,ny=n[i+1]+(n[j+1]-n[i+1])*t,nz=n[i+2]+(n[j+2]-n[i+2])*t
      const length=Math.hypot(nx,ny,nz)||1
      for(let axis=0;axis<3;axis++){
        const a=i+axis,b=j+axis,u=k*3+axis
        const norm=(axis===0?nx:axis===1?ny:nz)/length
        normal.array[u]=norm
        position.array[u]=p[a]+(p[b]-p[a])*t+radius*norm
      }
      colors[bands[k]].toArray(color.array,k*3)
    }
    position.needsUpdate=normal.needsUpdate=color.needsUpdate=true
  }
}
