import assert from 'node:assert/strict'
import {PNG} from 'pngjs'

// Average the backing pixels in each CSS pixel. A one-pixel RGB pattern
// can be distinct at full resolution and vanish completely at phone size.
function atDisplaySize(png,scale){
  if(scale===1)return png
  const width=png.width/scale,height=png.height/scale
  const data=new Float32Array(width*height*4)
  for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++){
    const from=4*(y*png.width+x)
    const to=4*(Math.floor(y/scale)*width+Math.floor(x/scale))
    for(let k=0;k<3;k++)data[to+k]+=png.data[from+k]/(scale*scale)
  }
  return {width,height,data}
}

// Read the same neutral patch of the PAL test card for every setting.
// Remove the unmasked image before checking the texture, so curved
// scanlines alone cannot make two identical masks pass.
function measure(image,base){
  const {data,width,height}=image
  assert.equal(base.data.length,data.length)
  let mean=0,horizontal=0,vertical=0
  const change=i=>data[i]-base.data[i]
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=4*(y*width+x)
    mean+=.213*change(i)+.715*change(i+1)+.072*change(i+2)
    for(let j=i;j<i+3;j++){
      if(x)horizontal+=Math.abs(change(j)-change(j-4))
      if(y)vertical+=Math.abs(change(j)-change(j-4*width))
    }
  }
  return {brightness:mean/(width*height),dx:horizontal/(3*(width-1)*height),
    dy:vertical/(3*width*(height-1))}
}

export async function testCRT(browser,baseURL){
  for(const [phone,scale] of [[false,1],[true,1],[true,3]]){
    const page=await browser.newPage(phone
      ?{viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:scale}
      :{viewport:{width:1440,height:800}})
    try{
      // Chrome's mobile emulation may expose a 1x device pixel box even at
      // DPR 3. Exercise the WebKit sizing path used on high-density phones.
      if(scale===3)await page.addInitScript(()=>{
        Object.defineProperty(ResizeObserverEntry.prototype,'devicePixelContentBoxSize',{get:()=>undefined})
      })
      await page.goto(baseURL+'play/'+(phone?'mobile.html':''))
      await page.click('#adjust')
      await page.waitForFunction(()=>{
        const gl=document.querySelector('#welcome canvas')?.getContext('webgl2')
        return gl?.getParameter(gl.CURRENT_PROGRAM)&&gl.canvas.width>320
      },null,{timeout:6500})
      const {x,y,width,height}=await page.locator('#frame').boundingBox()
      const clip={x:Math.round(x+width/2)-9,y:Math.round(y+height*.65)-16,width:18,height:32}
      async function sample(profile,strength){
        await page.click('[data-profile='+profile+']')
        await page.fill('#mask',String(strength))
        const image=PNG.sync.read(await page.screenshot({clip,scale:'device'}))
        assert.equal(image.width,clip.width*scale)
        assert.equal(image.height,clip.height*scale)
        return atDisplaySize(image,scale)
      }
      const off=await sample('slot',0)
      assert.deepEqual((await sample('grille',0)).data,off.data,'Mask zero should be clear')
      assert.match(await page.textContent('#feedback'),/above 0%/)
      let lastSlot=0,lastGrille=0
      for(const strength of [24,100]){
        const slot=measure(await sample('slot',strength),off)
        const grille=measure(await sample('grille',strength),off)
        const detail=JSON.stringify({phone,scale,strength,slot,grille})
        assert(Math.abs(slot.brightness)<2&&Math.abs(grille.brightness)<2,'Mask changes brightness '+detail)
        assert(slot.dy>lastSlot+3&&slot.dy>grille.dy*2,'Missing slot breaks '+detail)
        assert(grille.dx>lastGrille+5&&grille.dx>grille.dy*3,'Missing vertical grille '+detail)
        lastSlot=slot.dy
        lastGrille=grille.dx
      }
      await page.mouse.click(x+width/2,y+height/2)
      assert.equal(await page.locator('#welcome canvas').count(),0)
      assert(await page.isVisible('#boot'))
    }finally{await page.close()}
  }
  console.log('Passed rendered 1084S slots, grille stripes and mask brightness on desktop and 1x/3x phones')
}
