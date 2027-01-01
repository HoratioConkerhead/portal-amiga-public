import {bootAmiga} from './amiga.js?v=3'
import {sticks} from './sticks.js?v=7'
import {monitor} from './status.js?v=5'
import {gamepad} from './gamepad.js'
import {cacheRoom} from './room.js'

const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
const canvas=$('#frame canvas'),game=$('#game'),pause=$('#pause'),restart=$('#restart')
const address=new URL(location.href)
const compare=address.searchParams.get('fps')==='1'
const engineName=()=>({native:'Native',accelerated:'Helper',standard:'Standard'})[canvas.dataset.engine]
const desktop=document.body.classList.contains('desktop')
const defaultModel=desktop&&!address.pathname.endsWith('mobile.html')?'A500':'A1200'
const model=['A1200','A500'].includes(address.searchParams.get('model'))?address.searchParams.get('model'):defaultModel
const next=model==='A1200'?'A500':'A1200'
const version=$('meta[name="version"]').content
const portrait=matchMedia('(orientation:portrait)')
const rotate=()=>!desktop&&portrait.matches
let core, running=false, paused=false, sound=true, timer, mouseClock
const aim=$('#sensitivity'),walk=$('#walk-sensitivity'),pad=$('#trackpad-sensitivity')
// A 100% swipe now sends 2.5 mouse counts per CSS pixel, the old 250%.
const padScale=2.5
const sliders=new Map([[aim,'amiga.touch.aim.v1'],[walk,'amiga.touch.walk.v1'],[pad,'amiga.touch.trackpad.v2']])
const modeKey='amiga.touch.look.v1',fpsKey='amiga.touch.fps.v1'
const saved=new Map()
let mode=desktop?'stick':'trackpad',draftMode=mode,showFPS=false
for(const [slider,key] of sliders){
  let value=Number(slider.defaultValue)
  try{
    const raw=localStorage.getItem(key)
    const stored=slider===pad&&raw===null
      ? Number(localStorage.getItem('amiga.touch.trackpad.v1'))/padScale
      : Number(raw)
    if(stored>=Number(slider.min)&&stored<=Number(slider.max)&&stored%Number(slider.step)===0)value=stored
  }catch{}
  saved.set(slider,value)
}
try {
  if(localStorage.getItem(modeKey)==='stick')mode='stick'
  showFPS=localStorage.getItem(fpsKey)==='true'
} catch {}
if(compare)showFPS=true
const ready=()=>running&&!paused&&!document.body.classList.contains('tuning')
// A physical controller always uses the stick curve, even in touch trackpad mode.
const input=sticks(canvas,ready,unlock,()=>saved.get(aim)/100,()=>saved.get(walk),
  ()=>mode==='trackpad'?saved.get(pad)*padScale/100:0,()=>mouseClock())
