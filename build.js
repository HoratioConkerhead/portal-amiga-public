import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import wabt from 'wabt'
import { panelTexture } from './wall.js'
import assert from 'node:assert/strict'

const [release, tag, core = 'vendor/puae-wasm.data'] = process.argv.slice(2)
assert.match(tag, /^v\d+(?:\.\d+)+(?:-[a-zA-Z0-9.-]+)?$/)
const sha = data => createHash('sha256').update(data).digest('hex')
const sums = readFileSync(join(release, 'SHA256SUMS.txt'), 'utf8').trim().split(/\r?\n/)
const site = 'dist/site'
const player = site + '/play'
// The Pages workflow numbers the web player independently of disk releases.
const {GITHUB_RUN_NUMBER:run,GITHUB_RUN_ATTEMPT:attempt='1'}=process.env
if (run!==undefined||process.env.GITHUB_ACTIONS==='true') assert.match(run,/^[1-9]\d*$/)
assert.match(attempt,/^[1-9]\d*$/)
const webBuild=run ? run+(attempt==='1'?'':'.'+attempt) : 'local'
console.log('Web player build',webBuild)
mkdirSync(player, { recursive: true })

// No archive-provided path is written to the site.
for (const model of ['A500', 'A1200']) {
  const file = `Portal-Amiga-${model}-${tag}.zip`
  const zip = readFileSync(join(release, file))
  assert(sums.includes(sha(zip) + '  ' + file), 'Checksum mismatch for ' + file)
  const disks = unzipSync(zip, { filter(entry) {
    assert.equal(entry.originalSize, 901120, 'Expected 880 KiB ADF')
    return true
  } })
  assert.equal(Object.keys(disks).length, 3)
  for (let n = 1; n <= 3; n++) {
    const name = `Portal-${model}-${tag}-Disk-${n}.adf`
    const disk = disks[name]
    assert.equal(disk?.length, 901120, 'Missing or invalid ' + name)
    if (n === 1) {
      const boot = Buffer.from(disk.subarray(0, 1024))
      assert.equal(boot.toString('ascii', 0, 3), 'DOS')
      let sum = 0
      for (let i = 0; i < 1024; i += 4) {
        sum += boot.readUInt32BE(i)
        if (sum > 0xffffffff) sum -= 0xffffffff
      }
      assert.equal(sum, 0xffffffff, 'Bad boot checksum')
    }
    writeFileSync(join(player, name), disk)
    console.log(sha(disk), name)
  }
}

// Non-threaded PUAE runs on Pages without cross-origin isolation headers.
assert.equal(sha(readFileSync(core)), '8ee68dd22290f0de6d889669c2ffc4d5711513288a96acbe62413a2334c2053b')
const files = ['puae_libretro.js', 'puae_libretro.wasm', 'license.txt']
if (process.platform === 'win32') {
  execFileSync('tar', ['-xf', core, '-C', player, ...files])
} else {
  execFileSync('7z', ['x', '-y', '-o' + player, core, ...files])
}
// Fail the build if a future PUAE upgrade changes the callback ABI.
const glue = readFileSync(join(player,'puae_libretro.js'),'utf8')
for (const marker of ['b:invoke_ii,','c:invoke_vi,','wasmTable=wasmExports["Fh"]',
    '_setThrew=wasmExports["Ai"]','__emscripten_stack_restore=wasmExports["Bi"]',
    '_emscripten_stack_get_current=wasmExports["Di"]']) {
  assert(glue.includes(marker),'Check PUAE dispatch binding ' + marker)
}
// This build streams through RWebAudio, not the OpenAL mixer exposed by
// EmulatorJS. Route only this player's buffers through one Web Audio gain.
const context = 'RWA.context=new ac;'
const connection = 'bufferSource.connect(RWA.context.destination);'
assert.equal(glue.split(context).length,2,'Check RWebAudio initialization')
assert.equal(glue.split(connection).length,2,'Check RWebAudio destination')
writeFileSync(join(player,'puae_libretro.js'),
  '// Player change 2027-01-01: route RWebAudio via Module.playerGain (see build.js).\n'+
  glue.replace(context,context+'Module.playerGain=RWA.context.createGain();Module.playerGain.connect(RWA.context.destination);')
    .replace(connection,'bufferSource.connect(Module.playerGain);'))
const features = {exceptions:true,reference_types:true}
const compiler = await wabt()
const dispatch = compiler.parseWat('dispatch.wat',readFileSync('play/dispatch.wat','utf8'),features)
dispatch.resolveNames()
dispatch.validate(features)
writeFileSync(join(player,'dispatch.wasm'),dispatch.toBinary({}).buffer)
dispatch.destroy()
execFileSync(process.execPath, ['patch-core.js', player], {stdio:'inherit'})
writeFileSync(join(player,'panel.png'),panelTexture())
for (const size of [32,48,180,192,512]) {
  const file = 'icons/amiga-portal-' + size + '.png'
  cpSync('play/' + file, join(player,file))
}
for (const file of ['monitor.webp','style.css','desktop.css','crt.glsl','crt.js','amiga.js','runtime.js','room.js','sticks.js','amiga.png','mobile.webmanifest','status.js','checkpoints.js','gamepad.js']) {
  cpSync('play/' + file, player + '/' + file)
}
// Source pages link to the current release. Substitute the requested disk
// version for explicit redeployments, including a rollback.
const templateTag = readFileSync('play/index.html','utf8').match(/<meta name="version" content="(v[\d.]+)"/)[1]
// Keep the running build in the script itself. A newer build.txt can
// advertise an update without relabelling an already open Home Screen app.
writeFileSync(join(player,'build.txt'),webBuild+'\n')
for (const file of ['index.html','play/index.html','play/player.js']) {
  let source = readFileSync(file, 'utf8')
  if (file.endsWith('.html')) {
    source=source.replaceAll(templateTag, tag)
    // Older releases use numeric shortcuts and have no direct 2D list.
    if (tag==='v0.5'||tag==='v0.51') source=source.replace(/^.* data-level-list>.*\n/gm,'')
  }
  if (file.startsWith('play/')) {
    assert(source.includes('__WEB_BUILD__'),'Missing build marker in '+file)
    source=source.replaceAll('__WEB_BUILD__',webBuild)
  }
  writeFileSync(join(site,file),source)
}
// Existing links and installed iPhone web apps keep their original URL.
cpSync(join(player,'index.html'),join(player,'mobile.html'))
for (const model of ['a500','a1200']) cpSync('img/portal-'+model+'.jpg', site+'/img/portal-'+model+'.jpg')
