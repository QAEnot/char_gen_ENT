export default async function(p){
 await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {seriesClip}=await import('/src/fencing.js')
  const {rangedMoves}=await import('/src/ranged.js')
  const {grip,supportGrip}=await import('/src/weapons.js')
  const c=new Character()
  for(let weapon=6;weapon<=10;weapon++){
    const moves=rangedMoves.filter(a=>a.weapon===weapon)
    const combo=seriesClip([moves[4],moves[0],moves[6],moves[2],moves[3],moves[1]].map(a=>a.id))
    for(const arms of [50,-25,125]){
      const s={...initial,weapon,arms,legs:arms,shoulders:arms,fatAmount:arms<0?100:0}
      await c.set(s)
      const {b}=c.rig.motion,prop=c.props[0]
      const bones=Object.entries(b).filter(([k])=>/Arm|Hand|Leg|Foot|Head|Chest|Hips|Neck/.test(k))
      let max=0,which,drift=0,dh=0,when,wrist=0,ws,min=0,clip
      for(const a of [...moves,combo]){
        let first,prev,py
        for(let j=0;j<=a.frames;j++){
          sampleMotion(c,s,a.id,j/a.frames)
          c.root.updateMatrixWorld(true)
          if(a.rollGuard){
            const y=(name,h=0)=>new T.Vector3(0,h,0).applyMatrix4(b[name].matrixWorld).y
            const [near,far]=weapon<8?['L_','R_']:['R_','L_']
            if(j===51&&(y(near+'UpperArm')+.065>y(far+'UpperArm')||
                y(near+'UpperArm')+.075>y('C_Head',.085)))throw Error('Missing shoulder contact '+a.id)
            if(j===65&&(y(far+'UpperLeg')+.02>y(near+'UpperLeg')||
                y('C_Hips')>.25))throw Error('Missing hip transfer '+a.id)
          }
          const now=bones.map(([,bone])=>bone.quaternion.clone())
          if(!prev)first=now
          else now.forEach((q,i)=>{
            const angle=q.angleTo(prev[i])*180/Math.PI
            if(!Number.isFinite(angle))throw Error('NaN '+a.id+' '+j)
            if(angle>max){max=angle;which=bones[i][0]+' '+j+' '+a.id}
            if(j===a.frames&&q.angleTo(first[i])>1e-5)throw Error('Seam '+a.id)
          })
          prev=now
          const y=b.C_Hips.position.y
          if(Math.abs(y-py)>dh){dh=Math.abs(y-py);when=a.id+' '+j}
          py=y
          if(weapon>=8){
            const second=new T.Vector3(0,0,supportGrip(weapon)).applyMatrix4(prop.matrixWorld)
            drift=Math.max(drift,second.distanceTo(grip(-1).applyMatrix4(b.L_Hand.matrixWorld)))
          }
          if(prop.scale.x>.9){
            const height=new T.Box3().setFromObject(prop,true).min.y
            if(height<min){min=height;clip=a.id+' '+j}
          }
          for(const side of ['R','L']){
            const angle=b[side+'_Hand'].quaternion.angleTo(new T.Quaternion())*57.3
            if(angle>wrist){wrist=angle;ws=side+' '+a.id+' '+j}
          }
        }
      }
      if(max>13||dh>.11||drift>.001||wrist>75||min<-.001)throw Error('Pose '+[weapon,arms,max,which,drift,dh,wrist,ws,min])
      console.log(weapon,arms,'joint',max.toFixed(2),which,'hips',dh.toFixed(3),when,'grip',drift.toFixed(4),'wrist',wrist.toFixed(2),ws,'floor',min.toFixed(4),clip)
    }
  }
 })
}
