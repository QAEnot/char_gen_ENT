import {Vector3,MathUtils,Matrix4} from 'three'

// Capsule endpoints and radii in world space, shared with the inspector.
// The shoulders and back are the obstacles used by the long hair solver.
export function bodyCapsules(b,state,backOnly=false){
  const pos=name=>b[name].getWorldPosition(new Vector3())
  const scale=b.C_Hips.getWorldScale(new Vector3()).y
  const fat=state.fatAmount/100,muscle=state.muscleVolume/100
  const shape=k=>((state[k]??50)-50)/50
  const capsules=[]
  const add=(a,z,r)=>capsules.push({a,z,r:r*scale})
  const chest=pos('C_UpperChest'),hips=pos('C_Hips')
  add(pos('C_Spine'),chest,.103+.028*fat+.009*muscle+.015*shape('ribDepth'))
  add(pos('L_UpperArm'),pos('R_UpperArm'),.069+.017*fat+.012*muscle)
  add(hips,pos('C_Spine'),.098+.027*fat+.012*(state.hips-50)/50)
  if(backOnly)return capsules
  const head=b.C_Head
  add(head.localToWorld(new Vector3(0,.044,0)),head.localToWorld(new Vector3(0,.105,0)),
    .103*head.scale.y)
  for(const s of ['L_','R_']){
    const leg=pos(s+'UpperLeg'),knee=pos(s+'LowerLeg'),elbow=pos(s+'LowerArm')
    add(leg,knee,.071+.026*fat+.018*muscle+.019*shape('thigh'))
    add(knee,pos(s+'Foot'),.049+.011*fat+.012*muscle+.013*shape('calf'))
    add(pos(s+'UpperArm'),elbow,.043+.013*fat+.012*muscle+.011*shape('upperArm'))
    add(elbow,pos(s+'Hand'),.034+.008*fat+.008*muscle+.009*shape('forearm'))
  }
  return capsules
}

const axis=new Vector3(),relative=new Vector3()
export function penetration(point,{a,z,r},margin){
  axis.subVectors(z,a)
  relative.subVectors(point,a)
  const t=MathUtils.clamp(relative.dot(axis)/Math.max(1e-10,axis.lengthSq()),0,1)
  return Math.max(0,r+margin-relative.addScaledVector(axis,-t).length())
}

// Pick the innermost surface of the haircut in a grid in head space.
// Cache only indices, never animated positions or another rig's bones.
const samples=new WeakMap()
function innerSurface(mesh){
  const pos=mesh.geometry.attributes.position
  const cached=samples.get(pos)
  if(cached?.version===pos.version)return cached.indices
  const cells=new Map()
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    if(y>.025)continue
    const cell=Math.floor(x/.027)+100*Math.floor(-y/.033)
    const previous=cells.get(cell)
    if(previous===undefined||pos.getZ(i)<pos.getZ(previous))cells.set(cell,i)
  }
  const indices=Array.from(cells.values())
  samples.set(pos,{indices,version:pos.version})
  return indices
}

const point=new Vector3(),part=new Vector3(),origin=new Vector3()
const transforms=Array.from({length:9},()=>new Matrix4())
export function clearHair(b,state){
  const twins=state.hair===5
  const type=twins||state.hair===7?'Locks':state.hair===8?'Braids':state.hair===9?'Waves':null
  if(!type)return
  const prefix='NOVA_'+type+'_'
  const root=b[prefix+'L0'].parent
  const mesh=root.parent.getObjectByName('HairLocks')
  const {bones,boneInverses}=mesh.skeleton
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  const indices=innerSurface(mesh)
  const capsules=bodyCapsules(b,state,true)
  const scale=b.C_Hips.getWorldScale(new Vector3()).y
  const margin=.009*scale

  // Project the same four influences as the vertex shader. Measure both
  // sides before rotating either of them because centre strands are shared.
  for(let pass=0;pass<3;pass++){
    root.updateWorldMatrix(true,true)
    origin.setFromMatrixPosition(root.matrixWorld)
    for(let i=0;i<bones.length;i++){
      transforms[i].multiplyMatrices(bones[i].matrixWorld,boneInverses[i])
    }
    const bend=[0,0]
    for(const i of indices){
      point.set(0,0,0)
      for(let j=4*i;j<4*i+4;j++){
        const w=skinWeight.array[j]
        if(!w)continue
        part.fromBufferAttribute(position,i).applyMatrix4(transforms[skinIndex.array[j]])
        point.addScaledVector(part,w)
      }
      const side=Number(position.getX(i)>0)
      let depth=0
      for(const capsule of capsules)depth=Math.max(depth,penetration(point,capsule,margin))
      if(!depth)continue
      const lever=Math.max(.10*scale,point.distanceTo(origin))
      bend[side]=Math.max(bend[side],depth/lever)
    }
    if(!bend[0]&&!bend[1])break
    for(const [i,side] of ['L','R'].entries()){
      // Limit curvature per link. The crown follows the head, the lower
      // links pick up the rest of the correction through the shoulder.
      const angle=.29*Math.tanh(3.9*bend[i])
      const upper=b[prefix+side+'0'],lower=b[prefix+side+'1']
      upper.rotateX(-angle*.76)
      lower.rotateX(-angle*.34)
      if(twins){
        const outward=(i?1:-1)*angle
        upper.rotateZ(.48*outward)
        lower.rotateZ(.4*outward)
      }
      // Restore downward fall past the shoulder. Otherwise the entire
      // lower half of a long lock inherits the lift at the nape.
      if(type==='Waves'||type==='Braids'){
        b[prefix+side+'2'].rotateX(.56*angle)
        b[prefix+side+'3'].rotateX(.29*angle)
      }
    }
  }
}
