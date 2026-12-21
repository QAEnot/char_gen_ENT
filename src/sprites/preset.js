import {readSprites,defaults,asColor} from './recipe.js'

export function paletteSettings(data){
  if(data?.schema_version!==1||!Array.isArray(data.colors)||!data.colors.length||data.colors.length>256||!data.colors.every(c=>asColor(c.rgb)))throw Error('Не удалось прочитать палитру')
  return {colors:data.colors.map(c=>c.rgb.toLowerCase()),locked:data.colors.flatMap((c,i)=>c.locked?[i]:[]),
    mode:data.mode,limit:Math.max(2,data.max_colors),ramps:defaults.ramps}
}
export function preset(p,clips){
  const {patches,...settings}=p
  return {format:'NOVA-sprite-preset',version:1,settings,clips:clips.filter(c=>p.clips.includes(c.id)).map(({id,label})=>({id,name:label}))}
}
function matchClips(ids,clips,names){
  const norm=s=>s.toLowerCase().replace(/[_ .-]?loop$/,'').replace(/[ _.-]/g,'')
  if(!Array.isArray(ids)||!ids.length||ids.length>8)throw Error('Проверьте список клипов')
  return ids.map(id=>{
    const name=names?.find(c=>c.id===id)?.name
    const exact=clips.find(c=>c.id===id)
    if(exact&&(!name||!id.startsWith('glb_')||name===exact.label))return id
    const keys=[norm(name||id)]
    if(!id.startsWith('glb_'))keys.push(norm(id))
    const matches=clips.filter(c=>keys.includes(norm(c.label))||keys.includes(norm(c.id)))
    if(matches.length!==1)throw Error('Нет подходящего клипа «'+(name||id).slice(0,60)+'»')
    return matches[0].id
  })
}
// Accept NOVA presets, a T069 recipe, or the manifest from an exported atlas.
// Never transfer frame edits to another model along with rendering settings.
export function readPreset(data,clips,previous){
  const checked=(s,names)=>readSprites({...s,clips:matchClips(s.clips,clips,names),patches:previous.patches})
  if(data?.format==='NOVA-sprite-preset'&&data.version===1)return checked(data.settings,data.clips)
  const r=data?.recipe||data,m=data?.metadata
  if(r?.schema_version!==1||r.camera!=='orthographic'||r.pivot!=='ground_center'||!Array.isArray(r.formats)||
    !r.formats.some(k=>k==='png_grid'||k==='png_sequence'))throw Error('Выберите настройки NOVA, рецепт T069 или sprites.json')
  const angles=r.directions_deg,n=angles?.length
  if(!Array.isArray(angles)||![1,4,8].includes(n)||!angles.every((a,i)=>Number.isInteger(a)&&Math.abs(a)<=360&&(a-angles[0]-360*i/n)%360===0))
    throw Error('Нужны 1, 4 или 8 равномерных ракурсов')
  const fixed=m?.palette,shape=r.sprite_morphs||{}
  const size=(v=0,a,b)=>100+Math.round(v*(v<0?a:b))
  const s={width:r.width,height:r.height,angle:((angles[0]+540)%360)-180,directions:n,fps:r.fps,oversample:r.oversample,
    style:r.style,outline:r.outline_width,bands:r.color_bands,texture:r.texture_size,maps:r.maps||[],clips:r.clips,
    headScale:size(shape.head_size,15,60),handScale:size(shape.hand_size,15,45),hipScale:size(shape.hip_width,15,15),
    layout:!r.formats.includes('png_grid')?'sequence':r.atlas_layout==='trimmed'?'trimmed':'grid',sequence:r.formats.includes('png_sequence'),
    art:m?.nova?.art,cycle:m?.nova?.cycle,start:m?.nova?.start,end:m?.nova?.end,protect:m?.nova?.protect,clean:m?.nova?.clean,stabilize:m?.nova?.stabilize,tracking:m?.nova?.tracking}
  if(fixed)Object.assign(s,paletteSettings(fixed))
  else for(const key of ['mode','limit','colors','locked','ramps'])s[key]=previous[key]
  if(r.region_ramps){
    const ids=fixed?.colors.map(c=>c.id)??s.colors.map((_,i)=>'c'+i)
    s.ramps=Object.fromEntries(Object.keys(defaults.ramps).map(k=>[k,(r.region_ramps[k]||[]).map(id=>ids.indexOf(id))]))
  }
  if(m?.nova?.metalRamp!==undefined)s.ramps={...s.ramps,metal:m.nova.metalRamp}
  return checked(s,m?.clips)
}
