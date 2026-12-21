import {tracks,evaluate,defaultCurve} from './keyframes'

export function plot(score,name,axis,readOnly){
  const [,low,high]=tracks[name][1][axis]
  const x=f=>f*1000/score.frames
  const y=v=>100*(high-v)/(high-low)
  const data=[]
  // Include exact key boundaries, also the left limit of step segments.
  const steps=new Set((score.lines[name]||[]).map(k=>k.f))
  for(let f=0;f<=score.frames;f+=.5){
    if(f&&steps.has(f))data.push([x(f),y(evaluate(score,name,f-.00001)[axis])])
    data.push([x(f),y(evaluate(score,name,f)[axis])])
  }
  const path='M'+data.map(([a,b])=>a.toFixed(2)+' '+b.toFixed(2)).join('L')
  return `<div class="graph-lane" data-line="${name}" aria-current="true"><div class="plot-scale">
    <strong>${tracks[name][1][axis][0]}</strong><span>${high}</span><span>${low}</span></div>
    <div class="strip plot" data-axis-id="${axis}">
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
      <path d="${path} L1000 100 L0 100Z" fill="#ad90ff19"/>
      <path d="M0 ${y(0)} H1000" stroke="#fff4" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>
      <path d="${path}" fill="none" stroke="#c3a9ff" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    ${(score.lines[name]||[]).map(k=>`<button data-point="${k.f}" aria-label="Кадр ${k.f}" title="${k.f} · ${+k.v[axis].toFixed(2)}" style="left:${x(k.f)/10}%;top:${y(k.v[axis])}%" ${readOnly?'disabled':''}></button>`).join('')}
    </div></div>`
}
export function curveEditor(key){
  const [x,y,z,w]=key.curve||defaultCurve
  return `<div id="bezier">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <path d="M0 100 L${x*100} ${100-y*100} M100 0 L${z*100} ${100-w*100}" stroke="#8ee6ce" stroke-width="1" vector-effect="non-scaling-stroke"/>
      <path d="M0 100 C${x*100} ${100-y*100} ${z*100} ${100-w*100} 100 0" stroke="#c3a9ff" fill="none" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>
    ${[0,2].map((k,i)=>`<button data-handle="${k}" title="Ручка ${i+1} · перетащите или используйте стрелки" style="left:${100*(i?z:x)}%;bottom:${100*(i?w:y)}%"></button>`).join('')}
  </div>`
}
