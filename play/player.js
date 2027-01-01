import { touchControls } from './touch.js'

const $ = selector => document.querySelector(selector)
const model = new URLSearchParams(location.search).get('model') === 'A1200' ? 'A1200' : 'A500'
const aga = model === 'A1200'
const version = $('#version').textContent
const canvas = $('canvas')
const player = $('#player')
const disks = [...document.querySelectorAll('#disks button')]
const pressed = (el, on) => el.setAttribute('aria-pressed', String(on))
const focus = () => canvas.focus({ preventScroll:true })
const hint = text => $('#hint').textContent = text
let core, running = false, crt = true, sound = true

document.body.classList.toggle('aga', aga)
$('#machine').textContent = model
$('#spec').textContent = aga ? 'AMIGA 1200 · AGA · PAL' : 'AMIGA 500 · OCS · PAL'
$('nav a[href="?model=' + model + '"]').setAttribute('aria-current','page')
const touch = touchControls(canvas, () => running)
function selectTouch(on) {
  touch.reset()
  pressed($('#touch'), on)
  player.classList.toggle('touch', on)
  hint(on ? 'Tap Enter at the title. Drag on the screen to aim.' :
    'Press Enter at the title. Click the screen to capture the mouse.')
}
selectTouch(navigator.maxTouchPoints > 0)
$('#touch').onclick = () => selectTouch(!player.classList.contains('touch'))

function fail(error) {
  console.error(error)
  running = false
  $('#welcome').hidden = false
  $('#progress').textContent = 'Could not run the Amiga. Check WebGL and your connection.'
  $('#boot').textContent = 'Reload'
  $('#boot').disabled = false
  $('#boot').onclick = () => location.reload()
}

async function load(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error(url + ' returned ' + response.status)
  return response
}

async function start() {
  $('#boot').disabled = true
  $('#boot').textContent = 'Loading…'
  $('#progress').textContent = 'Fetching PUAE and three disks'
  if (player.classList.contains('touch')) player.scrollIntoView()
  const [runtime, shader, ...images] = await Promise.all([
    window.EJS_Runtime({ canvas, parent:$('#glass'), noInitialRun:true, callbacks:{}, onAbort:fail }),
    load('crt.glsl').then(r => r.text()),
    ...[1,2,3].map(n => load(`Portal-${model}-${version}-Disk-${n}.adf`).then(r => r.arrayBuffer()))
  ])
  core = runtime
  const fs = core.FS
  function write(path, data) {
    fs.mkdirTree(path.slice(0, path.lastIndexOf('/')))
    fs.writeFile(path, data)
  }
  write('/home/web_user/.config/retroarch/retroarch.cfg',
    'video_smooth = false\naudio_latency = 64\nsavefile_directory = "/data/saves"\n')
  core.callbacks.setupCoreSettingFile = path => write(path,
    `puae_model = "${model}"
puae_kickstart = "aros"
puae_fastmem_size = "8"
puae_chipmem_size = "4"
puae_bogomem_size = "0"
puae_floppy_multidrive = "disabled"
puae_floppy_write_protection = "enabled"
puae_floppy_speed = "100"
puae_floppy_sound = "0"
puae_physical_keyboard_pass_through = "enabled"
`)
  write('/shader/shader.glslp','shaders = 1\nshader0 = crt.glsl\nfilter_linear0 = true\n')
  write('/shader/crt.glsl',shader)
  const dir = '/data/saves/PUAE/'
  const names = images.map((image,i) => {
    if (image.byteLength !== 901120) throw Error('Incomplete disk ' + (i+1))
    const name = 'disk' + (i+1) + '.adf'
    write(dir + name, new Uint8Array(image))
    return name
  })
  write(dir + 'game.m3u',names.join('\n')+'\n')
  core.callMain([dir + 'game.m3u'])
  core.resumeMainLoop()
  if (core._get_disk_count() !== 3 || core._get_current_disk() !== 0) throw Error('Disk 1 missing')
  core._ejs_set_keyboard_enabled(1)
  if (crt) core._shader_enable(1)
  // Skip most of the blank AROS startup. Keep normal drive timing in-game.
  core._set_ff_ratio(3)
  core._toggle_fastforward(1)
  $('#boot').textContent = 'Booting ' + model
  const limit = aga ? 820 : 900
  const timer = setInterval(() => {
    const frames = core._get_current_frame_count()
    $('#progress').textContent = 'AROS · Disk 1 · ' + Math.min(100,Math.floor(100*frames/limit)) + '%'
    if (frames < limit) return
    clearInterval(timer)
    core._toggle_fastforward(0)
    $('#welcome').hidden = true
    running = true
    for (const button of [...disks,$('#sound')]) button.disabled = false
    focus()
  },100)
}

$('#boot').onclick = () => start().catch(fail)
canvas.oncontextmenu = e => e.preventDefault()
canvas.addEventListener('pointerdown', e => {
  if (!running) return
  focus()
  core.AL.currentCtx?.audioCtx.resume()
  if (e.pointerType === 'mouse' && !document.pointerLockElement) {
    canvas.requestPointerLock?.()?.catch(() => hint('Mouse capture unavailable. Try clicking again or use Touch.'))
  }
})
$('#sound').onclick = () => {
  sound = !sound
  pressed($('#sound'), sound)
  core.AL.currentCtx?.audioCtx.resume()
  core.AL.currentCtx?.sources.forEach(s => s.gain.gain.value = sound ? 1 : 0)
  focus()
}
$('#crt').onclick = () => {
  crt = !crt
  pressed($('#crt'), crt)
  player.classList.toggle('flat', !crt)
  if (core) core._shader_enable(Number(crt))
  if (running) focus()
}
$('#full').hidden = !document.fullscreenEnabled
$('#full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await player.requestFullscreen()
  if (running) focus()
}
disks.forEach((button,index) => button.onclick = () => {
  if (!running || core._get_current_disk() === index) return focus()
  try {
    core._set_current_disk(index)
    if (core._get_current_disk() !== index) throw Error('Disk change failed')
    disks.forEach((b,i) => pressed(b,i === index))
    hint('Disk ' + (index+1) + ' inserted in DF0:. Click the screen to continue.')
  } catch (error) {
    console.error(error)
    hint('Disk change failed. Please try again.')
  }
  focus()
})
