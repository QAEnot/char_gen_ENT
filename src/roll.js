import {setFist} from './boxing'
import {Vector3 as V,Matrix4,Euler,Quaternion as Q,MathUtils} from 'three'
import {at} from './curves'

const rad=Math.PI/180
const rot=(x,y,z,order='YXZ')=>new Q().setFromEuler(new Euler(x*rad,y*rad,z*rad,order))
// Six-frame cubic control lattice, in the character's local space. Rotate
// the pelvis separately from the shoulder girdle. The rear leg drives off
// first, then folds as the lead foot comes through for the recovery.
//     pitch yaw bank curl side  near leg     far leg       travel
//                              hip knee ankle hip knee ankle
const keys=[
  [  0, 0, 0, 22, 0,  82,106, 20,  53,103, 38, .00], // 18
  [  6, 6, 0, 34, 3,  90,110, 18,  63,117, 36, .04],
  [ 19,14, 0, 45, 6,  99,111, 16,  65,115, 22, .16],
  [ 39,24, 0, 52,11, 110,111, 10,  61, 96,  4, .35],
  [ 74,37, 0, 58,17, 114,119, -6,  58, 60,-13, .38],
  [120,48, 3, 61,19, 105,126,-17,  63, 70,-21, .29], // 48
  [169,45,11, 60,12,  97,133,-11,  75, 96,-14, .04],
  [222,30,18, 58, 4,  92,132, -3,  93,123, -3,-.18],
  [275,20, 8, 52,-4,  94,120, 11, 106,147, 11,-.32],
  [320,11, 0, 43,-6, 103,127, -6, 107,149,  1,-.31],
  [349, 4, 0, 38,-4, 109,139, 17, 100,146, 26,-.20],
  [359, 0, 0, 36,-2, 104,135, 23,  89,139, 40,-.05],
  [360, 0, 0, 29, 0,  97,126, 17,  77,129, 43, .00],
  [360, 0, 0, 22, 0,  86,114, 13,  63,114, 42, .00]
]
const curves=keys[0].map((_,i)=>[keys[0][i],...keys.map(k=>k[i]),keys.at(-1)[i],keys.at(-1)[i]])
export function rollPose(b,state,f){
  const w=state.weapon
  // Leave the weapon on the high side. With two hands on the stock,
  // roll away from the muzzle instead of reaching for the ground.
  const k=w<8?-1:1
  const p=(1+MathUtils.clamp((f-18)/6,0,keys.length-1))/curves[0].length
  const [pitch,yaw,bank,curl,side,hip,knee,ankle,other,bend,toe,distance]=curves.map(c=>at(c,p))
  const blend=MathUtils.smootherstep(f,13,35)*(1-MathUtils.smootherstep(f,79,102))
  const tuck=MathUtils.smootherstep(f,19,41)*(1-MathUtils.smootherstep(f,56,81))
  const hips=b.C_Hips
  hips.quaternion.slerp(rot(-pitch,k*yaw,k*bank,'XYZ'),blend)
  hips.position.z+=distance*blend
  hips.position.x+=k*.09*tuck
  const round=MathUtils.smootherstep(f,41,52)*(1-MathUtils.smootherstep(f,55,67))
  const narrow=1-MathUtils.smoothstep(state.shoulders,-25,50)
  const curve=rot(-curl-15*round,0,k*(side+(8+6*narrow)*round))
  const chin=rot(-53-16*round,24*k,(33-22*round)*k,'XZY')
  const rest=new Q()
  for(const [name,weight] of [['C_Spine',.46],['C_Chest',.54]]){
    b[name].quaternion.slerp(rest.clone().slerp(curve,weight),blend)
  }
  for(const [name,weight] of [['C_Neck',.73],['C_Head',.27]]){
    b[name].quaternion.slerp(rest.clone().slerp(chin,weight),tuck)
  }
  if(w<8&&f<78){
    const reach=MathUtils.smootherstep(f,15,37)*(1-MathUtils.smootherstep(f,55,78))
    const fold=MathUtils.smootherstep(f,38,51)
    const upper=new V(-.41-.19*fold,.17,-.89+.10*fold).normalize()
    const fore=new V(.09+.73*fold,-.21-.16*fold,-.97+.54*fold).normalize()
    const arm=b.L_UpperArm.quaternion.clone(),elbow=b.L_LowerArm.quaternion.clone()
    setFist(b,-1,rest,upper,fore,35-70*reach)
    b.L_UpperArm.quaternion.slerp(arm,1-reach)
    b.L_LowerArm.quaternion.slerp(elbow,1-reach)
    b.L_Hand.rotateZ(-.62*reach*(1-fold))
  }
  for(const [sign,upper,lower,foot] of [[k,hip,knee,ankle],[-k,other,bend,toe]]){
    const s=sign>0?'R_':'L_'
    // The magazine needs space between the knees as the rear leg folds.
    const clear=w>=8&&sign===-k?MathUtils.smootherstep(f,39,51)*(1-MathUtils.smootherstep(f,58,71)):0
    const padding=w===8?4*state.fatAmount/100:0
    b[s+'UpperLeg'].quaternion.slerp(rot(upper-(22+padding)*clear,-sign*(12+(w===8?26:18)*clear),sign*10),blend)
    b[s+'LowerLeg'].quaternion.slerp(rot(-lower,0,0),blend)
    b[s+'Foot'].quaternion.slerp(rot(foot,0,0),blend)
    // Pick up the trailing boot as the stance changes. The other foot
    // stays loaded until the heel has passed it.
    if(sign===1){
      const step=w>=8?Math.sin(Math.PI*MathUtils.smootherstep(f,15,34)):0
      const reset=Math.sin(Math.PI*MathUtils.smootherstep(f,78,101))
      b.R_UpperLeg.rotateX(rad*(9*step+7*reset))
      b.R_LowerLeg.rotateX(-rad*(16*step+12*reset))
      b.R_Foot.rotateX(-rad*(6*step+9*reset))
    }
  }
}

