// Fixed top view in character space. Orbiting the preview must not change
// the reading or swap the left/right footprints.
export const mapPanel=`<div id="supportMap">
  <div>Опора <strong></strong></div>
  <svg viewBox="0 0 160 91" role="img" aria-label="Стопы и центр масс сверху">
    <path d="M0 45.5H160M80 0V91" stroke="#ffffff22" stroke-dasharray="3 4"/>
    <path d="M76 8L80 4L84 8" stroke="#ffffff66" fill="none"/>
    <path class="supportArea"/>
    <path class="sole"/><path class="sole"/>
    <path class="contactPatch"/><path class="contactPatch"/>
    <circle r="4.3" fill="#ffcb72" stroke="#211938" stroke-width="1.6"/>
  </svg>
  <small title="Расстояние от проекции центра масс до края площади опоры стоп. При движении центр может выходить за её пределы."></small>
</div>`

export function drawMap(el,{feet,polygon,mass,margin},root,showMass,showFeet){
  const left=feet[0].patch.length,right=feet[1].patch.length
  const status=left&&right?'Обе стопы':left?'Левая':right?'Правая':'Нет контакта'
  const label=el.querySelector('strong')
  label.textContent=status
  label.style.color=left||right?'#78f0cf':'#c3bdd5'
  const inv=root.matrixWorld.clone().invert()
  const local=v=>v.clone().setY(0).applyMatrix4(inv)
  const outlines=feet.map(f=>f.outline.map(local))
  const center=local(mass)
  const all=[...outlines.flat(),center]
  const scale=Math.min(153,75/Math.max(...all.map(v=>Math.abs(v.x))),39/Math.max(...all.map(v=>Math.abs(v.z))))
  const project=v=>[80+v.x*scale,45.5+v.z*scale]
  function path(element,list){
    const points=list.map(project)
    if(points.length===1)points.push(points[0])
    element.setAttribute('d',points.length?'M'+points.join('L')+'Z':'')
  }
  path(el.querySelector('.supportArea'),polygon.map(local))
  el.querySelectorAll('.sole').forEach((item,i)=>path(item,showFeet?outlines[i]:[]))
  el.querySelectorAll('.contactPatch').forEach((item,i)=>path(item,feet[i].patch.map(local)))
  const dot=el.querySelector('circle')
  dot.style.display=showMass?'':'none'
  dot.setAttribute('transform','translate('+project(center)+')')
  const caption=el.querySelector('small')
  caption.hidden=!showMass
  caption.textContent=margin===null?'Нет опоры на стопы':
    (margin>=0?'Внутри':'Снаружи')+' · '+Math.abs(margin*100).toFixed(1).replace('.',',')+' см'
}
