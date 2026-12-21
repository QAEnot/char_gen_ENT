import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import {artDefaults,defaults,readSprites,plan} from '../src/sprites/recipe.js'
import {raster,rasterTables,finish} from '../src/sprites/pixels.js'

// Rebuild straight RGBA frames from either grid or cropped pages, including
// the independent ground shadow, using only the T069 manifest fields.
async function check(load,name){
  const manifest=JSON.parse(new TextDecoder().decode(load('sprites.json')))
  const [w,h]=manifest.frame_size,pages=new Map()
  const rgb=new Set(manifest.metadata.palette?.colors.map(c=>parseInt(c.rgb.slice(1),16)))
  const regions=manifest.metadata.rasterizer?.regions||[]
  const eyes=new Set(regions.filter(r=>r.region==='eyes').map(r=>r.id))
  const visibleEyes=new Set()
  let total=0
  for(const entry of manifest.frames){
    const page=manifest.pages[entry.page]
    const [ox,oy]=entry.trim_offset||[0,0],[x,y,rw,rh]=entry.rect
    assert.ok(x+rw<=page.width&&y+rh<=page.height&&ox+rw<=w&&oy+rh<=h)
    const decode=async key=>sharp(load(key)).ensureAlpha().raw().toBuffer()
    const color=await decode(entry.path)
    if(rgb.size)for(let k=0;k<color.length;k+=4)if(color[k+3])assert.ok(rgb.has(color.readUIntBE(k,3)))
    for(const [kind,path] of [['color',entry.path],...Object.entries(entry.maps||{})]){
      const file=kind==='color'?page.file:page.maps[kind]
      if(!pages.has(file))pages.set(file,await decode(file))
      const sheet=pages.get(file),original=await decode(path)
      const image=Buffer.alloc(w*h*4)
      for(let j=0;j<rh;j++){
        const at=((y+j)*page.width+x)*4
        sheet.copy(image,((oy+j)*w+ox)*4,at,at+rw*4)
      }
      assert.ok(original.equals(image),path)
      if(kind!=='color')for(let k=0;k<color.length;k+=4){
        if(kind==='shadow'){if(color[k+3])assert.equal(image[k+3],0);continue}
        assert.equal(color[k+3],image[k+3])
        if(!image[k+3])assert.equal(image.readUInt32LE(k),0)
        if(kind==='surface_id'&&eyes.has(image.readUInt16LE(k)))visibleEyes.add(entry.direction_deg)
      }
      total++
    }
  }
  if(eyes.size&&manifest.recipe.maps.includes('surface_id')){
    if(manifest.frames.some(f=>f.direction_deg===0))assert.ok(visibleEyes.has(0),'No eyes in front view')
    assert.ok(!visibleEyes.has(180),'Eyes visible from behind')
  }
  console.log(name,manifest.frames.length,'frames,',total,'layers reconstructed byte-for-byte')
}

// Protected speck, sub-threshold coverage, tie break, linear-light average,
// and nearest data sample of the winning region.
const p={...defaults,width:1,height:1,oversample:2,maps:['depth','normal']}
const regions=[{id:2,protected_region:'eyes'}]
const tables=rasterTables(p,regions)
function test(ids,protect=true){
  const samples=ids.flatMap((id,i)=>[id,0,9-i,0])
  return raster({color:new Uint8Array([0,0,0,255,255,255,255,255,255,0,0,255,0,255,0,255]),
    ids:new Uint8Array(samples),normal:new Uint8Array(samples)}, {...p,protect},regions,protect?tables:undefined)
}
assert.equal(test([0,0,0,1]).ids[0],0)
assert.equal(test([1,1,1,2]).ids[0],2)
assert.equal(test([1,1,1,2],false).ids[0],1)
const tie=test([1,1,3,3])
assert.equal(tie.ids[0],1)
assert.deepEqual([...tie.raw],[188,188,188,255])
assert.equal(tie.maps.depth[0],8)
assert.equal(tie.maps.normal[2],8)
assert.equal(test([0,0,0,0]).ids[0],0)
assert.equal(test([0,0,0,1]).ids[0],0)
assert.equal(test([3,3,3,1]).ids[0],3)
assert.ok(tables.weights.every(v=>v===0),'Stale weights between sprite frames')
assert.throws(()=>readSprites({width:513}))
assert.throws(()=>readSprites({style:'pbr',maps:['depth']}))
const clip={id:'walk',duration:1,loop:true}
assert.equal(plan({...defaults,clips:['walk']},[clip]).frames.length,12)
assert.equal(plan({...defaults,clips:['walk'],end:50},[clip]).frames.length,7)
assert.throws(()=>plan({...defaults,width:512,height:512,directions:8,clips:['walk']},[clip]))
console.log('Semantic raster and recipe budgets OK')
for(const dir of process.argv.slice(2)){
  if(dir.endsWith('.zip')){
    const zip=unzipSync(fs.readFileSync(dir))
    await check(k=>zip[k],dir)
  }else for(const sub of ['synthetic-pixel','trimmed-atlas','t069-pbr'])
    await check(k=>fs.readFileSync(join(dir,sub,k)),sub)
}

