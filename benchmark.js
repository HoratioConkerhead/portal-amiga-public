// Optional local comparison. Use the same built player, disks, settings, scene
// and mouse movement for each run. Keep CPU profiling off during measurement.
import assert from 'node:assert/strict'
import { cpus, platform } from 'node:os'
import { browser, server, waitForScreen } from './browser-test.js'
import { hasKnownLayout } from './play/status.js'

const phone=process.argv.includes('--half-speed')
const viewport=phone?{width:844,height:390}:{width:3440,height:1440}
const root='http://127.0.0.1:'+server.address().port+'/play/'+(phone?'mobile.html':'')
const results=[]

async function measure(model,engine){
  const page=await browser.newPage({viewport,hasTouch:phone,isMobile:phone})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.goto(root+'?model='+model+'&engine='+engine)
    // Expose the core only in this test page. No debug globals in the player.
    await page.evaluate(()=>{
      const create=window.EJS_Runtime
      window.EJS_Runtime=async options=>window.benchCore=await create(options)
    })
    if(phone){
      await page.tap('#crt')
      assert.equal(await page.getAttribute('#crt','aria-pressed'),'false')
    }else{
      await page.click('#expand')
      await page.waitForFunction(()=>!!document.fullscreenElement)
    }
    await page.click('#boot')
    await page.waitForSelector('#welcome',{state:'hidden',timeout:120000})
    assert.equal(await page.getAttribute('canvas','data-engine'),engine)
    const name='benchmark-'+model+'-'+engine
    await waitForScreen(page,name,'title')
    if(phone)await page.tap('#enter')
    else await page.keyboard.press('Enter',{delay:150})
    await waitForScreen(page,name,'chamber')
    const known=hasKnownLayout(await page.getAttribute('meta[name="version"]','content'))
    if(known){
      // Chamber 00 has finished its wake-up sequence and accepts input.
      await page.waitForFunction(model=>{
        const ram=window.benchCore.EmulatorJSGetMemoryData('RETRO_MEMORY_SYSTEM_RAM')
        return ram[0x5bc08]===0xbe&&ram[0x5bc09]===0xaa&&ram[model==='A500'?0x40131:0x40133]===0
      },model,{timeout:50000})
    }
    await page.evaluate(({phone,model,known})=>{
      const canvas=document.querySelector('canvas')
      const count=()=>window.benchCore._get_current_frame_count()
      const memory=known&&window.benchCore.EmulatorJSGetMemoryData('RETRO_MEMORY_SYSTEM_RAM')
      const current=document.querySelector('meta[name="version"]').content==='v0.52'
      const yaw=(model==='A500'?0x40bea:0x40bee)-(current?4:0)
      const keys=new Set()
      function walk(code,on){
        if(keys.has(code)===on)return
        canvas.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{
          code,key:code.slice(3),bubbles:true,cancelable:true
        }))
        if(on)keys.add(code)
        else keys.delete(code)
      }
      // Replay one left/right sweep every 240 emulated PAL frames. Faster
      // machines see the same deltas, even with different monitor refresh rates.
      window.sweeps=cycles=>new Promise(resolve=>{
        const initial=count(),start=performance.now(),headings=new Set()
        let previous=0
        const tick=()=>{
          const frame=count()-initial
          const t=frame%240,x=3*(120-Math.abs(120-t))
          if(x!==previous)canvas.dispatchEvent(new MouseEvent('mousemove',{
            movementX:x-previous,bubbles:true,cancelable:true
          }))
          previous=x
          if(phone){
            walk('KeyW',t>=15&&t<50)
            walk('KeyS',t>=190&&t<225)
          }
          if(memory)headings.add(memory[yaw]*256+memory[yaw+1])
          const ms=performance.now()-start
          if(frame>=cycles*240||ms>120000){
            for(const key of keys)walk(key,false)
            resolve({frame,ms,headings:headings.size})
          }
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    },{phone,model,known})
    const cdp=await page.context().newCDPSession(page)
    if(phone)await cdp.send('Emulation.setCPUThrottlingRate',{rate:2})
    await page.evaluate(()=>window.sweeps(1))
    await cdp.send('Performance.enable')
    const cpu=async()=> (await cdp.send('Performance.getMetrics')).metrics
      .find(x=>x.name==='ThreadTime').value
    const start=await cpu()
    const {frame,ms,headings}=await page.evaluate(()=>window.sweeps(3))
    const elapsed=await cpu()-start
    if(phone)await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
    assert(frame>=720,'Timed out during the turn test')
    if(known)assert(headings>20,'The in-game camera did not turn')
    assert.deepEqual(errors,[])
    const sample={model,engine,frames:frame,wallMs:Math.round(ms),
      fps:+(frame*1000/ms).toFixed(2),mainThreadMsPerFrame:+(elapsed*1000/frame).toFixed(2)}
    results.push(sample)
    console.log(JSON.stringify(sample))
  }finally{await page.close()}
}

try{
  const [model='A1200',...order]=process.argv.slice(2).filter(arg=>arg!=='--half-speed')
  assert(['A500','A1200'].includes(model))
  console.log(browser.version(),platform(),cpus()[0].model,viewport,phone?'2x CPU slowdown, CRT off':'CRT on')
  const modes=['standard','accelerated','native']
  for(const engine of order.length?order:[...modes,...modes.toReversed()]){
    assert(modes.includes(engine),'Unknown engine '+engine)
    await measure(model,engine)
  }
  console.table(results)
}finally{
  await browser.close()
  server.close()
}
