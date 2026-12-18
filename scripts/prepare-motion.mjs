// Usage: node scripts/prepare-motion.mjs <unpacked KinemIQ CC0 GLB directory>
import fs from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
// Only joint transforms are needed. Do not decode textures in Node.
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({})
const dir=process.argv[2]
const read=path=>{
  const b=fs.readFileSync(path)
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
}
const Q=T.Quaternion,V=T.Vector3
const {scene:source}=await read(dir+'/KinemIQ_Mannequin.glb')
const {scene:target}=await read('public/models/0.glb')
const sk=source.getObjectByProperty('isSkinnedMesh',true).skeleton
const bind=new Map(sk.bones.map((b,i)=>[b.name,sk.boneInverses[i].clone().invert()]))
const flip=new Q(0,1,0,0)
const links=[
  ['pelvis','C_Hips'],['spine_01','C_Spine'],['spine_02','C_Chest'],['spine_03','C_UpperChest'],
  ['neck_01','C_Neck'],['Head','C_Head']
]
for(const side of ['l','r']){
  for(const [src,dst] of Object.entries({clavicle:'Shoulder',upperarm:'UpperArm',lowerarm:'LowerArm',hand:'Hand',thigh:'UpperLeg',calf:'LowerLeg',foot:'Foot'}))
    links.push([src+'_'+side,side.toUpperCase()+'_'+dst])
}
const mapping=links.map(([src,dst],i)=>{
  const t=target.getObjectByName('J_Bip_'+dst)
  const parent=links.findIndex(([,name])=>'J_Bip_'+name===t.parent.name)
  const offset=new Q()
  if(/^(thigh|calf|upperarm|lowerarm)/.test(src)){
    const direction=new V().setFromMatrixPosition(bind.get(links[i+1][0]))
      .sub(new V().setFromMatrixPosition(bind.get(src))).applyQuaternion(flip).normalize()
    const rest=target.getObjectByName('J_Bip_'+links[i+1][1]).position.clone().normalize()
    offset.setFromUnitVectors(rest,direction)
  }
  const inv=new Q().setFromRotationMatrix(bind.get(src)).invert().multiply(flip.clone().invert()).multiply(offset)
  return {src,dst,parent,inv}
})
const data={joints:mapping.map(m=>m.dst),clips:{}}
for(const [name,file,count] of [['walk','Walk_forwards',38],['run','Run_jog_forwards',26],['dance','Action_dance',29]]){
  const {scene,animations:[clip]}=await read(dir+'/GLB/'+file+'.glb')
  const mixer=new T.AnimationMixer(scene)
  mixer.clipAction(clip).play()
  const frames=[]
  for(let i=0;i<count;i++){
    mixer.setTime(i/30)
    const world=mapping.map(({src,inv})=>scene.getObjectByName(src).getWorldQuaternion(new Q()).premultiply(flip).multiply(inv).normalize())
    // The source mannequin has a curved thorax. Straighten the neutral pose
    // in world space so the hand trajectories are independent of this change.
    const running=name==='run'
    for(const [j,{dst}] of mapping.entries()){
      const e=new T.Euler().setFromQuaternion(world[j],'YXZ')
      if(dst==='C_UpperChest'){
        e.x+=running ? .32 : .36
        if(running){e.y*=.54;e.z*=.65}
      }
      if(dst==='C_Neck')e.x+=running ? .16 : 0
      if(dst==='C_Head')e.x+=running ? .25 : .22
      if(dst.endsWith('Shoulder')){
        world[j].copy(world[3])
        continue
      }
      world[j].setFromEuler(e)
    }
    const local=world.map((q,j)=>{
      const p=mapping[j].parent
      return p<0?q:world[p].clone().invert().multiply(q)
    })
    const pos=n=>scene.getObjectByName(n).getWorldPosition(new V())
    const pelvis=pos('pelvis')
    const lift=name==='run'?Math.max(0,Math.min(...['foot_l','foot_r','ball_l','ball_r'].map(n=>pos(n).y-(n.startsWith('foot') ? .09 : .015)))):0
    frames.push([-pelvis.x,lift,...local.flatMap(q=>q.toArray())])
  }
  const mean=frames.reduce((sum,f)=>sum+f[0],0)/frames.length
  data.clips[name]=frames.map(f=>{
    f[0]-=mean
    return f.map(n=>Math.round(n*100000)/100000)
  })
}
fs.writeFileSync('src/motion-data.json',JSON.stringify(data)+'\n')
