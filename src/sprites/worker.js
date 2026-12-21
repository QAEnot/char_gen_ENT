import {gif} from './gif.js'
import {raster,rasterTables,finish,edited} from './pixels.js'
import {pack} from './bundle.js'
let init,raw,tables
self.onmessage=async({data:{action,payload}})=>{
  try{
    if(action==='start'){init=payload;raw=[];tables=rasterTables(init.p,init.regions)}
    if(action==='frame')raw.push(raster(payload,init.p,init.regions,tables))
    if(action==='finish'){
      const {p,plan,regions,materials}=init
      const result=await finish(raw,p,plan,regions)
      const transfer=result.frames.flatMap(f=>[f.data.buffer,...(f.zones?[f.zones.buffer]:[]),...Object.values(f.maps).map(m=>m.buffer)])
      self.postMessage({...result,plan,regions,materials,framing:payload},transfer)
      return
    }
    if(action==='gif'){
      const {p,frames,colors,times}=payload
      self.postMessage({blob:gif(p.width,p.height,frames.map(f=>edited(f,p,colors)),times,p.cycle!=='once')})
      return
    }
    if(action==='pack'){
      const zip=pack(payload.result,payload.p)
      self.postMessage({zip},[zip.buffer])
      return
    }
    self.postMessage({})
  }catch(e){self.postMessage({error:e.message})}
}
