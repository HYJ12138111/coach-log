import { esc } from './dom.js'

// A chart is drawn for the width it has, so its text keeps one size on every screen and in a fold opened later.
export function fit(box,draw){
  let last=0
  const watch=new ResizeObserver(()=>{
    if(!box.isConnected){watch.disconnect();return}
    if(!box.clientWidth||box.clientWidth===last)return
    last=box.clientWidth
    draw(last,box)
  })
  watch.observe(box)
}

const colors=['#62758a','#8450a3','#b74518','#135cca']
export function color(i,n){return colors[i+4-n]}
const dash=['3 5','8 4','7 3 2 3','none']
export function clock(value){
  if(!Number.isFinite(value))return '—'
  const v=Math.round(value*100)
  const decimal=String(v%100).padStart(2,'0').replace(/0+$/,'')
  return Math.floor(v/6000)+':'+String(Math.floor(v/100)%60).padStart(2,'0')+(decimal?'.'+decimal:'')
}

// Keep exact hit targets on long interval sets. Missing splits break the line.
export function plot(box,lines,labels,pick){
  const values=lines.flatMap(s=>s.values).filter(Number.isFinite)
  if(!values.length){
    box.innerHTML='<p class="sp-empty">暂无实测用时，可在编辑本课时补填。</p>'
    return
  }
  const W=Math.max(box.clientWidth,255,96+(labels.length-1)*(labels.length<5?51:25))
  const H=220,left=65,right=32,count=labels.length
  const lo=Math.min(...values),hi=Math.max(...values)
  const step=[.1,.2,.5,1,2,3,5,10,15,20,30,45,60,90,120,180,300,600,900,1200,1800,3600].find(x=>4*x>=hi-lo)||Math.ceil((hi-lo)/4)
  let start=Math.floor(lo/step)*step,end=Math.ceil(hi/step)*step
  if(end-start<step*1.5){start=Math.max(0,start-step);end+=step}
  const pitch=(W-left-right)/Math.max(1,count-1)
  const X=i=>count===1?(left+W-right)/2:left+i*pitch
  const Y=t=>26+147*(t-start)/(end-start)
  let grid='',marks='',hits=''
  for(let i=0;i<=Math.round((end-start)/step);i++){
    const t=start+i*step,y=Y(t)
    grid+='<path d="M'+(left-4)+' '+y+'H'+(W-right+5)+'" stroke="#dce6f7"/><text x="'+(left-13)+'" y="'+(y+4)+'" text-anchor="end">'+clock(t)+'</text>'
  }
  grid+='<path d="M'+X(pick)+' 9V187" stroke="#78a7e6" stroke-dasharray="3 3"/>'
  lines.forEach(({values},i)=>{
    const c=color(i,lines.length)
    let path='',dots=''
    values.forEach((v,j)=>{
      if(!Number.isFinite(v))return
      const x=X(j),y=Y(v)
      path+=(Number.isFinite(values[j-1])?'L':'M')+x+' '+y
      if(j===pick)dots+='<circle cx="'+x+'" cy="'+y+'" r="11" fill="'+c+'" opacity=".16"/>'
      dots+='<circle cx="'+x+'" cy="'+y+'" r="'+(j===pick?6:4.6)+'" stroke="white" stroke-width="1.6" fill="'+c+'"/>'
      if(lines.length===1&&(pitch>=62||j===pick))
        dots+='<text class="sp-val" x="'+x+'" y="'+(y-12)+'" text-anchor="middle">'+clock(v)+'</text>'
    })
    marks+='<path d="'+path+'" stroke="'+c+'" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="'+dash[i+4-lines.length]+'" fill="none"/>'+dots
  })
  labels.forEach((label,i)=>{
    const x=X(i),txt=lines.map(s=>s.name+' '+clock(s.values[i])).join('，')
    const w=Math.min(62,pitch)
    hits+='<text x="'+x+'" y="210" text-anchor="middle">'+esc(label)+'</text><g role="button" tabindex="0" data-point="'+i+'" aria-pressed="'+(i===pick)+'" aria-label="'+esc(label+'，'+txt)+'"><rect x="'+(x-w/2)+'" width="'+w+'" height="'+H+'" fill="transparent"/></g>'
  })
  box.innerHTML='<svg width="'+W+'" height="'+H+'" role="group" aria-label="分段用时，越高用时越短">'+grid+marks+hits+'</svg>'
}
