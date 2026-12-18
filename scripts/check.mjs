import {chromium} from 'playwright-core'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',err=>console.error(err))
page.on('console',m=>{if(m.type()!=='debug')console.log(m.text().slice(0,1200))})
await page.goto(process.argv[3]==='portable'?new URL('../dist/NOVA.html',import.meta.url).href:'http://127.0.0.1:5173/')
await page.waitForSelector('#stage.ready',{timeout:10000})
await page.evaluate(()=>document.fonts.ready)
await page.screenshot({path:'/tmp/editor.png'})
if(process.argv[2])await (await import('./'+process.argv[2]+'.mjs')).default(page,fs)
}finally{await browser.close()}
