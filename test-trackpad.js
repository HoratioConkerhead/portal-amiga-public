import assert from 'node:assert/strict'

// Install before the player so a test can independently suppress pointer
// releases or both ways a phone can report that a finger has lifted.
export function simulateMissedReleases(){
  for(const name of ['pointerup','pointercancel','lostpointercapture','touchend','touchcancel']){
    window.addEventListener(name,e=>{
      if(window.drop==='all'||(window.drop==='pointer'&&!name.startsWith('touch')))e.stopImmediatePropagation()
    },true)
  }
}

// Use real captured pointers at fixed CSS coordinates, independently of the
// phone layout and how frequently PUAE samples a mouse.
export async function testTrackpad(browser,base){
  const page=await browser.newPage({viewport:{width:480,height:240},hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.route(base+'pad-test',r=>r.fulfill({contentType:'text/html',body:`
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <style>button{position:absolute;top:40px;width:120px;height:120px;touch-action:none}</style>
      <button id="walk" class="stick" style="left:20px"><span class="cap"></span></button>
      <button id="look" class="stick" style="left:300px"><span class="cap"></span></button>
      <canvas></canvas>`}))
    await page.addInitScript(simulateMissedReleases)
    await page.goto(base+'pad-test')
    await page.evaluate(async()=>{
      window.addEventListener('pointerdown',e=>{window.lastPointer=e.pointerId},true)
      const {sticks}=await import('./play/sticks.js')
      const canvas=document.querySelector('canvas')
      window.gain=.25
      window.ms=0
      window.input=sticks(canvas,()=>true,()=>{},()=>.4,()=>50,()=>gain,()=>({time:ms,flips:window.flips}))
      window.total=[0,0,0]
      window.keys=[]
      canvas.onmousemove=e=>{total[0]+=e.movementX;total[1]+=e.movementY;total[2]++}
      canvas.onmousedown=canvas.onmouseup=()=>keys.push('click')
      canvas.onkeydown=canvas.onkeyup=e=>keys.push(e.type+':'+e.code)
    })
    const session=await page.context().newCDPSession(page)
    const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    const point=(x,y)=>({id:1,x,y})
    // Chrome can deliver pointermove at the next animation frame.
    const motion=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(total))))
    const marker=()=>page.evaluate(()=>['x','y'].map(axis=>
      document.querySelector('#look').style.getPropertyValue('--finger-'+axis)))
    await touch('touchStart',point(320,130))
    assert.deepEqual(await marker(),['320px','130px'])
    assert.deepEqual(await motion(),[0,0,0])
    for(let i=1;i<=8;i++)await touch('touchMove',point(320+i,130-i))
    const held=await motion()
    assert.deepEqual(held.slice(0,2),[2,-2])
    await page.waitForTimeout(100)
    assert.deepEqual(await motion(),held)
    await touch('touchMove',point(320,130))
    await touch('touchEnd')
    assert.deepEqual((await motion()).slice(0,2),[0,0])
    assert.deepEqual(await marker(),['',''])

    // Re-clutch off centre, walk simultaneously, and drag past the edge.
    const walk={id:2,x:80,y:65}
    await page.evaluate(()=>window.gain=.5)
    await touch('touchStart',point(400,65))
    await touch('touchStart',point(400,65),walk)
    await touch('touchMove',point(260,105),walk)
    await touch('touchCancel')
    const stopped=await motion()
    assert.deepEqual(stopped.slice(0,2),[-70,20])
    assert.deepEqual(await marker(),['',''])
    assert.deepEqual(await page.evaluate(()=>keys),['keydown:KeyW','keyup:KeyW'])
    await page.touchscreen.tap(355,115)
    await touch('touchStart',point(410,50))
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await touch('touchMove',point(350,100))
    await touch('touchEnd')
    assert.deepEqual(await motion(),stopped)
    assert(!await page.evaluate(()=>input.touching()||keys.includes('click')))

    // One slow emulated frame can include a whole flick and a new touch.
    // Clipping must preserve tiny corrections in either direction.
    await page.evaluate(()=>{window.gain=2;window.ms=1000;window.total=[0,0,0]})
    await touch('touchStart',point(310,150))
    await touch('touchMove',point(350,110))
    await touch('touchMove',point(415,35))
    await touch('touchEnd')
    assert.deepEqual((await motion()).slice(0,2),[120,-120])
    await touch('touchStart',point(310,145))
    await touch('touchMove',point(340,115))
    assert.deepEqual((await motion()).slice(0,2),[120,-120])
    await touch('touchMove',point(336,118))
    assert.deepEqual((await motion()).slice(0,2),[112,-114])
    await touch('touchMove',point(338,117))
    assert.deepEqual((await motion()).slice(0,2),[116,-116])
    await page.evaluate(()=>window.ms+=400)
    await touch('touchMove',point(358,97))
    await touch('touchEnd')
    const flick=await motion()
    assert.deepEqual(flick.slice(0,2),[156,-156])

    // A long swipe can continue as fast as the game reads it, even across
    // the 16-bit picture counter wrap. One queued picture is insufficient.
    await page.evaluate(()=>{window.gain=2.5;window.ms=2000;window.flips=65535;window.total=[0,0,0]})
    await touch('touchStart',point(305,90))
    await touch('touchMove',point(353,90))
    assert.equal((await motion())[0],120)
    await page.evaluate(()=>window.flips=0)
    await touch('touchMove',point(357,90))
    assert.equal((await motion())[0],120)
    await page.evaluate(()=>window.flips=1)
    await touch('touchMove',point(405,90))
    await touch('touchEnd')
    const sweep=await motion()
    assert.equal(sweep[0],240)

    // Physical controllers keep continuous motion until their stick centres.
    await page.evaluate(()=>input.steer(document.querySelector('#look'),1,0))
    await page.waitForFunction(n=>total[2]>=n+3,sweep[2],{timeout:3000})
    await page.evaluate(()=>input.steer(document.querySelector('#look'),0,0))
    const released=await motion()
    assert(released[0]>sweep[0])
    await page.waitForTimeout(100)
    assert.deepEqual(await motion(),released)
    await testWalkRecovery(page,touch)
    assert.deepEqual(errors,[])
    console.log('Passed trackpad precision, sensitivity, re-touch, cancellation, walking and physical stick motion')
  }finally{await page.close()}
}

