// Artistic age cues. A master edit sets all four channels at once. Thereafter
// each channel is absolute, so a custom face can keep its own hair and stance.
export const ageChannels=['faceAge','wrinkles','grayHair','stoop']
export const ageSteps=[18,25,40,60,80]
export function ageSettings(age=25){
  const ramp=(start,end,power)=>Math.round(100*Math.pow(Math.min(1,Math.max(0,(age-start)/(end-start))),power))
  return {age,faceAge:age,wrinkles:ramp(27,85,1.08),grayHair:ramp(33,82,1.32),stoop:ramp(43,90,1.52)}
}

// Fold the maturity field into the facial deformation before evaluating
// expression deltas. Keep authored slider positions unchanged.
export function matureFace(d,age=25){
  const t=age<25?(age-25)/13:Math.pow((age-25)/60,.72)
  d.eyes-=.88*t
  d.eyeWidth-=.23*t
  d.eyeTilt-=.23*t
  d.browLevel-=.32*t
  d.browWidth+=.19*t
  d.faceLength+=.57*t
  d.cheeks-=.86*t
  d.cheekbones+=.55*t
  d.jaw+=.34*t
  d.chinWidth+=.38*t
  d.noseWidth+=.4*t
  d.noseDepth+=.63*t
  d.noseLevel-=.38*t
  d.mouthWidth+=.36*t
  d.lipCurve-=.19*t
  d.earSize+=.23*t
  // Spare some room for the original sculpt controls at their extremes.
  for(const key in d)d[key]=Math.max(-1.45,Math.min(1.45,d[key]))
  return t
}

// A bend above the pelvis preserves leg contacts. For braced weapons and
// authored combat moves keep the solved spine and support hand untouched.
export function agePosture(b,s,id){
  if(!s.stoop||s.weapon||s.pose===5&&id==='pose')return
  const p=s.stoop/100*(id==='run'?.38:id==='dance'?.55:1)
  b.C_Spine.rotateX(-.073*p)
  b.C_Chest.rotateX(-.103*p)
  b.C_UpperChest.rotateX(-.128*p)
  b.C_Neck.rotateX(.067*p)
  b.C_Head.rotateX(.184*p)
  for(const side of ['L','R']){
    const k=side==='L'?-1:1
    b[side+'_Shoulder'].rotateY(.072*k*p)
    b[side+'_UpperArm'].rotateY(.21*k*p)
  }
}

export function ageMatches(s,age){
  return Object.entries(ageSettings(age)).every(([key,v])=>s[key]===v)
}
