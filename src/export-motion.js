import {translating} from './dynamics'
import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {sampleMotion} from './motion'
import {fencingClip} from './fencing'
import {travelAt,travelRoute} from './travel'

export const canTravel=(motion,state)=>!!travelRoute(motion,state)

// Sample the same motion and foot contacts as the preview. Keep the cloned
// skeleton separate so playing, editing or rotating the preview stays safe.
export async function exportMotion(character,state,motion,speed,travel=false){
  const root=clone(character.root)
  root.rotation.set(0,Math.PI,0)
  root.name='NOVA'
  const source=character.rig.motion
  const b={}
  for(const [name,bone] of Object.entries(source.b))b[name]=root.getObjectByName(bone.name)
  const toes=source.toes.map(({foot,points})=>({foot:root.getObjectByName(foot.name),points}))
  const face=root.getObjectByName('Face')
  const props=[root.getObjectByName('NOVA_Weapon_'+state.weapon+'_R')]
  const copy={root,props,rig:{body:root.getObjectByName('Body'),motion:{b,toes,rest:source.rest}},face:{face}}
  const expressions=new Map()
  for(const mesh of face.children){
    if(mesh.morphTargetInfluences)expressions.set(mesh,[])
  }
  const duration=motion.duration/speed
  const count=Math.ceil(motion.duration*60)
  const times=[],values=new Map(Object.values(b).map(j=>[j,[]]))
  // Preserve local offsets for joint corrections, soft tissue and clothing.
  const positions=new Map(Object.values(b).filter(j=>j===b.C_Hips||translating(j)).map(j=>[j,[]]))
  const route=travel&&travelRoute(motion,state)
  const path=route?[]:null
  const spear=state.weapon===2
  const ranged=state.weapon>=6&&(motion.combat||fencingClip(motion.id==='custom'?state.score.base:motion.id))
  const scaleTarget=spear||ranged&&state.weapon===6?props[0]:ranged?props[0].getObjectByName('NOVA_Flash'):null
  const muscles=new Map(Object.values(b).filter(j=>state.muscleVolume&&/_(Biceps|Calf)$/.test(j.name)).map(j=>[j,[]]))
  const scales=[]
  if((scaleTarget===props[0]&&scaleTarget)||state.weapon===1&&motion.combat){
    values.set(props[0],[])
    positions.set(props[0],[])
  }
  for(let i=0;i<=count;i++){
    sampleMotion(copy,state,motion.id,i/count)
    if(path){
      path.push(0,0,root.scale.z*travelAt(route,copy.rig.motion,i/count))
      // For lunges the pose already contains the forward step. Extract it
      // from the hips once, retaining the natural recovery back to guard.
      if(route.extract)b.C_Hips.position.z=b.C_Hips.userData.rest.z
      if(route.shots)b.C_Hips.position.z+=copy.rig.motion.shotShift
    }
    times.push(i*duration/count)
    for(const [joint,array] of muscles)joint.scale.toArray(array,array.length)
    if(scaleTarget)scaleTarget.scale.toArray(scales,scales.length)
    for(const [mesh,weights] of expressions)weights.push(...mesh.morphTargetInfluences.slice(0,9))
    for(const [joint,array] of positions)joint.position.toArray(array,array.length)
    for(const [joint,array] of values){
      const q=joint.quaternion
      const n=array.length
      // Keep consecutive quaternions on the same hemisphere.
      const sign=n&&q.x*array[n-4]+q.y*array[n-3]+q.z*array[n-2]+q.w*array[n-1]<0?-1:1
      array.push(sign*q.x,sign*q.y,sign*q.z,sign*q.w)
    }
  }
  const tracks=[]
  if(path)tracks.push(new T.VectorKeyframeTrack(root.name+'.position',times,path))
  for(const [joint,array] of muscles)tracks.push(new T.VectorKeyframeTrack(joint.name+'.scale',times,array))
  if(scaleTarget)tracks.push(new T.VectorKeyframeTrack(scaleTarget.name+'.scale',times,scales))
  for(const [joint,array] of positions)tracks.push(new T.VectorKeyframeTrack(joint.name+'.position',times,array))
  for(const [joint,array] of values)tracks.push(new T.QuaternionKeyframeTrack(joint.name+'.quaternion',times,array))
  root.traverse(obj=>{
    obj.userData={}
    if(!obj.isMesh)return
    obj.material=obj.material.clone()
    obj.material.userData={}
    if(obj.morphTargetInfluences?.length){
      const weights=expressions.get(obj)
      const active=weights?.some((v,i)=>v!==weights[i%9])
      // Preserve the usual blink, wink, smile and mouth order for existing
      // clips. Include the expression targets when the brows change too.
      const dynamicExpression=active&&weights.some((v,i)=>i%9<5&&v!==weights[i%9])
      const channels=!active?[]:dynamicExpression?[0,1,2,3,4,5,6,7,8]:[5,6,7,8]
      const pt=new T.Vector3(),geo=obj.geometry.clone()
      for(const i of channels)obj.morphTargetInfluences[i]=0
      for(let i=0;i<geo.attributes.position.count;i++){
        obj.getVertexPosition(i,pt)
        geo.attributes.position.setXYZ(i,pt.x,pt.y,pt.z)
      }
      geo.morphAttributes=active?{position:channels.map(i=>geo.morphAttributes.position[i])}:{}
      obj.geometry=geo
      // Reindex the authored expression names along with the filtered
      // targets. updateMorphTargets alone would replace them with numbers.
      const names=Object.entries(obj.morphTargetDictionary)
      obj.updateMorphTargets()
      if(active)obj.morphTargetDictionary=Object.fromEntries(names
        .filter(([,i])=>channels.includes(i)).map(([key,i])=>[key,channels.indexOf(i)]))
      if(active){
        obj.name='NOVA_Face_'+face.children.indexOf(obj)
        const samples=times.flatMap((_,j)=>channels.map(i=>weights[j*9+i]))
        obj.morphTargetInfluences=samples.slice(0,channels.length)
        tracks.push(new T.NumberKeyframeTrack(obj.name+'.morphTargetInfluences',times,samples))
      }else obj.morphTargetInfluences=[]
    }
  })
  const clip=new T.AnimationClip(motion.id,duration,tracks)
  if(motion.id==='montage')root.userData.clips=motion.shots.map(({start,end,fade,score})=>({
    base:score.base,title:score.title||'',start:start/60/speed,end:end/60/speed,fade:fade/60/speed,
    markers:(score.markers||[]).map(m=>({label:m.label,time:(start+m.f)/60/speed}))
  }))
  else if(motion.id==='custom'&&state.score.markers?.length)root.userData.markers=state.score.markers.map(m=>({label:m.label,time:m.f/60/speed}))
  root.updateMatrixWorld(true)
  const buffer=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip]})
  return new Blob([buffer],{type:'model/gltf-binary'})
}
