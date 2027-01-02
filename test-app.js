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
          self:manifest.related_applications.some(a=>a.platform==='webapp'&&new URL(a.url,manifestURL).href===manifestURL),
          apple:await sizes([...document.querySelectorAll('link[rel="apple-touch-icon"]')]),
          tabs:await sizes([...document.querySelectorAll('link[rel="icon"]')]),
          icons:await sizes(manifest.icons)
        }
      })
      assert.deepEqual(app,{names:Array(5).fill('Amiga Portal'),start:base+'play/mobile.html',
        scope:base,display:'standalone',self:true,apple:[180],tabs:[32,48],icons:[192,512]})
      if(path){
        assert.equal(await page.getAttribute('script[type=module]','src'),'player.js?web='+build)
        const welcome=page.locator('#welcome')
        assert.equal(await page.textContent('#boot'),path==='play/'?'Play on A500':'Play on A1200')
        assert(await page.isHidden('#welcome .install-tip'),'No mobile install offer on desktop')
        if(await page.getAttribute('meta[name="version"]','content')==='v0.52'){
          assert.match(await page.innerText('#title-tip'),/Enter to start or F1 to select a level/)
        }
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
    assert.equal(await page.textContent('#boot'),'Play on A500')
    console.log('Passed Amiga Portal install names, launch URL, five icons and web build',build)
  }finally{await page.close()}
  await testInstallTip(browser,base)
}

async function testInstallTip(browser,base){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    userAgent:'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'})
  page.setDefaultTimeout(6000)
  const url=base+'play/mobile.html?model=A500'
  try{
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'getInstalledRelatedApps',{value:async()=>{
        if(location.hash==='#blocked')throw Error('Browser blocked the check')
        return location.hash==='#installed'?[{platform:'webapp'}]:[]
      }})
    })
    await page.goto(url+'&check=1#installed')
    assert(await page.isHidden('#rotate .install-tip'))
    await page.goto(url+'&check=2#blocked')
    await page.tap('#rotate .install-tip')
    assert(await page.isVisible('#install-browser'))
    assert(await page.isHidden('#install-ios'))
    await page.tap('#close-install')
    await page.setViewportSize({width:844,height:390})
    assert.equal(await page.textContent('#boot'),'Play on A500')
    await page.tap('#welcome .install-tip',{trial:true})
    await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
    assert(await page.isHidden('#welcome .install-tip'))
    await page.goto(url)
    await page.tap('#welcome .install-tip')
    await page.tap('#hide-install-tip')
    await page.reload()
    assert(await page.isHidden('#welcome .install-tip'))
    assert(await page.isEnabled('#boot'))
    console.log('Passed portrait and landscape install help, detection and dismissal')
  }finally{await page.close()}
}