async function testWalkRecovery(page,touch){
  const forward={id:1,x:80,y:64},back={id:2,x:80,y:136}
  const state=()=>page.evaluate(()=>({
    cap:document.querySelector('#walk .cap').style.transform,
    active:document.querySelector('#walk').classList.contains('active'),
    held:input.touching(),keys
  }))
  const clear=drop=>page.evaluate(drop=>{window.drop=drop;window.keys=[]},drop)
  const idle={cap:'',active:false,held:false,keys:['keydown:KeyW','keyup:KeyW']}

  // The native touch list can still report a lift when pointer events stop.
  for (const end of ['touchEnd','touchCancel']){
    await clear('pointer')
    await touch('touchStart',forward)
    assert((await state()).cap)
    await touch(end)
    assert.deepEqual(await state(),idle,'Missing pointer release left the walk stick stuck')
  }

  // If neither event stream ends, poll genuine ownership, never touch age.
  await clear('all')
  await touch('touchStart',forward)
  await page.waitForTimeout(500)
  assert.deepEqual((await state()).keys,['keydown:KeyW'])
  await touch('touchEnd')
  await page.waitForFunction(()=>!input.touching(),null,{timeout:1500})
  assert.deepEqual(await state(),idle)

  // Even if every release event disappears, a fresh thumb owns the stick.
  await clear('all')
  await touch('touchStart',forward)
  await touch('touchEnd')
  await page.evaluate(()=>window.drop=null)
  await touch('touchStart',back)
  assert.deepEqual((await state()).keys,[...idle.keys,'keydown:KeyS'])
  await touch('touchEnd')
  assert.deepEqual(await state(),{...idle,keys:[...idle.keys,'keydown:KeyS','keyup:KeyS']})

  // Drop one thumb at a time. Only the control still held stays active.
  const liftOne=(released,held)=>page.evaluate(([released,held])=>{
    const end=new Event('touchend',{bubbles:true})
    Object.defineProperty(end,'touches',{value:[{target:document.querySelector(held+' .cap')}]})
    document.querySelector(released).dispatchEvent(end)
  },[released,held])
  await clear(null)
  await touch('touchStart',forward)
  await liftOne('#look','#walk')
  assert.deepEqual((await state()).keys,['keydown:KeyW'])
  await touch('touchEnd')
  assert.deepEqual(await state(),idle)
  await clear(null)
  await touch('touchStart',forward)
  await touch('touchStart',forward,{id:3,x:360,y:100})
  await liftOne('#walk','#look')
  assert.deepEqual(await state(),{...idle,held:true})
  assert(await page.isVisible('#look.active'))
  await touch('touchEnd')
  assert.deepEqual(await state(),idle)

  // An up outside the button, or the PWA going away, ends movement too.
  for(const event of ['pointerup','pointercancel','pagehide']){
    await clear(null)
    await touch('touchStart',forward)
    await page.evaluate(type=>{
      if(type==='pagehide')window.dispatchEvent(new Event(type))
      else document.body.dispatchEvent(new PointerEvent(type,{pointerId:lastPointer,pointerType:'touch',bubbles:true}))
    },event)
    assert.deepEqual(await state(),idle,event)
    await touch('touchEnd')
  }
  console.log('Passed walk release, missed end, fresh touch, outside release and page hide')
}
