// Disk 1's resident CP1 menu uses three one-byte, one-based room numbers.
// Persist only portable four-digit checkpoint codes. Never serialise RAM or
// touch the write-protected ADFs. Both machines can read the same codes.
const state=0x5c00+446048, current=state+53, slots=state+54, paused=state+57
const resident={A500:0x72aa0,A1200:0x18f7a0}
const storageKey=i=>'amiga.portal.checkpoint.v1.'+(i+1)
export const slotCodes=()=>[0,1,2].map(i=>{
  try{
    const code=localStorage.getItem(storageKey(i))
    return /^\d{4}$/.test(code)?code:null
  }catch{return null}
})

// CP1's three relative branches and linked allocation identify the
// resident menu. Code offsets change when the title or pause UI changes.
const menuSize=4608
function hasMenu(view,base){
  if(!base||view.byteLength<base+menuSize||view.getUint32(state+48)!==base||
     view.getUint32(base+12)!==0x4350312e||view.getUint32(base+16)!==base-0x4a00)return false
  for(let i=0;i<12;i+=4){
    const target=i+2+view.getInt16(base+i+2)
    if(view.getUint16(base+i)!==0x6000||target<20||target>=menuSize||target%2)return false
  }
  return true
}
function readCodes(ram,base){
  // The game stores 25 room codes and 12 later checkpoints as a single
  // table of distinct, four-digit, null-terminated strings.
  const data=new TextDecoder().decode(ram.subarray(base,base+menuSize))
  const tables=data.match(/(?:\d{4}\x00){37,}/g)
  if(tables?.length!==1||tables[0].length!==37*5)return
  const codes=tables[0].slice(0,-1).split('\x00')
  if(new Set(codes).size===codes.length)return codes
}

export function checkpoints(model,notify){
  const base=resident[model]
  let codes,previous,view
  return ram=>{
    if(!ram?.byteLength)return
    if(!view||view.buffer!==ram.buffer||view.byteOffset!==ram.byteOffset)
      view=new DataView(ram.buffer,ram.byteOffset,ram.byteLength)
    if(!hasMenu(view,base))return
    const values=ram.subarray(slots,slots+3)
    if(!codes){
      // Only seed a fresh, empty title screen. The game owns the slots
      // thereafter, including across room changes and quits to the title.
      if(ram.subarray(state+52,paused+1).some(Boolean))return
      codes=readCodes(ram,base)
      if(!codes)return
      const stored=slotCodes()
      for(let i=0;i<3;i++){
        const entry=codes.indexOf(stored[i])
        if(entry>=0)values[i]=entry+1
      }
      previous=values.slice()
      notify('ready',previous.filter(Boolean).length)
      return
    }
    // A native save copies CURRENT to the selected slot. Ignore blank
    // or unrelated memory as the game hands off to another disk.
    const room=ram[current]
    if(!room||room>25||ram[paused]>1)return
    for(let i=0;i<3;i++){
      if(values[i]===previous[i]||values[i]!==room)continue
      previous[i]=room
      const code=codes[room-1]
      try{
        localStorage.setItem(storageKey(i),code)
      }catch{
        notify('failed',i+1,code)
        continue
      }
      notify('saved',i+1,code)
    }
  }
}

export function checkpointControls(model,{show,flash,started}){
  const $=s=>document.querySelector(s)
  const saves=$('#save-guide'),note=$('#save-note')
  let storageReady=false
  const temporary=new Map()
  const syncSlots=checkpoints(model,(status,slot,code)=>{
    if(status==='ready'){
      storageReady=true
      note.textContent=slot?slot+' local '+(slot===1?'save':'saves'):'This device only'
    }else if(status==='saved'){
      temporary.delete(slot)
      note.textContent='Slot '+slot+' · '+code
      flash('Slot '+slot+' · This browser only · Keep code '+code,3800)
    }else{
      temporary.set(slot,code)
      note.textContent='Session only'
      flash('Session only · Write down code '+code+' before you close the game.',6000)
    }
  })
  $('#saved-games').hidden=!slotCodes().some(Boolean)
  $('#saves').onclick=$('#saved-games').onclick=()=>{
    const codes=slotCodes().map((code,index)=>temporary.get(index+1)||code)
    $('#copy-status').textContent=''
    const scope=$('#save-scope')
    if(temporary.size)scope.textContent='Storage unavailable. Copy your session codes before closing the game.'
    else if(started()&&!storageReady)scope.textContent='Local slots are not available yet. Write down your checkpoint code.'
    else scope.textContent='The A500 and A1200 share these three slots. Loading starts at the room entrance.'
    $('#saved-codes').replaceChildren(...codes.map((code,i)=>{
      const li=document.createElement('li')
      li.textContent='Slot '+(i+1)+(temporary.has(i+1)?' · Session only':'')
      const value=document.createElement('strong')
      value.textContent=code||'Empty'
      li.append(value)
      return li
    }))
    $('#copy-codes').disabled=!codes.some(Boolean)
    $('#copy-codes').onclick=async()=>{
      const text=codes.map((code,i)=>code?'Slot '+(i+1)+' · '+code:'').filter(Boolean).join('\n')
      try{
        await navigator.clipboard.writeText('Amiga Portal\n'+text)
        $('#copy-status').textContent='Copied. Save in your notes.'
      }catch{
        $('#copy-status').textContent='Select the codes above to copy.'
      }
    }
    show(saves)
  }
  $('#saves-back').onclick=()=>saves.close()
  return syncSlots
}
