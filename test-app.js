import assert from 'node:assert/strict'

// Check both install sources and the original launch URL. Decode each image
// as the browser does so a missing or mis-sized icon fails before publishing.
export async function testApp(browser,base){
  const page=await browser.newPage()
  try{
    const build=(await (await page.request.get(base+'play/build.txt')).text()).trim()
    assert.match(build,/^(?:local|[1-9]\d*(?:\.[1-9]\d*)?)$/)
    if(process.env.GITHUB_RUN_NUMBER)assert.equal(build.split('.')[0],process.env.GITHUB_RUN_NUMBER)
    for(const path of ['', 'play/', 'play/mobile.html']){
      await page.goto(base+path)
      const app=await page.evaluate(async()=>{
        const manifestURL=document.querySelector('link[rel="manifest"]').href
        const manifest=await (await fetch(manifestURL)).json()
        const sizes=async icons=>Promise.all(icons.map(async icon=>{
          const img=new Image()
          img.src=icon.href||new URL(icon.src,manifestURL).href
          await img.decode()
          if(img.naturalWidth+'x'+img.naturalHeight!==String(icon.sizes))throw Error(img.src)
          return img.naturalWidth
        }))
        return {
          names:[document.title,document.querySelector('meta[name="application-name"]').content,
            document.querySelector('meta[name="apple-mobile-web-app-title"]').content,
            manifest.name,manifest.short_name],
          start:new URL(manifest.start_url,manifestURL).href,
          scope:new URL(manifest.scope,manifestURL).href,display:manifest.display,
          apple:await sizes([...document.querySelectorAll('link[rel="apple-touch-icon"]')]),
          tabs:await sizes([...document.querySelectorAll('link[rel="icon"]')]),
          icons:await sizes(manifest.icons)
        }
      })
      assert.deepEqual(app,{names:Array(5).fill('Amiga Portal'),start:base+'play/mobile.html',
        scope:base,display:'standalone',apple:[180],tabs:[32,48],icons:[192,512]})
      if(path){
        assert.equal(await page.getAttribute('script[type=module]','src'),'player.js?web='+build)
        const welcome=page.locator('#welcome')
        assert.match(await welcome.innerText(),/demake of Portal for the\s+stock Amiga 500 and Amiga 1200/)
        for(const [name,href] of [
          ['YouTube playlist','https://www.youtube.com/watch?v=NUX2wzsH-o4&list=PLE7UmIk9U_nM'],
          ['Project page','https://horatioconkerhead.github.io/portal-amiga-public/']
        ]){
          const link=welcome.getByRole('link',{name})
          assert(await link.isVisible())
          assert.equal(await link.getAttribute('href'),href)
          assert.equal(await link.getAttribute('target'),'_blank')
          assert.match(await link.getAttribute('rel'),/\bnoopener\b/)
        }
        await page.click('#adjust')
        assert(await page.isVisible('#web-build'))
        assert.equal(await page.textContent('#web-build'),build==='local'?'Local build':'Web build #'+build)
        if(build!=='local')await page.waitForSelector('#build-status:text-is("Current")',{timeout:5000})
      }
    }
    // An installed app may get fresh JS with an old cached player page.
    // The one-time refresh must keep the chosen machine and avoid a boot loop.
    const cached=base+'play/mobile.html?model=A500&build=stale'
    const current=cached+'&web='+build
    await page.route(cached,route=>route.fulfill({contentType:'text/html',
      body:'<p id="progress"></p><script type="module" src="player.js?web=old"></script>'}))
    await Promise.all([page.waitForURL(current),page.goto(cached,{waitUntil:'commit'})])
    await page.waitForSelector('#controls-options',{state:'attached'})
    await page.click('#adjust')
    assert.equal(await page.textContent('#web-build'),build==='local'?'Local build':'Web build #'+build)
    assert.equal(await page.textContent('#quick-switch .running'),'Running A500')
    console.log('Passed Amiga Portal install names, launch URL, five icons and web build',build)
  }finally{await page.close()}
}
