import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { testInput } from './test-input.js'

const types = { html:'text/html', css:'text/css', js:'text/javascript', wasm:'application/wasm',
  jpg:'image/jpeg', webp:'image/webp', png:'image/png',webmanifest:'application/manifest+json' }
const server = createServer((req,res) => {
  const path = new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html')
  try {
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..')) throw Error()
    const data = readFileSync('dist/site' + path)
    res.setHeader('Content-Type',types[path.split('.').pop()] || 'application/octet-stream')
    res.end(data)
  } catch { res.writeHead(404).end() }
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
mkdirSync('dist/checks',{ recursive:true })
const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']})

// Inspect the actual CRT image. A running frame counter alone also passes on the AROS boot screen.
async function waitForScreen(page, model, stage) {
  const deadline = Date.now()+120000
  while (Date.now() < deadline) {
    await page.waitForTimeout(1000)
    const {width,height,data} = PNG.sync.read(await page.locator('canvas').screenshot())
    let count = 0, total = 0
    // The splash also has a white highlight. Wait specifically for the cyan
    // Enter key at bottom left, then for the centred Chamber 00 label.
    const title = stage === 'title'
    const [left,top,right,bottom] = title ? [.06,.82,.165,.91] : [.35,.075,.65,.17]
    for (let y=Math.floor(height*top); y<height*bottom; y++) {
      for (let x=Math.floor(width*left); x<width*right; x++) {
        const i = 4*(y*width+x)
        total++
        if (data[i]<145 && data[i+1]>150 && data[i+2]>150) count++
      }
    }
    if (count/total > (title ? .075 : .03)) {
      console.log(model,stage,count/total)
      await page.screenshot({path:`dist/checks/${model}-${stage}.png`})
      return
    }
  }
  throw Error(model+' failed to reach '+stage)
}

async function run(model) {
  const phone = model === 'A1200'
  const page = await browser.newPage({viewport:phone ? {width:390,height:844} : {width:1280,height:900},
    isMobile:phone,hasTouch:phone})
  const errors = []
  page.on('pageerror',e => {console.error(e); errors.push(e.message)})
  page.on('console',m => {if (m.type()==='error') console.log(model,m.text())})
  try {
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    await page.locator('a[href="play/?model='+model+'"]').click()
    assert.equal(await page.locator('nav [aria-current]').innerText(), model)
    await page.screenshot({path:`dist/checks/${model}-ready.png`})
    await page.click('#boot')
    await page.waitForSelector('#welcome',{state:'hidden', timeout:120000})
    await waitForScreen(page,model,'title')
    if (phone) {
      await page.tap('[data-key="Enter"]')
    } else await page.keyboard.press('Enter',{delay:150})
    await waitForScreen(page,model,'chamber')
    if (phone) {
      const session = await page.context().newCDPSession(page)
      const gesture = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent',{type,touchPoints})
      const stick = await page.locator('#move').boundingBox()
      const screen = await page.locator('canvas').boundingBox()
      const forward = {x:stick.x+stick.width/2,y:stick.y+12,id:1}
      const aim = {x:screen.x+screen.width/2,y:screen.y+screen.height/2,id:2}
      await page.evaluate(() => {
        window.controls = []
        const canvas = document.querySelector('canvas')
        for (const name of ['keydown','keyup','mousemove','mousedown','mouseup']) {
          canvas.addEventListener(name, e => {
            if (name === 'mousemove' && e.movementX) window.controls.push('aim')
            else window.controls.push(name + ':' + (e.code ?? e.button))
          })
        }
      })
      await gesture('touchStart',forward)
      await gesture('touchStart',forward,aim)
      await gesture('touchMove',forward,{...aim,x:aim.x+48})
      await page.waitForTimeout(150)
      await gesture('touchEnd')
      for (const button of ['Blue','Orange','Jump','Use']) {
        await page.getByRole('button',{name:button, exact:true}).tap()
      }
      await page.waitForTimeout(200)
      const controls = await page.evaluate(() => window.controls)
      for (const event of ['keydown:KeyW','keyup:KeyW','aim','mousedown:0','mouseup:0','mousedown:2','mouseup:2','keyup:Space','keyup:KeyE']) {
        assert(controls.includes(event), 'Missing touch input '+event+' in '+controls)
      }
      await page.setViewportSize({width:844,height:390})
      await page.locator('#player').evaluate(el=>el.scrollIntoView())
      await page.screenshot({path:'dist/checks/landscape.png'})
    }
    for (const i of [2,3,1]) {
      const button = page.getByRole('button',{name:'Disk '+i})
      await button.click()
      assert.equal(await button.getAttribute('aria-pressed'),'true')
      await page.waitForTimeout(800)
    }
    await page.click('#crt')
    await page.click('#sound')
    await page.click('#crt')
    assert.deepEqual(errors,[])
    console.log(model,'passed disk changes and display controls')
  } finally {
    await page.screenshot({path:`dist/checks/${model}-last.png`})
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
  const slider=page.locator('#sensitivity')
  try{
    await page.goto(url)
    await tap('#expand')
    assert(await page.isVisible('#install'))
    await page.screenshot({path:'dist/checks/mobile-install.png'})
    await outside()
    assert.equal(await page.locator('dialog[open]').count(),0)
    await tap('#escape')
    await slider.fill('55')
    await tap('#pause .switch-model')
    await outside()
    assert(!await page.isVisible('#restart'))
    assert(await page.isVisible('#pause'))
    assert.equal(await slider.inputValue(),'55')
    await outside()
    assert.equal(await page.locator('dialog[open]').count(),0)
    await tap('#escape')
    assert.equal(await slider.inputValue(),'40')
    assert.equal(await page.inputValue('#walk-sensitivity'),'50')
    const rect=await slider.boundingBox()
    await page.mouse.move(rect.x+rect.width*.4,rect.y+rect.height/2)
    await page.mouse.down()
    await page.mouse.move(820,rect.y+rect.height/2)
    await page.mouse.up()
    assert(await page.isVisible('#pause'))
    await slider.fill('65')
    await page.fill('#walk-sensitivity','75')
    await tap('#fps-toggle')
    await tap('#resume')
    await page.reload()
    await tap('#escape')
    assert.equal(await slider.inputValue(),'65')
    assert.equal(await page.inputValue('#walk-sensitivity'),'75')
    assert.equal(await page.getAttribute('#fps-toggle','aria-pressed'),'true')
    await page.screenshot({path:'dist/checks/mobile-aim.png'})
    for(const [width,height] of [[568,320],[667,375],[844,290]]){
      await page.setViewportSize({width,height})
      assert(await page.locator('#pause').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Menu overflow '+height)
    }
    await tap('#aim-default')
    assert.equal(await slider.inputValue(),'40')
    assert.equal(await page.inputValue('#walk-sensitivity'),'50')
    await tap('#resume')
    await page.setViewportSize({width:844,height:390})
    for(const [l,r] of [[47,47],[47,0],[0,47]]){
      await page.evaluate(([l,r])=>{
        const style=document.querySelector('#game').style
        style.setProperty('--safe-left',l+'px')
        style.setProperty('--safe-right',r+'px')
      },[l,r])
      await tap('#adjust')
      const safe=await page.evaluate(([l,r])=>[...document.querySelectorAll('.tune,.tune button,.tune label,#display-label,#adjust')].every(el=>{
        const box=el.getBoundingClientRect()
        return box.left>=l-.1&&box.right<=innerWidth-r+.1&&el.scrollWidth<=el.clientWidth+1
      }),[l,r])
      await page.screenshot({path:'dist/checks/mobile-inset-'+l+'-'+r+'.png'})
      assert(safe,'Display controls outside safe area')
      await tap('#adjust')
    }
    await page.goto(url+'#installed')
    await page.reload()
    assert(await page.isHidden('#expand'))
    assert.deepEqual(failures,[])
    console.log('Mobile options, cancel, sensitivity and standalone checks passed')
  }finally{await page.close()}
}

async function mobile() {
  const page = await browser.newPage({viewport:{width:390,height:844}, isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))})
  const snap=name=>page.screenshot({path:'dist/checks/mobile-'+name+'.png'})
  try {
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
      await waitForScreen(page,'mobile-'+model,'title')
      await page.tap('#enter')
      await waitForScreen(page,'mobile-'+model,'chamber')
      await page.waitForSelector('#fps:visible')
      await page.waitForFunction(()=>document.querySelector('#fps').textContent.includes('.') )
      console.log('Measured',model,await page.textContent('#fps'))
      if(await page.getAttribute('meta[name="version"]','content')==='v0.5')
        await page.waitForSelector('#primary.locked + #secondary.locked',{timeout:6000})
      const session=await page.context().newCDPSession(page)
      const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
      const centre=async (selector,id)=>{
        const r=await page.locator(selector).boundingBox()
        return {x:r.x+r.width/2,y:r.y+r.height/2,id}
      }
      const walk=await centre('#walk',1), look=await centre('#look',2)
      await page.evaluate(()=>{
        window.inputs=[]
        for(const type of ['keydown','keyup','mousemove','mousedown','mouseup'])
          document.querySelector('canvas').addEventListener(type,e=>{
            const value=type==='mousemove'?e.movementX:(e.code??e.button)
            window.inputs.push(type+':'+value)
          })
      })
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
      assert(inputs.some(i=>i.startsWith('mousemove:')&&Number(i.split(':')[1])>0))
      for(const event of ['keydown:KeyW','keyup:KeyW','keyup:ControlLeft','keyup:KeyE','keyup:Space','mousedown:0','mouseup:0','mousedown:2','mouseup:2'])assert(inputs.includes(event),event)
      await snap(model+'-moved')
      const gear=await centre('#adjust',1)
      await page.touchscreen.tap(gear.x,gear.y)
      await page.tap('[data-key="curve"]')
      await page.locator('#white').fill('8000')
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
      await snap(model+'-flat')
      await page.tap('#crt')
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
  await mobileOptions()
  await testInput(browser,'http://127.0.0.1:'+server.address().port+'/')
  if(!process.argv.includes('--options')){
    if (!process.argv.includes('--mobile')) for (const model of ['A500','A1200']) await run(model)
    await mobile()
  }
} finally {
  await browser.close()
  server.close()
}
