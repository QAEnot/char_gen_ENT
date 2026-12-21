// Convert the CC0 beta samples into small GLBs with independent face / hair meshes.
import fs from 'node:fs'
import sharp from 'sharp'
const sources = ['Vita','Sendagaya_Shino','Victoria_Rubin','Darkness_Shibu','Sendagaya_Shibu']
// Slot 5 is reserved for the shared wardrobe rig in the runtime cache.
const men=['HairSample_Male','Sakurada_Fumiriya']
const word = n => {const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const jobs=process.argv.includes('--men')?men.map((name,i)=>[6+i,name]):sources.entries()
for (const [id,name] of jobs) {
  const b=fs.readFileSync(process.argv[2]+'/'+name+'.vrm')
  const end=20+b.readUInt32LE(12)
  const a=JSON.parse(b.subarray(20,end))
  if(a.extensions.VRM.meta.licenseName!=='CC0') throw Error('License')
  const getView=i=>{
    const v=a.bufferViews[i], start=end+8+(v.byteOffset||0)
    return b.subarray(start,start+v.byteLength)
  }
  const accessors=[], bufferViews=[], images=[], textures=[], meshes=[], parts=[]
  let size=0
  function put(data) {
    bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length})
    const pad=(4-data.length%4)%4
    parts.push(data,Buffer.alloc(pad));size+=data.length+pad
    return bufferViews.length-1
  }
  const copied=new Map()
  function copy(i) {
    if(!copied.has(i)) {
      let x=a.accessors[i]
      copied.set(i,accessors.push({...x,bufferView:put(getView(x.bufferView))})-1)
    }
    return copied.get(i)
  }
  for(const [i,m] of a.materials.entries()) {
    const p=m.pbrMetallicRoughness, source=a.images[a.textures[p.baseColorTexture.index].source]
    const img=await sharp(getView(source.bufferView)).resize({width:/Tops|Body/.test(m.name)?1536:768,withoutEnlargement:true}).png({palette:true,quality:95,dither:0.35}).toBuffer()
    images.push({mimeType:'image/png',bufferView:put(img)})
    textures.push({source:i});p.baseColorTexture.index=i
    delete m.emissiveTexture;delete m.normalTexture;delete m.emissiveFactor
  }
  let pivot=[0,0,0]
  for(let n=a.nodes.find(n=>n.name==='J_Bip_C_Head');n;n=a.nodes.find(k=>k.children?.includes(a.nodes.indexOf(n)))) pivot=pivot.map((x,i)=>x+n.translation[i])
  for(const [mi,mesh] of a.meshes.entries()) {
    const primitives=[]
    meshes.push({name:mesh.name,primitives})
    const grouped=Map.groupBy ? Map.groupBy(mesh.primitives,p=>p.material) : mesh.primitives.reduce((g,p)=>g.set(p.material,[...(g.get(p.material)||[]),p]),new Map())
    for(const [material,ps] of grouped){
      const hairCap=a.materials[material].name.includes('HairBack')
      const rigid=mi!==1||hairCap
      const attributes={}
      for(const [key,i] of Object.entries(ps[0].attributes)) {
        if(rigid && /WEIGHTS|JOINTS/.test(key)) continue
        attributes[key]=copy(i)
      }
      let buf=Buffer.concat(ps.map(p=>getView(a.accessors[p.indices].bufferView)))
      // Under the full-length trousers the untrimmed leg skin can break
      // through the knees during flexion. Keep ankle and waist overlaps.
      if(id>=6&&mi===1&&a.materials[material].name.includes('Body_')){
        const pos=getView(a.accessors[ps[0].attributes.POSITION].bufferView)
        const hip=a.nodes.find(n=>n.name==='J_Bip_C_Hips').translation[1]
        const keep=[]
        for(let i=0;i<buf.length;i+=12){
          const ys=[0,4,8].map(j=>pos.readFloatLE(buf.readUInt32LE(i+j)*12+4))
          if(Math.min(...ys)<.145||Math.max(...ys)>hip+.025)keep.push(buf.subarray(i,i+12))
        }
        buf=Buffer.concat(keep)
      }
      const indices=accessors.push({bufferView:put(buf),componentType:5125,count:buf.length/4,type:'SCALAR'})-1
      const prim={material,attributes,indices}
      if(mi===0) {
        const names=ps[0].extras?.targetNames||mesh.extras.targetNames
        const keep=['ALL_Angry','ALL_Fun','ALL_Joy','ALL_Sorrow','ALL_Surprised','EYE_Close','EYE_Close_R','MTH_Up','MTH_A']
          .map(key=>names.findIndex(n=>n.endsWith('_Fcl_'+key)))
        if(keep.includes(-1))throw Error('Missing facial expression in '+name)
        prim.targets=keep.map(k=>({POSITION:copy(ps[0].targets[k].POSITION)}))
        meshes[0].extras={targetNames:['anger','fun','joy','sad','surprise','blink','wink','smile','open']}
      }
      if(hairCap) {
        a.nodes.push({name:'Cap',mesh:3})
        a.scenes[0].nodes.push(a.nodes.length-1)
        meshes.cap={name:'Cap',primitives:[prim]}
      } else primitives.push(prim)
    }
  }
  if(meshes.cap)meshes.push(meshes.cap)
  for(const n of a.nodes) if(n.mesh!=null && n.mesh!==1) delete n.skin
  const skin=a.skins[1]
  skin.inverseBindMatrices=copy(skin.inverseBindMatrices)
  a.nodes.find(n=>n.mesh===1).skin=0
  const gltf={asset:{version:'2.0',copyright:'pixiv Inc. '+name+' (beta, CC0)'},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:a.scenes,nodes:a.nodes,skins:[skin],materials:a.materials,accessors,meshes,bufferViews,images,textures,buffers:[{byteLength:size}],extras:{pivot}}
  let json=Buffer.from(JSON.stringify(gltf))
  json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
  fs.writeFileSync('public/models/'+id+'.glb',Buffer.concat([Buffer.from('glTF'),word(2),word(28+json.length+size),word(json.length),Buffer.from('JSON'),json,word(size),word(0x004e4942),...parts]))
  console.log(name,size)
}
