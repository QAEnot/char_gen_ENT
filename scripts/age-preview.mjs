import sharp from 'sharp'
import {animatedWebp} from './animated-webp.mjs'

// Record actual slider edits in the offline editor. No interpolated frames.
export default async function(p,fs){
  const w=1200,h=750
  await p.click('[data-model-family="1"]')
  await p.click('[data-jump="4"]')
  await p.waitForSelector('[data-jump="4"][aria-pressed=true]')
  await p.click('[data-age-view=face]')
  const slider=p.locator('[data-slider=age]')
  const frames=[]
  for(let n=18;n<=85;n++){
    await slider.fill(String(n))
    if(n===18)await p.waitForTimeout(500)
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const frame=await sharp(await p.screenshot({type:'png'})).resize(w,h).webp({quality:91}).toBuffer()
    frames.push(frame.toString('base64'))
  }
  const clips=[...Array(9).fill(frames[0]),...frames,...Array(14).fill(frames.at(-1)),...frames.filter((_,i)=>!(i%2)).reverse()]
  const version=JSON.parse(fs.readFileSync('package.json')).version
  const path='dist/NOVA-'+version+'-age.webp'
  fs.mkdirSync('dist',{recursive:true})
  fs.writeFileSync(path,await animatedWebp(clips,w,h,15))
  console.log(path,clips.length)
}
