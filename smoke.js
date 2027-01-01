import assert from 'node:assert/strict'
import { testInput } from './test-input.js'
import { testDispatch } from './test-dispatch.js'
import { testTrackpad } from './test-trackpad.js'
import { testApp } from './test-app.js'
import { browser, server, waitForScreen } from './browser-test.js'
import { hasKnownLayout } from './play/status.js'

// Inspect the active WebGL program. A slider changing its label alone
// does not establish that the CRT used the new settings.
async function checkPicture(page,expected){
  await page.waitForFunction(values=>{
    const gl=document.querySelector('#frame canvas').getContext('webgl2')
    const program=gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform=program&&gl.getUniformLocation(program,'Picture')
    if(!uniform)return false
    const picture=gl.getUniform(program,uniform)
    return values.every((v,i)=>Math.abs(v-picture[i])<.0001)
  },expected,{timeout:6500})
}

async function checkNativeCore(page) {
  assert.equal(await page.getAttribute('#frame canvas','data-engine'),'native')
  assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource')
    .filter(x=>x.name.endsWith('.wasm')).map(x=>x.name.split('/').pop())),['puae-native.wasm'])
}

async function desktop(model) {
  const wide=model==='A1200'
  const page=await browser.newPage({viewport:wide?{width:3440,height:1440}:{width:1280,height:900}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))})
  const snap=name=>page.screenshot({path:'dist/checks/'+model+'-'+name+'.png'})
  const click=async selector=>{
    // Reveal the desktop buttons when playing with the mouse released.
    await page.mouse.move(15,15)
    await page.mouse.move(28,28)
    await page.click(selector,{timeout:5000})
  }
  const box=async()=>{
    const r=await page.locator('canvas').boundingBox()
    const viewport=page.viewportSize()
    assert(Math.abs(r.width/r.height-4/3)<.003)
    assert(Math.abs(r.x*2+r.width-viewport.width)<1)
    assert(Math.abs(r.y*2+r.height-viewport.height)<1)
    return r
  }
  try{
    await page.addInitScript(()=>{
      const connect=AudioBufferSourceNode.prototype.connect
      AudioBufferSourceNode.prototype.connect=function(...args){
        window.testOutput=args[0]
        return connect.apply(this,args)
      }
    })
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    await page.click('a[href="play/?model='+model+'"]')
    await page.waitForFunction(()=>document.querySelector('#quick-switch .running')?.textContent)
    assert.equal(await page.textContent('#quick-switch .running'),'Running '+model)
    assert(await page.isHidden('#walk'))
    assert(await page.isHidden('#primary'))
    assert(await page.isHidden('#aim-surface'))
    await click('#expand')
    await page.waitForFunction(()=>!!document.fullscreenElement)
    const glass=await box()
    assert(glass.height>page.viewportSize().height*.90)
    await snap('fullscreen')
    await click('#help')
    assert(await page.isVisible('#guide'))
    assert.equal(await page.isVisible('#guide .aga-only'),wide)
    await page.click('#guide-back')
    await click('#adjust')
    await page.click('[data-profile="grille"]')
    await page.fill('#white','7600')
    await snap('display')
    await page.click('#reset')
    await click('#adjust')
    await click('#escape')
    assert(await page.isHidden('#aim-mode'))
    assert(await page.isVisible('#sensitivity'))
    await page.click('#fps-toggle')
    await page.click('#resume')
    await page.click('#boot')
    await page.waitForSelector('#welcome',{state:'hidden',timeout:120000})
    await checkNativeCore(page)
    await waitForScreen(page,model,'title')
    await page.keyboard.press('Enter',{delay:150})
    await waitForScreen(page,model,'chamber')
    await page.waitForSelector('#fps:visible')
    console.log(model,'native',await page.textContent('#fps'))
    await checkPicture(page,[.12,0,.24,0])
    await page.waitForSelector('#game.quiet',{state:'attached',timeout:5000})
    await page.mouse.click(glass.x+glass.width/2,glass.y+glass.height/2)
    await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('canvas'),null,{timeout:4000})
    await page.keyboard.down('w')
    await page.mouse.move(glass.x+glass.width*.57,glass.y+glass.height/2,{steps:8})
    await page.keyboard.up('w')
    await page.evaluate(()=>document.exitPointerLock())
    await page.waitForFunction(()=>!document.pointerLockElement)
    await click('#adjust')
    await page.fill('#saturation','75')
    await page.fill('#white','8100')
    await page.fill('#mask','60')
    await page.click('[data-profile="grille"]')
    await page.click('[data-key="curve"]')
    await checkPicture(page,[-.25,.5,-.6,1])
    await snap('display')
    await page.click('#reset')
    await click('#adjust')
    await click('#escape')
    await snap('options')
    await page.click('#sound')
    await page.click('#resume')
    assert.equal(await page.evaluate(()=>window.testOutput.gain.value),0)
    await click('#escape')
    assert.equal(await page.getAttribute('#sound','aria-pressed'),'false')
    await page.click('#sound')
    await page.click('#resume')
    assert.equal(await page.evaluate(()=>window.testOutput.gain.value),1)
    for(const n of [2,3,1]){
      const selector='[data-disk="'+n+'"]'
      await click(selector)
      assert.equal(await page.getAttribute(selector,'aria-pressed'),'true')
      await page.waitForTimeout(600)
    }
    await click('#crt')
    const flat=await box()
    assert(Math.abs(flat.height-page.viewportSize().height)<1)
    assert.equal(await page.locator('#game').evaluate(e=>getComputedStyle(e,'::before').content),'none')
    await snap('flat')
    await click('#crt')
    await checkPicture(page,[.12,0,.24,0])
    await click('#expand')
    await page.waitForFunction(()=>!document.fullscreenElement)
    await click('#quick-switch')
    assert((await page.innerText('#restart-copy')).includes('restart'))
    await page.click('#cancel-switch')
    assert.deepEqual(errors,[])
    console.log(model,'passed desktop fullscreen, pointer lock, options and disks')
  }finally{
    await snap('last')
    await page.close()
  }
}
async function mobileOptions() {
  const page=await browser.newPage({
    viewport:{width:844,height:390},hasTouch:true,isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
  })
  page.setDefaultTimeout(5000)
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  // Simulate a phone without the document fullscreen API, not a real WebKit device.
  await page.addInitScript(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false})
    Object.defineProperty(document,'webkitFullscreenEnabled',{value:false})
    Object.defineProperty(navigator,'standalone',{value:location.hash==='#installed'})
  })
  const url='http://127.0.0.1:'+server.address().port+'/play/mobile.html'
  const tap=selector=>page.tap(selector)
  const outside=()=>page.touchscreen.tap(35,34)
  const slider=page.locator('#trackpad-sensitivity')
  const stick=page.locator('#sensitivity')
  const choose=mode=>tap('[data-aim="'+mode+'"]')
  try{
    await page.goto(url)
    assert(await page.isVisible('#look.trackpad'))
    assert(await page.isHidden('#aim-surface'),'Keep Start Amiga and its links usable')
    await tap('#expand')
    assert(await page.isVisible('#install'))
    await page.locator('#install img').evaluate(image=>image.decode())
    await page.screenshot({path:'dist/checks/mobile-install.png'})
    await outside()
    assert.equal(await page.locator('dialog[open]').count(),0)
    await tap('#escape')
    assert.equal(await slider.inputValue(),'100')
    assert.equal(await slider.getAttribute('aria-valuetext'),'100%')
    assert.equal(await page.textContent('output[for="trackpad-sensitivity"]'),'100%')
    assert.equal(await slider.getAttribute('min'),'4')
    assert.equal(await slider.getAttribute('max'),'200')
    assert.equal(await slider.getAttribute('step'),'1')
    await slider.fill('55')
    await tap('#pause .switch-model')
    await outside()
    assert(!await page.isVisible('#restart'))
    assert(await page.isVisible('#pause'))
    assert.equal(await slider.inputValue(),'55')
    await choose('stick')
    assert.equal(await stick.inputValue(),'40')
    await stick.fill('75')
    await outside()
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert(await page.isVisible('#look.trackpad'))
    await tap('#escape')
    assert.equal(await slider.inputValue(),'100')
    assert(await slider.isVisible())
    assert.equal(await stick.inputValue(),'40')
    assert.equal(await page.inputValue('#walk-sensitivity'),'50')
    const rect=await slider.boundingBox()
    await page.mouse.move(rect.x+rect.width*.4,rect.y+rect.height/2)
    await page.mouse.down()
    await page.mouse.move(820,rect.y+rect.height/2)
    await page.mouse.up()
    assert(await page.isVisible('#pause'))
    await slider.fill('145')
    await choose('stick')
    await stick.fill('85')
    await page.fill('#walk-sensitivity','75')
    await tap('#fps-toggle')
    await tap('#resume')
    await page.reload()
    assert(await page.isVisible('#look:not(.trackpad)'))
    await tap('#escape')
    assert.equal(await stick.inputValue(),'85')
    assert(await stick.isVisible())
    await choose('trackpad')
    assert.equal(await slider.inputValue(),'145')
    assert.equal(await page.inputValue('#walk-sensitivity'),'75')
    assert.equal(await page.getAttribute('#fps-toggle','aria-pressed'),'true')
    await page.screenshot({path:'dist/checks/mobile-aim.png'})
    for(const [width,height] of [[568,320],[667,375],[844,290]]){
      await page.setViewportSize({width,height})
      assert(await page.locator('#pause').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Menu overflow '+height)
    }
    await tap('#aim-default')
    assert.equal(await slider.inputValue(),'100')
    assert.equal(await stick.inputValue(),'85')
    assert.equal(await page.inputValue('#walk-sensitivity'),'50')
    await tap('#resume')
    await page.setViewportSize({width:844,height:390})
    await page.reload()
    assert(await page.isVisible('#look.trackpad'))
    for(const [l,r] of [[47,47],[47,0],[0,47]]){
      await page.evaluate(([l,r])=>{
        const style=document.querySelector('#game').style
        style.setProperty('--safe-left',l+'px')
        style.setProperty('--safe-right',r+'px')
      },[l,r])
      const pad=await page.locator('#look').boundingBox()
      const mouse=await page.locator('#primary').boundingBox()
      const disks=await page.locator('#disks').boundingBox()
      assert(pad.width>=100&&pad.height>=100&&pad.x+pad.width<=844-r)
      assert(pad.y>=mouse.y+mouse.height&&pad.y+pad.height<=disks.y)
      await tap('#adjust')
      const safe=await page.evaluate(([l,r])=>[...document.querySelectorAll('.tune,.tune button,.tune label,#display-label,#adjust')].every(el=>{
        const box=el.getBoundingClientRect()
        return box.left>=l-.1&&box.right<=innerWidth-r+.1&&el.scrollWidth<=el.clientWidth+1
      }),[l,r])
      await page.screenshot({path:'dist/checks/mobile-inset-'+l+'-'+r+'.png'})
      assert(safe,'Display controls outside safe area')
      await tap('#adjust')
    }
    // The build label belongs to the loaded script, even when an old
    // testing link or a newer deployment points at a different version.
    const label=await page.textContent('#web-build')
    await page.goto(url+'?build=old-link#installed')
    await page.reload()
    assert(await page.isHidden('#expand'))
    assert.equal(await page.textContent('#web-build'),label)
    if(label!=='Local build'){
      const next=Number(label.split('#')[1].split('.')[0])+1
      await page.route('**/build.txt*',route=>route.fulfill({body:String(next)}))
      await tap('#escape')
      await page.waitForSelector('#build-status.update')
      assert.equal(await page.textContent('#web-build'),label)
      assert.equal(await page.textContent('#build-status'),'#'+next+' available')
      await page.screenshot({path:'dist/checks/mobile-build-update.png'})
      await outside()
      await page.unroute('**/build.txt*')
      await page.route('**/build.txt*',route=>route.abort())
      await Promise.all([page.waitForEvent('requestfailed',r=>r.url().includes('build.txt')),tap('#escape')])
      assert.equal(await page.textContent('#web-build'),label)
      assert.equal(await page.textContent('#build-status'),'')
      await outside()
      await page.unroute('**/build.txt*')
    }
    // An existing install keeps its physical gain. A new save wins over
    // the previous scale even after returning to the Home Screen app.
    for(const [oldValue,expected] of [[10,4],[100,40],[250,100],[365,146],[500,200]]){
      await page.evaluate(value=>{
        localStorage.removeItem('amiga.touch.trackpad.v2')
        localStorage.setItem('amiga.touch.trackpad.v1',String(value))
      },oldValue)
      await page.reload()
      await tap('#escape')
      assert.equal(await slider.inputValue(),String(expected))
      assert.equal(await slider.getAttribute('aria-valuetext'),expected+'%')
      await outside()
      assert.equal(await page.evaluate(()=>localStorage.getItem('amiga.touch.trackpad.v2')),null)
    }
    await tap('#escape')
    await tap('#aim-default')
    await tap('#resume')
    await page.reload()
    await tap('#escape')
    assert.equal(await slider.inputValue(),'100')
    assert.equal(await page.evaluate(()=>localStorage.getItem('amiga.touch.trackpad.v2')),'100')
    await outside()
    assert.deepEqual(failures,[])
    console.log('Passed phone options, both aim modes, saved sensitivities, safe areas and standalone checks')
  }finally{await page.close()}
}

