import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'

const types = { html:'text/html', css:'text/css', js:'text/javascript', wasm:'application/wasm',
  jpg:'image/jpeg', webp:'image/webp' }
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
try {
  for (const model of ['A500','A1200']) await run(model)
} finally {
  await browser.close()
  server.close()
}
