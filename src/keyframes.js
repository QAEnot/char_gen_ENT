import {fencingClip} from './fencing'
import {Quaternion,MathUtils} from 'three'
// One editable layer over a pose or a motion. Time is stored in frames at 60 Hz.
const xyz=(x,y,z,limits)=>[[x,-limits[0],limits[0]],[y,-limits[1],limits[1]],[z,-limits[2],limits[2]]]
const bend=xyz('Наклон вперёд','Поворот','Наклон вбок',[45,65,35])
export const tracks={
  C_Support:['Опора и баланс',[['Левая стопа',0,100,'%'],['Правая стопа',0,100,'%'],['Приседание',0,40,' см'],['Автобаланс',0,100,'%']]],
  C_Flow:['Волосы и ткань',[['Волосы вбок',-100,100,'%'],['Волосы назад',-100,100,'%'],['Подол вбок',-100,100,'%'],['Размах подола',0,100,'%'],['Взмах рукавов',-100,100,'%']]],
  C_Emotion:['Эмоции',['Злость','Улыбка','Радость','Грусть','Удивление'].map(label=>[label,0,100,'%'])],
  C_Face:['Мимика',[['Моргание',0,100,'%'],['Подмигивание',0,100,'%'],['Улыбка',-100,100,'%'],['Открытие рта',-100,100,'%']]],
  C_Hips:['Таз',[...xyz('Наклон','Поворот','Крен',[30,70,30]),['В сторону',-40,40,' см'],['Подъём',0,70,' см'],['Вперёд',-60,60,' см']]],
  C_Spine:['Поясница',bend],C_Chest:['Грудной отдел',bend],
  C_Neck:['Шея',xyz('Наклон','Поворот','Крен',[25,35,25])],
  C_Head:['Голова',xyz('Наклон','Поворот','Крен',[55,80,40])]
}
const digits=['Thumb','Index','Middle','Ring','Little']
for(const side of ['L','R']){
  const l=side==='L',key=side+'_'
  tracks[key+'Shoulder']=[l?'Левая ключица':'Правая ключица',xyz('Вращение','Вынос вперёд','Подъём',[25,30,30])]
  tracks[key+'UpperArm']=[l?'Левое плечо':'Правое плечо',xyz('Вращение','Вынос вперёд','Подъём',[95,130,165])]
  tracks[key+'LowerArm']=[l?'Левый локоть':'Правый локоть',xyz('Вращение','Сгиб вперёд','Сгиб вверх',[95,145,145])]
  tracks[key+'Hand']=[l?'Левая кисть':'Правая кисть',xyz('Вращение','Отклонение','Сгиб',[80,45,80])]
  tracks[key+'Fingers']=[l?'Пальцы слева':'Пальцы справа',['Большой','Указательный','Средний','Безымянный','Мизинец','Разведение'].map(n=>[n,-100,100,'%'])]
  tracks[key+'UpperLeg']=[l?'Левое бедро':'Правое бедро',[['Подъём',-40,115],['Вращение',-60,60],['Отведение',-35,90]]]
  tracks[key+'LowerLeg']=[l?'Левое колено':'Правое колено',[['Сгиб',-135,145]]]
  tracks[key+'Foot']=[l?'Левая стопа':'Правая стопа',xyz('Подъём носка','Поворот','Крен',[55,55,40])]
}
export const types=['Плавно','С замедлением','Линейно','Удержание','Разгон','Торможение','Кривая Безье']
export const customClip=score=>({id:'custom',label:'Мой клип',duration:score.frames/60})
export const frameAt=(score,t)=>Math.round(t*score.frames)
export const emptyValues=name=>tracks[name][1].map(()=>0)
export function makeScore(clip,example=false){
  const frames=example?140:clip?Math.round(clip.duration*60):180
  const lines={}
  if(example){
    lines.C_Head=[[0,0,0,0],[.25,4,-21,-5],[.55,-4,12,4],[.8,2,8,2]].map(([t,...v])=>({f:Math.round(t*frames),v,e:0}))
    lines.C_Chest=[[0,0,0,0],[.28,3,-7,-3],[.64,1,6,2]].map(([t,...v])=>({f:Math.round(t*frames),v,e:0}))
  }
  return {base:clip?.id||'pose',frames,cycles:example?3:1,lines,cyclic:true}
}
export function readScore(input,motions){
  if(!input)return null
  const {base,frames,cycles,lines,cyclic}=input
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  if(!valid(frames,30,720)||!valid(cycles,1,8)||typeof cyclic!=='boolean'||(base!=='pose'&&!fencingClip(base)&&!motions.some(m=>m.id===base)))throw Error('clip')
  const result={base,frames,cycles,lines:{},cyclic}
  if(typeof lines!=='object'||!lines||Array.isArray(lines))throw Error('lines')
  if(input.title!==undefined){
    if(typeof input.title!=='string'||input.title.length>36)throw Error('title')
    result.title=input.title.trim()
  }
  if(input.fade!==undefined){
    if(!valid(input.fade,0,60))throw Error('fade')
    result.fade=input.fade
  }
  if(input.settings){
    result.settings={}
    for(const [name,flags] of Object.entries(input.settings)){
      if(!Object.hasOwn(tracks,name)||!valid(flags.weight??100,0,100))throw Error('settings')
      const clean={weight:flags.weight??100}
      for(const field of ['muted','solo','locked']){
        if(flags[field]!==undefined&&typeof flags[field]!=='boolean')throw Error('flags')
        if(flags[field])clean[field]=true
      }
      result.settings[name]=clean
    }
  }
  if(input.markers){
    if(!Array.isArray(input.markers)||input.markers.length>64)throw Error('markers')
    result.markers=input.markers.map(({f,label},i)=>{
      if(!valid(f,0,frames)||i&&input.markers[i-1].f>=f||typeof label!=='string'||label.length>36)throw Error('marker')
      return {f,label}
    })
  }
  for(const [name,line] of Object.entries(lines)){
    if(!Object.hasOwn(tracks,name)||!Array.isArray(line)||line.length>frames+1)throw Error('track')
    const bounds=tracks[name][1]
    result.lines[name]=line.map(({f,v,e,curve},i)=>{
      if(!valid(f,0,frames)||i&&f<=line[i-1].f||!valid(e,0,types.length-1)||!Array.isArray(v)||v.length!==bounds.length||
        v.some((x,j)=>!Number.isFinite(x)||x<bounds[j][1]||x>bounds[j][2]))throw Error('key')
      if(e===6&&curve!==undefined){
        if(!Array.isArray(curve)||curve.length!==4||curve.some(x=>!Number.isFinite(x)||x<0||x>1))throw Error('curve')
        return {f,v,e,curve}
      }
      return {f,v,e}
    })
  }
  return result
}

