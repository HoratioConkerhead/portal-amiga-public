import {runtime} from './runtime.js?v=2'
import {shaderSource, bindPicture, displayPixels} from './crt.js?v=2'

async function load(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error(url + ' returned ' + response.status)
  return response
}

// PUAE binds the new program when enabling its shader. Cache its location
// once, then update only on a settings or pixel density change.
function pictureControls(core, canvas) {
  const gl = canvas.getContext('webgl2')
  let program, controls, current, pitch=1
  if (document.body.classList.contains('touch')) {
    new ResizeObserver(([entry]) => {
      const next = displayPixels(entry).pitch
      if (next === pitch) return
      pitch = next
      if (program) update(current)
    }).observe(canvas)
  }
  function update(settings) {
    current = settings
    if (!settings.fx) {
      if (program) core._shader_enable(0)
      program = controls = null
      return
    }
    if (!program || !gl.isProgram(program)) {
      core._shader_enable(1)
      program = gl.getParameter(gl.CURRENT_PROGRAM)
      controls = program && bindPicture(gl,program)
    }
    if (!controls) return
    const previous = gl.getParameter(gl.CURRENT_PROGRAM)
    if (previous !== program) gl.useProgram(program)
    controls(settings,pitch)
    if (previous !== program) gl.useProgram(previous)
  }
  return update
}

export async function bootAmiga({ model, version, canvas, fail, progress, onBoot, ready }) {
  const [core, shader, ...images] = await Promise.all([
    runtime({ canvas, parent:canvas.parentElement, noInitialRun:true, callbacks:{}, onAbort:fail }),
    shaderSource(),
    ...[1,2,3].map(n => load(`Portal-${model}-${version}-Disk-${n}.adf`).then(r => r.arrayBuffer()))
  ])
  const fs = core.FS
  function write(path, data) {
    fs.mkdirTree(path.slice(0, path.lastIndexOf('/')))
    fs.writeFile(path, data)
  }
  write('/home/web_user/.config/retroarch/retroarch.cfg',
    'video_smooth = false\naudio_latency = 64\nsavefile_directory = "/data/saves"\n')
  // PUAE stores drive attenuation. 90 gives 10% mechanical noise,
  // independent of the emulated Amiga's audio.
  core.callbacks.setupCoreSettingFile = path => write(path,
    `puae_model = "${model}"
puae_kickstart = "aros"
puae_video_resolution = "auto-lores"
puae_fastmem_size = "8"
puae_chipmem_size = "4"
puae_bogomem_size = "0"
puae_floppy_multidrive = "disabled"
puae_floppy_write_protection = "enabled"
puae_floppy_speed = "100"
puae_floppy_sound = "90"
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
  // Skip most of the blank AROS startup. Keep normal drive timing in-game.
  core._set_ff_ratio(3)
  core._toggle_fastforward(1)
  onBoot(core)
  const limit = model === 'A1200' ? 820 : 900
  const timer = setInterval(() => {
    const frames = core._get_current_frame_count()
    progress.textContent = 'AROS · Disk 1 · ' + Math.min(100,Math.floor(100*frames/limit)) + '%'
    if (frames < limit) return
    clearInterval(timer)
    core._toggle_fastforward(0)
    // The entire boot screen was covered, so defer the shader until now.
    ready(pictureControls(core,canvas))
  },100)
}
