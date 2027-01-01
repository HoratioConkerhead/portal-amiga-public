// These short names belong to the exact EmulatorJS archive checked by build.js.
// The two imported callbacks are Emscripten's invoke_ii and invoke_vi.
// All other imports, including input, audio and video, are unchanged.
export async function linkDispatch(module, bridge, imports) {
  const links = new WebAssembly.Table({initial:2, element:'anyfunc'})
  let core
  const host = {
    js:WebAssembly.JSTag,
    unwind(error, stack) {
      core.Bi(stack) // stackRestore
      // Emscripten throws a number (Infinity) for longjmp. Propagate JS errors.
      if (typeof error !== 'number' || Number.isNaN(error)) throw error
      core.Ai(1, 0) // setThrew
    }
  }
  const {link,linkVoid} = new WebAssembly.Instance(bridge, {
    core:{Fh:links,Di:()=>0}, host
  }).exports
  const instance = await WebAssembly.instantiate(module, {
    ...imports, a:{...imports.a, b:link, c:linkVoid}
  })
  core = instance.exports
  const {invoke,invokeVoid} = new WebAssembly.Instance(bridge, {core,host}).exports
  links.set(0,invoke)
  links.set(1,invokeVoid)
  return instance
}

async function compile(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error(url + ' returned ' + response.status)
  if (response.headers.get('content-type') === 'application/wasm' && WebAssembly.compileStreaming)
    return WebAssembly.compileStreaming(response)
  return WebAssembly.compile(await response.arrayBuffer())
}

// Check the tag and try/catch instructions emitted by Binaryen before
// choosing a 17 MB download. Only the old helper requires WebAssembly.JSTag.
// (module (tag $j) (func (try (do (throw $j)) (catch $j))))
function supportsNative() {
  return WebAssembly.validate(new Uint8Array([
    0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,13,3,1,0,0,
    10,11,1,9,0,6,64,8,0,7,0,11,11
  ]))
}

export function runtime(options) {
  const canvas = options.canvas
  canvas.dataset.engine = 'standard'
  const engine = new URLSearchParams(location.search).get('engine')
  if (engine === 'standard') return window.EJS_Runtime(options)
  const native = engine !== 'accelerated' && supportsNative()
  if (!native && !WebAssembly.JSTag) return window.EJS_Runtime(options)

  // Use one implementation per boot. Fall back before starting the machine.
  // Emscripten's instantiateWasm callback doesn't await a returned Promise.
  return new Promise((resolve,reject) => {
    async function start(imports, receive) {
      let module, instance
      if (native) {
        try {
          module = await compile('puae-native.wasm')
          instance = await WebAssembly.instantiate(module,imports)
          canvas.dataset.engine = 'native'
        } catch (error) {
          console.warn('Falling back to the original PUAE core',error)
        }
      }
      if (!instance) {
        const [original,bridge] = await Promise.all([
          compile('puae_libretro.wasm'),
          WebAssembly.JSTag && compile('dispatch.wasm').catch(()=>null)
        ])
        module = original
        if (bridge) {
          try {
            instance = await linkDispatch(module,bridge,imports)
            canvas.dataset.engine = 'accelerated'
          } catch (error) {
            console.warn('Using standard PUAE dispatch',error)
          }
        }
      }
      receive(instance || await WebAssembly.instantiate(module,imports),module)
    }
    window.EJS_Runtime({...options, instantiateWasm(imports,receive) {
      start(imports,receive).catch(reject)
      return {}
    }}).then(resolve,reject)
  })
}
