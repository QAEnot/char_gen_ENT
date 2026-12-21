import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import sharp from 'sharp'
import {defaults,readSprites,plan} from '../src/sprites/recipe.js'
import {raster,rasterTables} from '../src/sprites/pixels.js'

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