// A narrow stem attached to a wider panel. All visible surfaces, protected
// details and locked accents must survive processing at tiny resolutions.
const art=artDefaults
assert.throws(()=>readSprites({art:{...art,tone:'bad'}}))
assert.throws(()=>readSprites({art:{...art,blocks:4}}))
assert.throws(()=>readSprites({art:{...art,edge:'outside'},maps:['depth']}))
assert.throws(()=>readSprites({art,style:'pbr'}))
assert.ok(!Object.hasOwn(readSprites({}),'art'))
async function paint(patch={}){
  const cfg=readSprites({width:16,height:16,art,clips:['Neutral'],colors:['#19152c','#9580bd','#d1b3ff','#ffff00','#333333'],
    mode:'fixed',ramps:{skin:[],hair:[0,1,2],clothing:[]},locked:[3],...patch})
  const grid=plan(cfg,[{id:'Neutral',duration:0}])
  const raw=new Uint8Array(16*16*4),ids=new Uint16Array(256)
  for(let i=0;i<256;i++){
    const x=i%16,y=Math.floor(i/16)
    if(y<2||y>13||x!==6&&(y<7||x<3||x>10))continue
    ids[i]=y===10?2:1
    raw.set(y===10?[255,255,0,255]:[209,179,255,255],i*4)
  }
  const f={raw,ids,solid:new Uint8Array(256).fill(1),maps:{}}
  const out=await finish([f],cfg,grid,[{id:1,region:'hair'},{id:2,region:'clothing'}])
  const buf=Buffer.from(out.frames[0].data)
  for(let i=0;i<256;i++){
    if(cfg.art.edge==='inside')assert.equal(buf[4*i+3],ids[i]?255:0)
    if(ids[i]===1)assert.ok([0x19152c,0x9580bd,0xd1b3ff].includes(buf.readUIntBE(4*i,3)))
    if(ids[i]===2)assert.equal(buf.readUIntBE(4*i,3),0xffff00)
  }
  return buf
}
const ink=await paint(),bare=await paint({outline:0})
assert.notDeepEqual(ink,bare)
assert.deepEqual(ink,await paint())
for(let i=2;i<7;i++)assert.equal(ink.readUInt32LE((16*i+6)*4),bare.readUInt32LE((16*i+6)*4))
const outside=await paint({art:{...art,edge:'outside'}})
assert.equal(outside[4*(16*4+7)+3],255)
assert.equal(bare[4*(16*4+7)+3],0)
console.log('Drawn outlines, fixed ramps, locks and determinism OK')

for(const key of ['face','hair']){
  for(const value of [-1,3,'1',true,null])assert.throws(()=>readSprites({art:{...art,[key]:value}}))
  for(const value of [0,1,2])assert.equal(readSprites({art:{...art,[key]:value}}).art[key],value)
}
assert.deepEqual(readSprites({art}).art,art)
// A small eye spans two pixels in the detail pass, behind a foreground
// surface at x=1. The patch can only change the face at x=0, including
// the source for depth and normal. The transparent cell must stay empty.
const parts=[{id:1,region:'skin',feature:'face'},{id:2,region:'eyes',feature:'iris',side:'left'},
  {id:3,region:'hair'}]
