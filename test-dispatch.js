import assert from 'node:assert/strict'
import wabt from 'wabt'

// Test both signatures and the rare longjmp path with a small module
// implementing the same imports and exports as the pinned core.
export async function testDispatch(browser,base){
  const page=await browser.newPage()
  try{
    await page.goto(base)
    if(!await page.evaluate(()=>!!WebAssembly.JSTag))return
    const compiler=await wabt()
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
      const {linkDispatch}=await import('./runtime.js?v=1')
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
