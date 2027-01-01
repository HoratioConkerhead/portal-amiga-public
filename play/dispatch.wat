;; Two hot Emscripten callbacks in the pinned PUAE build. Keep the indirect
;; calls in Wasm, including the saved stack pointer for a possible longjmp.
;; The first instance links to the second through two slots, so the second
;; can use the core's real function table and stack getter without copying it.
(module
  (type $opcode (func (param i32) (result i32)))
  (type $invoke (func (param i32 i32) (result i32)))
  (type $action (func (param i32)))
  (type $invokeVoid (func (param i32 i32)))
  (import "core" "Fh" (table 2 funcref))
  (import "core" "Di" (func $stackSave (result i32)))
  (import "host" "js" (tag $js (param externref)))
  (import "host" "unwind" (func $unwind (param externref i32)))

  (func (export "link") (type $invoke)
    local.get 0 local.get 1 i32.const 0 call_indirect (type $invoke))
  (func (export "linkVoid") (type $invokeVoid)
    local.get 0 local.get 1 i32.const 1 call_indirect (type $invokeVoid))

  (func (export "invoke") (type $invoke)
    (local $stack i32)
    call $stackSave local.set $stack
    block $thrown (result externref)
      try_table (catch $js $thrown)
        local.get 1 local.get 0 call_indirect (type $opcode)
        return
      end
      unreachable
    end
    local.get $stack call $unwind
    i32.const 0)
  (func (export "invokeVoid") (type $invokeVoid)
    (local $stack i32)
    call $stackSave local.set $stack
    block $thrown (result externref)
      try_table (catch $js $thrown)
        local.get 1 local.get 0 call_indirect (type $action)
        return
      end
      unreachable
    end
    local.get $stack call $unwind)
)
