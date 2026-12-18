// Probe the posed surfaces in weapon space, using the original extruded
// outlines, box extents and cylinder radii. Report the worst depth in mm.
export default async function(p,fs){
 const mode=process.argv[3]||'default'
 const hits=await p.evaluate(async ([mode,rollOnly])=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const {supportGrip}=await import('/src/weapons.js')
  const c=new Character(),hits=[]
  const v=()=>new T.Vector3(),pt=v(),local=v()
  function collider(o,inv){
    const g=o.geometry,{shapes:shape,options, ...args}=g.parameters
    const toProp=inv.clone().multiply(o.matrixWorld)
    if(!g.boundingBox)g.computeBoundingBox()
    const {min,max}=g.boundingBox.clone().applyMatrix4(toProp)
    const rel=toProp.invert()
    const points=shape?.getPoints()
    // Test the swept centreline of the knuckle bow and the hollow
    // radial section of the cup. Their empty space belongs to the hand.
    const bow=args.path?.getPoints(args.tubularSegments)
    const profile=g.type==='LatheGeometry'?args.points:null
    return p=>{
      if(p.x<min.x||p.y<min.y||p.z<min.z||p.x>max.x||p.y>max.y||p.z>max.z)return 0
      const {x,y,z}=local.copy(p).applyMatrix4(rel)
      if(bow){
        let d=Infinity
        for(let i=1;i<bow.length;i++){
          const a=bow[i-1],b=bow[i],dy=b.y-a.y,dz=b.z-a.z
          const t=T.MathUtils.clamp(((y-a.y)*dy+(z-a.z)*dz)/(dy*dy+dz*dz),0,1)
          d=Math.min(d,Math.hypot(x,y-a.y-t*dy,z-a.z-t*dz))
        }
        return args.radius-d
      }
      if(profile){
        const r=Math.hypot(x,z)
        let lo=Infinity,hi=-Infinity
        for(let i=1;i<profile.length;i++){
          const a=profile[i-1],b=profile[i]
          if((a.y>y)===(b.y>y))continue
          const radius=a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y)
          lo=Math.min(lo,radius)
          hi=Math.max(hi,radius)
        }
        return Math.min(r-lo,hi-r)
      }
      if(points){
        let inside=false,d=Infinity
        for(let i=0,j=points.length-1;i<points.length;j=i++){
          const a=points[i],b=points[j],u=b.x-a.x,w=b.y-a.y
          if((a.y>y)!==(b.y>y)&&x<a.x+u*(y-a.y)/w)inside=!inside
          const t=T.MathUtils.clamp(((x-a.x)*u+(y-a.y)*w)/(u*u+w*w||1),0,1)
          d=Math.min(d,Math.hypot(x-a.x-u*t,y-a.y-w*t))
        }
        return inside?Math.min(d,options.depth/2-Math.abs(z)):0
      }
      if(g.type==='CylinderGeometry'){
        const r=args.radiusBottom+(args.radiusTop-args.radiusBottom)*(.5+y/args.height)
        return Math.min(args.height/2-Math.abs(y),r-Math.hypot(x,z))
      }
      if(g.type==='BoxGeometry')return Math.min(args.width/2-Math.abs(x),args.height/2-Math.abs(y),args.depth/2-Math.abs(z))
      if(g.type==='OctahedronGeometry')return (args.radius-Math.abs(x)-Math.abs(y)-Math.abs(z))/Math.sqrt(3)
      if(g.type==='TorusGeometry')return args.tube-Math.hypot(Math.hypot(x,y)-args.radius,z)
      return 0
    }
  }
  const cases=[{}, {outfit:3,arms:-25,shoulders:-25,fatAmount:100,muscleVolume:100,bustVolume:125,bustSize:125,hair:2},
    {outfit:2,arms:125,shoulders:125,hair:1},{outfit:7,arms:-25,shoulders:125,hair:0},{outfit:1,arms:125,shoulders:-25,hair:3}]
  if(rollOnly)cases.push({legs:-25,arms:-25,shoulders:-25,fatAmount:100},{legs:-25,arms:125,shoulders:125})
  const {rangedMoves}=await import('/src/ranged.js')
  const ranged=mode.startsWith('ranged')
  const {knifeMoves}=await import('/src/knives.js')
  const knives=knifeMoves.map(a=>a.id).concat('knifeSlip+knifeRight+knifeDrop+knifeSlice+knifeBackhand+knifeDouble','knifeHigh+knifeLeft+knifeDouble+knifeGate+knifeDown+knifeBackhand','knifeRetreat+knifeLift+knifeSlice')
  const {clawMoves}=await import('/src/claws.js')
  const claws=clawMoves.map(a=>a.id).concat('clawSlip+clawLeft+clawSlash+clawRise+clawLunge+clawTwin','clawHigh+clawRight+clawTwin+clawBack+clawSink+clawRise','clawLow+clawOpen+clawSlash')
  const {boxingMoves}=await import('/src/boxing.js')
  const boxing=boxingMoves.map(a=>a.id).concat('boxHigh+beatLeft+jab+cross+hook+uppercut','boxBody+beatRight+hook+boxSlip+beatDown+uppercut','boxRoll+beatOut+cross')
  const {spearMoves}=await import('/src/spear.js')
  const spear=spearMoves.map(a=>a.id).concat('spearWindow+spearLeft+spearThrust+spearGate+spearPass+spearLunge','spearRetreat+spearLow+spearRise+spearSlip+spearRight+spearDrop')
  const {guards,parries}=await import('/src/fencing.js')
  const defense=[...guards,...parries].map(m=>m.id).concat('highGuard+inside+thrust+withdraw+outside+lunge','slip+circle+feint+lowGuard+lowParry+disengage')
  const full=ranged||mode==='knives'||mode==='claws'||mode==='boxing'||mode==='spear'||mode==='defense'||mode==='attacks'||mode==='full'||!!+mode
  for(let weapon=1;weapon<=10;weapon++){
   if((mode==='attacks'||mode==='defense')&&weapon!==1)continue
   if(ranged&&(weapon<6||(+mode.slice(6)&&weapon!==+mode.slice(6))))continue
   if(mode==='knives'&&weapon!==5)continue
   if(mode==='claws'&&weapon!==4)continue
   if(mode==='boxing'&&weapon!==3)continue
   if(mode==='spear'&&weapon!==2)continue
   if(mode==='hair'&&weapon<9)continue
   if(+mode&&weapon!==+mode)continue
   for(const cfg of mode==='default'?cases.slice(0,1):mode==='hair'?Array.from({length:11},(_,hair)=>({hair,shoulders:-25})):cases){
    const s={...initial,weapon,...cfg}
    await c.set(s)
    const meshes=[],seen=new Map()
    for(const [group,part] of [[c.rig.body,'body'],[c.mount,'head']])group.traverseVisible(mesh=>{
      if(!mesh.isMesh||!mesh.material.visible)return
      const {position,skinWeight,skinIndex}=mesh.geometry.attributes
      const used=mesh.geometry.index?.array||Array.from({length:position.count},(_,i)=>i)
      if(seen.has(position)){
        for(const i of used)seen.get(position).add(i)
        return
      }
      const indices=new Set(used)
      seen.set(position,indices)
      const labels=Array.from({length:position.count},(_,i)=>{
        if(part==='head')return mesh.parent===c.face.face?'face':mesh.name||'hair'
        let j=0
        for(let k=1;k<4;k++)if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,j))j=k
        return mesh.skeleton.bones[skinIndex.getComponent(i,j)].name.replace(/^J_\w{3}_/,'')
      })
      meshes.push({mesh,labels,indices})
    })
    for(const prop of c.props){
      const inv=prop.matrixWorld.clone().invert(),parts=[]
      const bounds=new T.Box3()
      prop.traverse(o=>{
        if(!o.isMesh||o.parent.name==='NOVA_Flash')return
        parts.push(collider(o,inv))
        bounds.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))
      })
      const side=prop.name.slice(-1)
      for(const clip of ranged?rangedMoves.filter(a=>a.weapon===weapon&&(!rollOnly||a.rollGuard)).map(a=>a.id):mode==='knives'?knives:mode==='claws'?claws:mode==='boxing'?boxing:mode==='spear'?spear:mode==='defense'?defense:mode==='attacks'?['thrust','lunge','disengage','feint','thrust+disengage+lunge+feint']:weapon===1?['pose','walk','run','dance','wave']:['pose','walk','run']){
        const n=ranged&&clip.endsWith('Guard2')?rangedMoves.find(a=>a.id===clip).frames:clip==='pose'?1:clip.includes('+')?132:full||mode==='hair'?24:8,worst={}
        for(let j=0;j<n;j++){
          if(clip==='pose')c.apply(s)
          else sampleMotion(c,s,clip,j/n)
          c.root.updateMatrixWorld(true)
          if(prop.scale.x<.999)continue
          inv.copy(prop.matrixWorld).invert()
          const rightAt=mode==='spear'?new T.Vector3(.058,-.019,.003).applyMatrix4(c.rig.motion.b.R_Hand.matrixWorld).applyMatrix4(inv).y:0
          for(const {mesh,labels,indices} of meshes){
            const m=inv.clone().multiply(mesh.matrixWorld)
            for(const i of indices){
              mesh.getVertexPosition(i,pt).applyMatrix4(m)
              if(!bounds.containsPoint(pt))continue
              const name=labels[i]
              const hand=/^[RL]_(Hand|Index|Thumb|Middle|Ring|Little)/.test(name)
              if(hand&&mode==='spear'&&Math.abs(pt.y-(name[0]==='L'?-.663:rightAt))<.055&&Math.hypot(pt.x,pt.z)<.038)continue
              if(hand&&(name[0]===side||weapon>=8)){
                const dz=pt.z-(name[0]===side?0:supportGrip(weapon))
                const zone=weapon===1?.018:.072
                if(Math.abs(pt.y)<.049&&Math.abs(dz)<zone&&Math.abs(pt.x)<.06)continue
              }
              for(const [k,depth] of parts.entries()){
                const d=depth(pt)*1000
                if(d>1&&d>(worst[name]?.d||0))worst[name]={d:+d.toFixed(1),name,j,k,xyz:pt.toArray().map(x=>Math.round(x*1000))}
              }
            }
          }
        }
        if(Object.keys(worst).length)hits.push({weapon,side,arms:s.arms,legs:s.legs,outfit:s.outfit,hair:s.hair,clip,contacts:Object.values(worst).sort((a,b)=>b.d-a.d)})
      }
    }
   }
  }
  return hits
 },[mode,process.argv[4]==='roll'])
 fs.writeFileSync('/tmp/surfaces-'+mode+'.json',JSON.stringify(hits))
 if(hits.length)throw Error('Surface intersections '+hits.length+' '+JSON.stringify(hits.slice(0,2)))
 console.log('Surface checks passed',mode)
}
