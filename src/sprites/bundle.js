import {zipSync,zlibSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {edited} from './pixels.js'

// Encode bytes directly so data maps never undergo canvas color management
// or a premultiply/unpremultiply round trip.
const be=x=>new Uint8Array([x>>>24,x>>>16,x>>>8,x])
const crcTable=Uint32Array.from({length:256},(_,c)=>{
  for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1
  return c
})
function concat(...arrays){
  const out=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0))
  let i=0
  for(const a of arrays){out.set(a,i);i+=a.length}
  return out
}
function chunk(type,data=new Uint8Array()){
  const body=concat(strToU8(type),data)
  let c=-1
  for(const v of body)c=crcTable[(c^v)&255]^(c>>>8)
  return concat(be(data.length),body,be(~c))
}
function png(w,h,data){
  const raw=new Uint8Array(h*(1+w*4))
  for(let i=0;i<h;i++)raw.set(data.subarray(i*w*4,(i+1)*w*4),i*(1+w*4)+1)
  return concat(new Uint8Array([137,80,78,71,13,10,26,10]),
    chunk('IHDR',concat(be(w),be(h),new Uint8Array([8,6,0,0,0]))),
    chunk('IDAT',zlibSync(raw,{level:4})),chunk('IEND'))
}
function crop(frame,w,h){
  let x=w,y=h,X=-1,Y=-1
  for(let i=0;i<w*h;i++)if(frame.color[i*4+3]||frame.shadow?.[i*4+3]){
    x=Math.min(x,i%w);X=Math.max(X,i%w)
    y=Math.min(y,Math.floor(i/w));Y=Math.max(Y,Math.floor(i/w))
  }
  return X<0?[0,0,1,1]:[x,y,X-x+1,Y-y+1]
}
const file=(type,n,k)=>(k==='color'?'':k+'-')+type+'_'+String(n).padStart(type==='frame'?4:3,'0')+'.png'
function place(entries,images,p){
  const pages=[],trim=p.layout==='trimmed',gap=trim?1:0
  let page,x=0,y=0,line=0
  for(const [i,entry] of entries.entries()){
    const [sx,sy,w,h]=trim?crop(images[i],p.width,p.height):[0,0,p.width,p.height]
    if(w>p.texture||h>p.texture)throw Error('Кадр больше страницы. Увеличьте размер атласа.')
    if(x+w>p.texture){x=0;y+=line+gap;line=0}
    if(!page||y+h>p.texture){
      page={width:0,height:0,start:i,end:i}
      pages.push(page)
      x=y=line=0
    }
    entry.page=pages.length-1
    entry.rect=[x,y,w,h]
    if(trim){entry.trim_offset=[sx,sy];entry.original_size=[p.width,p.height]}
    page.width=Math.max(page.width,x+w)
    page.height=Math.max(page.height,y+h)
    page.end=i+1
    line=Math.max(line,h)
    x+=w+gap
  }
  return pages
}

