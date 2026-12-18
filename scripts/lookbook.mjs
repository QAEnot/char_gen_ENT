export default async function lookbook(p,fs,hairOnly=false){
 const image=await p.evaluate(async hairOnly=>{
  const T=await import('/node_modules/three/build/three.module.js')
  const {Character}=await import('/src/model.js')
  const {initial,styles}=await import('/src/data.js')
  const {collections,separate}=await import('/src/wardrobe.js')
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  const scene=new T.Scene(),camera=hairOnly?new T.OrthographicCamera(-.37,.37,1.88,.96,.1,10):
    new T.OrthographicCamera(-.57,.57,1.86,-.05,.1,10)
  camera.position.z=4
  scene.add(new T.HemisphereLight(0xfffaff,0xafabff,2))
  const c=new Character()
  scene.add(c.root)
  const sheet=document.createElement('canvas'), ctx=sheet.getContext('2d')
  const w=380,h=hairOnly?475:636,cols=hairOnly?3:4
  renderer.setSize(w,h)
  sheet.width=w*cols;sheet.height=2*(h+86)
  ctx.fillStyle='#181821'
  ctx.fillRect(0,0,sheet.width,sheet.height)
  for(let i=0;i<cols*2;i++){
    const hair=hairOnly?5+i:[5,8,7,0,10,9,6,1][i]
    const s={...initial,base:i%5,hair,...separate(i,i),turn:6,pose:hairOnly?0:[0,1,0,0,1,0,1,0][i]}
    await c.set(s)
    c.root.rotation.y=Math.PI+(hairOnly?[-.32,-.55,1.15,2.69,2.4,-.22][i]:[-.26,.23,-.7,.32,-.24,.63,-.31,-.23][i])
    renderer.render(scene,camera)
    const x=(i%cols)*w,y=Math.floor(i/cols)*(h+86)
    const g=ctx.createLinearGradient(x,y,x+w,y+h)
    g.addColorStop(0,['#734965','#475787','#625678','#335779'][i%4])
    g.addColorStop(1,'#282638')
    ctx.fillStyle=g
    ctx.beginPath();ctx.roundRect(x+8,y+8,w-16,h+70,18);ctx.fill()
    ctx.drawImage(renderer.domElement,x,y)
    ctx.textAlign='center'
    ctx.font='bold 27px "Manrope Variable"'
    ctx.fillStyle='white'
    ctx.fillText(hairOnly?styles[hair]:collections[i],x+w/2,y+h+33)
    ctx.font='18px "Manrope Variable"'
    ctx.fillStyle='#c9bedf'
    if(!hairOnly)ctx.fillText(styles[hair],x+w/2,y+h+59)
  }
  return sheet.toDataURL('image/png').split(',')[1]
 },hairOnly)
 fs.writeFileSync(hairOnly?'/tmp/cuts.png':'/tmp/looks.png',Buffer.from(image,'base64'))
}