// Approximate the support surface cheaply during the spring bake.
// The final pose is fitted to the visible geometry below.
const bearingPoints=[['C_Hips',0,0,.03,.094],['C_Chest',0,0,.012,.137],['C_Head',0,.085,0,.145]]
for(const side of ['L','R'])for(const [joint,r] of [['UpperArm',.042],['LowerArm',.055],['Hand',.068],['LowerLeg',.055]]){
  bearingPoints.push([side+'_'+joint,0,0,0,r])
}
export function rollGround(b){
  const v=new V()
  let low=0
  for(const [name,x,y,z,r] of bearingPoints){
    v.set(x,y,z)
    for(let p=b[name];p!==b.C_Hips.parent;p=p.parent)v.multiply(p.scale).applyQuaternion(p.quaternion).add(p.position)
    low=Math.min(low,v.y-r)
  }
  b.C_Hips.position.y-=low
}

// Project only the vertical row of each skinning matrix. Several materials
// share the same vertex buffer, so skin that buffer once per pose.
const transform=new Matrix4()
function skinFloor(mesh,space){
  const {bones,boneInverses}=mesh.skeleton
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const rows=new Float64Array(4*bones.length)
  space.multiply(mesh.bindMatrixInverse)
  for(let i=0;i<bones.length;i++){
    const e=transform.copy(space).multiply(bones[i].matrixWorld)
      .multiply(boneInverses[i]).multiply(mesh.bindMatrix).elements
    for(let j=0;j<4;j++)rows[4*i+j]=e[4*j+1]
  }
  let low=Infinity
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    let h=0
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j)
      if(!weight)continue
      const k=4*skinIndex.getComponent(i,j)
      h+=weight*(rows[k]*x+rows[k+1]*y+rows[k+2]*z+rows[k+3])
    }
    low=Math.min(low,h)
  }
  return low
}

export function fitRoll(character,f,lift){
  const weight=MathUtils.smootherstep(f,29,37)*(1-MathUtils.smootherstep(f,74,82))
  if(!weight)return
  character.root.updateMatrixWorld(true)
  const hips=character.rig.motion.b.C_Hips,inv=hips.parent.matrixWorld.clone().invert()
  const seen=new Set(),pt=new V()
  let low=Infinity
  character.root.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.material.visible)return
    const pos=mesh.geometry.attributes.position
    if(mesh.isSkinnedMesh&&seen.has(pos))return
    const space=inv.clone().multiply(mesh.matrixWorld)
    if(mesh.isSkinnedMesh&&!mesh.morphTargetInfluences){
      seen.add(pos)
      low=Math.min(low,skinFloor(mesh,space))
      return
    }
    // The cap contains unused vertices. Only its indexed faces can touch.
    const idx=mesh.geometry.index?.array,e=space.elements
    for(let i=0;i<(idx?.length||pos.count);i++){
      mesh.getVertexPosition(idx?idx[i]:i,pt)
      low=Math.min(low,e[1]*pt.x+e[5]*pt.y+e[9]*pt.z+e[13])
    }
  })
  hips.position.y+=weight*(lift-low)
}
