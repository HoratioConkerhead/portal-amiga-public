import {bootAmiga} from './amiga.js'
import {sticks} from './sticks.js?v=3'
import {monitor} from './status.js'
import {gamepad} from './gamepad.js'

const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on))
const canvas=$('canvas'),game=$('#game'),pause=$('#pause'),restart=$('#restart')
const address=new URL(location.href)
const model=address.searchParams.get('model')==='A500'?'A500':'A1200'
const next=model==='A1200'?'A500':'A1200'
const version=$('meta[name="version"]').content
const portrait=matchMedia('(orientation:portrait)')
let core, running=false, paused=false, sound=true, timer
const aimKey='amiga.touch.aim.v1'
const aim=$('#sensitivity'),walk=$('#walk-sensitivity')
const walkKey='amiga.touch.walk.v1',fpsKey='amiga.touch.fps.v1'
let sensitivity=40,walking=50,showFPS=false
try {
  const stored=Number(localStorage.getItem(aimKey))
  if(stored>=10&&stored<=250&&stored%5===0)sensitivity=stored
  const left=Number(localStorage.getItem(walkKey))
  if(left>=25&&left<=150&&left%5===0)walking=left
  showFPS=localStorage.getItem(fpsKey)==='true'
} catch {}
const ready=()=>running&&!paused&&!document.body.classList.contains('tuning')
const input=sticks(canvas,ready,unlock,()=>sensitivity/100,()=>walking)
function unlock(){
  canvas.focus({preventScroll:true})
  core?.AL.currentCtx?.audioCtx.resume()
}
function flash(message,duration=1600){
  const note=$('#feedback')
  note.textContent=message
  note.classList.add('live')
  clearTimeout(timer)
  timer=setTimeout(()=>note.classList.remove('live'),duration)
}
function syncPause(){
  const stop=!!$('dialog[open]')||portrait.matches||document.hidden
  if(!running||stop===paused)return
  input.reset()
  paused=stop
  if(stop)core.pauseMainLoop()
  else {core.resumeMainLoop();unlock()}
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
let settings={...defaults},lastMode={bezel:true,fx:true},shader=false
try{Object.assign(settings,JSON.parse(localStorage.getItem(storageKey)))}catch{}
function display(){
  const {bezel,fx,curve,saturation,white,mask,profile}=settings
  game.classList.toggle('crt',bezel)
  game.classList.toggle('filtered',fx)
  game.classList.toggle('grille',profile==='grille')
  game.classList.toggle('lines',fx&&!curve)
  const cool=(white-6500)/3200
  $('#tint').setAttribute('values',[
    1-.16*cool,0,0,0,0, 0,1-.07*cool,0,0,0, 0,0,1+.08*cool,0,0, 0,0,0,1,0
  ].join(' '))
  canvas.style.filter=fx?'saturate('+saturation+'%)'+(cool?' url(#temperature)':''):'none'
  game.style.setProperty('--mask',mask/100)
  if(core&&shader!==Boolean(fx&&curve)){
    shader=Boolean(fx&&curve)
    core._shader_enable(Number(shader))
  }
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
}
for(const b of all('[data-key]'))b.onclick=()=>{
  const k=b.dataset.key
  settings[k]=!settings[k]
  display()
}
for(const b of all('[data-profile]'))b.onclick=()=>{settings.profile=b.dataset.profile;display()}
for(const el of all('.tune input'))el.oninput=()=>{settings[el.id]=el.valueAsNumber;display()}
display()
function updateAim(){
  for(const slider of [aim,walk]){
    const value=slider.value+'%'
    slider.previousElementSibling.textContent=value
    slider.setAttribute('aria-valuetext',value)
  }
  const changed=aim.valueAsNumber!==sensitivity||walk.valueAsNumber!==walking||
    $('#fps-toggle').getAttribute('aria-pressed')!==String(showFPS)||$('#sound').getAttribute('aria-pressed')!==String(sound)
  $('#resume').textContent=changed?'Save and resume':'Resume'
}
aim.oninput=walk.oninput=updateAim
$('#aim-default').onclick=()=>{aim.value=40;walk.value=50;updateAim()}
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
$('#escape').onclick=()=>{
  aim.value=sensitivity
  walk.value=walking
  pressed($('#fps-toggle'),showFPS)
  pressed($('#sound'),sound)
  updateAim()
  panels(null)
  show(pause)
}
$('#resume').onclick=()=>{
  sensitivity=aim.valueAsNumber
  walking=walk.valueAsNumber
  showFPS=$('#fps-toggle').getAttribute('aria-pressed')==='true'
  try{
    localStorage.setItem(aimKey,String(sensitivity))
    localStorage.setItem(walkKey,String(walking))
    localStorage.setItem(fpsKey,String(showFPS))
  }catch{}
  sound=$('#sound').getAttribute('aria-pressed')==='true'
  core?.AL.currentCtx?.sources.forEach(s=>s.gain.gain.value=sound?1:0)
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
    withCRT(){shader=Boolean(settings.fx&&settings.curve);return shader},
    onBoot(runtime){core=runtime;$('#boot').textContent='Booting '+model},
    ready(){
      running=true
      $('#welcome').hidden=true
      for(const b of all('[data-disk],#sound,#send-esc,#keys'))b.disabled=false
      unlock()
      syncPause()
      monitor({core,model,version,enabled:()=>showFPS,active:()=>running&&!paused,
        crt:()=>settings.fx,notify:flash})
    }
  })
}
for(const b of all('#sound,#send-esc,#keys'))b.disabled=true
$('#boot').onclick=()=>start().catch(fail)
gamepad(input,{ready,notify:flash,menu(){
  if(restart.open||$('#install').open||portrait.matches)return
  if(pause.open)$('#resume').click()
  else if(document.body.classList.contains('tuning'))tune(false)
  else if(running)$('#escape').click()
}})
if(address.searchParams.get('boot')==='1'){
  address.searchParams.delete('boot')
  history.replaceState(null,'',address.href)
  $('#boot').click()
}
