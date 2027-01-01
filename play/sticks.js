// PUAE consumes physical keyboard codes and relative mouse motion on the canvas.
export function sticks(canvas, ready, unlock, sensitivity, walkSensitivity,
                       trackpadSensitivity=()=>0, clock=()=>({time:performance.now()})) {
  const active = new Map()
  const down = new Set()
  const pending = new Map()
  let vx=0, vy=0, dx=0, dy=0, last=0, frame=0, captureTimer=0
  function send(code, on) {
    if (down.has(code)===on) return
    if (on) down.add(code)
    else down.delete(code)
    if (code.startsWith('mouse')) {
      const button = Number(code.slice(5))
      canvas.dispatchEvent(new MouseEvent(on?'mousedown':'mouseup',{
        button, buttons: (down.has('mouse0')?1:0) | (down.has('mouse2')?2:0),
        bubbles:true, cancelable:true
      }))
    } else {
      const key = code==='Space'?' ':code==='ControlLeft'?'Control':code.replace(/^(Key|Digit)/,'')
      canvas.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key,code,bubbles:true,cancelable:true}))
    }
  }
  function hold(code) {
    // Complete the previous tap before a quick re-press. Its delayed
    // release must neither swallow the new press nor end it early.
    if (pending.has(code)) {
      clearTimeout(pending.get(code))
      pending.delete(code)
      send(code,false)
    }
    send(code,true)
  }
  function lift(code, delay) {
    // Give the Amiga time to sample even a very short tap.
    clearTimeout(pending.get(code))
    pending.set(code,setTimeout(()=>{pending.delete(code);send(code,false)},Math.max(0,delay)))
  }
  function pulse(code) {hold(code);lift(code,120)}
  function move(x,y) {
    if (x||y) canvas.dispatchEvent(new MouseEvent('mousemove',{
      movementX:x,movementY:y,bubbles:true,cancelable:true
    }))
  }
  // The game samples signed 8-bit mouse deltas. A large flick can wrap
  // backwards, even when split across several events or a quick re-touch.
  // A picture may already have been queued when a swipe arrives. After
  // two new pictures the game has sampled the mouse again. Keep the 350 ms
  // fallback for slow frames and unknown modules. Never queue motion on lift.
  const recent=[]
  const limit=(delta,prior=0)=>Math.max(-120-prior,Math.min(120-prior,delta))
  function swipe(dx,dy) {
    if (!dx&&!dy) return
    const {time,flips}=clock()
    while (recent.length) {
      const first=recent[0]
      const sampled=flips!=null&&first.flips!=null&&((flips-first.flips)&0xffff)>=2
      if (!sampled&&time-first.time<350) break
      recent.shift()
    }
    let x=limit(dx),y=limit(dy),sx=0,sy=0
    for (let i=recent.length-1;i>=0;i--) {
      sx+=recent[i].x
      sy+=recent[i].y
      x=limit(x,sx)
      y=limit(y,sy)
    }
    if (x||y) recent.push({time,flips,x,y})
    move(x,y)
  }
  function aim(now) {
    // Stop a lost thumb before applying another frame of continuous turn.
    if (active.size) checkCaptures()
    if (!frame) return
    const dt=Math.max(0,Math.min(50,now-last))/1000
    last=now
    dx+=vx*dt
    dy+=vy*dt
    const x=Math.trunc(dx), y=Math.trunc(dy)
    dx-=x
    dy-=y
    move(x,y)
    frame=requestAnimationFrame(aim)
  }
  function steer(el,x,y) {
    const size=Math.hypot(x,y)
    if (el.id==='walk') {
      const threshold=.35+(100-walkSensitivity())*.004
      send('KeyA',x < -threshold)
      send('KeyD',x > threshold)
      send('KeyW',y < -threshold)
      send('KeyS',y > threshold)
    } else if (size<=.13) {
      // Only the cap springs back. Never send a compensating mouse movement.
      cancelAnimationFrame(frame)
      frame=vx=vy=dx=dy=0
    } else {
      const rate=390*sensitivity()*Math.pow((size-.13)/.87,1.65)/size
      vx=x*rate
      vy=y*rate
      if (!frame) {last=performance.now();frame=requestAnimationFrame(aim)}
    }
  }
  function drag(e) {
    const input=active.get(e.pointerId)
    if (!input?.cap) return
    const {el,cap,pad}=input
    if (pad) {
      // Quantise total travel from each touchdown so slow drags retain
      // subpixel movement without accumulating rounding errors.
      const x=Math.round((e.clientX-pad.startX)*pad.gain)
      const y=Math.round((e.clientY-pad.startY)*pad.gain)
      swipe(x-pad.x,y-pad.y)
      pad.x=x
      pad.y=y
      el.style.setProperty('--finger-x',e.clientX+'px')
      el.style.setProperty('--finger-y',e.clientY+'px')
      return
    }
    const r=el.getBoundingClientRect(), radius=r.width*.215
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
    const scale=Math.max(radius,Math.hypot(x,y))
    cap.style.transform='translate('+x*radius/scale+'px,'+y*radius/scale+'px)'
    steer(el,x/scale,y/scale)
  }
  function release(id) {
    const input=active.get(id)
    if (!input) return
    active.delete(id)
    if (!active.size) {
      clearInterval(captureTimer)
      captureTimer=0
    }
    const {el,cap,code,start,pad}=input
    el.classList.remove('active')
    if (pad) {
      el.style.removeProperty('--finger-x')
      el.style.removeProperty('--finger-y')
    } else if (cap) {cap.style.transform='';steer(el,0,0)}
    else lift(code,100-performance.now()+start)
  }
  function reset() {
    steer({id:'look'},0,0)
    for (const id of active.keys()) release(id)
    for (const timer of pending.values()) clearTimeout(timer)
    pending.clear()
    for (const code of down) send(code,false)
  }
  // A Touch keeps its starting target even after a drag. Check each
  // control independently, including touches on its icons or pad surface.
  // Touch identifiers need not match pointer IDs on the same phone.
  function checkTouches(e) {
    if (!active.size) return
    const fingers=Array.from(e.touches)
    for (const [id,{el,touch}] of active) {
      if (touch&&!fingers.some(finger=>el.contains(finger.target))) release(id)
    }
  }
  for (const type of ['touchstart','touchend','touchcancel']) {
    window.addEventListener(type,checkTouches,{capture:true,passive:true})
  }
  // If both streams lose the release, check browser capture ownership.
  // One timer covers all held controls. Stationary thumbs never time out.
  function checkCaptures() {
    for (const [id,{el}] of active) if (!el.hasPointerCapture(id)) release(id)
  }
  // Capture can be interrupted by system gestures. Observe releases even
  // when they land outside the original button. Retire reused IDs first.
  window.addEventListener('pointerdown',e=>release(e.pointerId),true)
  window.addEventListener('pointerup',e=>{
    if (active.get(e.pointerId)?.pad) drag(e)
    release(e.pointerId)
  },true)
  window.addEventListener('pointercancel',e=>release(e.pointerId),true)
  for (const el of document.querySelectorAll('.stick,[data-code],[data-mouse]')) {
    // Pointer handlers own these touches. Otherwise Chrome's fling gesture
    // can swallow the next tap on a normal button such as Options.
    el.addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
    el.onpointerdown=e=>{
      e.preventDefault()
      if (!ready()) return
      unlock()
      const id=e.pointerId
      try {el.setPointerCapture(id)} catch {return} // already lifted
      // A fresh press can reclaim this control without disturbing others.
      for (const [other,input] of active) if (input.el===el) release(other)
      const cap=el.querySelector('.cap')
      const code=el.dataset.code || 'mouse'+el.dataset.mouse
      const input={el,cap,code,start:performance.now(),touch:e.pointerType==='touch'}
      const gain=el.id==='look'&&trackpadSensitivity()
      if (gain>0) {
        steer(el,0,0)
        input.pad={gain,startX:e.clientX,startY:e.clientY,x:0,y:0}
      }
      active.set(id,input)
      if (!captureTimer) captureTimer=setInterval(checkCaptures,150)
      el.classList.add('active')
      if (cap) drag(e)
      else hold(code)
    }
    el.onpointermove=drag
    el.onlostpointercapture=e=>{
      if (e.target===el&&active.get(e.pointerId)?.el===el&&!el.hasPointerCapture(e.pointerId))
        release(e.pointerId)
    }
  }
  window.addEventListener('blur',reset)
  window.addEventListener('pagehide',reset)
  document.addEventListener('visibilitychange',reset)
  return {reset,pulse,steer,hold,lift,touching:()=>active.size>0}
}
