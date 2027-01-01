// Keep WebKit from rescaling a full monitor and several boards of wood
// on every Amiga frame. Only redraw when the landscape layout changes.
export async function cacheRoom(game,frame){
  if(!window.ResizeObserver)return
  const monitor=new Image(),wall=new Image()
  monitor.src='monitor.webp'
  wall.src='panel.png'
  try{await Promise.all([monitor.decode(),wall.decode()])}
  catch{return} // The CSS backdrop also works without a cache.
  const room=document.createElement('canvas')
  room.id='room'
  room.setAttribute('aria-hidden','true')
  const ctx=room.getContext('2d',{alpha:false})
  if(!ctx)return
  game.append(room)
  let previousScale
  function paint(){
    const w=game.clientWidth,h=game.clientHeight
    if(!w||!h||!game.classList.contains('crt'))return
    const scale=frame.getBoundingClientRect().width/990
    if(!scale||room.width===w&&room.height===h&&previousScale===scale)return
    room.width=w
    room.height=h
    previousScale=scale
    const tile=4*Math.max(58,Math.min(180,.22*h))
    for(let x=w/2-tile/2-Math.ceil(w/(2*tile))*tile;x<w;x+=tile)
      ctx.drawImage(wall,Math.round(x),0,Math.round(x+tile)-Math.round(x),h)
    // Crop to the cabinet. The glass is centred at (960,520) in the artwork.
    ctx.fillStyle='#090b0f'
    ctx.fillRect(w/2-624*scale,0,1248*scale,h)
    ctx.drawImage(monitor,336,0,1248,1080,w/2-624*scale,h/2-520*scale,1248*scale,1080*scale)
    game.classList.add('cached')
  }
  const resize=new ResizeObserver(paint)
  resize.observe(game)
  resize.observe(frame)
  paint()
}