const patch={width:3,height:1,oversample:1,maps:['depth','normal','surface_id'],protect:true}
const source={guide:new Float32Array([1,1,20,0,-1]),rect:new Int32Array([0,0,3,2]),
  ids:new Uint8Array([1,0,7,0,3,0,6,0,0,0,0,0]),
  color:new Uint8Array(12).fill(255),normal:new Uint8Array(12).fill(23),
  face_ids:new Uint8Array(36*4),face_color:new Uint8Array(36*4).fill(255),face_normal:new Uint8Array(36*4).fill(87)}
for(let i=0;i<36;i++)source.face_ids.set([i===24||i===25||i===26?2:1,0,i+1,0],4*i)
const portrait=raster(source,patch,parts)
assert.deepEqual([...portrait.ids],[2,3,0])
assert.deepEqual([...portrait.maps.surface_id],[2,0,0,255,3,0,0,255,0,0,0,0])
assert.deepEqual([...portrait.maps.depth],[25,0,0,255,6,0,0,255,0,0,0,0])
assert.deepEqual([...portrait.maps.normal],[87,87,87,255,23,23,23,255,0,0,0,0])
console.log('Face coverage, occlusion and aligned maps OK')

import {trackFrames,transitionStats,lookup} from '../src/sprites/temporal.js'
import {lab} from '../src/sprites/color.js'
assert.throws(()=>readSprites({tracking:3}))
assert.throws(()=>readSprites({tracking:true}))
assert.equal(readSprites({tracking:1}).tracking,1)
assert.ok(!Object.hasOwn(readSprites({}),'tracking'))
const palette=[0x999999,0xababab,0xffffff]
const moving=(x,tone,id=1)=>{
  const raw=new Uint8Array(64),ids=new Uint16Array(16),anchors=new Uint32Array(16)
  ids[x]=id;anchors[x]=1023
  raw.set([tone,tone,tone,255],x*4)
  return {raw,pixels:raw.slice(),ids,anchors,units:2}
}
const runTrack=(rows,loop,locked=[],directions=[0])=>{
  const params={tracking:2,width:4,height:4,locked,colors:['#999999','#ababab','#ffffff']}
  const plan={directions,clips:[{loop,frames_per_direction:rows.length/directions.length}]}
  trackFrames(rows,params,plan,[{region:'hair'},{region:'eyes'},{region:'skin'}],f=>f.pixels,palette,palette.map(lab))
  return rows.map(f=>Math.max(...f.tracked.filter((_,k)=>k%4===0)))
}
const slide=(a,b,c)=>[moving(4,a),moving(5,b),moving(6,c)]
assert.deepEqual(runTrack(slide(153,171,153),false),[153,153,153])
assert.deepEqual(runTrack(slide(171,153,153),false),[171,153,153])
assert.deepEqual(runTrack(slide(171,153,153),true),[153,153,153])
assert.deepEqual(runTrack(slide(153,171,153),true,[1]),[153,171,153])
assert.deepEqual(runTrack(slide(153,255,153),true),[153,255,153])
assert.deepEqual(runTrack([...slide(153,171,153),...slide(171,153,171)],true,[],[0,90]),[153,153,153,171,171,171])
for(const ids of [[2,2,2],[1,1,3]]){
  const rows=ids.map((id,i)=>moving(i+4,i===1?171:153,id))
  assert.deepEqual(runTrack(rows,false),[153,171,153])
}
assert.equal(lookup(moving(4,153),4,4)(1,0,5),4)
const transition=slide(153,153,153).map(f=>f.raw)
assert.deepEqual(transitionStats([transition[0],transition[0],transition[1]]),{seam:1,usual:.5})
console.log('Tracking, loop boundaries, direction isolation, occlusion, flashes and eyes OK')

