import {Vector3} from 'three'

// Relative masses for the stylised rig, not measured body or weapon weights.
// Sample the carried load at the grip(s). No dependence on animated prop
// transforms, which are still being solved during a dynamics bake.
const load=[0,.018,.034,.007,.015,.011,.003,.014,.052,.065,.132]
export function centerOfMass(b,s){
  const pos=name=>b[name].getWorldPosition(new Vector3())
  const fat=s.fatAmount/100,bulk=s.muscleVolume/100,pelvic=s.fatDistribution/100
  const hips=pos('C_Hips')
  const result=new Vector3()
  let total=0
  function add(p,m){
    result.addScaledVector(p,m)
    total+=m
  }
  add(hips.clone().lerp(pos('C_Neck'),.50),.40+.16*fat*(1-pelvic)+.08*bulk)
  add(hips,.10+.08*fat*pelvic)
  add(b.C_Head.localToWorld(new Vector3(0,.07,0)),.08*b.C_Head.scale.y**3)
  for(const side of ['L_','R_']){
    const leg=b[side+'UpperLeg'].scale.y,arm=b[side+'UpperArm'].scale.x
    add(pos(side+'UpperLeg').lerp(pos(side+'LowerLeg'),.44),leg*(.1+.04*fat*pelvic+.025*bulk))
    add(pos(side+'LowerLeg').lerp(pos(side+'Foot'),.53),leg*(.06+.01*bulk))
    add(pos(side+'UpperArm').lerp(pos(side+'LowerArm'),.45),arm*(.03+.013*bulk))
    const hand=pos(side+'Hand')
    add(pos(side+'LowerArm').lerp(hand,.57),arm*(.02+.005*bulk))
    const both=s.weapon>=3&&s.weapon<=5||s.weapon>=8
    add(hand,load[s.weapon]*(both?.5:side==='R_'?1:0))
  }
  return result.divideScalar(total)
}

function cross(a,b,p){
  return (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)
}

// A foot rolling onto its toe contributes only that contact patch.
export function hull(points){
  const sorted=points.slice().sort((a,b)=>a.x-b.x||a.z-b.z)
  if(sorted.length<2)return sorted
  function edge(list){
    const chain=[]
    for(const p of list){
      while(chain.length>=2&&cross(chain.at(-2),chain.at(-1),p)<=0)chain.pop()
      chain.push(p)
    }
    chain.pop()
    return chain
  }
  return edge(sorted).concat(edge(sorted.reverse()))
}

export function supportMargin(polygon,p){
  if(!polygon.length)return null
  let inside=polygon.length>=3,nearest=Infinity
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],z=polygon[(i+1)%polygon.length]
    if(cross(a,z,p)<0)inside=false
    const dx=z.x-a.x,dz=z.z-a.z
    const u=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)))
    nearest=Math.min(nearest,Math.hypot(a.x+u*dx-p.x,a.z+u*dz-p.z))
  }
  return inside?nearest:-nearest
}

export function balanceFrame({b,toes},s){
  const mass=centerOfMass(b,s)
  const feet=toes.map(({foot,points})=>{
    const cloud=points.map(v=>v.clone().applyMatrix4(foot.matrixWorld))
    const contact=cloud.reduce((a,v)=>a.y<v.y?a:v)
    const patch=hull(cloud.filter(v=>v.y<=.005))
    return {contact,patch,outline:hull(cloud)}
  })
  const polygon=hull(feet.flatMap(f=>f.patch))
  return {feet,polygon,mass,margin:supportMargin(polygon,mass)}
}