export function pack(result,p){
  const {frames,plan,regions,materials,framing,colors,outline}=result
  const files={},layers=['color',...p.maps],sequence=p.sequence||p.layout==='sequence'
  const images=frames.map(f=>{
    const color=edited(f,p,colors),image={color,...f.maps}
    if(color!==f.data)for(const k of p.maps){
      const map=image[k]=image[k].slice()
      for(let j=0;j<color.length;j+=4)if(k==='shadow'?color[j+3]:!color[j+3])map.fill(0,j,j+4)
    }
    return image
  })
  const paths=(type,i)=>p.maps.length?{maps:Object.fromEntries(p.maps.map(k=>[k,file(type,i,k)]))}:{}
  const entries=plan.frames.map(({progress,...desc},i)=>{
    const entry={...desc,pivot:plan.pivot}
    if(sequence){
      entry.path=file('frame',i,'color')
      Object.assign(entry,paths('frame',i))
      for(const k of layers)files[file('frame',i,k)]=png(p.width,p.height,images[i][k])
    }
    return entry
  })
  const pages=p.layout==='sequence'?[]:place(entries,images,p).map(({width,height,start,end},n)=>{
    for(const k of layers){
      const sheet=new Uint8Array(width*height*4)
      for(let i=start;i<end;i++){
        const [x,y,w,h]=entries[i].rect,[sx,sy]=entries[i].trim_offset||[0,0]
        for(let j=0;j<h;j++){
          const from=((j+sy)*p.width+sx)*4
          sheet.set(images[i][k].subarray(from,from+w*4),((y+j)*width+x)*4)
        }
      }
      files[file('sheet',n,k)]=png(width,height,sheet)
    }
    return {file:file('sheet',n,'color'),width,height,...paths('sheet',n)}
  })
  const formats=[...(sequence?['png_sequence']:[]),...(pages.length?['png_grid']:[]),'json']
  const recipe={schema_version:1,id:'nova-sprites',width:p.width,height:p.height,fps:p.fps,directions_deg:plan.directions,
    camera:'orthographic',style:p.style,oversample:p.oversample,pivot:'ground_center',clips:p.clips,formats,texture_size:p.texture,
    outline_width:colors.length?p.outline:0,maps:p.maps,color_bands:p.bands&&!!colors.length}
  recipe.sprite_morphs={head_size:(p.headScale-100)/(p.headScale<100?15:60),hand_size:(p.handScale-100)/(p.handScale<100?15:45),hip_width:(p.hipScale-100)/15}
  if(p.layout==='trimmed')recipe.atlas_layout='trimmed'
  const sampling='frontmost_sample_of_winning_surface'
  const codes={encoding:'r_low_g_high_u16',invalid_code:0,sampling}
  const defs={
    depth:{...codes,near_metres:.05,far_metres:16.05,step_metres:16/65534,unit:'camera_metres'},
    surface_id:{...codes,codebook:'/metadata/rasterizer/regions',sampling:'winning_visible_surface'},
    material_id:{...codes,codebook:'/metadata/maps/material_id/materials',materials},
    normal:{sampling,space:'camera_view',axes:['right','up','toward_camera'],encoding:'rgb8_signed_unit_vector',normal_map_textures:false,source:'shading_geometry_normal'},
    emission:{sampling,encoding:'rgb8_linear',linear_max:4,linear_min:0,source:'material_emission'},
    shadow:{encoding:'black_rgba8_coverage',composition:'under_color',light_ray:[.45,-1,-.25],camera_elevation_degrees:12,receiver:'horizontal_neutral_ground'}
  }
  const frame_size=[p.width,p.height]
  const metadata={frame_size,nova:{cycle:p.cycle,start:p.start,end:p.end,protect:p.protect,clean:p.clean,stabilize:p.stabilize,tracking:p.tracking},renderer:'nova_webgl2',framing,fps:p.fps,clips:plan.clips,alpha_mode:colors.length?'binary':'straight',
    maps:Object.fromEntries(p.maps.map(k=>[k,defs[k]])),rasterizer:{version:1,method:colors.length?'visible_surface_ids':'area',regions}}
  if(colors.length){
    metadata.palette={id:'nova',schema_version:1,mode:'fixed',alpha_policy:'binary',max_colors:colors.length,
      colors:colors.map((rgb,i)=>({rgb,id:'c'+i,locked:p.locked.some(j=>p.colors[j].toLowerCase()===rgb)}))}
    metadata.pixel_finish={version:1,cluster_cleanup:p.clean,inside_outline_px:p.outline,outline_rgb:outline,
      temporal:p.stabilize?['local_visibility_three_frame','surface_three_frame','surface_and_ink'][p.tracking||0]:'off',color_bands:p.bands}
    if(p.art){
      metadata.nova.art=p.art
      metadata.pixel_finish.version=2
      metadata.pixel_finish.inside_outline_px=p.art.edge==='inside'?p.outline:0
      metadata.pixel_finish.outline_rgb=null
    }
    if(p.mode==='fixed'){
      const {metal,...ramps}=p.ramps
      recipe.region_ramps=Object.fromEntries(Object.entries(ramps).filter(([,v])=>v.length>1).map(([k,v])=>[k,v.map(i=>'c'+i)]))
      if(metal?.length>1)metadata.nova.metalRamp=metal
    }
  }
  const manifest={schema_version:1,frame_size,formats,recipe,metadata,pages,frames:entries,atlas_layout:recipe.atlas_layout}
  files['sprites.json']=strToU8(JSON.stringify(manifest,null,2))
  return zipSync(files,{level:0})
}
