import * as T from 'three'

// Shared by the sprite pass, without changing the materials exported to GLB.
export const weaponMetals=new WeakSet()

// Grip origin at the centre of the fist. Y points towards the index finger,
// Z follows the knuckles. The same geometry is rendered for the library cards.
export const arsenal=[
  ['Без оружия',''],
  ['Рапира','Фехтовальная стойка'],
  ['Копьё','Дозор'],
  ['Кастеты','Левая впереди'],
  ['Когти','Раздельная защита'],
  ['Ножи','Обратный хват'],
  ['Сюрикен','Замах'],
  ['Пистолет','На вытянутой руке'],
  ['Автомат','Поперёк корпуса'],
  ['Винтовка','У плеча'],
  ['Базука','На плече']
]
export const weaponYaw=[-.32,-.73,-.35,.42,1.22,.48,.32,-.86,.42,.65,-.86]
export const paired=id=>id>=3&&id<=5
export const freeLeft=id=>!paired(id)&&id<8
export const supportGrip=id=>id===9?.148:id===10?.102:.215
export const grip=(k,id)=>id===5||id===1?new T.Vector3(k*.054,-.023,-.001):new T.Vector3(k*.058,-.019,.003)
export function gripFrame(k){
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0,-k,0),new T.Vector3(0,0,-1),new T.Vector3(k,0,0)))
}

// Let the handle sit diagonally across the palm in the extended guard.
export function rapierGrip(active){
  const q=gripFrame(1)
  if(active)q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.23))
  return q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.04))
}

