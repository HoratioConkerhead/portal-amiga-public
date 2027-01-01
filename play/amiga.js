async function load(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error(url + ' returned ' + response.status)
  return response
}

export async function bootAmiga({ model, version, canvas, fail, withCRT, progress, onBoot, ready }) {
  const [runtime, shader, ...images] = await Promise.all([
    window.EJS_Runtime({ canvas, parent:canvas.parentElement, noInitialRun:true, callbacks:{}, onAbort:fail }),
    load('crt.glsl').then(r => r.text()),
    ...[1,2,3].map(n => load(`Portal-${model}-${version}-Disk-${n}.adf`).then(r => r.arrayBuffer()))
  ])
  const core = runtime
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
  if (withCRT()) core._shader_enable(1)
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
    ready()
  },100)
}