// Only evaluation sees the mixer. Hidden or attenuated tracks retain
// their full key values in the editor and project.
const mixed=new WeakMap()
export function playable(score){
  if(!score?.settings)return score
  if(mixed.has(score))return mixed.get(score)
  const lines={},settings=score.settings
  const solo=Object.keys(score.lines).some(k=>score.lines[k].length&&settings[k]?.solo)
  for(const [name,line] of Object.entries(score.lines)){
    const flags=settings[name],gain=(flags?.weight??100)/100
    if(!gain||flags?.muted||solo&&!flags?.solo)continue
    lines[name]=gain===1?line:line.map(p=>({...p,v:p.v.map(x=>x*gain)}))
  }
  const result={...score,lines}
  mixed.set(score,result)
  return result
}
export const defaultCurve=[.32,.08,.68,.92]
const cubic=(t,a,b)=>3*t*(1-t)*((1-t)*a+t*b)+t*t*t
export function bezier(x,[a,b,c,d]=defaultCurve){
  if(x<=0||x>=1)return x
  let lo=0,hi=1
  for(let i=0;i<18;i++){
    const t=(hi+lo)/2
    if(cubic(t,a,c)<x)lo=t
    else hi=t
  }
  return cubic((hi+lo)/2,b,d)
}

// Shape-preserving Hermite tangents. Stop at extrema, including the loop seam.
function slope(u,v){
  return u*v<=0?0:2*u*v/(u+v)
}
export function evaluate(score,name,frame){
  const line=score.lines[name],n=line?.length
  if(!n)return emptyValues(name)
  if(n===1)return line[0].v.slice()
  const loop=score.cyclic,end=score.frames
  if(loop&&frame===end)frame=0
  if(!loop&&frame<=line[0].f)return line[0].v.slice()
  if(!loop&&frame>=line[n-1].f)return line[n-1].v.slice()
  let j=line.findIndex(p=>p.f>frame)
  if(j<0)j=n
  const key=i=>line[(i+n)%n]
  const time=i=>key(i).f+(i<0?-end:i>=n?end:0)
  const a=key(j-1),b=key(j),d=time(j)-time(j-1)
  if(!d)return a.v.slice()
  const t=(frame-time(j-1))/d,h=t*t*(3-2*t)
  if(a.e>=2){
    const u=a.e===2?t:a.e===3?0:a.e===4?t*t:a.e===5?1-(1-t)**2:bezier(t,a.curve)
    return a.v.map((v,k)=>v+(b.v[k]-v)*u)
  }
  return a.v.map((v,k)=>{
    const delta=b.v[k]-v
    const base=v+delta*h
    if(a.e===1||!delta)return base
    const prev=loop||j>1?slope((v-key(j-2).v[k])/Math.max(1,time(j-1)-time(j-2)),delta/d):0
    const next=loop||j<n-1?slope(delta/d,(key(j+1).v[k]-b.v[k])/Math.max(1,time(j+1)-time(j))):0
    return base+d*t*(1-t)*((1-t)*prev-t*next)
  })
}

