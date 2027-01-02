// v0.5 and v0.51 share the linked chamber modules on Disk 1.
// Addresses from the matching A500/A1200 preview.sym files plus 0x5c00.
// Check the loaded module before interpreting any fields. Never modify guest RAM.
const legacy={
  A500: {vault:0x400c4,carrying:0x40696,acquired:0x40b50,both:0x4115c},
  A1200:{vault:0x400c8,carrying:0x4069a,acquired:0x40b52,both:0x4115e}
}
// In v0.52 the 3D build moved the non-vault equipment fields by four bytes.
const current={
  A500: {vault:0x400c4,carrying:0x4069a,acquired:0x40b54,both:0x41160},
  A1200:{vault:0x400c8,carrying:0x4069e,acquired:0x40b56,both:0x41162}
}
const layouts=new Map([['v0.5',legacy],['v0.51',legacy],['v0.52',current]])
export const hasKnownLayout=version=>layouts.has(version)
const word=(ram,i)=>ram[i]*256+ram[i+1]
function chamberEntry(ram){
  if(!ram||ram.length<0x5bc10||word(ram,0x5bc00)!==0x48e7||word(ram,0x5bc02)!==0xfffe||
     word(ram,0x5bc04)!==0x33c0||word(ram,0x5bc06)!==5||word(ram,0x5bc0a)!==0x4df9)return
  const entry=word(ram,0x5bc08)
  if(entry===0xbeaa||entry===0xbed6)return entry
}
export function equipment(ram,model,version) {
  const map=layouts.get(version)?.[model]
  if(!map||!ram||ram.length<0x5bc10)return 'unknown'
  if(word(ram,0x5bc00)===0x1146&&word(ram,0x5bc02)===0xfc27)return 'none'
  const entry=chamberEntry(ram)
  if(entry===0xbeaa)return word(ram,map.vault)===1?'carry':'none'
  if(entry!==0xbed6)return 'unknown'
  if(word(ram,map.carrying)===1)return 'carry'
  if(!word(ram,map.acquired))return 'none'
  return word(ram,map.both)===1?'both':'blue'
}

export function monitor({core,model,version,enabled,active,bezel,crt,notify,syncSlots,prefix=''}){
  const fps=document.querySelector('#fps')
  let then=0,frames=0,slow=0,warned=false,mode,ram
  function label(id,name,icon,locked){
    const b=document.getElementById(id)
    b.classList.toggle('locked',locked)
    b.querySelector('.name').textContent=name
    b.querySelector('use').setAttribute('href','#'+icon)
    b.setAttribute('aria-label',name+(locked?' portal unavailable':''))
  }
  function render(next){
    if(mode===next)return
    mode=next
    const carry=mode==='carry'
    label('pick',carry?'Drop':'Pick up',carry?'drop':'hand',false)
    label('primary',carry?'Nudge':'Blue',carry?'nudge':mode==='none'?'lock':'portal',mode==='none')
    const locked=mode==='none'||mode==='blue'
    label('secondary',carry?'Drop':'Orange',carry?'drop':locked?'lock':'portal',locked)
    document.querySelector('#game').classList.toggle('carry',carry)
  }
  // Keep raw clicks available at the title, in menus and for disk prompts.
  render(hasKnownLayout(version)?'none':'unknown')
  const sample=()=>{
    fps.hidden=!enabled()||!active()
    if(active()&&(hasKnownLayout(version)||syncSlots)){
      if(!ram?.byteLength)ram=core.EmulatorJSGetMemoryData?.('RETRO_MEMORY_SYSTEM_RAM')
      syncSlots?.(ram)
      if(hasKnownLayout(version))render(equipment(ram,model,version))
    }
    if(!active()){
      then=slow=0
      return
    }
    if(!enabled()){then=slow=0;warned=false;return}
    const now=performance.now()
    if(!then){
      then=now
      frames=core._get_current_frame_count()
      fps.textContent=prefix+'… / 50 FPS'
    }else if(now-then>=1000){
      const count=core._get_current_frame_count(),elapsed=now-then
      const rate=(count-frames)*1000/elapsed
      then=now
      frames=count
      if(rate<0||elapsed>5000){slow=0;return}
      fps.textContent=prefix+rate.toFixed(1)+' / 50 FPS'
      fps.classList.toggle('slow',rate<43)
      slow=rate<43?slow+elapsed:0
      if(slow>=6000&&!warned){
        warned=true
        const tip=bezel()?'Try turning Bezel off in Options':crt()?'Try turning CRT off':
          model==='A1200'?'The A500 needs less CPU':'Try closing other tabs'
        notify('Low FPS · '+tip,5000)
      }
    }
  }
  // Flush a just-selected slot before iOS suspends an installed app.
  const flush=()=>syncSlots?.(ram)
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
  sample()
  setInterval(sample,250)
  // Reuse the live Chip RAM view. Both machines count complete
  // 3D pictures at flips (0x24bd4 + 0x5c00). Other modules use PAL time alone.
  return function mouseClock(){
    return {time:core._get_current_frame_count()*20,
      flips:hasKnownLayout(version)&&chamberEntry(ram)?word(ram,0x2a7d4):undefined}
  }
}
