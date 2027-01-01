// PUAE listens on the canvas for mouse deltas and its parent for physical key codes.
export function touchControls(canvas, ready) {
  const pad = document.querySelector('#pad')
  const move = document.querySelector('#move')
  const extra = document.querySelector('#extra')
  const held = new Map()
  let directions = new Set()
  function key(code, down) {
    const key = code === 'Space' ? ' ' : code.replace(/^(Key|Digit)/,'')
    canvas.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
      code, key, bubbles:true, cancelable:true
    }))
  }
  function mouse(type, button, movementX=0, movementY=0) {
    canvas.dispatchEvent(new MouseEvent(type, { button, movementX, movementY,
      buttons:type === 'mousedown' ? (button ? 2 : 1) : 0, bubbles:true, cancelable:true }))
  }
  function steer(x,y) {
    const radius = move.clientWidth * .32
    const scale = Math.max(1,Math.hypot(x,y)/radius)
    x /= scale
    y /= scale
    move.firstElementChild.style.transform = `translate(${x}px,${y}px)`
    const next = new Set()
    if (Math.abs(x) > radius*.35) next.add(x<0 ? 'KeyA' : 'KeyD')
    if (Math.abs(y) > radius*.35) next.add(y<0 ? 'KeyW' : 'KeyS')
    for (const k of directions) if (!next.has(k)) key(k,false)
    for (const k of next) if (!directions.has(k)) key(k,true)
    directions = next
  }
  for (const c of '0123456789LCYSN') {
    const b = document.createElement('button')
    b.dataset.key = (/\d/.test(c) ? 'Digit' : 'Key') + c
    b.textContent = c
    extra.append(b)
  }
  document.querySelector('#keys').onclick = () => extra.hidden = !extra.hidden
  function update(e) {
    const input = held.get(e.pointerId)
    if (!input) return
    if (input.target === move) {
      const box = move.getBoundingClientRect()
      steer(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2)
    } else if (input.target === canvas) {
      mouse('mousemove',0,Math.round((e.clientX-input.x)*2),Math.round((e.clientY-input.y)*2))
      input.x = e.clientX
      input.y = e.clientY
    }
  }
  function press(e) {
    if (!ready()) return
    const target = e.target.closest('button, #move, canvas')
    if (!target || target.id === 'keys' || (target === canvas && e.pointerType === 'mouse')) return
    e.preventDefault()
    if ([...held.values()].some(input => input.target === target)) return
    target.setPointerCapture(e.pointerId)
    target.classList.add('held')
    held.set(e.pointerId,{start:performance.now(),target,x:e.clientX,y:e.clientY})
    if (target.dataset.key) key(target.dataset.key,true)
    if (target.dataset.mouse) mouse('mousedown',Number(target.dataset.mouse))
    update(e)
  }
  function release(id) {
    const input = held.get(id)
    if (!input) return
    held.delete(id)
    const {target} = input
    target.classList.remove('held')
    if (target === move) steer(0,0)
    const up = () => {
      if ([...held.values()].some(i => i.target === target)) return
      if (target.dataset.key) key(target.dataset.key,false)
      if (target.dataset.mouse) mouse('mouseup',Number(target.dataset.mouse))
    }
    if (target.dataset.key || target.dataset.mouse) setTimeout(up,Math.max(0,90-performance.now()+input.start))
  }
  const reset = () => { for (const id of held.keys()) release(id) }
  for (const el of [pad,canvas]) {
    el.addEventListener('pointerdown',press)
    el.addEventListener('pointermove',update)
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      el.addEventListener(type,e => release(e.pointerId))
    }
  }
  window.addEventListener('blur',reset)
  return { reset }
}