const rad=Math.PI/180
const axial=new Quaternion(),flexion=new Quaternion()
// Keep axial roll independent of swing. Use the same cone on either
// side, including when a key is added to an already bent joint.
function limitSwing(q,axis,max){
  const bend=2*Math.atan2(axis==='x'?Math.hypot(q.y,q.z):Math.hypot(q.x,q.z),Math.hypot(q[axis],q.w))
  if(bend<=max*rad)return
  axial.set(0,0,0,q.w)
  axial[axis]=q[axis]
  axial.normalize()
  flexion.copy(q).multiply(axial.clone().invert())
  q.identity().slerp(flexion,max*rad/bend).multiply(axial)
}
export function faceWeights(state,score,t,duration,attack){
  const v=score?.lines.C_Face?evaluate(score,'C_Face',t*score.frames):[0,0,0,0]
  // Authored eyelids take precedence over procedural blinks.
  if(!attack&&!score?.lines.C_Face&&duration>=1.8){
    const count=Math.max(1,Math.round(duration/3.6))
    const offset=((t*count+.18)%1-.5)*duration/count
    v[0]=100*(1-MathUtils.smootherstep(Math.abs(offset),.009,offset<0 ? .069 : .11))
  }
  const weights=[0,0,0,0,0,0,0,0,0]
  const focus=attack?.focus||0
  if(state.expression)weights[[0,1,2,3,0,4,6][state.expression]]=state.emotion/100*(1-focus)
  // Focus the brows before the step, then release the jaw on the beat.
  // The authored face track can replace automatic eyelid and mouth timing.
  if(score?.lines.C_Emotion){
    const emotion=evaluate(score,'C_Emotion',t*score.frames)
    const sum=Math.max(100,emotion.reduce((a,b)=>a+b,0))
    for(let i=0;i<5;i++)weights[i]=emotion[i]/sum*(1-focus)
  }
  weights[0]+=.78*focus
  if(attack&&!score?.lines.C_Face){
    v[0]=100*attack.blink+(13*focus+100*attack.flinch)*(1-attack.blink)
    v[2]=-state.smile*focus
    v[3]=(58-state.mouth)*attack.exhale
  }
  weights[5]=v[0]/100
  weights[6]=(1-weights[5])*Math.min(1,weights[6]+v[1]/100)
  weights[7]=MathUtils.clamp((state.smile+v[2])/100,0,1)
  weights[8]=MathUtils.clamp((state.mouth+v[3])/100,0,1)
  return weights
}

export function applyKeys(b,score,t,hands=false){
  let lift=0
  for(const name in score.lines){
    if(name==='C_Emotion'||name==='C_Face'||name==='C_Flow'||name==='C_Support')continue
    const fingers=name.endsWith('Fingers')
    if(fingers!==hands)continue
    const k=name[0]==='L'?-1:1
    const values=evaluate(score,name,t*score.frames)
    if(fingers){
      digits.forEach((finger,i)=>{
        const id=name.slice(0,2)+finger
        for(let j=1;j<=3;j++){
          const joint=b[id+j]
          if(j===1)joint.rotateY(k*(2-i)*values[5]*.002)
          const axis=i===0&&j>1?'y':'z'
          const bend=-k*joint.rotation[axis]+values[i]*[0,.01,.013,.008][j]
          joint.rotation[axis]=-k*MathUtils.clamp(bend,-.18,j===2?1.68:1.28)
        }
      })
      continue
    }
    const [x,y=0,z=0]=values,joint=b[name]
    if(name==='C_Hips'){
      joint.position.x-=values[3]/100
      lift=values[4]/100
      joint.position.z-=values[5]/100
    }
    if(name.endsWith('LowerLeg')){
      const q=joint.quaternion
      const angle=2*Math.atan2(q.x*Math.sign(q.w),Math.abs(q.w))
      joint.rotateX(MathUtils.clamp(angle-x*rad,-145*rad,0)-angle)
    }
    else {
      // Add offsets in joint space before axial roll.
      joint.rotateZ(k*z*rad)
      joint.rotateY(k*y*rad)
      joint.rotateX((name.includes('Arm')||name.endsWith('Hand')?k:1)*x*rad)
      if(name.endsWith('LowerArm'))limitSwing(joint.quaternion,'x',145)
      if(name.endsWith('Hand'))limitSwing(joint.quaternion,'x',72)
      if(name.endsWith('Foot'))limitSwing(joint.quaternion,'y',62)
    }
  }
  return lift
}
