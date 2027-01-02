// The test card and PUAE use the same fragment shader and slider values.
let source
export function shaderSource(){
  return source??=fetch('crt.glsl?v=4').then(response=>{
    if(!response.ok)throw Error('CRT shader returned '+response.status)
    return response.text()
  }).catch(error=>{source=null;throw error})
}

// Match PUAE's canvas sizing. Some browsers supply a 1x drawing buffer
// even when devicePixelRatio is 3. Use whole pixels to avoid uneven stripes.
export function displayPixels(entry){
  const size=entry.devicePixelContentBoxSize?.[0]
  const width=size?.inlineSize??Math.round(entry.contentRect.width*devicePixelRatio)
  const height=size?.blockSize??Math.round(entry.contentRect.height*devicePixelRatio)
  const touch=document.body.classList.contains('touch')
  const pitch=touch&&entry.contentRect.width>0?Math.max(1,Math.round(width/entry.contentRect.width)):1
  return {width,height,pitch}
}

export function bindPicture(gl,program){
  const picture=gl.getUniformLocation(program,'Picture')
  const pitch=gl.getUniformLocation(program,'Pitch')
  if(!picture)return null
  return ({curve,saturation,white,mask,profile},stripe)=>{
    gl.uniform4f(picture,saturation/100-1,(white-6500)/3200,
      (profile==='grille'?-mask:mask)/100,curve?0:1)
    gl.uniform1f(pitch,stripe)
  }
}

// PAL test signal for Options before boot. The circle checks geometry,
// the bars and steps show colour and white, and the grey shows the mask.
function signal(){
  const card=document.createElement('canvas')
  card.width=360
  card.height=287
  const ctx=card.getContext('2d')
  ctx.scale(1,card.height/270)
  function rect(colour,x,y,w,h){
    ctx.fillStyle=colour
    ctx.fillRect(x,y,w,h)
  }
  const dark='#081723',grid='#455663'
  rect(dark,0,0,360,270)
  for(let x=0;x<=360;x+=18)rect(grid,x,0,1,270)
  for(let y=9;y<=270;y+=18)rect(grid,0,y,360,1)
  for(const x of [36,324]){
    rect('#dfeaf1',x-8,134,17,2)
    rect('#dfeaf1',x-1,127,2,17)
  }
  ctx.beginPath()
  ctx.arc(180,135,111,0,2*Math.PI)
  ctx.clip()
  rect('#898989',0,0,360,270)
  for(let x=72;x<288;x+=6)rect(dark,x,41,3,20)
  const bars=['#dedede','#e5ca39','#54d7d5','#59c35b','#ce58aa','#e05b45','#496dc3']
  bars.forEach((c,i)=>rect(c,68+i*32,68,32,47))
  rect(dark,0,115,360,40)
  rect('#56c0ff',69,132,44,6)
  rect('#ff9337',247,132,44,6)
  ctx.fillStyle='#eff7fb'
  ctx.font='bold 26px sans-serif'
  ctx.textAlign='center'
  ctx.fillText('PORTAL',180,144)
  for(let i=0;i<9;i++){
    const v=8+30*i
    rect('rgb('+v+','+v+','+v+')',72+24*i,155,24,43)
  }
  for(let x=90;x<270;x+=4)rect(dark,x,205,2,19)
  card.style.imageRendering='pixelated'
  return card
}

function cardRenderer(gl,card,shader){
  const program=gl.createProgram()
  for(const [type,define] of [[gl.VERTEX_SHADER,'VERTEX'],[gl.FRAGMENT_SHADER,'FRAGMENT']]){
    const stage=gl.createShader(type)
    gl.shaderSource(stage,'#define '+define+'\n'+shader)
    gl.compileShader(stage)
    if(!gl.getShaderParameter(stage,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(stage))
    gl.attachShader(program,stage)
    gl.deleteShader(stage)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=name=>gl.getUniformLocation(program,name)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW)
  for(const name of ['VertexCoord','TexCoord']){
    const i=gl.getAttribLocation(program,name)
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,2,gl.FLOAT,false,0,0)
  }
  gl.uniformMatrix4fv(uniform('MVPMatrix'),false,[2,0,0,0, 0,-2,0,0, 0,0,1,0, -1,1,0,1])
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,card)
  for(const name of ['InputSize','TextureSize'])gl.uniform2f(uniform(name),card.width,card.height)
  const output=uniform('OutputSize'),picture=bindPicture(gl,program)
  return (settings,pitch)=>{
    const {width,height}=gl.canvas
    gl.viewport(0,0,width,height)
    gl.uniform2f(output,width,height)
    picture(settings,pitch)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }
}

// Allocate only if the user opens Options before starting. No animation
// loop, and the preview's graphics context is released before PUAE boots.
export function testCard(welcome){
  const card=signal(),screen=document.createElement('canvas')
  const gl=screen.getContext('webgl2',{alpha:false,antialias:false,depth:false})
  let settings,draw,disposed=false,pitch=1
  const resize=new ResizeObserver(([entry])=>{
    const pixels=displayPixels(entry)
    screen.width=pixels.width
    screen.height=pixels.height
    pitch=pixels.pitch
    render()
  })
  function render(){
    if(!settings)return
    if(draw&&settings.fx){
      card.remove()
      if(!screen.isConnected)welcome.append(screen)
      draw(settings,pitch)
    }else{
      screen.remove()
      if(!card.isConnected)welcome.append(card)
    }
  }
  if(gl)shaderSource().then(shader=>{
    if(disposed)return
    draw=cardRenderer(gl,card,shader)
    render()
  }).catch(error=>console.warn('CRT preview unavailable',error))
  function hide(){
    settings=null
    resize.disconnect()
    screen.remove()
    card.remove()
  }
  return {
    show(value){
      if(!settings)resize.observe(welcome)
      settings=value
      render()
    },
    hide,
    dispose(){
      disposed=true
      hide()
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
