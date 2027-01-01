// Adapted from the supplied PUAE patch, 2027-01-01. Produce a second core and
// leave the pinned binary intact for browsers without Wasm exception handling.
//
// EmulatorJS links PUAE with Emscripten's default setjmp/longjmp, so calls made
// from the 68k CPU loop (TRY/CATCH in newcpu.c) leave WebAssembly, go through a JS
// invoke_* function and come back in. This links in native WebAssembly versions
// of those functions instead. Emulation code is otherwise unchanged.
//
// Usage: node patch-core.js dist/site/play after unpacking the pinned archive.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'

const dir = process.argv[2]
assert(dir, 'Usage: node patch-core.js <folder with puae_libretro.js and .wasm>')
const wasm = join(dir, 'puae_libretro.wasm')
const original = readFileSync(wasm)
const sha = data => createHash('sha256').update(data).digest('hex')
assert.equal(sha(original), '1df8caf7b996c989de869c67960ff1549b87eee10f5398d66047f4ff0aabd2b7',
  'Expected the original pinned PUAE core')
const js = readFileSync(join(dir, 'puae_libretro.js'), 'utf8')
const binaryen = join(dirname(createRequire(import.meta.url).resolve('binaryen')), 'bin')
const features = ['exception-handling','bulk-memory','nontrapping-float-to-int','sign-ext',
  'mutable-globals','reference-types','multivalue'].map(f => '--enable-' + f)
const tool = (name, ...args) =>
  execFileSync(process.execPath, [join(binaryen, name), ...args, ...features], { stdio:'inherit' })

// Emscripten minifies import and export names, so read them from its loader.
const table = js.slice(js.indexOf('var wasmImports={'))
assert(table.startsWith('var wasmImports={'), 'Check the PUAE import table')
const imports = Object.fromEntries([...table.slice(0, table.indexOf('}'))
  .matchAll(/([\w$]+):([\w$]+)/g)].map(([, short, name]) => [name, short]))
function exported(name) {
  const match = js.match(new RegExp('[,;{]' + name + '=(?:wasmTable=)?wasmExports\\["([^"]+)"\\]'))
  assert(match, 'No export for ' + name)
  return match[1]
}
const names = Object.keys(imports).filter(name => name.startsWith('invoke_'))
const jump = imports.__emscripten_throw_longjmp
assert.equal(names.length, 14, 'Check the PUAE invoke signatures')
assert.equal(jump, 'cb', 'Check the PUAE longjmp import')
const before = new WebAssembly.Module(original)
const replaced = new Set([jump, ...names.map(name => imports[name])])
const retained = WebAssembly.Module.imports(before).filter(i =>
  i.module !== 'a' || i.kind !== 'function' || !replaced.has(i.name))
assert.equal(WebAssembly.Module.imports(before).length - retained.length, 15)

// Only this tag signals a longjmp. The original JS callbacks also restore
// Emscripten's stack before propagating an unrelated exception to the caller.
let wat = `(module
  (import "m" "${exported('__indirect_function_table')}" (table 0 funcref))
  (import "m" "${exported('_setThrew')}" (func $setThrew (param i32 i32)))
  (import "m" "${exported('__emscripten_stack_restore')}" (func $restore (param i32)))
  (import "m" "${exported('_emscripten_stack_get_current')}" (func $save (result i32)))
  (tag $longjmp)
  (func (export "${jump}") (throw $longjmp))
`
for (const name of names) {
  const signature = name.slice('invoke_'.length)
  assert.match(signature, /^[vi]i*$/)
  const count = signature.length - 1
  const params = count ? `(param ${'i32 '.repeat(count).trim()})` : ''
  const result = signature[0] === 'i' ? '(result i32)' : ''
  const args = Array.from({ length:count }, (_, i) => `(local.get ${i + 1})`).join(' ')
  wat += `  (func (export "${imports[name]}") (param i32) ${params} ${result} (local $sp i32)
    (local.set $sp (call $save))
    (try $guard ${result}
      (do (call_indirect ${params} ${result} ${args} (local.get 0)))
      (catch $longjmp
        (call $restore (local.get $sp))
        (call $setThrew (i32.const 1) (i32.const 0))
        ${result && '(i32.const 0)'})
      (catch_all
        (call $restore (local.get $sp))
        (rethrow $guard))))
`
}
wat += ')\n'

const temp = mkdtempSync(join(tmpdir(), 'puae-'))
try {
  const at = name => join(temp, name)
  writeFileSync(at('shim.wat'), wat)
  tool('wasm-as', at('shim.wat'), '-o', at('shim.wasm'))
  tool('wasm-merge', wasm, 'm', at('shim.wasm'), 'a', '-o', at('merged.wasm'))
  tool('wasm-opt', at('merged.wasm'), '-O1', '-o', at('out.wasm'))
  const data = readFileSync(at('out.wasm'))
  const after = new WebAssembly.Module(data)
  const signatures = list => list.map(i => [i.module,i.name,i.kind].join('.')).sort()
  assert.deepEqual(signatures(WebAssembly.Module.imports(after)), signatures(retained))
  assert.deepEqual(signatures(WebAssembly.Module.exports(after)), signatures([
    ...WebAssembly.Module.exports(before), ...Array.from(replaced, name => ({name,kind:'function'}))
  ]))
  writeFileSync(join(dir,'puae-native.wasm'), data)
  console.log(sha(data), 'puae-native.wasm', names.length, 'Wasm callbacks')
} finally {
  rmSync(temp, { recursive:true, force:true })
}
