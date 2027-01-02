import assert from 'node:assert/strict'
import {simulateMissedReleases} from './test-trackpad.js'

async function testHoldRecovery(page,touch){
  const point=async (name,id=1)=>{
    const r=await page.locator('#'+name).boundingBox()
    return {id,x:r.x+r.width/2,y:r.y+r.height/2}
  }
  const start=drop=>page.evaluate(value=>{window.drop=value;events.length=0},drop)
  const log=()=>page.evaluate(()=>events)
  const idle=()=>page.waitForFunction(()=>!document.querySelector('#game button.active'),null,{timeout:1600})
  const fire=await point('primary',2)
  const pad={id:1,x:530,y:195}

  // Walk has its own tests. Check the pad's full-screen child and a held
  // mouse button together. Only the lifted finger should be released.
  await start('pointer')
  await touch('touchStart',pad)
  await touch('touchStart',pad,fire)
  await page.evaluate(()=>{
    const end=new Event('touchend',{bubbles:true})
    Object.defineProperty(end,'touches',{value:[{target:document.querySelector('#aim-surface')}]})
    document.querySelector('#primary').dispatchEvent(end)
  })
  assert(await page.isVisible('#look.active'))
  assert(!await page.isVisible('#primary.active'))
  await touch('touchMove',{...pad,x:542},fire)
  await page.waitForFunction(()=>events.includes('mousemove:30'))
  await touch('touchEnd')
  await idle()
  await page.waitForFunction(()=>events.includes('mouseup:0'))
  assert.deepEqual((await log()).sort(),['mousedown:0','mousemove:30','mouseup:0'])
  assert.equal(await page.evaluate(()=>document.querySelector('#look').style.getPropertyValue('--finger-x')),'')

  // Even with all five end events missing, a stationary hold survives
  // several checks, then each input sends exactly one matching release.
  for(const [a,b,kind,left,right] of [
    ['enter','pick','key','Enter','KeyE'],['jump','duck','key','Space','ControlLeft'],
    ['primary','secondary','mouse',0,2]
  ]){
    await start('all')
    const first=await point(a)
    await touch('touchStart',first)
    await touch('touchStart',first,await point(b,2))
    await page.waitForTimeout(350)
    const downs=[kind+'down:'+left,kind+'down:'+right]
    assert.deepEqual(await log(),downs)
    await touch('touchEnd')
    await idle()
    await page.waitForFunction(()=>events.length>=4)
    assert.deepEqual((await log()).sort(),[...downs,kind+'up:'+left,kind+'up:'+right].sort())
  }

  // A quick second press on a stranded fire button must be a new click.
  await start('all')
  await touch('touchStart',fire)
  await touch('touchEnd')
  await touch('touchStart',{...fire,id:3})
  await touch('touchEnd')
  await idle()
  await page.waitForFunction(()=>events.length>=4)
  assert.deepEqual(await log(),['mousedown:0','mouseup:0','mousedown:0','mouseup:0'])

  for(const origin of [pad,await point('look')]){
    await start('all')
    await touch('touchStart',origin)
    await touch('touchMove',{...origin,x:origin.x+24})
    await page.waitForFunction(()=>events.some(e=>e.startsWith('mousemove:')))
    await touch('touchCancel')
    await idle()
    const stopped=await log()
    await page.waitForTimeout(200)
    assert.deepEqual(await log(),stopped,'Mouse kept moving after trackpad cancellation')
    assert.deepEqual(await page.evaluate(()=>{
      const look=document.querySelector('#look')
      return [look.querySelector('.cap').style.transform,look.style.getPropertyValue('--finger-x'),look.style.getPropertyValue('--finger-y')]
    }),['','',''])
  }
  await start(null)
  console.log('Passed interrupted trackpad, all six hold buttons and quick re-press')
}

