export default async function(p){
 const results=await p.evaluate(async(full)=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {grip,supportGrip}=await import('/src/weapons.js')
  const {motions,sampleMotion}=await import('/src/motion.js')
  const c=new Character(),logs=[]
  const v=()=>new T.Vector3(),rad=180/Math.PI
  const stats=(list)=>list.map(x=>Math.round(x*10)/10)
  const cases=full?[[50,50],[-25,125],[125,-25],[-25,-25],[125,125]]:[[50,50],[-25,125],[125,-25]]
  for(let id=1;id<=10;id++){
   if(!full&&id<8&&id!==2)continue
   for(const [arms,shoulders] of cases){
    const s={...initial,weapon:id,arms,shoulders,legs:arms,outfit:arms===50?0:arms<50?3:7}
    await c.set(s)
    const {b}=c.rig.motion
    const prop=c.props[0]
    const bones=['R','L'].flatMap(side=>['UpperArm','LowerArm','Hand'].map(part=>b[side+'_'+part]))
    bones.push(b.R_Elbow,b.L_Elbow)
    const rel=()=>new T.Matrix4().copy(b.C_UpperChest.matrixWorld).invert()
    const foot=prop.getObjectByName('SpearFoot')
    for(const {id:clip,duration} of motions){
      const n=Math.ceil(duration*60)
      let elbow=0,ceiling=0,error=0,ef=0,jf=0,wrist=0,jump=0,first,last,seam=0,low=10,peak=0,pt
      const range=bones.map(()=>0)
      for(let j=0;j<=n;j++){
        sampleMotion(c,s,clip,j/n)
        c.root.updateMatrixWorld(true)
        const now=bones.map(bone=>bone.quaternion.clone())
        const gripPt=v().setFromMatrixPosition(prop.matrixWorld).applyMatrix4(rel())
        if(!j){first=now;pt=gripPt}
        peak=Math.max(peak,gripPt.distanceTo(pt))
        for(let i=0;i<now.length;i++){
          const q=now[i]
          range[i]=Math.max(range[i],q.angleTo(first[i])*rad)
          if(last&&q.angleTo(last[i])*rad>jump){jump=q.angleTo(last[i])*rad;jf=[j,i]}
          if(j===n)seam=Math.max(seam,q.angleTo(first[i])*rad)
          if(i===1||i===4)elbow=Math.max(elbow,2*Math.atan2(Math.hypot(q.y,q.z),Math.hypot(q.x,q.w))*rad)
          if(i===2||i===5)wrist=Math.max(wrist,q.angleTo(new T.Quaternion())*rad)
        }
        if(id<=2)ceiling=Math.max(ceiling,new T.Box3().setFromObject(prop).max.y)
        if(id===2)low=Math.min(low,v().set(0,-.7115,0).applyMatrix4(foot.matrixWorld).y)
        if(id>=8){
          const second=v().set(0,0,supportGrip(id)).applyMatrix4(prop.matrixWorld)
          const gap=second.distanceTo(grip(-1).applyMatrix4(b.L_Hand.matrixWorld))
          if(gap>error){error=gap;ef=j}
        }
        last=now
      }
      const bad=!(error<.001&&jump<12&&wrist<75&&elbow<150&&seam<.001&&low>=-.002&&peak>.01&&range[0]>2&&range[3]>2)
      logs.push({id,clip,arms,shoulders,bad,ef,jf,elbow:Math.round(elbow),ceiling:Math.round(100*ceiling),range:stats(range),peak:Math.round(peak*1000),error:Math.round(error*10000)/10,jump:Math.round(jump),wrist:Math.round(wrist),low:Math.round(low*1000),seam})
    }
   }
  }
  return logs
 },process.argv[3]==='full')
 const {default:fs}=await import('node:fs')
 fs.writeFileSync('/tmp/weapon-tests.json',JSON.stringify(results))
 const failed=results.filter(r=>r.bad)
 console.log('Samples',results.length,'fail',failed.length)
 if(failed.length)throw Error('Motion errors: '+JSON.stringify(failed.slice(0,2)))
}
