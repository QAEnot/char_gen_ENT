import {Vector3,Vector4,Color} from 'three'

// Shared by the skinned materials. The normal editor retains the original
// light ramps, including its two-tone rim. No shader recompilation on drag.
export const photoUniforms={
  novaDirection:{value:new Vector3(-.5,.75,.45)},
  novaKey:{value:new Color()},
  novaRim:{value:new Color()},
  // Active, rim intensity, softness, fill intensity.
  novaSettings:{value:new Vector4(0,0,0,0)}
}
export function applyLight(view,camera,p){
  const {key,hemi}=view
  const {novaDirection,novaKey,novaRim,novaSettings}=photoUniforms
  if(!p){
    key.position.set(-2,3,4)
    key.color.set(0xffddda)
    key.intensity=2.1
    hemi.intensity=2
    novaSettings.value.set(0,0,0,0)
    novaDirection.value.set(-.5,.75,.45)
    return
  }
  const a=p.azimuth*Math.PI/180,b=p.elevation*Math.PI/180
  novaDirection.value.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
  key.position.copy(novaDirection.value).applyQuaternion(camera.quaternion).multiplyScalar(5)
  key.color.set(p.keyColor)
  key.intensity=2.1*p.key/100
  hemi.intensity=2*p.fill/100
  novaKey.value.copy(key.color).multiplyScalar(p.key/100)
  novaRim.value.set(p.rimColor)
  novaSettings.value.set(1,p.rim/100,p.softness/100,p.fill/100)
}
