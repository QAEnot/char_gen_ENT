export default async function(p){
 await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {seriesClip}=await import('/src/fencing.js')
  const {spearMoves}=await import('/src/spear.js')
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const {grip}=await import('/src/weapons.js')
  const c=new Character(),combo=seriesClip(['spearWindow','spearLeft','spearThrust','spearGate','spearPass','spearLunge'])
  const replies=spearMoves.slice(8).flatMap(a=>spearMoves.slice(0,4).map(b=>seriesClip([a.id,b.id])))
  if(seriesClip(['spearThrust','thrust']))throw Error('Mixed weapons')
  for(const arms of [50,-25,125]){
    const s={...initial,arms,weapon:2,legs:arms,shoulders:arms,fatAmount:arms<0?100:0}
    await c.set(s)
    c.root.rotation.y=Math.PI
    const {b}=c.rig.motion,prop=c.props[0]
    const bones=Object.entries(b).filter(([k])=>/Arm|Hand|Leg|Foot|Head|Chest|Hips|Neck/.test(k))
    const pt=(name,y)=>prop.getObjectByName(name).localToWorld(new T.Vector3(0,y,0))
    let max=0,which,min=10,dist=0,wrist=0,delta=0,maxY=0
    for(const a of [...spearMoves,combo,...replies]){
      let first,prev,stepMax=0
      for(let j=0;j<=a.frames;j++){
        sampleMotion(c,s,a.id,j/a.frames)
        c.root.updateMatrixWorld(true)
        const now=bones.map(([,bone])=>bone.quaternion.clone())
        if(!prev)first=now
        else now.forEach((q,i)=>{
          const angle=q.angleTo(prev[i])*180/Math.PI
          if(!Number.isFinite(angle))throw Error('NaN')
          stepMax=Math.max(stepMax,angle)
          if(angle>max){max=angle;which=bones[i][0]+' '+j+' '+a.id}
          if(j===a.frames&&q.angleTo(first[i])>1e-5)throw Error('Seam')
        })
        prev=now
        const tip=pt('SpearHead',.915),tail=pt('SpearFoot',-.7115)
        min=Math.min(min,tip.y,tail.y)
        maxY=Math.max(maxY,tip.y,tail.y)
        for(const [side,k] of [['L',-1],['R',1]]){
          const hand=b[side+'_Hand']
          const pos=prop.worldToLocal(hand.localToWorld(grip(k,2)))
          dist=Math.max(dist,Math.hypot(pos.x,pos.z))
          wrist=Math.max(wrist,hand.quaternion.angleTo(new T.Quaternion())*57.3)
          if(k<0)delta=Math.max(delta,Math.abs(pos.y+.663))
        }
      }
      if(stepMax>13)throw Error('Joint discontinuity '+a.id+' '+stepMax)
    }
    console.log(arms,'per frame',max,which,'height',min,maxY,'grip',dist,delta,'wrist',wrist)
    if(dist>.0001||delta>.0001||min<0||wrist>70)throw Error('Grip or ground')
    if(arms!==125)continue
    const blob=await exportMotion(c,s,combo,1)
    const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
    const mixer=new T.AnimationMixer(scene)
    mixer.clipAction(animations[0]).play()
    const face=scene.getObjectByName('NOVA_Face_0'),preview=c.face.face.children[0]
    for(let i=0;i<combo.frames;i+=3){
      sampleMotion(c,s,combo.id,i/combo.frames)
      c.root.updateMatrixWorld(true)
      mixer.setTime(i/60)
      scene.updateMatrixWorld(true)
      for(const [name,y] of [['SpearHead',.915],['SpearFoot',-.7115]]){
        const actual=scene.getObjectByName(name).localToWorld(new T.Vector3(0,y,0))
        if(actual.distanceTo(pt(name,y))>.0001)throw Error('Spear mismatch '+name)
      }
      for(let j=0;j<preview.geometry.attributes.position.count;j+=51){
        if(face.getVertexPosition(j,new T.Vector3()).distanceTo(preview.getVertexPosition(j,new T.Vector3()))>.0001)throw Error('Expression mismatch')
      }
    }
    console.log('Spear and face match in GLB')
  }
 })
}
