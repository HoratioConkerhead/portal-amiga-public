import assert from 'node:assert/strict'
import wabt from 'wabt'

// Exercise the generated binary itself, without starting the machine. Install
// tiny callbacks in a fresh instance's table to force otherwise rare jumps.
async function testNative(page,compiler){
  // invoke_i ... invoke_iiiiiii, followed by the matching void signatures.
  const wrappers=['e','b','n','m','d','k','h','f','c','a','S','o','l','ih']
  const functions=wrappers.map((name,i)=>{
    const n=i%7
    const args='(param i32) '.repeat(n)
    const value=Array.from({length:n},(_,j)=>'i32.const 10 i32.mul local.get '+j+' i32.add').join(' ')
    return `(func (export "${name}") ${args} ${i<7?'(result i32)':''}
      call $check i32.const 7 ${value} global.set $value ${i<7?'global.get $value':''})`
  })
  const test=compiler.parseWat('callbacks.wat',`(module
    (import "t" "jump" (func $jump))
    (import "t" "restore" (func $restore (param i32)))
    (import "t" "fail" (func $fail))
    (global $mode (export "mode") (mut i32) (i32.const 0))
    (global $value (export "value") (mut i32) (i32.const 0))
    (func $check
      (if (global.get $mode) (then
        (call $restore (i32.const 256))
        (if (i32.eq (global.get $mode) (i32.const 1))
          (then (call $jump)) (else (call $fail))))))
    ${functions.join('\n')})`)
  const bytes=[...test.toBinary({}).buffer]
  test.destroy()
  await page.evaluate(async ({bytes,wrappers})=>{
    const module=await WebAssembly.compileStreaming(fetch('puae-native.wasm'))
    const a=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>
      [name,()=>{throw Error('Unexpected call '+name)}]))
    const {exports:core}=await WebAssembly.instantiate(module,{a})
    const failure=Error('JS exception')
    const {instance:{exports:fixture}}=await WebAssembly.instantiate(new Uint8Array(bytes),
      {t:{jump:core.cb,restore:core.Bi,fail(){throw failure}}})
    const stack=core.Di()
    for(const [i,name] of wrappers.entries()){
      core.Fh.set(0,fixture[name])
      const args=Array.from({length:i%7},(_,j)=>j+1)
      const expected=args.reduce((n,a)=>n*10+a,7)
      fixture.mode.value=0
      fixture.value.value=0
      if(core[name](0,...args)!==(i<7?expected:undefined)||fixture.value.value!==expected||core.Di()!==stack)
        throw Error(name+' argument, return or stack mismatch')
      fixture.mode.value=1
      if(core[name](0,...args)!==(i<7?0:undefined)||core.Di()!==stack)
        throw Error(name+' longjmp handling failed')
      fixture.mode.value=2
      let caught
      try{core[name](0,...args)}catch(error){caught=error}
      if(caught!==failure||core.Di()!==stack)throw Error(name+' failed to restore before rethrow')
    }
  },{bytes,wrappers})
  console.log('Passed all 14 native PUAE signatures, longjmps and rethrows')
}

// Exercise download failure with and without the old helper, then a
// browser that rejects the exception probe before requesting any core.
// Start the real loader, but stop before the AROS boot.
async function testFallback(browser,base,helper){
  for(const missing of ['download','download-and-jstag','support']){
    const page=await browser.newPage()
    const files=[]
    try{
      await page.route('**/*.wasm',route=>{
        const name=route.request().url().split('/').pop()
        files.push(name)
        return name==='puae-native.wasm'?route.abort():route.continue()
      })
      await page.goto(base)
      const engine=await page.evaluate(async missing=>{
        if(missing==='support')WebAssembly.validate=()=>false
        if(missing!=='download'){
          Object.defineProperty(WebAssembly,'JSTag',{value:undefined})
        }
        const {runtime}=await import('./runtime.js?v=2')
        const canvas=document.querySelector('#frame canvas')
        await runtime({canvas,noInitialRun:true,callbacks:{},parent:canvas.parentElement})
        return canvas.dataset.engine
      },missing)
      const accelerated=missing==='download'&&helper
      assert.equal(engine,accelerated?'accelerated':'standard')
      assert.equal(files.includes('puae-native.wasm'),missing!=='support')
      assert.equal(files.includes('dispatch.wasm'),accelerated)
      assert(files.includes('puae_libretro.wasm'))
    }finally{await page.close()}
  }
  console.log('Passed PUAE compatibility and failed-download fallbacks')
}

// Test both signatures and the rare longjmp path with a small module
// implementing the same imports and exports as the pinned core.
export async function testDispatch(browser,base){
  const page=await browser.newPage()
  try{
    await page.goto(base)
    const compiler=await wabt()
    await testNative(page,compiler)
    const helper=await page.evaluate(()=>!!WebAssembly.JSTag)
    await testFallback(browser,base,helper)
    if(!helper)return
    const test=compiler.parseWat('test.wat',`(module
      (import "a" "b" (func $invoke (param i32 i32) (result i32)))
      (import "a" "c" (func $invokeVoid (param i32 i32)))
      (import "a" "fail" (func $fail))
      (table (export "Fh") 4 funcref)
      (global $stack (export "stack") (mut i32) (i32.const 87))
      (global $value (export "value") (mut i32) (i32.const 0))
      (global $flag (export "threw") (mut i32) (i32.const 0))
      (func (export "Di") (result i32) global.get $stack)
      (func (export "Bi") (param i32) local.get 0 global.set $stack)
      (func (export "Ai") (param i32 i32) local.get 0 global.set $flag)
      (func $add (param i32) (result i32) local.get 0 i32.const 7 i32.add)
      (func $store (param i32) local.get 0 global.set $value)
      (func $bad (param i32) i32.const 12 global.set $stack call $fail)
      (func $error (param i32) (result i32) local.get 0 call $bad i32.const -1)
      (elem (i32.const 0) $add $store $bad $error)
      (func (export "result") (param i32 i32) (result i32) local.get 0 local.get 1 call $invoke)
      (func (export "action") (param i32 i32) local.get 0 local.get 1 call $invokeVoid)
    )`)
    const bytes=[...test.toBinary({}).buffer]
    test.destroy()
    const result=await page.evaluate(async bytes=>{
      const {linkDispatch}=await import('./runtime.js?v=2')
      const bridge=await WebAssembly.compileStreaming(fetch('dispatch.wasm'))
      const module=await WebAssembly.compile(new Uint8Array(bytes))
      let failure=Infinity
      const {exports:core}=await linkDispatch(module,bridge,{a:{fail(){throw failure}}})
      const sum=core.result(0,35)
      core.action(1,54)
      const jump=core.result(3,0)
      const restored=core.stack.value
      const first=core.threw.value
      core.threw.value=0
      core.action(2,0)
      const second=core.threw.value
      core.threw.value=0
      failure=new Error('JS exception')
      let rethrown=false
      try{core.result(3,0)}catch(e){rethrown=e===failure}
      return [sum,core.value.value,jump,restored,first,second,core.stack.value,core.threw.value,rethrown]
    },bytes)
    assert.deepEqual(result,[42,54,0,87,1,1,87,0,true])
    console.log('Passed PUAE dispatch, stack restoration and exception handling')
  }finally{await page.close()}
}