import {paintGroup,paintSurfaces,materialCodes} from '../src/sprites/materials.js'
for(const k of Object.keys(materialCodes)){
  for(const v of [-1,3,'1',true])assert.throws(()=>readSprites({art:{...art,[k]:v}}))
  assert.equal(readSprites({art:{...art,[k]:2}}).art[k],2)
}
assert.throws(()=>readSprites({ramps:{metal:[1000]}}))
const idsForPaint=[{region:'clothing',paint:'fabric'},{region:'weapon',paint:'metal'},{region:'skin',paint:'skin'}]
const body={name:'F00_002_02_Body_00_SKIN'}
assert.equal(paintGroup(idsForPaint[0],body,'',false,false),'fabric')
assert.equal(paintGroup(idsForPaint[2],body,'',false,false),'skin')
assert.equal(paintGroup(idsForPaint[2],{name:'EyeWhite'},'',false,false),undefined)
const imported=(name,props={})=>paintGroup({region:'accessory'},{name,...props},'SkinnedMesh',true,false)
assert.equal(imported('Cotton'),'fabric')
assert.equal(imported('Body_Skin'),'skin')
assert.equal(imported('Steel'),'metal')
assert.equal(imported('Material',{metalness:.97,roughness:.35}),'metal')
assert.equal(imported('Material',{metalness:1,roughness:1}),undefined)
assert.equal(imported('Silver',{emissiveMap:{}}),undefined)
// Equal colour and coverage, different geometry. Only the enabled material
// should change in this pre-quantization test. Locks must survive all modes.
const neutral=new Uint8Array(24)
for(let i=0;i<24;i+=4)neutral.set([144,144,144,255],i)
for(const [k,id] of Object.entries(materialCodes))for(const lock of [true,false]){
  const frame={raw:neutral.slice(),ids:[1,1,2,2,3,3],
    normals:new Uint8Array(Array(3).fill([90,176,238,172,26,191]).flat())}
  paintSurfaces(frame,{width:6,art:{[k]:2}},idsForPaint,new Set(lock?[0x909090]:[]))
  for(let i=0;i<6;i++)if(lock||frame.ids[i]!==id)
    assert.deepEqual(frame.raw.slice(4*i,4*i+4),neutral.slice(4*i,4*i+4))
  const at=(id-1)*8
  if(!lock)assert.notDeepEqual(frame.raw.slice(at,at+4),frame.raw.slice(at+4,at+8))
}
const lit=raster({ids:new Uint8Array([1,0,9,0,1,0,8,0,1,0,7,0,1,0,6,0]),
  color:new Uint8Array(16).fill(255),normal:new Uint8Array([0,0,0,255,0,0,0,255,0,0,0,255,240,240,240,255])},
  {...p,art:{...art,fabric:1}},[{id:1,region:'clothing',paint:'fabric'}])
assert.deepEqual([...lit.normals],[60,60,60])
assert.deepEqual([...lit.maps.normal],[240,240,240,255])
console.log('Material classification, lighting, isolation, normal export and locks OK')

import {paletteLimit,profiles} from '../src/sprites/profiles.js'
import {needsNormals} from '../src/sprites/recipe.js'
assert.deepEqual(readSprites({art}).art,art)
for(const profile of ['base','constructor','__proto__',null,[]])
  assert.throws(()=>readSprites({art:{...art,profile}}))
for(const strength of [-1,101,.5,'1',true])
  assert.throws(()=>readSprites({art:{...art,profile:'retro',strength}}))
assert.throws(()=>readSprites({art:{...art,strength:1}}))
for(const profile of Object.keys(profiles)){
  const opts={...art,profile}
  const cfg=readSprites({art:opts,limit:64})
  assert.equal(paletteLimit(cfg),{retro:16,jrpg:32,fighting:40,modern:64,cel:32}[profile])
  assert.equal(paletteLimit({...cfg,limit:8}),8)
  for(const mode of ['limited','fixed'])assert.equal(paletteLimit({...cfg,mode}),64)
  assert.ok(needsNormals(cfg))
  const off={...opts,strength:0}
  assert.equal(paletteLimit({...cfg,art:off}),64)
  assert.ok(!needsNormals({...cfg,art:off}))
  assert.deepEqual(await paint({art:off}),ink)
  assert.deepEqual(await paint({art:opts}),await paint({art:opts}))
}
assert.equal(paletteLimit({art:{...art,profile:'retro'},mode:'automatic',limit:32,locked:Array.from({length:18},(_,i)=>i)}),18)
console.log('Artistic presets, palette limits, default appearance and strength OK')
