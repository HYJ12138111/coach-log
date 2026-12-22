// Only the grips claim pointer gestures. The rest of each card remains scrollable.
export function bindDrag(root,selector,{label,target,drop}){
  let active=false
  root.addEventListener('pointerdown',e=>{
    const grip=e.target.closest(selector)
    if(!grip||!e.isPrimary||e.button!==0||active)return
    e.preventDefault()
    active=true
    const host=root.closest('dialog')||document.body
    const scroll=grip.closest('.ds-scroll,.pe-body')
    const header=grip.closest('.live')?.querySelector('.session-head')
    const startX=e.clientX,startY=e.clientY
    const listeners=new AbortController()
    let x=startX,y=startY,ghost,hit,frame
    function locate(){
      const under=document.elementFromPoint(x,y)
      const next=under&&root.contains(under)?target(under,grip):null
      if(next!==hit){
        hit?.classList.remove('drop-here')
        hit=next
        hit?.classList.add('drop-here')
      }
    }
    function tick(){
      if(!root.isConnected||!grip.isConnected)return end()
      const bounds=scroll?.getBoundingClientRect()
      const top=bounds?.top??header?.getBoundingClientRect().bottom??68
      const bottom=bounds?.bottom??innerHeight-(innerWidth<=700?68:0)
      const dy=y<top+44?-12:y>bottom-44?12:0
      if(dy){(scroll||window).scrollBy(0,dy);locate()}
      frame=requestAnimationFrame(tick)
    }
    function move(ev){
      if(ev.pointerId!==e.pointerId)return
      x=ev.clientX;y=ev.clientY
      if(!ghost){
        if(Math.hypot(x-startX,y-startY)<6)return
        ghost=document.createElement('div')
        ghost.className='drag-shadow'
        ghost.textContent=label(grip)
        host.append(ghost)
        grip.classList.add('dragging')
        frame=requestAnimationFrame(tick)
      }
      ghost.style.left=Math.max(4,Math.min(x+10,innerWidth-ghost.offsetWidth-4))+'px'
      ghost.style.top=Math.max(4,y-52)+'px'
      locate()
    }
    function end(ev){
      if(ev?.pointerId!=null&&ev.pointerId!==e.pointerId)return
      listeners.abort()
      cancelAnimationFrame(frame)
      active=false
      if(!ghost)return
      ghost.remove()
      grip.classList.remove('dragging')
      hit?.classList.remove('drop-here')
      // A touch release can synthesize a click on the original add button.
      const suppress=event=>{
        if(grip.contains(event.target)||Math.hypot(event.clientX-x,event.clientY-y)<5){
          event.preventDefault()
          event.stopImmediatePropagation()
        }
      }
      window.addEventListener('click',suppress,{capture:true,once:true})
      setTimeout(()=>window.removeEventListener('click',suppress,true),250)
      if(ev?.type==='pointerup'&&grip.isConnected&&hit?.isConnected)drop(grip,hit)
    }
    for(const event of ['pointermove','pointerup','pointercancel','blur']){
      window.addEventListener(event,event==='pointermove'?move:end,{capture:event!=='blur',signal:listeners.signal})
    }
  })
}
