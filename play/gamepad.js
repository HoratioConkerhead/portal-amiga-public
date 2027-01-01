// Standard Gamepad API button order, with DualShock 4 labels in the guide.
export function gamepad(input,{ready,menu,notify}){
  const status=document.querySelector('#pad-state')
  const bindings=new Map([[0,'Space'],[1,'ControlLeft'],[2,'KeyE'],[3,'Enter'],
    [4,'Escape'],[6,'mouse0'],[7,'mouse2']])
  const walk=document.querySelector('#walk'),look=document.querySelector('#look')
  const live=new Set()
  let index=null,frame=0,options=false,previousAxes='',blocked=false
  function release(){
    for(const code of live)input.lift(code,0)
    live.clear()
    if(previousAxes&&!input.touching()){
      input.steer(walk,0,0)
      input.steer(look,0,0)
    }
    previousAxes=''
  }
  function disconnect(){
    release()
    cancelAnimationFrame(frame)
    frame=0
    index=null
    options=false
    status.textContent='Pair a controller and press a button'
  }
  function pads(){
    try{return Array.from(navigator.getGamepads?.()||[])}catch{return []}
  }
  function update(){
    const pad=pads().find(p=>p?.connected&&p.index===index)
    if(!pad){disconnect();return}
    frame=requestAnimationFrame(update)
    const down=i=>!!pad.buttons[i]?.pressed||pad.buttons[i]?.value>.4
    if(down(9)&&!options&&!blocked)menu()
    options=down(9)
    if(blocked||!ready()||input.touching()){release();return}
    for(const [i,code] of bindings){
      if(down(i)&&!live.has(code)){input.hold(code);live.add(code)}
      if(!down(i)&&live.delete(code))input.lift(code,0)
    }
    const x=Number(down(15))-Number(down(14))||pad.axes[0]||0
    const y=Number(down(13))-Number(down(12))||pad.axes[1]||0
    const a=pad.axes[2]||0,b=pad.axes[3]||0
    const mag=Math.hypot(a,b)
    const axes=[x,y,a,b].join(',')
    if(axes===previousAxes)return
    previousAxes=axes
    input.steer(walk,x,y)
    input.steer(look,a/Math.max(1,mag),b/Math.max(1,mag))
  }
  function connect(){
    if(index!==null)return
    const pad=pads().find(p=>p?.connected&&p.mapping==='standard')
    if(!pad)return
    index=pad.index
    status.textContent='Connected · '+pad.id.slice(0,52)
    notify('Controller connected')
    update()
  }
  window.addEventListener('gamepadconnected',connect)
  window.addEventListener('gamepaddisconnected',e=>{
    if(e.gamepad.index===index){disconnect();notify('Controller disconnected');connect()}
  })
  window.addEventListener('blur',()=>{blocked=true;release()})
  window.addEventListener('focus',()=>{blocked=false;connect()})
  connect()
}
