import {bootAmiga} from './amiga.js?v=5'
import {testCard} from './crt.js?v=2'
import {sticks} from './sticks.js?v=8'
import {monitor} from './status.js?v=7'
import {gamepad} from './gamepad.js'
import {checkpointControls} from './checkpoints.js'
import {cacheRoom} from './room.js'

const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const address=new URL(location.href)
const webBuild='__WEB_BUILD__'
// Older installed pages can pick up a new player.js before the HTML.
// Refresh only at startup and only once. Never reload a running Amiga.
if($('#controls-options'))startPlayer()
else if(address.searchParams.get('web')!==webBuild){
  address.searchParams.set('web',webBuild)
  location.replace(address.href)
}else $('#progress').textContent='Player update incomplete. Reopen the page.'

function startPlayer(){
  const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
  const canvas=$('#frame canvas'),game=$('#game'),controller=$('#controller'),restart=$('#restart')
  const compare=address.searchParams.get('fps')==='1'
  const engineName=()=>({native:'Native',accelerated:'Helper',standard:'Standard'})[canvas.dataset.engine]
  const desktop=document.body.classList.contains('desktop')
  const defaultModel=desktop&&!address.pathname.endsWith('mobile.html')?'A500':'A1200'
  const model=['A1200','A500'].includes(address.searchParams.get('model'))?address.searchParams.get('model'):defaultModel
  const next=model==='A1200'?'A500':'A1200'
  const version=$('meta[name="version"]').content
  const portrait=matchMedia('(orientation:portrait)')
  const rotate=()=>!desktop&&portrait.matches
  // Phones often open upright. Share the welcome copy and links with the rotation prompt.
  if(!desktop&&$('#welcome .intro')){
    $('#rotate strong').after($('#welcome .intro').cloneNode(true))
    for(const el of all('#welcome .project-links,#welcome .install-tip'))$('#rotate').append(el.cloneNode(true))
  }
  let core, running=false, paused=false, tuning=false, keying=false, typing=false, timer, mouseClock
  const aim=$('#sensitivity'),walk=$('#walk-sensitivity'),pad=$('#trackpad-sensitivity')
  // A 100% swipe now sends 2.5 mouse counts per CSS pixel, the old 250%.
  const padScale=2.5
  const sliders=new Map([[aim,'amiga.touch.aim.v1'],[walk,'amiga.touch.walk.v1'],[pad,'amiga.touch.trackpad.v2']])
  const fpsKey='amiga.touch.fps.v1'
  const saved=new Map()
  let showFPS=false,warnedStorage=false
  function remember(key,value){
    try{localStorage.setItem(key,value)}
    catch{
      if(!warnedStorage)flash('Storage unavailable · Settings last until you reload',3200)
      warnedStorage=true
    }
  }
  function sensitivity(slider,save=true){
    saved.set(slider,slider.valueAsNumber)
    const label=slider.value+'%'
    slider.previousElementSibling.textContent=label
    slider.setAttribute('aria-valuetext',label)
    if(save)remember(sliders.get(slider),slider.value)
  }
  for(const [slider,key] of sliders){
    let value=Number(slider.defaultValue)
    try{
      const raw=localStorage.getItem(key)
      const stored=slider===pad&&raw===null
        ? Number(localStorage.getItem('amiga.touch.trackpad.v1'))/padScale
        : Number(raw)
      if(stored>=Number(slider.min)&&stored<=Number(slider.max)&&stored%Number(slider.step)===0)value=stored
    }catch{}
    slider.value=value
    sensitivity(slider,false)
    slider.oninput=()=>sensitivity(slider)
  }
  try {
    showFPS=localStorage.getItem(fpsKey)==='true'
  } catch {}
  if(compare)showFPS=true
  const ready=()=>running&&!paused&&!tuning&&!keying&&!typing
  // Touch always uses relative motion. The right stick belongs to gamepads.
  const input=sticks(canvas,ready,unlock,()=>saved.get(aim)/100,()=>saved.get(walk),
    ()=>saved.get(pad)*padScale/100,()=>mouseClock())
  function unlock(){
    if(!tuning)canvas.focus({preventScroll:true})
    const audio=core?.playerGain?.context
    if(audio&&audio.state!=='running')audio.resume().catch(()=>{})
  }
  // Reuse the phone controls for settings and disks. Hide them when captured
  // or idle on a desktop. Keyboard focus can always bring the controls back.
  let hideTimer
  function reveal(){
    if(!desktop)return
    clearTimeout(hideTimer)
    const locked=document.pointerLockElement===canvas
    game.classList.toggle('quiet',locked)
    if(locked||!ready())return
    hideTimer=setTimeout(()=>{
      if(!game.querySelector('button:hover,button:focus-visible,a:focus-visible'))game.classList.add('quiet')
    },2400)
  }
  if(desktop){
    for(const el of all('.aga-only'))el.hidden=model!=='A1200'
    // Desktop has no touch surface. Show both controller sliders together.
    $('#pad-help').before(aim.parentElement)
    $('#help').onclick=()=>show($('#guide'))
    $('#guide-back').onclick=()=>$('#guide').close()
    document.addEventListener('pointerlockchange',reveal)
    window.addEventListener('pointermove',e=>{
      if(!document.pointerLockElement&&e.isTrusted)reveal()
    })
    game.addEventListener('focusin',reveal)
    canvas.addEventListener('pointerdown',e=>{
      if(!ready())return
      unlock()
      if(e.pointerType==='mouse'&&!document.pointerLockElement)
        canvas.requestPointerLock?.()?.catch(()=>flash('Click again to capture the mouse'))
    })
  }
  function flash(message,duration=1600){
    const note=$('#feedback')
    note.textContent=message
    note.classList.add('live')
    clearTimeout(timer)
    timer=setTimeout(()=>note.classList.remove('live'),duration)
  }
  function syncPause(){
    const stop=!!$('dialog[open]')||rotate()||document.hidden
    if(!running||stop===paused)return
    input.reset()
    paused=stop
    if(stop){
      if(document.pointerLockElement)document.exitPointerLock()
      core.pauseMainLoop()
    }else {core.resumeMainLoop();unlock()}
    reveal()
  }
  portrait.addEventListener('change',syncPause)
  document.addEventListener('visibilitychange',syncPause)
  for(const dialog of all('dialog')){
    dialog.addEventListener('close',syncPause)
    // A slider drag that ends off the panel must not dismiss the dialog.
    let beganOutside=false
    function outside(e){
      const r=dialog.getBoundingClientRect()
      return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom)
    }
    dialog.addEventListener('pointerdown',e=>{beganOutside=outside(e)})
    dialog.addEventListener('click',e=>{
      if(beganOutside&&outside(e)){
        e.preventDefault()
        e.stopPropagation()
        dialog.close()
      }
      beganOutside=false
    })
  }
  function show(dialog){dialog.showModal();syncPause()}
  document.oncontextmenu=e=>e.preventDefault()
  $('#spec').textContent=model+' · '+(model==='A500'?'OCS':'AGA')+' · '+version
  $('#boot').textContent='Play on '+model
  for(const el of all('.running'))el.textContent='Running '+model
  $('#quick-switch strong').textContent='Switch to '+next
  $('#restart-title').textContent='Switch to '+next+'?'
  $('#restart-copy').textContent='This will restart the Amiga from Disk 1. Any unsaved progress will be lost.'
  $('#confirm-switch').textContent='Restart as '+next
  $('#quick-switch').onclick=()=>show(restart)
  $('#cancel-switch').onclick=()=>restart.close()
  $('#confirm-switch').onclick=()=>{
    address.searchParams.set('model',next)
    address.searchParams.set('boot','1')
    location.replace(address.href)
  }
  const defaults={bezel:true,fx:true,curve:true,saturation:112,white:6500,mask:24,profile:'slot'}
  const storageKey='amiga.touch.display.v1'
  let settings={...defaults},lastMode={bezel:true,fx:true},picture,preview
  try{Object.assign(settings,JSON.parse(localStorage.getItem(storageKey)))}catch{}
  function display(save=true){
    const {bezel,fx,profile}=settings
    game.classList.toggle('crt',bezel)
    game.classList.toggle('filtered',fx)
    picture?.(settings)
    if(tuning)preview?.show(settings)
    pressed($('#crt'),bezel||fx)
    for(const b of all('[data-key]'))pressed(b,settings[b.dataset.key])
    $('[data-key="curve"]').disabled=!fx
    for(const b of all('[data-profile]')){
      b.disabled=!fx
      pressed(b,profile===b.dataset.profile)
    }
    for(const el of all('#crt-options input')){
      el.disabled=!fx
      el.value=settings[el.id]
      el.previousElementSibling.textContent=el.value+(el.id==='white'?' K':'%')
    }
    if(save)remember(storageKey,JSON.stringify(settings))
  }
  $('#reset').onclick=()=>{settings={...defaults};display()}
  $('#crt').onclick=()=>{
    if(settings.fx||settings.bezel){
      lastMode={fx:settings.fx,bezel:settings.bezel}
      settings.fx=settings.bezel=false
    }else Object.assign(settings,lastMode)
    display()
    if(desktop&&ready())unlock()
  }
  for(const b of all('[data-key]'))b.onclick=()=>{
    const k=b.dataset.key
    settings[k]=!settings[k]
    display()
  }
  for(const b of all('[data-profile]'))b.onclick=()=>{
    settings.profile=b.dataset.profile
    display()
    if(settings.mask===0)flash('Raise Mask above 0% to see the pattern')
  }
  for(const el of all('#crt-options input'))el.oninput=()=>{settings[el.id]=el.valueAsNumber;display()}
  display(false)
  if(!desktop)cacheRoom(game,$('#frame'))
  $('#aim-default').onclick=()=>{
    for(const slider of [walk,desktop?aim:pad]){
      slider.value=slider.defaultValue
      sensitivity(slider)
    }
  }
  pressed($('#fps-toggle'),showFPS)
  $('#fps-toggle').onclick=()=>{
    showFPS=!showFPS
    pressed($('#fps-toggle'),showFPS)
    if(!compare)remember(fpsKey,String(showFPS))
  }
  $('#web-build').textContent=webBuild==='local'?'Local build':'Web build #'+webBuild
  const buildStatus=$('#build-status')
  // Check only when opening Options. Never interrupt a game to apply an update.
  let buildCheck
  async function checkBuild(){
    if(webBuild==='local')return
    buildStatus.textContent=''
    buildCheck?.abort()
    const request=new AbortController()
    buildCheck=request
    const timeout=setTimeout(()=>request.abort(),5000)
    try{
      const response=await fetch('build.txt?check='+Date.now(),{cache:'no-store',signal:request.signal})
      if(!response.ok)return
      const live=(await response.text()).trim()
      if(request.signal.aborted||!/^\d+(?:\.\d+)?$/.test(live))return
      const update=live.localeCompare(webBuild,'en',{numeric:true})>0
      buildStatus.classList.toggle('update',update)
      if(live===webBuild)buildStatus.textContent='Current'
      else if(update)buildStatus.textContent='#'+live+' available'
    }catch{
      // Offline or closed. The running build is still known.
    }finally{clearTimeout(timeout)}
  }
  // Each control takes effect as it changes. All exits just close the panels.
  function tune(on){
    input.reset()
    if(on){
      if(document.pointerLockElement)document.exitPointerLock()
      if(!running&&!$('#boot').disabled){
        preview??=testCard($('#welcome'))
        preview.show(settings)
      }
      $('#engine-info').textContent='PUAE · PAL · 50 Hz'+(running?' · '+engineName():'')
      checkBuild()
    }else{
      preview?.hide()
      buildCheck?.abort()
    }
    tuning=on
    document.body.classList.toggle('tuning',on)
    $('#adjust').setAttribute('aria-expanded',String(on))
    $('#frame').inert=on
    if(!on&&running)unlock()
    reveal()
  }
  $('#adjust').onclick=()=>tune(!tuning)
  game.addEventListener('click',e=>{
    if(tuning&&!e.target.closest('aside'))tune(false)
  },true)
  $('#pad-help').onclick=()=>show(controller)
  $('#pad-back').onclick=()=>controller.close()
  controller.addEventListener('close',()=>{
    $('#pad-help').focus({preventScroll:true})
  })

  // Swap the controls beside the Amiga, leaving its picture completely still.
  function keypad(on){
    input.reset()
    keying=on
    document.body.classList.toggle('keying',on)
    $('#keys').setAttribute('aria-expanded',String(on))
    if(!on)moreKeys(false)
    if(running)unlock()
    reveal()
  }
  const codeDialog=$('#code-entry'),field=$('#checkpoint-code')
  let loadingCode=false
  canvas.addEventListener('keydown',e=>{loadingCode=e.code==='KeyL'})
  function key(code){
    if(!running||paused||tuning||typing)return
    if(code==='KeyC'&&loadingCode){
      // Focus synchronously inside the tap so Safari can open its number pad.
      field.value=''
      $('#submit-code').disabled=true
      show(codeDialog)
      field.focus({preventScroll:true})
      return
    }
    unlock()
    input.pulse(code)
  }
  field.oninput=()=>{
    field.value=field.value.replace(/\D/g,'').slice(0,4)
    $('#submit-code').disabled=field.value.length!==4
  }
  $('#cancel-code').onclick=()=>codeDialog.close()
  codeDialog.querySelector('form').onsubmit=async event=>{
    event.preventDefault()
    const code=field.value
    if(typing||!/^\d{4}$/.test(code))return
    codeDialog.close()
    syncPause()
    typing=true
    game.inert=true
    try{
      // Pace input by emulated PAL frames. Adjacent equal digits must have
      // a real key-up interval, including on slower phones.
      const waitFrames=async count=>{
        const start=core._get_current_frame_count(),deadline=performance.now()+3000
        while(core._get_current_frame_count()-start<count){
          if(paused||document.hidden||performance.now()>deadline)throw Error()
          await new Promise(resolve=>setTimeout(resolve,16))
        }
      }
      for(const key of ['KeyC',...Array.from(code,n=>'Digit'+n),'Enter']){
        input.hold(key)
        await waitFrames(5)
        input.lift(key,0)
        await waitFrames(4)
      }
    }catch{
      input.reset()
      flash('Entry interrupted · Check the code and try again')
    }finally{
      typing=false
      game.inert=false
      if(!paused)unlock()
    }
  }
  $('#escape').onclick=()=>{
    input.reset()
    key('Escape')
  }
  $('#keys').onclick=()=>keypad(!keying)
  function addKey(parent,code,label,title){
    const b=document.createElement('button')
    b.textContent=label
    b.dataset.keycode=code
    if(title){
      b.title=title
      b.setAttribute('aria-label',title)
    }
    b.onclick=()=>key(code)
    $(parent).append(b)
  }
  function characters(parent,letters){
    for(const c of letters)addKey(parent,(/\d/.test(c)?'Digit':'Key')+c,c)
  }
  function moreKeys(on){
    $('#navigation').hidden=$('#slot-keys').hidden=$('#letters').hidden=on
    $('#digits').hidden=!on
    $('#bank').textContent=on?'ABC':'More'
    $('#bank').setAttribute('aria-expanded',String(on))
    $('#other-keys').hidden=!on
  }
  addKey('#navigation','F1','F1')
  characters('#navigation',version==='v0.52'?'WADS':'WS')
  characters('#slot-keys','123')
  addKey('#navigation','Enter','↵ Enter','Enter')
  characters('#digits','123456789')
  addKey('#digits','Backspace','⌫','Backspace')
  addKey('#digits','Digit0','0')
  addKey('#digits','Enter','↵','Enter')
  characters('#letters','LCRQYMOPGT')
  characters('#other-keys','HFV')
  addKey('#other-keys','Tab','Tab')
  if(model==='A1200')addKey('#other-keys','F3','F3')
  $('#bank').onclick=()=>moreKeys($('#other-keys').hidden)
  window.addEventListener('keydown',e=>{
    if(!e.isTrusted||e.code!=='Escape'||$('dialog[open]')||!tuning)return
    e.preventDefault()
    e.stopImmediatePropagation()
    tune(false)
  },true)
  const syncSlots=checkpointControls(model,{show,flash,started:()=>running})
  const fullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
  const appMode=matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)')
  const standalone=()=>navigator.standalone||appMode.matches
  const tips=all('.install-tip'),hideTip=$('#hide-install-tip')
  const tipKey='amiga.portal.hideInstallTip'
  let tipHidden=false
  function installStatus(){
    const visible=!desktop&&!tipHidden&&!standalone()&&!fullscreen()&&!running&&!$('#boot').disabled
    for(const tip of tips)tip.hidden=!visible
    if(hideTip)hideTip.hidden=!visible
  }
  if(!desktop&&tips.length){
    $('#install-ios').hidden=!ios
    $('#install-browser').hidden=ios
    for(const tip of tips)tip.onclick=()=>show($('#install'))
    try{tipHidden=localStorage.getItem(tipKey)==='true'}catch{}
    const dismissTip=()=>{tipHidden=true;installStatus()}
    hideTip.onclick=()=>{
      $('#install').close()
      dismissTip()
      remember(tipKey,'true')
    }
    // A normal browser tab can coexist with the installed app. Only the
    // player's own manifest is listed in related_applications.
    window.addEventListener('appinstalled',dismissTip)
    async function checkInstalledApp(){
      try{
        const apps=await navigator.getInstalledRelatedApps()
        if(apps.some(app=>app.platform==='webapp'))dismissTip()
      }catch{} // This check is optional and can be blocked in embedded browsers.
    }
    if(!tipHidden&&!standalone()&&navigator.getInstalledRelatedApps)checkInstalledApp()
  }
  const expand=$('#expand')
  function fullscreenStatus(){
    installStatus()
    expand.hidden=standalone()&&!fullscreen()
    const label=fullscreen()?'Exit full screen':'Full screen'
    expand.setAttribute('aria-label',label)
    $('#expand use').setAttribute('href',fullscreen()?'#shrink':'#corners')
    reveal()
    if(desktop&&ready())unlock()
  }
  function fullscreenHelp(){
    if(ios)show($('#install'))
    else flash('Full screen blocked by browser')
  }
  $('#close-install').onclick=()=>$('#install').close()
  expand.onclick=async()=>{
    const root=document.documentElement
    try{
      if(fullscreen())await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
      else if(document.fullscreenEnabled&&root.requestFullscreen)await root.requestFullscreen()
      else if(document.webkitFullscreenEnabled&&root.webkitRequestFullscreen)root.webkitRequestFullscreen()
      else fullscreenHelp()
    }catch{fullscreenHelp()}
  }
  for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,fullscreenStatus)
  appMode.addEventListener('change',fullscreenStatus)
  document.addEventListener('webkitfullscreenerror',fullscreenHelp)
  fullscreenStatus()
  for(const b of all('[data-disk]'))b.onclick=()=>{
    if(!running)return
    const i=Number(b.dataset.disk)-1
    if(core._get_current_disk()!==i)core._set_current_disk(i)
    if(core._get_current_disk()!==i)return flash('Disk change failed')
    for(const btn of all('[data-disk]'))pressed(btn,b===btn)
    unlock()
    flash('DF0 · Disk '+(i+1))
  }
  function fail(error){
    console.error(error)
    running=false
    $('#welcome').hidden=false
    $('#progress').textContent='Unable to start. Check WebGL and your connection.'
    $('#boot').disabled=false
    $('#boot').textContent='Reload'
    $('#boot').onclick=()=>location.reload()
  }
  async function start(){
    preview?.dispose()
    preview=null
    $('#boot').disabled=true
    installStatus()
    $('#boot').textContent='Loading…'
    $('#progress').textContent='AROS Kickstart · Loading three disks'
    await bootAmiga({model,version,canvas,fail,progress:$('#progress'),
      onBoot(runtime){core=runtime;$('#boot').textContent='Booting '+model},
      ready(updatePicture){
        picture=updatePicture
        picture?.(settings)
        running=true
        $('#welcome').hidden=true
        for(const b of all('[data-disk],#escape,#keys'))b.disabled=false
        unlock()
        syncPause()
        reveal()
        mouseClock=monitor({core,model,version,enabled:()=>showFPS,active:()=>running&&!paused,syncSlots,
          prefix:compare?engineName()+' · ':'',
          bezel:()=>settings.bezel,crt:()=>settings.fx,notify:flash})
      }
    })
  }
  $('#boot').onclick=()=>start().catch(fail)
  gamepad(input,{ready,notify:flash,menu(){
    if(rotate()||typing)return
    if(controller.open)return $('#pad-back').click()
    if(!$('dialog[open]')&&running)$('#adjust').click()
  }})
  if(address.searchParams.get('boot')==='1'){
    address.searchParams.delete('boot')
    history.replaceState(null,'',address.href)
    $('#boot').click()
  }
}
