import sharp from 'sharp'
import assert from 'node:assert/strict'
export default async function(p){
  const {shots,largest,failures}=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {bodyDetails,faceDetails,presets}=await import('/src/details.js')
    const {footHeights}=await import('/src/support.js')
    const {sampleMotion}=await import('/src/motion.js')
    const c=new Character(),scene=new T.Scene(),camera=new T.OrthographicCamera(-.14,.14,.14,-.14,.1,10)
    const renderer=new T.WebGLRenderer({antialias:true})
    renderer.setSize(300,300)
    camera.position.z=4
    scene.background=new T.Color('#403654')
    scene.add(c.root,new T.HemisphereLight(0xfffaff,0xafabff,2))
    const shots=[],failures=[]
    let largest=0
    const diff=(a,b)=>a.reduce((n,x,i)=>Math.max(n,Math.abs(x-b[i])),0)
    const extreme=(keys,val)=>Object.fromEntries(Object.keys(keys).map(k=>[k,val]))
    for(let id=0;id<5;id++){
      const s={...initial,base:id,hair:0,outfit:id,turn:0,tilt:0,pose:0}
      await c.set(s)
      const g=c.face.face.children[0].geometry,b=c.rig.body.children[0].geometry
      const {position,uv}=g.attributes
      const attrs=[position,uv,...g.morphAttributes.position,b.attributes.position,b.attributes.normal]
      const originals=attrs.map(a=>a.array.slice())
      const restY=c.rig.head.getWorldPosition(new T.Vector3()).y
      for(const k of Object.keys({...faceDetails,...bodyDetails})){
        c.apply({...s,[k]:100})
        const n=k in faceDetails?0:attrs.length-2
        if(k==='neckLength'||k==='torsoLength'){
          if(c.rig.head.getWorldPosition(new T.Vector3()).y<=restY+.0002)failures.push([id,k])
        }else if(!(diff(attrs[n].array,originals[n])>.0002))failures.push([id,k])
      }
      const looks=[{},presets.portrait[1].patch,presets.portrait[2].patch,
        {...presets.portrait[3].patch,expression:6,emotion:100,smile:95,mouth:45},
        {...extreme(faceDetails,115),...extreme(bodyDetails,125),lookX:50,lookY:50,irisSize:115,eyes:115,eyeSpace:115,jaw:115},
        {...extreme(faceDetails,-15),...extreme(bodyDetails,-25),lookX:-50,lookY:-50,irisSize:-15,eyes:-15,eyeSpace:-15,jaw:-15},
        {...presets.portrait[2].patch,expression:2,smile:85,mouth:65}]
      looks.push(looks[4],looks[5])
      for(const [j,patch] of looks.entries()){
        const state={...s,...patch,...(j?{blush:64,lipTint:55,freckles:75,splitIris:1,iris:'#ff884d',irisRight:'#51e2d3'}:{})}
        c.apply(state)
        if(j===6)for(const m of c.face.face.children)m.morphTargetInfluences[5]=1
        for(const a of attrs)if(!a.array.every(Number.isFinite))failures.push([id,j,'finite'])
        c.root.rotation.y=Math.PI+(j>=7?1.57:0)
        camera.position.y=c.eyeY-.01
        renderer.render(scene,camera)
        shots.push(renderer.domElement.toDataURL().split(',')[1])
        for(const t of [0,.24,.63]){
          sampleMotion(c,state,'run',t)
          c.root.updateMatrixWorld(true)
          const feet=footHeights(c.rig.motion)
          if(!feet.every(Number.isFinite)||Math.min(...feet)<-.012)failures.push([id,j,t,feet])
        }
      }
      c.apply(s)
      attrs.forEach((a,i)=>{largest=Math.max(largest,diff(a.array,originals[i]))})
    }
    return {shots,largest,failures}
  })
  await sharp({create:{width:2700,height:1500,channels:3,background:'#433957'}}).composite(shots.map((data,i)=>({input:Buffer.from(data,'base64'),left:i%9*300,top:Math.floor(i/9)*300}))).png().toFile('/tmp/sculpt.png')
  assert.ok(largest<1e-7,String(largest))
  assert.deepEqual(failures,[])
  console.log('5 heads and rigs, 32 shape controls, extremes, expressions, running, reset',largest)
}