function showAimControl(){
  const trackpad=mode==='trackpad'
  $('#look').classList.toggle('trackpad',trackpad)
  $('#look').setAttribute('aria-label',trackpad?'Swipe anywhere on the right half to aim':'Mouse look stick')
}
showAimControl()
function unlock(){
  canvas.focus({preventScroll:true})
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
  if(locked||!running||paused||document.body.classList.contains('tuning'))return
  hideTimer=setTimeout(()=>{
    if(!game.querySelector('button:hover,button:focus-visible,a:focus-visible'))game.classList.add('quiet')
  },2400)
}
if(desktop){
  for(const el of all('.aga-only'))el.hidden=model!=='A1200'
  $('label[for="walk-sensitivity"]').textContent='Walk stick'
  $('label[for="sensitivity"]').textContent='Aim stick'
  $('#escape').setAttribute('aria-label','Pause and options')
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
for(const el of all('.running'))el.textContent='Running '+model
for(const el of all('.tune .switch-model,#quick-switch strong'))el.textContent='Switch to '+next
$('#pause .switch-model span').textContent='Switch to '+next+' version'
$('#restart-title').textContent='Switch to '+next+'?'
$('#restart-copy').textContent='This will restart the Amiga from Disk 1. Any unsaved progress will be lost.'
$('#confirm-switch').textContent='Restart as '+next
for(const el of all('.switch-model'))el.onclick=()=>show(restart)
$('#cancel-switch').onclick=()=>restart.close()
$('#confirm-switch').onclick=()=>{
  address.searchParams.set('model',next)
  address.searchParams.set('boot','1')
  location.replace(address.href)
}
const defaults={bezel:true,fx:true,curve:true,saturation:112,white:6500,mask:24,profile:'slot'}
const storageKey='amiga.touch.display.v1'
let settings={...defaults},lastMode={bezel:true,fx:true},picture
try{Object.assign(settings,JSON.parse(localStorage.getItem(storageKey)))}catch{}
function display(){
  const {bezel,fx,profile}=settings
  game.classList.toggle('crt',bezel)
  game.classList.toggle('filtered',fx)
  picture?.(settings)
  pressed($('#crt'),bezel||fx)
  for(const b of all('[data-key]'))pressed(b,settings[b.dataset.key])
  $('[data-key="curve"]').disabled=!fx
  for(const b of all('[data-profile]')){
    b.disabled=!fx
    pressed(b,profile===b.dataset.profile)
  }
  for(const el of all('.tune input')){
    el.disabled=!fx
    el.value=settings[el.id]
    el.previousElementSibling.textContent=el.value+(el.id==='white'?' K':'%')
  }
  try{localStorage.setItem(storageKey,JSON.stringify(settings))}catch{}
}
function tune(on){
  input.reset()
  document.body.classList.toggle('tuning',on)
  const b=$('#adjust')
  b.setAttribute('aria-expanded',String(on))
  b.title=on?'Back to controls':'Display settings'
  b.setAttribute('aria-label',b.title)
  if(!on&&running)unlock()
  reveal()
}
$('#adjust').onclick=()=>tune(!document.body.classList.contains('tuning'))
$('#done').onclick=()=>tune(false)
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
for(const b of all('[data-profile]'))b.onclick=()=>{settings.profile=b.dataset.profile;display()}
for(const el of all('.tune input'))el.oninput=()=>{settings[el.id]=el.valueAsNumber;display()}
display()
if(!desktop)cacheRoom(game,$('#frame'))
function updateAim(){
  for(const button of all('[data-aim]'))pressed(button,button.dataset.aim===draftMode)
  pad.parentElement.hidden=draftMode!=='trackpad'
  aim.parentElement.hidden=draftMode!=='stick'
  for(const slider of sliders.keys()){
    const value=slider.value+'%'
    slider.previousElementSibling.textContent=value
    slider.setAttribute('aria-valuetext',value)
  }
  const changed=draftMode!==mode||[...saved].some(([slider,value])=>slider.valueAsNumber!==value)||
    $('#fps-toggle').getAttribute('aria-pressed')!==String(showFPS)||$('#sound').getAttribute('aria-pressed')!==String(sound)
  $('#resume').textContent=changed?'Save and resume':'Resume'
}
for(const slider of sliders.keys())slider.oninput=updateAim
for(const button of all('[data-aim]'))button.onclick=()=>{draftMode=button.dataset.aim;updateAim()}
$('#aim-default').onclick=()=>{
  for(const slider of sliders.keys())if(!slider.parentElement.hidden)slider.value=slider.defaultValue
  updateAim()
}
$('#fps-toggle').onclick=()=>{
  pressed($('#fps-toggle'),$('#fps-toggle').getAttribute('aria-pressed')!=='true')
  updateAim()
}
function panels(panel){
  for(const [id,button] of [['extra','keys'],['pad-guide','pad-help']]){
    const content=$('#'+id)
    content.hidden=panel!==id||!content.hidden
    $('#'+button).setAttribute('aria-expanded',String(!content.hidden))
  }
}
// An installed app can fetch the new script with a cached, older HTML page.
// Add the label here so it always belongs to the script that's running.
const webBuild='__WEB_BUILD__'
$('#pause-heading').insertAdjacentHTML('afterend',
  '<small class="build"><span id="web-build"></span> <span id="build-status" role="status"></span></small>')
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
pause.addEventListener('close',()=>buildCheck?.abort())
$('#escape').onclick=()=>{
  draftMode=mode
  for(const [slider,value] of saved)slider.value=value
  pressed($('#fps-toggle'),showFPS)
  pressed($('#sound'),sound)
  $('#engine-info').textContent='PUAE · PAL · 50 Hz'+(running?' · '+engineName():'')
  updateAim()
  panels(null)
  show(pause)
  checkBuild()
}
$('#resume').onclick=()=>{
  mode=draftMode
  for(const slider of sliders.keys())saved.set(slider,slider.valueAsNumber)
  showAimControl()
  showFPS=$('#fps-toggle').getAttribute('aria-pressed')==='true'
  try{
    if(!desktop)localStorage.setItem(modeKey,mode)
    for(const [slider,key] of sliders)if(!desktop||slider!==pad)localStorage.setItem(key,slider.value)
    if(!compare)localStorage.setItem(fpsKey,String(showFPS))
  }catch{}
  sound=$('#sound').getAttribute('aria-pressed')==='true'
  if(core?.playerGain)core.playerGain.gain.value=sound?1:0
  pause.close()
}
$('#keys').onclick=()=>panels('extra')
$('#pad-help').onclick=()=>panels('pad-guide')
function key(code){
  pause.close()
  syncPause()
  if(running&&!paused)input.pulse(code)
}
$('#send-esc').onclick=()=>key('Escape')
for(const letter of '0123456789LCYSNROG'){
  const b=document.createElement('button')
  b.textContent=letter
  b.onclick=()=>key((/\d/.test(letter)?'Digit':'Key')+letter)
  $('#extra').append(b)
}
if(model==='A1200'){
  const gameFPS=document.createElement('button')
  gameFPS.textContent='F3'
  gameFPS.title='Game FPS in 3D chambers'
  gameFPS.onclick=()=>key('F3')
  $('#extra').append(gameFPS)
}
$('#sound').onclick=()=>{
  pressed($('#sound'),$('#sound').getAttribute('aria-pressed')!=='true')
  updateAim()
}
const fullscreen=()=>document.fullscreenElement||document.webkitFullscreenElement
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const standalone=()=>navigator.standalone||matchMedia('(display-mode: standalone)').matches
const expand=$('#expand')
function fullscreenStatus(){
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
  $('#boot').disabled=true
  $('#boot').textContent='Loading…'
  $('#progress').textContent='Fetching PUAE and three disks'
  await bootAmiga({model,version,canvas,fail,progress:$('#progress'),
    onBoot(runtime){core=runtime;$('#boot').textContent='Booting '+model},
    ready(updatePicture){
      picture=updatePicture
      picture?.(settings)
      running=true
      $('#welcome').hidden=true
      for(const b of all('[data-disk],#send-esc,#keys'))b.disabled=false
      $('#sound').disabled=!core.playerGain
      if(!core.playerGain){
        sound=false
        $('#sound').textContent='No audio'
      }
      unlock()
      syncPause()
      reveal()
      mouseClock=monitor({core,model,version,enabled:()=>showFPS,active:()=>running&&!paused,
        prefix:compare?engineName()+' · ':'',
        bezel:()=>settings.bezel,crt:()=>settings.fx,notify:flash})
    }
  })
}
for(const b of all('#sound,#send-esc,#keys'))b.disabled=true
$('#boot').onclick=()=>start().catch(fail)
gamepad(input,{ready,notify:flash,menu(){
  if(restart.open||$('#install').open||$('#guide').open||rotate())return
  if(pause.open)$('#resume').click()
  else if(document.body.classList.contains('tuning'))tune(false)
  else if(running)$('#escape').click()
}})
if(address.searchParams.get('boot')==='1'){
  address.searchParams.delete('boot')
  history.replaceState(null,'',address.href)
  $('#boot').click()
}
