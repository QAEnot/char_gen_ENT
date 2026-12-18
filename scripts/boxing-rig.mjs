export default async function(p){
 await p.evaluate(async mode=>{
  const claws=mode==='claws',knives=mode==='knives'
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {seriesClip}=await import('/src/fencing.js')
  const moves=knives?(await import('/src/knives.js')).knifeMoves:claws?(await import('/src/claws.js')).clawMoves:(await import('/src/boxing.js')).boxingMoves
  const weapon=knives?5:claws?4:3
  const {exportMotion}=await import('/src/export-motion.js')
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
  const {grip}=await import('/src/weapons.js')
  const c=new Character(),combo=seriesClip(knives?['knifeSlip','knifeRight','knifeDrop','knifeSlice','knifeBackhand','knifeDouble']:claws?['clawSlip','clawLeft','clawSlash','clawRise','clawLunge','clawTwin']:['boxRoll','beatRight','jab','cross','hook','uppercut'])
  const replies=moves.flatMap(a=>moves.map(b=>seriesClip([a.id,b.id])))
  if(seriesClip([moves[0].id,'thrust']))throw Error('Mixed weapons')
  for(const arms of [50,-25,125]){
    const s={...initial,arms,weapon,legs:arms,shoulders:arms,fatAmount:arms<0?100:0}
    await c.set(s)
    c.root.rotation.y=Math.PI
    const {b}=c.rig.motion
    const fingers=knives?Object.entries(b).filter(([name])=>/^[RL]_(Thumb|Index|Middle|Ring|Little)/.test(name))
      .map(([name,bone])=>[name,bone.quaternion.clone()]):[]
    const bones=Object.entries(b).filter(([k])=>/Arm|Hand|Leg|Foot|Head|Chest|Hips|Neck/.test(k))
    const pt=prop=>prop.localToWorld(new T.Vector3(0,knives?.277:0,knives?.003:claws?.283:.06))
    // Enclose each blade and guard with a chain of overlapping spheres.
    const probes=[]
    for(let i=knives?-6:0;i<=28;i++){
      const z=i*.01
      const local=knives?new T.Vector3(0,z,0):new T.Vector3(0,0,z)
      const r=knives?(i<=7?.054:.031):i<=6?.078:i<=23?.084:.039
      probes.push({local,r,world:[new T.Vector3(),new T.Vector3()]})
    }
    let clearance=Infinity,at
    let max=0,which,min=10,dist=0,wrist=0,closest,gapFloor=0,soleAt
    for(const a of [...moves,combo,...replies]){
      let first,prev
      for(let j=0;j<=a.frames;j++){
        sampleMotion(c,s,a.id,j/a.frames)
        c.root.updateMatrixWorld(true)
        for(const [name,q] of fingers)if(b[name].quaternion.angleTo(q)>1e-5)throw Error('Grip changed '+name)
        const now=bones.map(([,bone])=>bone.quaternion.clone())
        if(!prev)first=now
        else now.forEach((q,i)=>{
          const angle=q.angleTo(prev[i])*180/Math.PI
          if(!Number.isFinite(angle))throw Error('NaN')
          if(angle>13)throw Error('Joint discontinuity '+a.id+' '+bones[i][0]+' '+angle)
          if(angle>max){max=angle;which=bones[i][0]+' '+j+' '+a.id}
          if(j===a.frames&&q.angleTo(first[i])>1e-5)throw Error('Seam')
        })
        prev=now
        if(!a.parts)for(const {foot,points} of c.rig.motion.toes){
          if(foot===b.L_Foot&&(a.step||a.id==='jab'))continue
          const e=foot.matrixWorld.elements
          let low=Infinity
          for(const v of points)low=Math.min(low,e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13])
          if(Math.abs(low)>gapFloor){gapFloor=Math.abs(low);soleAt=[a.id,j,foot.name]}
        }
        const gap=c.props[0].getWorldPosition(new T.Vector3()).distanceTo(c.props[1].getWorldPosition(new T.Vector3()))
        if((knives||claws)&&gap<.81){
          for(const probe of probes)for(const i of [0,1])probe.world[i].copy(probe.local).applyMatrix4(c.props[i].matrixWorld)
          for(const l of probes)for(const r of probes){
            const d=l.world[0].distanceTo(r.world[1])-l.r-r.r
            if(d<clearance){clearance=d;at=[a.id,j,l.local.length(),r.local.length()]}
          }
        }
        if(gap<min){min=gap;closest=a.id+' '+j}
        for(const [side,k] of [['L',-1],['R',1]]){
          const hand=b[side+'_Hand']
          const prop=c.props[k===1?0:1]
          if(knives){
            const axis=new T.Vector3(0,1,0).applyQuaternion(prop.quaternion)
            if(axis.z<.99999)throw Error('Lost reverse grip')
            if(!j&&new T.Vector3(0,1,0).transformDirection(prop.matrixWorld).y>-.55)throw Error('Blade angle in guard '+side)
          }
          const pos=prop.worldToLocal(hand.localToWorld(grip(k,weapon)))
          dist=Math.max(dist,pos.length())
          wrist=Math.max(wrist,hand.quaternion.angleTo(new T.Quaternion())*57.3)
        }
      }
    }
    console.log(arms,'per frame',max,which,'gap',min,closest,'grip',dist,'wrist',wrist,'sole',gapFloor,soleAt)
    if(knives||claws)console.log('Blade clearance',clearance,at)
    if(clearance<=0)throw Error('Blades intersect '+at)
    if(gapFloor>.001)throw Error('Foot contact '+soleAt)
    if(min<.12||dist>.0001||wrist>15)throw Error('Grip')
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
      for(const prop of c.props){
        const actual=pt(scene.getObjectByName(prop.name))
        if(actual.distanceTo(pt(prop))>.0001)throw Error('Hand mismatch '+prop.name)
      }
      for(let j=0;j<preview.geometry.attributes.position.count;j+=51){
        if(face.getVertexPosition(j,new T.Vector3()).distanceTo(preview.getVertexPosition(j,new T.Vector3()))>.0001)throw Error('Expression mismatch')
      }
    }
    console.log('Paired weapons and face match in GLB')
  }
 },process.argv[3])
}
