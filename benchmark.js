// Optional local comparison. Use the same built player, disks, settings, scene
// and mouse movement for each run. Keep CPU profiling off during measurement.
import assert from 'node:assert/strict'
import { cpus, platform } from 'node:os'
import { browser, server, waitForScreen } from './browser-test.js'

const viewport={width:3440,height:1440}
const root='http://127.0.0.1:'+server.address().port+'/play/'
const results=[]

async function measure(model,engine){
  const page=await browser.newPage({viewport})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.goto(root+'?model='+model+'&engine='+engine)
    // Expose the core only in this test page. No debug globals in the player.
    await page.evaluate(()=>{
      const create=window.EJS_Runtime
      window.EJS_Runtime=async options=>window.benchCore=await create(options)
    })
    await page.click('#expand')
    await page.waitForFunction(()=>!!document.fullscreenElement)
    await page.click('#boot')
    await page.waitForSelector('#welcome',{state:'hidden',timeout:120000})
    assert.equal(await page.getAttribute('canvas','data-engine'),engine)
    const name='benchmark-'+model+'-'+engine
    await waitForScreen(page,name,'title')
    await page.keyboard.press('Enter',{delay:150})
    await waitForScreen(page,name,'chamber')
    await page.evaluate(()=>{
      const canvas=document.querySelector('canvas')
      const count=()=>window.benchCore._get_current_frame_count()
      // Replay one left/right sweep every 240 emulated PAL frames. Faster
      // machines see the same deltas, even with different monitor refresh rates.
      window.sweeps=cycles=>new Promise(resolve=>{
        const initial=count(),start=performance.now()
        let previous=0
        const tick=()=>{
          const frame=count()-initial
          const x=3*(120-Math.abs(120-frame%240))
          if(x!==previous)canvas.dispatchEvent(new MouseEvent('mousemove',{
            movementX:x-previous,bubbles:true,cancelable:true
          }))
          previous=x
          const ms=performance.now()-start
          if(frame>=cycles*240||ms>90000)resolve({frame,ms})
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    })
    await page.evaluate(()=>window.sweeps(1))
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const cpu=async()=> (await cdp.send('Performance.getMetrics')).metrics
      .find(x=>x.name==='ThreadTime').value
    const start=await cpu()
    const {frame,ms}=await page.evaluate(()=>window.sweeps(3))
    const elapsed=await cpu()-start
    assert(frame>=720,'Timed out during the turn test')
    assert.deepEqual(errors,[])
    const sample={model,engine,frames:frame,wallMs:Math.round(ms),
      fps:+(frame*1000/ms).toFixed(2),mainThreadMsPerFrame:+(elapsed*1000/frame).toFixed(2)}
    results.push(sample)
    console.log(JSON.stringify(sample))
  }finally{await page.close()}
}

try{
  const model=process.argv[2]||'A1200'
  assert(['A500','A1200'].includes(model))
  console.log(browser.version(),platform(),cpus()[0].model,viewport)
  for(const engine of ['standard','accelerated','accelerated','standard'])
    await measure(model,engine)
  console.table(results)
}finally{
  await browser.close()
  server.close()
}
