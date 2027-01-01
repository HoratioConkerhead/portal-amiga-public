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

export function runtime(options) {
  const canvas = options.canvas
  canvas.dataset.engine = 'standard'
  if (!WebAssembly.JSTag || new URLSearchParams(location.search).get('engine') === 'standard')
    return window.EJS_Runtime(options)

  // Keep the vendor core intact and fall back before starting the machine.
  // Emscripten's instantiateWasm callback doesn't await a returned Promise.
  return new Promise((resolve,reject) => {
    async function start(imports, receive) {
      const [module,bridge] = await Promise.all([
        compile('puae_libretro.wasm'), compile('dispatch.wasm').catch(()=>null)
      ])
      let instance
      if (bridge) {
        try {
          instance = await linkDispatch(module,bridge,imports)
          canvas.dataset.engine = 'accelerated'
        } catch (error) {
          console.warn('Using standard PUAE dispatch',error)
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
