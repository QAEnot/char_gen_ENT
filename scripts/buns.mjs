import sharp from 'sharp'
export default async function(p){
 const shots=await p.evaluate(async()=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial}=await import('/src/data.js')
  const {sampleMotion}=await import('/src/motion.js')
  const c=new Character(),scene=new T.Scene()
  const renderer=new T.WebGLRenderer({antialias:true})
  const camera=new T.OrthographicCamera(-.22,.22,.155,-.155,.01,5)
  scene.background=new T.Color('#39344a')
  scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
  renderer.setSize(510,360)
  const shots=[]
  for(const [i,[yaw,pitch]] of [[0,0],[0,1.56],[.46,.75],[1.23,.25],[2.75,.95],[-.52,.62]].entries()){
    const s={...initial,hair:6,base:i%5,pose:0,turn:0,tilt:0,volume:[50,50,0,50,160,160][i],length:[50,50,-25,0,125,125][i],hairMotion:150}
    await c.set(s)
    if(i===0){
      const g=c.root.getObjectByName('HairLocks').geometry
      const {position}=g.attributes,indices=g.index.array
      // The two large shells must have no boundary edges. The thin
      // wisps are separate connected components with tapered open tips.
      const parent=Array.from({length:position.count},(_,k)=>k)
      const root=k=>parent[k]===k?k:(parent[k]=root(parent[k]))
      const edges=new Map()
      for(let j=0;j<indices.length;j+=3)for(let k=0;k<3;k++){
        const a=indices[j+k],b=indices[j+(k+1)%3]
        parent[root(b)]=root(a)
        const key=Math.min(a,b)*position.count+Math.max(a,b)
        edges.set(key,(edges.get(key)||0)+1)
      }
      const shells=new Set(parent.map((_,k)=>position.getY(k)>.21?root(k):null))
      shells.delete(null)
      if(shells.size!==2)throw Error('Expected two separate buns')
      for(const [key,n] of edges){
        if(shells.has(root(key%position.count))&&n!==2)throw Error('Open or nonmanifold bun')
      }
      console.log('Both bun surfaces are closed')
    }
    if(i===5)sampleMotion(c,s,'dance',.19)
    c.root.updateMatrixWorld(true)
    const center=c.rig.head.localToWorld(new T.Vector3(0,.134,0))
    camera.position.copy(center).add(new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)))
    camera.lookAt(center)
    renderer.render(scene,camera)
    shots.push(renderer.domElement.toDataURL('image/png').split(',')[1])
  }
  return shots
 })
 const parts=shots.map((s,i)=>({input:Buffer.from(s,'base64'),top:Math.floor(i/2)*360,left:i%2*510}))
 await sharp({create:{width:1020,height:1080,channels:3,background:'#39344a'}}).composite(parts).png().toFile('/tmp/buns.png')
}
