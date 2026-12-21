import PixelWorker from './worker.js?worker&inline'
import {capture} from './capture'

export async function job(signal,work){
  signal.throwIfAborted()
  const worker=new PixelWorker()
  const request=(action,payload,transfer=[])=>new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    signal.onabort=()=>reject(signal.reason)
    worker.onerror=e=>reject(Error(e.message||'Ошибка запуска обработки спрайтов'))
    worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
    worker.postMessage({action,payload},transfer)
  })
  try{return await work(request)}
  finally{worker.terminate();signal.onabort=null}
}

export function generate(view,p,plan,signal,progress){
  return job(signal,async request=>{
    const c=capture(view,p,plan)
    signal.addEventListener('abort',c.restore,{once:true})
    try{
      await request('start',{p,plan,regions:c.regions,materials:c.materials})
      const first=plan.directions[0]
      let last=performance.now()
      for(const f of plan.frames){
        if(f.direction_deg!==first)continue
        c.measure(f)
        if(performance.now()-last>38){
          await new Promise(resolve=>setTimeout(resolve,0))
          signal.throwIfAborted()
          last=performance.now()
        }
      }
      for(const [i,f] of plan.frames.entries()){
        signal.throwIfAborted()
        const frame=c.render(f)
        progress(i+1,plan.frames.length)
        await request('frame',frame,Object.values(frame).map(a=>a.buffer))
      }
      progress(0,0)
      return await request('finish',c.framing())
    }finally{
      signal.removeEventListener('abort',c.restore)
      if(!signal.aborted)c.restore()
      c.dispose()
    }
  })
}
