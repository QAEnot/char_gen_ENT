import sharp from 'sharp'
import {arsenal} from '../src/weapons.js'
export default async function(p,fs){
 const data=await p.evaluate(async(mode)=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {makeWeapon,arsenal,weaponYaw}=await import('/src/weapons.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,8)
  const light=new T.DirectionalLight(0xffddda,2.1)
  light.position.set(-2,3,4)
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2),light,c.root)
  const shots=[],cards={},stats=[],portraits=[]
  const shot=(size,x,y,r,bg)=>{
    renderer.setSize(size,size)
    camera.position.set(x,y,4)
    camera.left=camera.bottom=-r
    camera.right=camera.top=r
    camera.updateProjectionMatrix()
    scene.background=bg?new T.Color('#302e4b'):null
    renderer.render(scene,camera)
    return renderer.domElement.toDataURL(bg?'image/png':'image/webp',.96).split(',')[1]
  }
  for(let id=1;id<arsenal.length;id++){
    const s={...initial,weapon:id,...(mode==='extreme'?{outfit:3,arms:-25,shoulders:125,bustSize:125,bustVolume:125,fatAmount:100,muscleVolume:100}: {})}
    await c.set(s)
    const b=c.rig.motion.b
    c.root.rotation.y=Math.PI+weaponYaw[id]
    c.root.updateMatrixWorld(true)
    const hand=b.R_Hand
    const xyz=new T.Vector3().setFromMatrixPosition(c.props[0].matrixWorld)
    const deg=q=>Math.round(q.angleTo(new T.Quaternion())*180/Math.PI)
    stats.push([id,...['R','L'].flatMap(side=>[deg(b[side+'_Hand'].quaternion),deg(b[side+'_LowerArm'].quaternion)]),...xyz.toArray().map(x=>Math.round(x*100))])
    cards['weaponPose'+id]=shot(320,id===1?-.22:0,id===2?1:.86,id===2?1.12:1.04,false)
    if(mode==='save')portraits.push(shot(740,id===1?-.319:id===10?-.17:id===4?.07:id===9?.06:0,id===2?.99:id===1?.89:.86,id===2?1.11:id===1?1.02:.945,false))
    for(const yaw of [weaponYaw[id],1.32,-1.7]){
      c.root.rotation.y=Math.PI+yaw
      c.root.updateMatrixWorld(true)
      if(mode==='hands'){
        const pt=new T.Vector3().setFromMatrixPosition(c.props[0].matrixWorld)
        shots.push(shot(430,pt.x,pt.y,.148,true))
      }else shots.push(shot(510,0,.86,1.09,true))
    }
    c.root.visible=false
    const prop=makeWeapon(id,s.weaponColor)
    const holder=new T.Group()
    holder.add(prop)
    holder.rotation.set(-.19,id===6?1.52:1.28,id<3||id===5?-.71:.62,'ZXY')
    scene.add(holder)
    const box=new T.Box3().setFromObject(holder,true)
    const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
    cards['weapon'+id]=shot(344,center.x,center.y,Math.max(size.x,size.y)*.61,false)
    scene.remove(holder)
    c.root.visible=true
  }
  renderer.dispose()
  return {shots,cards,stats,portraits}
 },process.argv[3])
 console.log(data.stats.map(r=>r.join(' ')).join('\n'))
 const mode=process.argv[3]
 const size=mode==='hands'?430:510
 if(mode==='save')for(const [k,v] of Object.entries(data.cards))fs.writeFileSync('public/thumbs/'+k+'.webp',Buffer.from(v,'base64'))
 if(mode==='save'){
   const layers=[]
   const base='#161527'
   for(let i=0;i<10;i++){
     const x=18+398*(i%5),y=18+644*Math.floor(i/5)
     const [label,pose]=arsenal[i+1]
     const color=['#59437b','#3a5879','#573758','#403779','#324668'][i%5]
     const bg=`<svg width="384" height="630" xmlns="http://www.w3.org/2000/svg">
       <defs><linearGradient id="sky" x2="0.35" y2="1"><stop stop-color="#27233e"/><stop offset="0.69" stop-color="${color}"/><stop offset="1" stop-color="#242339"/></linearGradient></defs>
       <rect width="384" height="630" fill="url(#sky)" rx="16"/>
       <ellipse cx="192" cy="500" rx="134" ry="17" stroke="#bea7f2" stroke-opacity=".6" fill="#171429" fill-opacity=".26"/>
       <path d="M22 527H362" stroke="#bca3ff" stroke-opacity=".23"/>
       <g font-family="Arial, sans-serif"><text x="20" y="34" fill="#c6bcf7" font-size="17">${String(i+1).padStart(2,'0')}</text><text x="192" y="568" text-anchor="middle" fill="white" font-size="28" font-weight="bold">${label}</text><text x="192" y="600" text-anchor="middle" fill="#c8c0eb" font-size="19">${pose}</text></g></svg>`
     layers.push({input:Buffer.from(bg),left:x,top:y})
     const input=await sharp(Buffer.from(data.portraits[i],'base64')).extract({left:104,top:0,width:532,height:740}).resize(384).png().toBuffer()
     layers.push({input,left:x,top:y})
   }
   await sharp({create:{width:2012,height:1310,channels:3,background:base}}).composite(layers).png().toFile('preview-weapons.png')
 }
 for(let j=0;j<3;j++){
   const layers=data.shots.filter((_,i)=>i%3===j).map((v,i)=>({input:Buffer.from(v,'base64'),left:i%5*size,top:Math.floor(i/5)*size}))
   await sharp({create:{width:size*5,height:size*2,channels:3,background:'#191827'}}).composite(layers).png().toFile('/tmp/w'+(mode||'')+j+'.png')
 }
}