export function makeWeapon(id,tint){
  const root=new T.Group()
  root.name='NOVA_Weapon_'+id
  const mat=(color,emissive=0)=>new T.MeshStandardMaterial({color,roughness:.48,metalness:.22,emissive})
  const ink=mat(0x16142e),blue=mat(0x433f71),edge=mat(0xb7bde4),white=mat(0xfffaff)
  const gold=mat(0xffb440),light=mat(tint,tint)
  for(const material of [edge,white,gold])weaponMetals.add(material)
  light.emissiveIntensity=.9
  const add=(geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{
    const part=new T.Mesh(geo,m)
    part.position.set(x,y,z)
    part.rotation.set(rx,ry,rz)
    root.add(part)
    return part
  }
  const box=(m,w,h,d,x,y,z,rx=0)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,rx)
  const cyl=(m,r,h,y,z=0,r2=r,rx=0,x=0,n=12)=>add(new T.CylinderGeometry(r2,r,h,n),m,x,y,z,rx)
  const tube=(m,r,d,y,z,r2=r)=>cyl(m,r,d,y,z,r2,Math.PI/2)
  // Extruded profile in the side plane, specified as [forward, height].
  const plate=(m,w,outline,x=0,bevel=.002)=>{
    const shape=new T.Shape(outline.map(([z,y])=>new T.Vector2(z,y)))
    const g=new T.ExtrudeGeometry(shape,{depth:w,bevelEnabled:bevel>0,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel})
    g.translate(0,0,-w/2)
    return add(g,m,x,0,0,0,-Math.PI/2)
  }
  const gem=(r,y,z,x=0)=>{
    add(new T.OctahedronGeometry(r),gold,x,y,z).scale.x=1.3
    for(const k of [-1,1])add(new T.OctahedronGeometry(.72*r),light,x+k*.85*r,y,z)
  }
  const handle=(h=.16,r=.014)=>{
    cyl(ink,r,h,0)
    for(let i=-4;i<=4;i++)cyl(blue,r+.001,h*.064,i*h*.1)
    for(const k of [-1,1])cyl(gold,r+.003,.009,k*h*.48)
  }
  if(id===1){
    // Cup-hilt rapier. The open rim faces the hand, with room for the
    // index finger behind the quillons and the knuckles inside the bow.
    handle(.124,.010)
    const ring=(m,r,d,y)=>add(new T.TorusGeometry(r,d,8,48),m,0,y,0,Math.PI/2)
    const turned=(m,profile)=>{
      const geo=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48)
      geo.normalizeNormals()
      return add(geo,m)
    }
    const cup=turned(blue,[[.071,.068],[.069,.083],[.06,.099],[.042,.114],
      [.021,.121],[.009,.122],[.009,.118],[.02,.117],[.04,.11],[.057,.096],
      [.065,.081],[.067,.068],[.071,.068]])
    cup.name='RapierCup'
    ring(gold,.07,.004,.068)
    ring(light,.069,.0016,.078)
    ring(gold,.060,.002,.099)
    ring(gold,.041,.002,.114)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,x=Math.sin(a),z=Math.cos(a)
      const jewel=add(new T.OctahedronGeometry(.007),i%2?gold:light,.065*x,.089,.065*z,0,a)
      jewel.scale.set(.74,1.25,.62)
      jewel.rotateX(-.48)
    }
    cyl(ink,.009,.064,.09)
    cyl(gold,.006,.29,.059,0,.006,Math.PI/2)
    for(const k of [-1,1]){
      cyl(blue,.009,.024,.059,k*.13,.009,Math.PI/2)
      cyl(gold,.011,.006,.059,k*.141,.011,Math.PI/2)
      add(new T.OctahedronGeometry(.011),light,0,.059,k*.145)
    }
    const bow=new T.CatmullRomCurve3([[0,.057,.091],[0,.03,.067],[0,-.013,.061],
      [0,-.047,.048],[0,-.073,.012]].map(p=>new T.Vector3(...p)))
    add(new T.TubeGeometry(bow,24,.005,8),gold).name='RapierBow'
    turned(gold,[[.002,-.103],[.012,-.094],[.018,-.078],[.01,-.062]])
    ring(blue,.016,.003,-.08)
    ring(light,.015,.0018,-.086)
    cyl(gold,.019,.018,.13,0,.013)
    cyl(ink,.013,.028,.152,0,.011)
    ring(gold,.011,.002,.164)
    // Four polished bevels meet along a raised central ridge. Retain
    // enough thickness for a readable silhouette even when seen edge-on.
    const blade=(m,y0,y1,r0,r1,aspect)=>{
      const mesh=cyl(m,r0,y1-y0,(y0+y1)/2,0,r1,0,0,4)
      mesh.scale.x=aspect
      return mesh
    }
    const steel=mat(0xcfd8ff)
    weaponMetals.add(steel)
    steel.flatShading=true
    blade(steel,.163,1.065,.016,.0052,.5).name='RapierBlade'
    blade(white,1.065,1.151,.0052,0,.5).name='RapierPoint'
    blade(light,.165,1.05,.0046,.00155,2.08).name='RapierRidge'
  }else if(id===2||id===5){
    const spear=id===2,knife=id===5
    if(knife)handle(.103,.010)
    else handle(.18)
    if(spear){
      cyl(ink,.012,.895,.1125).name='SpearShaft'
      const lower=new T.Group()
      lower.name='SpearFoot'
      root.add(lower)
      lower.position.y=-.32
      lower.scale.y=1.14
      for(const k of [-1,1]){
        cyl(edge,.013,.205,k*.234)
        cyl(gold,.017,.023,k*.13)
        cyl(light,.015,.013,k*.342)
      }
      lower.add(cyl(ink,.012,.657,-.32),cyl(blue,.018,.13,-.595),
        cyl(gold,.006,.063,-.68,0,.02),cyl(light,.019,.014,-.56))
    }
    const headStart=root.children.length
    const base=knife?.052:.535
    const h=knife?.225:.38,w=knife?.026:.065
    const blade=(m,d,pts,x=0)=>plate(m,d,pts.map(([z,y])=>[w*z,base+y*h]),x,knife?.0007:.0014)
    blade(edge,.012,[[-.6,0],[-1,.17],[-.62,.29],[-.49,.79],[.13,1],[.78,.74],[.86,.19],[.59,0]])
    for(const k of [-1,1]){
      blade(white,.003,[[.63,.18],[.46,.7],[.13,.99],[.78,.74],[.86,.19]],k*.007)
      blade(blue,.003,[[-.56,.04],[-.74,.19],[-.37,.28],[-.22,.74],[.12,.91],[.41,.7],[.5,.15]],k*.007)
      blade(light,.002,[[-.28,.11],[.12,.84],[.19,.25],[.38,.19],[.12,.08]],k*.01)
    }
    const a=knife?.042:.091
    for(const k of [-1,1]){
      const wing=(m,d,p,x)=>plate(m,d,p.map(([z,y])=>[k*a*z,base+a*y]),x)
      wing(ink,.032,[[0,-.17],[.78,-.05],[1,.46],[.55,.14],[0,.16]])
      wing(gold,.036,[[.18,.12],[.59,.18],[1,.46],[.66,.04]])
      for(const side of [-1,1])wing(light,.003,[[.23,-.04],[.7,.02],[.68,-.02]],side*.019)
    }
    gem(knife?.019:.036,base,0)
    if(spear){
      const head=new T.Group()
      head.name='SpearHead'
      head.add(...root.children.slice(headStart))
      root.add(head)
    }else gem(.014,-base,0)
    if(knife)root.rotation.x=Math.PI
  }else if(id===3||id===4){
    const claws=id===4
    box(ink,.032,.094,.035,0,0,.034)
    for(let i=-1.5;i<=1.5;i++){
      const y=i*.022
      add(new T.TorusGeometry(.012,.0045,8,20),gold,0,y,.021,0,Math.PI/2)
      if(!claws)cyl(white,.012,.024,y,.06,.004,Math.PI/2,0,6)
    }
    for(const k of [-1,1]){
      plate(blue,.01,[[-.022,-.033],[.04,-.048],[.061,0],[.04,.048],[-.022,.032]],k*.027)
      plate(white,.008,[[-.012,-.027],[.032,-.041],[.016,0],[.032,.041],[-.012,.027]],k*.034)
      add(new T.OctahedronGeometry(.019),light,k*.04,0,.024)
    }
    if(claws)for(let i=-1;i<=1;i++){
      const y=i*.031,d=i?.228:.283
      const fang=(m,w,p)=>plate(m,w,p.map(([z,v])=>[z*d,y+v+z*i*.043]),0,.001)
      fang(edge,.013,[[.16,-.013],[.73,-.008],[1,-.027],[.79,.004],[.36,.018],[.16,.012]])
      fang(light,.015,[[.22,-.004],[.85,-.006],[.35,.008]])
    }
  }else if(id===6){
    const y=.118
    for(let i=0;i<5;i++){
      const angle=i*2*Math.PI/5
      const star=(m,w,p)=>plate(m,w,p.map(([u,v])=>[u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)]),0,.001)
      star(white,.011,[[0,.013],[.04,.089],[.05,.049],[.022,.017]])
      star(blue,.014,[[0,.021],[.04,.088],[.029,.04],[.015,.026]])
      star(light,.016,[[.006,.025],[.031,.066],[.02,.035]])
    }
    for(const [r,m] of [[.027,ink],[.018,gold],[.012,light]])add(new T.TorusGeometry(r,.0055,8,32),m,0,y,0,0,Math.PI/2)
    cyl(ink,.009,.13,.024)
  }else{
    const pistol=id===7,rifle=id===9,heavy=id===10
    const handleAt=z=>{
      box(ink,.033,.115,.036,0,0,z)
      box(blue,.037,.082,.026,0,-.008,z)
      box(gold,.039,.009,.044,0,-.054,z)
    }
    handleAt(0)
    const support=supportGrip(id)
    if(!pistol)handleAt(support)
    if(heavy){
      tube(ink,.057,.88,.136,.107)
      for(const [z,r,d,m] of [[-.35,.074,.06,blue],[-.314,.066,.016,gold],[-.14,.061,.215,white],[0,.074,.025,light],[.13,.09,.207,blue],[.258,.088,.024,gold],[.34,.091,.132,white],[.44,.103,.08,ink],[.477,.11,.027,light],[.53,.115,.078,blue],[.574,.11,.014,edge],[.583,.088,.01,ink],[.59,.061,.006,light],[.595,.049,.006,ink]])tube(m,r,d,.136,z)
      box(ink,.086,.043,.317,0,.059,.12)
      for(const k of [-1,1]){
        box(ink,.014,.081,.402,.083*k,.137,.222)
        box(white,.019,.063,.272,.091*k,.14,.164)
        box(light,.023,.012,.252,.093*k,.14,.17)
        for(let i=0;i<3;i++)box(gold,.026,.062,.015,k*.098,.136,.442+i*.033,.36)
      }
      tube(ink,.031,.18,.229,.127)
      tube(light,.025,.02,.229,.219)
    }else{
      const end=pistol?.174:rifle?.416:.344,back=pistol?-.052:-.099
      plate(ink,.055,[[back,.04],[back,.095],[back+.035,.112],[end-.048,.112],[end,.087],[end,.046],[.065,.033],[.033,.044]])
      const length=pistol?.028:rifle?.29:.102
      tube(ink,.018,length+.05,.075,end+length*.5-.025)
      tube(blue,.027,.063,.075,end+length)
      tube(light,.028,.009,.075,end+length+.016)
      tube(ink,.014,.006,.075,end+length+.034)
      if(!pistol){
        const rear=rifle?-.191:-.228
        const base=root.children.length
        plate(blue,.049,[[rear,.014],[rear,.089],[back,.089],[back,.044],[rear+.064,.035]])
        box(ink,.066,.078,.029,0,.05,rear)
        box(edge,.054,.03,.127,0,.086,rear+.084)
        if(rifle){
          const stock=new T.Group()
          stock.name='RifleStock'
          stock.add(...root.children.slice(base))
          root.add(stock)
        }
        plate(ink,.052,[[.068,.04],[.136,.04],[.156,rifle?-.044:-.098],[.102,rifle?-.054:-.112]])
        box(blue,.056,rifle?.048:.083,.035,0,-.012,.112,-.16)
        box(blue,.058,.021,end-.06,0,.119,(end+.03)*.5)
      }
      for(const k of [-1,1]){
        const side=(m,w,p,x)=>plate(m,w,p,k*x)
        side(white,.008,[[back,.079],[back+.018,.109],[end-.052,.109],[end-.006,.081],[end-.018,.056],[.097,.056],[.065,.079]],.03)
        side(blue,.009,[[back+.028,.075],[.061,.075],[.091,.055],[.03,.026],[back+.024,.049]],.032)
        side(light,.004,[[back+.027,.087],[end-.047,.087],[end-.064,.097],[back+.019,.097]],.037)
        for(let i=0;i<3;i++)box(ink,.009,.023,.008,k*.036,.066,end-.044-i*.016,-.44)
        add(new T.OctahedronGeometry(.016),gold,k*.039,.058,.023)
      }
      box(blue,.016,.018,.024,0,.119,end-.071)
      if(rifle){
        box(ink,.036,.044,.094,0,.139,.058)
        tube(ink,.025,.235,.17,.066)
        for(const z of [-.046,.18])tube(blue,.038,.071,.17,z)
        tube(gold,.039,.01,.17,.153)
        tube(light,.032,.006,.17,.218)
        tube(edge,.019,.16,.075,end+.108)
      }else if(!pistol){
        box(ink,.042,.049,.041,0,.148,.019)
        box(light,.044,.021,.029,0,.155,.018)
      }
    }
  }
  if(id>=7){
    const fire=new T.Group()
    fire.name='NOVA_Flash'
    fire.position.set(0,id===10?.136:.075,[.239,.483,.744,.599][id-7])
    const flare=(r,len,color,x,y,z)=>{
      const mesh=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color}))
      mesh.scale.set(r,r,len)
      mesh.position.set(x,y,z)
      fire.add(mesh)
    }
    const size=id===10?2.45:id===7?.74:1
    flare(.044*size,.128*size,0xffbd42,0,0,.116*size)
    flare(.049*size,.083*size,0xfffada,0,0,.073*size)
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5
      flare(.012*size,.066*size,0xffdb72,.054*size*Math.cos(a),.054*size*Math.sin(a),(.09+i*.017)*size)
    }
    root.add(fire)
    fire.scale.setScalar(.00001)
  }
  return root
}

// Cache only the current prop. Reparent it when a costume replaces the rig.
export function equip(character,b,s){
  const key=s.weapon+':'+s.weaponColor
  if(character.propKey!==key){
    const resources=new Set()
    for(const prop of character.props||[]){
      prop.removeFromParent()
      prop.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material)}})
    }
    for(const item of resources)item.dispose()
    character.props=[]
    if(s.weapon){
      const prop=makeWeapon(s.weapon,s.weaponColor)
      character.props.push(prop)
      if(paired(s.weapon))character.props.push(prop.clone())
    }
    character.propKey=key
  }
  for(const [i,prop] of character.props.entries()){
    const k=i?-1:1,hand=b[i?'L_Hand':'R_Hand']
    const frame=s.weapon===1?rapierGrip(false):gripFrame(k)
    if(s.weapon===5)frame.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI))
    prop.scale.setScalar(1)
    prop.getObjectByName('NOVA_Flash')?.scale.setScalar(.00001)
    prop.position.copy(grip(k,s.weapon))
    prop.quaternion.copy(frame)
    prop.name='NOVA_Weapon_'+s.weapon+'_'+(i?'L':'R')
    if(prop.parent!==hand)hand.add(prop)
  }
}
