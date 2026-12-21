// Animate only composited layers behind the WebGL canvas.
export function setupSky(stage) {
  // The standalone file shares one copy of each landscape with photo mode.
  if(window.novaAssets)for(const name of ['sky','forest','beach']){
    const file=name+'.png'
    // Keep multi-megabyte data URLs below the CSS custom property size limit.
    const raw=atob(window.novaAssets[file].split(',')[1])
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
    window.novaAssets[file]=url
    document.documentElement.style.setProperty('--nova-'+name,'url('+url+')')
  }
  const effects=document.createElement('div')
  effects.className='sky-effects'
  effects.setAttribute('aria-hidden','true')
  stage.querySelector('.sky').after(effects)

  function layer(name){
    const el=document.createElement('div')
    el.className=name
    effects.append(el)
    return el
  }
  const stars=layer('night-sky')
  const forest=layer('woodland')
  const sea=layer('ocean')
  function light(type,x,y,size,period,delay,parent=stars) {
    const el=document.createElement('i')
    el.className=type
    Object.assign(el.style,{
      left:x+'%',top:y+'%',width:size+'px',
      animationDuration:period+'s',animationDelay:delay+'s'
    })
    parent.append(el)
    return el
  }
  for(let i=0;i<42;i++){
    const x=3+(i*37.31)%94, y=2+(i*17.27)%35
    light('star',x,y,i%6===0?2.5:1.6,3.8+(i%9)*.53,-(i*.89))
  }
  for(let i=0;i<18;i++){
    const x=(i%2===0?6:62)+(i*13.72)%32
    const mote=light('mote',x,60+(i*19.31)%31,2+i%3,12+(i%7)*1.6,-i*3.71)
    mote.style.setProperty('--drift',(i%3-1)*38+12+'px')
  }
  light('meteor',38,6,104,26,2)
  light('meteor',93,9,83,26,15)

  for(let i=0;i<15;i++){
    const leaf=light('leaf',(i*43.27)%104-5,0,9+i%5*2,11+i%6*1.6,-i*4.29,forest)
    leaf.style.setProperty('--sway',(i%2?-1:1)*(38+i%5*9)+'px')
    leaf.style.setProperty('--turn',((i*97)%360)+'deg')
  }
  for(let i=0;i<36;i++){
    const dust=light('mote',(i*38.42)%100,35+(i*19.31)%63,2+i%3,6+i%9,-i*2.43,forest)
    dust.style.setProperty('--drift',14+(i%6)*12+'px')
  }

  // The shoreline in the beach illustration is at 70% of the scene height.
  // Animate separate crests and broken foam lines over the fixed horizon.
  for(let i=0;i<3;i++)sea.append(wave(i))
  for(let i=0;i<66;i++){
    const x=6+(i*31.49)%92
    light('glint',x,51+(i*13.39)%16,2+(i%6)*1.5,1.8+i%7*.37,-i*.78,sea)
  }

  const media=matchMedia('(prefers-reduced-motion: reduce)')
  let preference
  try {preference=localStorage.getItem('nova-sky-motion')}catch{}
  const sync=()=>{effects.hidden=preference==null?media.matches:preference==='off'}
  media.addEventListener('change',sync)
  sync()
  return {
    get active(){return !effects.hidden},
    set active(value){
      preference=value?'on':'off'
      try {localStorage.setItem('nova-sky-motion',preference)}catch{}
      sync()
    }
  }
}

function wave(index){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 1200 90')
  svg.setAttribute('preserveAspectRatio','none')
  svg.style.animationDelay=(-index*2.8)+'s'
  let crest=''
  for(let x=0;x<=1200;x+=3){
    const u=x+index*159
    const y=65+5*Math.sin(u*.012)+2.4*Math.sin(u*.046)+1.2*Math.sin(u*.141)+Math.sin(u*.51)
    crest+=(x?'L':'M')+x+' '+y.toFixed(1)
  }
  svg.innerHTML=`
    <path d="${crest} L1200 0 H0 Z" fill="#6bdce0" fill-opacity=".29"/>
    <g fill="none" stroke="white" stroke-linecap="round">
      <path d="${crest}" stroke-width="7" opacity=".23"/>
      <path d="${crest}" stroke-width="2.4" opacity=".8"/>
      <path d="${crest}" stroke-width="3" stroke-dasharray="4 8 18 2 7 28 1 4" transform="translate(0,-4)" opacity=".74"/>
      <path d="${crest}" stroke-width="1.7" stroke-dasharray="9 3 2 6 19 29 1 7" transform="translate(6,-9)" opacity=".45"/>
    </g>`
  return svg
}
