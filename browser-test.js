import { readFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'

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
  // The cyan Enter key moved towards the centre when the shortcut list
  // was hidden. Keep the old position for deployments of the v0.5 disks.
  const title = stage === 'title'
  const oldTitle = title && await page.getAttribute('meta[name="version"]','content') === 'v0.5'
  const enter = oldTitle ? [.06,.82,.165,.91] : [.235,.82,.34,.91]
  const [left,top,right,bottom] = title ? enter : [.35,.075,.65,.17]
  while (Date.now() < deadline) {
    await page.waitForTimeout(1000)
    const {width,height,data} = PNG.sync.read(await page.locator('#frame canvas').screenshot())
    let count = 0, total = 0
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

export {browser, server, waitForScreen}
