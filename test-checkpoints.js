import assert from 'node:assert/strict'

// The real ADF round trip is in smoke.js. Use a small synthetic CP1 menu
// here to exercise storage failures and repeated digits deterministically.
export async function testCheckpoints(browser,base){
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  const tap=s=>page.tap(s)
  const key=code=>tap('.keypad [data-keycode="'+code+'"]:visible')
  try{
    await page.route('**/amiga.js*',route=>route.fulfill({contentType:'text/javascript',body:`
      export function bootAmiga({onBoot,ready}){
        onBoot({
          pauseMainLoop(){},resumeMainLoop(){},
          EmulatorJSGetMemoryData:()=>window.ram,
          _get_current_frame_count:()=>Math.floor(performance.now()/20)
        })
        ready()
      }`}))
    await page.goto(base+'play/mobile.html')
    await page.evaluate(()=>{
      window.ram=new Uint8Array(0x200000)
      const mem=new DataView(ram.buffer)
      const menu=0x18f7a0
      mem.setUint32(0x72a90,menu)
      // Start with a mismatched header. The browser must write nothing.
      mem.setUint32(menu+4,0x60000838)
      mem.setUint32(menu+8,0x60000a4e)
      mem.setUint32(menu+12,0x4350312e)
      mem.setUint32(menu+16,menu-0x4a00)
      // Exercise a relocated table at neither published disk's offset.
      for(let i=0;i<37;i++)ram.set(new TextEncoder().encode(String(i+1).padStart(4,'0')),menu+4056+i*5)
      localStorage.setItem('amiga.portal.checkpoint.v1.1','0003')
      localStorage.setItem('amiga.portal.checkpoint.v1.2','invalid')
      localStorage.setItem('amiga.portal.checkpoint.v1.3','9999')
      window.initial=ram.slice()
      window.events=[]
      for(const name of ['keydown','keyup'])
        document.querySelector('#frame canvas').addEventListener(name,e=>events.push([e.type,e.code]))
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}})
    })
    await tap('#boot')
    await tap('#keys')
    assert(await page.evaluate(()=>ram.every((v,i)=>v===initial[i])))
    await page.evaluate(()=>{
      new DataView(ram.buffer).setUint32(0x18f7a0,0x60000920)
      initial.set(ram.subarray(0x18f7a0,0x18f7a4),0x18f7a0)
    })
    await page.waitForFunction(()=>ram[0x72a96]===3)
    assert(await page.evaluate(()=>ram.every((v,i)=>v===initial[i]||i===0x72a96)))
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('amiga.portal.checkpoint'))throw new DOMException('Full','QuotaExceededError')
        return set.call(this,key,value)
      }
      ram[0x72a95]=ram[0x72a96]=2
      ram[0x72a99]=1
    })
    await page.waitForSelector('#save-note:text-is("Session only")')
    assert.equal(await page.evaluate(()=>localStorage.getItem('amiga.portal.checkpoint.v1.1')),'0003')
    await tap('#saves')
    assert.match(await page.textContent('#saved-codes li:first-child'),/Session only.*0002/)
    await tap('#copy-codes')
    assert.match(await page.evaluate(()=>window.copied),/Slot 1 · 0002/)
    await tap('#saves-back')
    await key('KeyW')
    await key('KeyS')
    await key('KeyS')
    assert(await page.isVisible('#navigation'))
    await key('KeyL')
    await key('KeyC')
    assert.equal(await page.getAttribute('#checkpoint-code','inputmode'),'numeric')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'checkpoint-code')
    await page.keyboard.type('012')
    assert(await page.isDisabled('#submit-code'))
    await tap('#cancel-code')
    await key('KeyC')
    assert.equal(await page.inputValue('#checkpoint-code'),'')
    await page.keyboard.insertText('0011')
    await page.screenshot({path:'dist/checks/mobile-code.png'})
    await page.evaluate(()=>events.length=0)
    await tap('#submit-code')
    await page.waitForFunction(()=>!document.querySelector('#game').inert)
    const codes=['KeyC','Digit0','Digit0','Digit1','Digit1','Enter']
    assert.deepEqual(await page.evaluate(()=>events),codes.flatMap(code=>[['keydown',code],['keyup',code]]))
    assert.deepEqual(errors,[])
    console.log('Passed checkpoint guards, failed storage, code backup and numeric input')
  }finally{await page.close()}
}
