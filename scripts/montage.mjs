export default async function(p){
  const report=await p.evaluate(async()=>{
    const {Character}=await import('/src/model.js')
    const {initial}=await import('/src/data.js')
    const {sampleMotion,library}=await import('/src/motion.js')
    const {footHeights}=await import('/src/support.js')
    const {makeScore,evaluate,playable,types,readScore}=await import('/src/keyframes.js')
    const {readReel,layout,selectClip}=await import('/src/reel.js')
    const {exportMotion}=await import('/src/export-motion.js')
    const {travelRoute,travelAt}=await import('/src/travel.js')
    const {AnimationMixer}=await import('/node_modules/three/build/three.module.js')
    const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const c=new Character(),score=id=>makeScore(library.find(m=>m.id===id))
    const check=(test,why)=>{if(!test)throw Error(why)}
    const a=score('walk'),b=score('run')
    a.lines.C_Head=[{f:0,v:[0,0,0],e:6,curve:[.5,.1,.54,.91]},{f:30,v:[0,-22,0],e:2}]
    a.lines.C_Chest=a.lines.C_Head
    a.settings={C_Head:{weight:50,solo:true}}
    check(!playable(a).lines.C_Chest&&evaluate(playable(a),'C_Head',30)[1]===-11,'mixer')
    for(let e=0;e<types.length;e++){
      const s=readScore({...a,lines:{C_Head:a.lines.C_Head.map(k=>({...k,e}))}},library)
      const curve=Array.from({length:31},(_,i)=>evaluate(s,'C_Head',i)[1])
      check(curve[0]===0&&curve[30]===-22&&curve.every((v,i)=>!i||v<=curve[i-1]),'easing '+e)
    }
    const invalid=[
      ()=>readScore({...a,lines:{C_Head:[{f:20,v:[0,0,0],e:6,curve:[1,2,3,4]}]}},library),
      ()=>readReel({before:[score('thrust')],after:[score('starShot0')]},b,library),
      ()=>readReel({before:Array(12).fill(a),after:[]},b,library),
      ()=>readScore({...b,markers:[{f:33333,label:'oops'}]},library)]
    for(const run of invalid){
      let failed=false
      try{run()}catch{failed=true}
      check(failed,'import validation')
    }
    const report=[]
    for(const weapon of [0,1,2,3,4,5,6,7,8,9,10]){
      const moves=library.filter(m=>m.weapon===weapon)
      const shots=weapon?[score('walk'),makeScore(weapon===1?moves[1]:moves[0]),makeScore(moves.find(m=>m.rollGuard)||moves.at(-1)),score('wave')]:[a,b,score('wave')]
      const s={...initial,weapon,outfit:1,hair:9,muscleVolume:60,...selectClip(shots,1)}
      await c.set(s)
      c.root.rotation.y=Math.PI
      const plan=layout(s),route=travelRoute(plan,s)
      const {motion}=c.rig
      const sample=f=>{
        sampleMotion(c,s,'montage',f/plan.frames)
        c.root.updateMatrixWorld(true)
        const coords=Object.values(motion.b).flatMap(j=>j.matrixWorld.elements)
        if(weapon)coords.push(...c.props[0].matrixWorld.elements)
        check(coords.every(Number.isFinite),'finite '+weapon+' '+f)
        return coords
      }
      let low=1,max=0
      for(const {start,end,fade} of plan.shots){
        for(let f=end-fade;f<=end;f++){
          const first=sample(f)
          low=Math.min(low,...footHeights(motion))
          sample(start+4)
          const second=sample(f)
          for(let i=0;i<first.length;i++)max=Math.max(max,Math.abs(first[i]-second[i]))
        }
      }
      report.push({weapon,low,max})
      check(low>-.009&&max<.0001,'seek or contact '+JSON.stringify(report.at(-1)))
      if(!weapon){
        let distance=0
        for(let f=0;f<=plan.frames;f++){
          const next=travelAt(route,motion,f/plan.frames)
          check(next>=distance-1e-8,'travel')
          distance=next
        }
        check(distance>1,'distance')
      }
      check(!!route,'missing move '+weapon)
      if(weapon===9){
        sample(plan.frames)
        check(travelAt(route,motion,1)>2.4,'continued roll travel')
      }
      if([0,1,6,9].includes(weapon)){
        const blob=await exportMotion(c,s,plan,1,true)
        const {scene,animations}=await new GLTFLoader().parseAsync(await blob.arrayBuffer(),'')
        const mixer=new AnimationMixer(scene)
        mixer.clipAction(animations[0]).play()
        for(const {start,end,fade} of plan.shots){
          for(const f of [start+4,end-Math.max(1,Math.floor(fade/2))]){
            sample(f)
            mixer.setTime(f/60)
            const travel=travelAt(route,motion,f/plan.frames)-motion.shotShift
            check(Math.abs(scene.getObjectByName('NOVA').position.z-c.root.scale.z*(travel+motion.shotShift))<.0005,'root')
            scene.position.z=-travel*c.root.scale.z
            scene.updateMatrixWorld(true)
            const tests=['L_Foot','R_Hand','C_Head','R_Bust1','NOVA_Waves_R2'].map(k=>motion.b[k])
            if(weapon)tests.push(c.props[0])
            for(const bone of tests){
              const exported=scene.getObjectByName(bone.name)
              const delta=Math.max(...exported.matrixWorld.elements.map((n,i)=>Math.abs(n-bone.matrixWorld.elements[i])))
              check(delta<.0005,'GLB mismatch '+[weapon,f,bone.name,delta])
            }
          }
        }
      }
    }
    return report
  })
  console.log(report)
}