async function testAimSurface(page,touch){
  // Test the rendered targets, including on tablets where the monitor is
  // shorter than the viewport. The gaps between buttons are part of the pad.
  for(const [width,height,inset] of [[568,320,0],[1024,768,0],[844,390,47]]){
    await page.setViewportSize({width,height})
    const result=await page.evaluate(inset=>{
      const game=document.querySelector('#game')
      for(const side of ['left','right'])game.style.setProperty('--safe-'+side,inset+'px')
      const at=(x,y)=>document.elementFromPoint(x,y)?.closest('button')
      const look=document.querySelector('#look')
      const buttons=[...document.querySelectorAll('#right .row button')]
      const obscured=buttons.filter(button=>{
        const r=button.getBoundingClientRect()
        return at(r.x+r.width/2,r.y+r.height/2)!==button
      }).map(b=>b.id||b.textContent)
      const misses=[]
      for(let y=1;y<innerHeight;y+=25){
        if(at(innerWidth/2-1,y)===look)misses.push('left')
        for(let x=innerWidth/2;x<innerWidth;x+=18){
          const hit=at(x,y)
          if(hit!==look&&!buttons.includes(hit))misses.push([x,y])
        }
      }
      return {obscured,misses}
    },inset)
    assert.deepEqual(result,{obscured:[],misses:[]},'Touch targets at '+width+'x'+height)
  }
  const surface=page.locator('#aim-surface')
  assert.deepEqual(await surface.boundingBox(),{x:422,y:0,width:422,height:390})
  await page.evaluate(()=>{
    window.swipes=[]
    const canvas=document.querySelector('#frame canvas')
    for(const type of ['mousedown','mouseup','touchstart','mousemove']){
      canvas.addEventListener(type,e=>swipes.push(type==='mousemove'?[e.movementX,e.movementY]:type))
    }
  })
  const finger={id:1,x:429,y:218}
  await touch('touchStart',finger)
  await touch('touchMove',{...finger,x:409,y:230})
  await touch('touchEnd')
  assert.deepEqual(await page.evaluate(()=>swipes),[[-50,30]])
  // A second finger can fire while the first finger is still aiming.
  const primary=await page.locator('#primary').boundingBox()
  const fire={id:2,x:primary.x+primary.width/2,y:primary.y+primary.height/2}
  await page.evaluate(()=>swipes.length=0)
  await touch('touchStart',finger)
  await touch('touchStart',finger,fire)
  await touch('touchMove',{...finger,x:441},fire)
  await touch('touchEnd')
  await page.waitForFunction(()=>swipes.includes('mouseup'))
  assert.deepEqual(await page.evaluate(()=>swipes),['mousedown',[30,0],'mouseup'])
  // Crossing a mouse button or releasing on a disk must not activate it.
  await page.evaluate(()=>swipes.length=0)
  await touch('touchStart',{...finger,x:560})
  for(const selector of ['#primary','#secondary','[data-disk="2"]']){
    const r=await page.locator(selector).boundingBox()
    await touch('touchMove',{id:1,x:r.x+r.width/2,y:r.y+r.height/2})
  }
  await touch('touchEnd')
  assert(await page.evaluate(()=>swipes.length>0&&swipes.every(Array.isArray)))
  assert.equal(await page.getAttribute('[data-disk="1"]','aria-pressed'),'true')
  await page.tap('#crt')
  assert(await page.isVisible('#game:not(.crt)'))
  assert.equal(await page.evaluate(()=>document.elementFromPoint(530,195).closest('button')?.id),'look')
  await page.tap('#crt')
  assert(await page.isVisible('#game.crt'))
  assert(await page.isVisible('#aim-surface'))
  console.log('Passed right-half aiming, button priority, edge crossing and CRT toggle')
}

