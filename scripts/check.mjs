import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'

const portable=process.argv[3]==='portable'
const file=process.env.NOVA_TEST_HTML?pathToFileURL(process.env.NOVA_TEST_HTML):new URL('../dist/NOVA.html',import.meta.url)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  page.on('pageerror',err=>{errors.push(err);console.error(err)})
  page.on('console',m=>{
    if(m.type()!=='debug')console.log(m.text().slice(0,1200))
    if(m.type()==='error'||/WebGL: (INVALID_|OUT_OF_MEMORY|CONTEXT_LOST)/.test(m.text()))
      errors.push(Error(m.text().slice(0,1200)))
  })
  if(portable)await page.context().setOffline(true)
  await page.goto(portable?file.href:process.env.NOVA_DEV_URL||'http://127.0.0.1:5173/')
  await page.waitForSelector('#stage.ready',{timeout:15000})
  await page.evaluate(()=>document.fonts.ready)
  if(!process.env.NOVA_TEST_HTML)await page.screenshot({path:'/tmp/editor.png'})
  if(process.argv[2])await (await import('./'+process.argv[2]+'.mjs')).default(page,fs)
  if(errors.length)throw new AggregateError(errors,'Browser errors in '+(process.argv[2]||'startup'))
}finally{await browser.close()}