async function mobile() {
  const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))})
  const snap=name=>page.screenshot({path:'dist/checks/mobile-'+name+'.png'})
  try {
    // Some phones support native Wasm exceptions without the newer JS tag
    // API. Exercise both real disk sets with that API unavailable.
    await page.addInitScript(()=>Object.defineProperty(WebAssembly,'JSTag',{value:undefined}))
    await page.goto('http://127.0.0.1:'+server.address().port+'/play/mobile.html')
    assert(await page.isVisible('#rotate'))
    await page.setViewportSize({width:844,height:390})
    await snap('start')
    await page.tap('#escape')
    await page.tap('#fps-toggle')
    await page.tap('#resume')
    await page.tap('#boot')
    for (const model of ['A1200','A500']) {
      assert.equal(await page.textContent('#quick-switch .running'),'Running '+model)
      await page.waitForSelector('#welcome',{state:'hidden',timeout:120000})
      assert.equal(await page.evaluate(()=>typeof WebAssembly.JSTag),'undefined')
      await checkNativeCore(page)
      console.log(model,'loaded native PUAE without JSTag')
      await waitForScreen(page,'mobile-'+model,'title')
      const version=await page.getAttribute('meta[name="version"]','content')
      const session=await page.context().newCDPSession(page)
      const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
      if(version==='v0.51'){
        // A left-stick diagonal used to select a chamber before Enter.
        const pad=await page.locator('#walk').boundingBox()
        await page.evaluate(()=>{
          window.titleKeys=[]
          document.querySelector('#frame canvas').addEventListener('keydown',e=>window.titleKeys.push(e.code))
        })
        await touch('touchStart',{x:pad.x+pad.width*.19,y:pad.y+pad.height*.19,id:1})
        await page.waitForTimeout(350)
        await touch('touchEnd')
        const keys=await page.evaluate(()=>window.titleKeys)
        assert(keys.includes('KeyW')&&keys.includes('KeyA'),'Expected a diagonal on the walk stick')
        await waitForScreen(page,'mobile-'+model+'-after-walk','title')
      }
      await page.tap('#enter')
      await waitForScreen(page,'mobile-'+model,'chamber')
      await page.waitForSelector('#fps:visible')
      await page.waitForFunction(()=>document.querySelector('#fps').textContent.includes('.') )
      console.log('Measured',model,await page.textContent('#fps'))
      if(hasKnownLayout(version))
        await page.waitForSelector('#primary.locked + #secondary.locked',{timeout:6000})
      const centre=async (selector,id)=>{
        const r=await page.locator(selector).boundingBox()
        return {x:r.x+r.width/2,y:r.y+r.height/2,id}
      }
      // Walk with one thumb and aim directly over the Amiga image with the other.
      const walk=await centre('#walk',1), look=await centre('#frame canvas',2)
      look.x+=100
      await page.evaluate(()=>{
        window.inputs=[]
        for(const type of ['keydown','keyup','mousemove','mousedown','mouseup'])
          document.querySelector('#frame canvas').addEventListener(type,e=>{
            const value=type==='mousemove'?e.movementX:(e.code??e.button)
            window.inputs.push(type+':'+value)
          })
      })
      assert(await page.isVisible('#look.trackpad'))
      await touch('touchStart',walk)
      await touch('touchStart',walk,look)
      await touch('touchMove',{...walk,y:walk.y-22},{...look,x:look.x+20})
      await page.waitForTimeout(420)
      await touch('touchEnd')
      const before=await page.evaluate(()=>window.inputs.length)
      await page.waitForTimeout(350)
      assert.equal(await page.evaluate(()=>window.inputs.length),before,'Aim drift after release')
      for(const id of ['primary','secondary','jump','duck','pick'])await page.tap('#'+id)
      await page.waitForTimeout(200)
      const inputs=await page.evaluate(()=>window.inputs)
      assert.deepEqual(inputs.filter(i=>i.startsWith('mousemove:')),['mousemove:50'])
      for(const event of ['keydown:KeyW','keyup:KeyW','keyup:ControlLeft','keyup:KeyE','keyup:Space','mousedown:0','mouseup:0','mousedown:2','mouseup:2'])assert(inputs.includes(event),event)
      await snap(model+'-moved')
      await page.tap('#escape')
      await page.tap('[data-aim="stick"]')
      await page.tap('#resume')
      assert(await page.isVisible('#look:not(.trackpad)'))
      assert(await page.isHidden('#aim-surface'))
      await page.evaluate(()=>window.inputs.length=0)
      const stick=await centre('#look',3)
      await touch('touchStart',{...stick,x:stick.x+24})
      await page.waitForFunction(()=>window.inputs.filter(i=>i.startsWith('mousemove:')).length>=3)
      await touch('touchEnd')
      await snap(model+'-stick')
      await page.tap('#escape')
      await page.tap('[data-aim="trackpad"]')
      await page.tap('#resume')
      const gear=await centre('#adjust',1)
      await page.touchscreen.tap(gear.x,gear.y)
      assert(await page.isHidden('#aim-surface'))
      await page.tap('[data-key="curve"]')
      await page.locator('#white').fill('8000')
      await checkPicture(page,[.12,.46875,.24,1])
      await snap(model+'-display')
      await page.tap('#reset')
      await page.touchscreen.tap(gear.x,gear.y)
      assert.equal(await page.getAttribute('#adjust','aria-expanded'),'false')
      for(const n of [2,3,1]){
        const sel='[data-disk="'+n+'"]'
        await page.tap(sel)
        assert.equal(await page.getAttribute(sel,'aria-pressed'),'true')
        await page.waitForTimeout(450)
      }
      await page.tap('#escape')
      await snap(model+'-options')
      await page.tap('#resume')
      await page.tap('#quick-switch')
      await page.tap('#cancel-switch')
      await page.tap('#crt')
      assert(await page.isHidden('#room'))
      await snap(model+'-flat')
      await page.tap('#crt')
      await page.waitForSelector('#room:visible')
      if(model==='A1200'){
        await page.tap('#quick-switch')
        await Promise.all([page.waitForURL('**/mobile.html?model=A500*'),page.tap('#confirm-switch')])
        await page.waitForSelector('#welcome:visible')
      }
      console.log('Mobile',model,'passed')
    }
    assert.deepEqual(errors,[])
  } finally {
    await snap('last')
    await page.close()
  }
}
try {
  await testApp(browser,'http://127.0.0.1:'+server.address().port+'/')
  await testDispatch(browser,'http://127.0.0.1:'+server.address().port+'/play/')
  await testTrackpad(browser,'http://127.0.0.1:'+server.address().port+'/')
  await mobileOptions()
  await testInput(browser,'http://127.0.0.1:'+server.address().port+'/')
  if(!process.argv.includes('--options')){
    if (!process.argv.includes('--mobile')) for (const model of ['A500','A1200']) await desktop(model)
    if (!process.argv.includes('--desktop')) await mobile()
  }
} finally {
  await browser.close()
  server.close()
}