// Exercise controller inputs and unusual timing deterministically, independently
// of the two real PUAE boot checks in smoke.js.
export async function testInput(browser,base){
  const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
  const errors=[]
  p.on('pageerror',err=>{console.error(err.message);errors.push(err.message)})
  p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,140))})
  p.setDefaultTimeout(6500)
  try{
    await p.addInitScript(simulateMissedReleases)
    await p.addInitScript(()=>{
      const ram=new Uint8Array(0x60000)
      const word=(address,value)=>new DataView(ram.buffer).setUint16(address,value)
      word(0x5bc00,0x48e7)
      word(0x5bc02,0xfffe)
      word(0x5bc04,0x33c0)
      word(0x5bc06,5)
      word(0x5bc08,0xbed6)
      word(0x5bc0a,0x4df9)
      window.setWord=word
      window.mockCore={
        AL:{},pauseMainLoop(){},resumeMainLoop(){},_shader_enable(){},
        EmulatorJSGetMemoryData(){return ram},
        _get_current_frame_count(){return Math.floor(performance.now()*.03)}
      }
      window.pad={mapping:'standard',connected:true,index:0,id:'Test controller',axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
      Object.defineProperty(navigator,'getGamepads',{value:()=>[window.pad]})
    })
    await p.route('**/amiga.js*',r=>r.fulfill({contentType:'text/javascript',
      body:'export function bootAmiga({canvas,onBoot,ready}){ canvas.dataset.engine="standard"; onBoot(window.mockCore); ready() }'}))
    await p.goto(base+'play/mobile.html')
    await p.tap('#adjust')
    await p.tap('#fps-toggle')
    await p.tap('#adjust')
    await p.tap('#boot')
    await p.waitForSelector('#welcome',{state:'hidden'})
    const session=await p.context().newCDPSession(p)
    const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    await testAimSurface(p,touch)
    // A quick flick must not consume the next native button tap.
    const padRect=await p.locator('#look').boundingBox()
    const finger={id:1,x:padRect.x+25,y:padRect.y+40}
    await touch('touchStart',finger)
    await touch('touchMove',{...finger,x:finger.x+35})
    await touch('touchEnd')
    await p.tap('#adjust')
    await p.waitForSelector('body.tuning #controls-options')
    await p.tap('#adjust')
    await p.evaluate(()=>{
      window.events=[]
      for(const name of ['keydown','keyup','mousemove','mousedown','mouseup']){
        document.querySelector('#frame canvas').addEventListener(name,e=>{
          events.push(name+':'+(name==='mousemove'?e.movementX:e.code??e.button))
        })
      }
      pad.axes=[.4,0,.05,0]
    })
    await p.waitForTimeout(160)
    assert.equal(await p.evaluate(()=>events.length),0)
    await p.evaluate(()=>{
      pad.axes=[0,-1,.8,0]
      for(const i of [0,1,2,3,4,6,7])pad.buttons[i].pressed=true
    })
    await p.waitForFunction(()=>events.some(e=>e.startsWith('mousemove:')))
    await p.evaluate(()=>pad.connected=false)
    await p.waitForTimeout(160)
    const captured=await p.evaluate(()=>events)
    for(const code of ['KeyW','Space','ControlLeft','KeyE','Enter','Escape']){
      for(const action of ['keydown','keyup'])assert(captured.includes(action+':'+code),action+code)
    }
    for(const code of [0,2])for(const action of ['mousedown','mouseup'])assert(captured.includes(action+':'+code))
    await p.waitForTimeout(100)
    assert.equal(await p.evaluate(()=>events.length),captured.length)
    await p.evaluate(()=>{
      pad.axes=[0,0,0,0]
      for(const button of pad.buttons)button.pressed=false
      pad.connected=true
      window.dispatchEvent(new Event('gamepadconnected'))
      pad.buttons[9].pressed=true
    })
    await p.waitForSelector('body.tuning #controls-options')
    await p.evaluate(()=>pad.buttons[9].pressed=false)
    await p.tap('#pad-help')
    assert.match(await p.textContent('#pad-state'),/Connected · Test controller/)
    await p.screenshot({path:'dist/checks/mobile-pad.png'})
    await p.tap('#pad-back')
    await p.evaluate(()=>pad.buttons[9].pressed=true)
    await p.waitForSelector('body:not(.tuning) #keys')
    await p.evaluate(()=>pad.buttons[9].pressed=false)
    const shift=await p.getAttribute('meta[name="version"]','content')==='v0.52'?4:0
    await p.evaluate(d=>setWord(0x4069a+d,1),shift)
    await p.waitForFunction(()=>document.querySelector('#primary .name').textContent==='Nudge')
    assert.equal(await p.textContent('#secondary .name'),'Drop')
    assert.equal(await p.locator('#right .locked').count(),0)
    await testHoldRecovery(p,touch)
    await p.evaluate(d=>{setWord(0x4069a+d,0);setWord(0x40b52+d,1)},shift)
    await p.waitForSelector('#primary:not(.locked) + #secondary.locked')
    await p.evaluate(d=>setWord(0x4115e+d,1),shift)
    await p.waitForSelector('#primary:not(.locked) + #secondary:not(.locked)')
    await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Try turning Bezel off in Options'),null,{timeout:10000})
    assert(await p.isVisible('#fps.slow'))
    // A comparison link must identify the *actual* engine after a fallback.
    // Changing its indicator must leave the user's regular FPS choice intact.
    await p.goto(base+'play/mobile.html?engine=native&fps=1')
    await p.tap('#boot')
    await p.waitForSelector('#fps:visible')
    assert.match(await p.textContent('#fps'),/^Standard · /)
    await p.tap('#adjust')
    await p.tap('#fps-toggle')
    await p.tap('#adjust')
    await p.waitForSelector('#fps',{state:'hidden'})
    assert.equal(await p.evaluate(()=>localStorage.getItem('amiga.touch.fps.v1')),'true')
    assert.deepEqual(errors,[])
    console.log('Passed simulated controller, disconnect, inventory and sustained 30 FPS checks')
  }finally{await p.close()}
}
