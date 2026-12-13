// Side-view joint rig. Feet and hands can be pinned independently.
const pi=Math.PI,rad=pi/180,clamp=n=>Math.max(0,Math.min(1,n)),ease=t=>(1-Math.cos(pi*clamp(t)))/2
const offset=([x,y],a,b)=>[x+a,y+b],along=([x,y],l,d)=>offset([x,y],l*Math.sin(d*rad),-l*Math.cos(d*rad))
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
function joint(a,b,u,v,s=1){
 let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||.001
 let c=(d*d+u*u-v*v)/(2*d),h=Math.sqrt(Math.max(0,u*u-c*c))*s
 return offset(a,(c*dx-h*dy)/d,(c*dy+h*dx)/d)
}
export function phase(m,t){
 let start=0,i=0
 for(let [name,len] of m.phases){
  if(t<start+len||i===m.phases.length-1)return {i,name,p:clamp((t-start)/len),len,start}
  i++;start+=len
 }
}
function rig(m,t,preview){
 const id=m.id,{i,p}=phase(m,t),E=ease(p),v=i===0?E:i===1?1:1-E
 let z=id==='repeat'?(i===0?E:1-E):v
 let A=[225,289],K=along(A,65,4),H=along(K,68,-5),S=along(H,78,4),R,W,B,L,F,G,heel=0,otherHeel=0,bg='',prop='',front='',mark=H,angle=0,mat=false,arm,arm2,mirror=false
 const squat=(q,x=225,y=289)=>{A=[x,y];K=along(A,65,4+25*q);H=along(K,68,-5-72*q);S=along(H,78,4+29*q)}
 const bench=(x,y,w,h)=>{bg+=rect(x+6,y+3,w-12,h-3,'#ccd7dc')+rect(x,y,w,7,'#496477')+rect(x+12,y+11,3,h-15,'#e9eff1')}
 function rail(x){bg+=rect(x,116,7,188,'#acbec8')+rect(x-3,111,13,9,'#496477');arm=()=>offset([x,129],3,0)}
 let isSquat=['squat','back','goblet','repeat'].includes(id)
 if(isSquat){
  squat(z)
  arm=()=>along(S,77,132-45*z)
  if(id==='goblet')arm=()=>offset(S,24,9)
  if(id==='back')arm=()=>offset(S,-4,1)
 }else if(['split','lunge','bulgarian'].includes(id)){
  let raised=id==='bulgarian'
  A=[277,289];K=along(A,65,-8+22*z);H=along(K,68,-30-47*z);S=along(H,78,9+8*z)
  B=raised?[124,230]:[153,270];otherHeel=raised?118:66
  if(raised)bench(88,248,70,56)
  L=joint(H,B,68,65,-1)
  if(id==='split'){rail(300);arm2=arm;arm=null}
  else arm=()=>offset(S,36,19)
 }else if(['rdl','barhinge'].includes(id)){
  A=[245,289];K=along(A,65,5+5*z);H=along(K,68,-9-33*z);S=along(H,78,6+62*z)
  arm=()=>along(S,78,167+31*z)
 }else if(['calf','sole','march'].includes(id)){
  let h=id==='march'?0:z
  heel=h*39;A=[222+13*h,289-14*h];K=along(A,65,3);H=along(K,68,-4);S=along(H,78,4)
  rail(291);arm2=arm;arm=null
  if(id==='sole'){L=along(H,68,166);B=along(L,65,238);otherHeel=18}
  if(id==='march'){
   L=K;B=A;K=along(H,68,171-82*z);A=along(K,65,185+6*z)
   bg+=line(offset(B,14,7),offset(A,14,7),'#ae5211',6)
   front+=line(offset(A,9,4),offset(A,15,13),'#ce661b',5)
  }
 }else if(['seat','loadseat'].includes(id)){
  H=[184,222];S=along(H,78,10);K=along(H,68,92-13*z);A=[254+10*z,289-14*z];heel=38*z
  bench(140,238,78,66)
  arm=()=>offset(K,-15,id==='loadseat'?-20:-10)
 }else if(id==='wall'){
  const depth=preview?ease(Math.min(t,m.sec-t)/2):1
  H=[188,174+19*depth];A=[251,289];K=joint(H,A,68,65,-1);S=along(H,78,0)
  bg+=rect(160,32,10,272,'#9ab0bd');arm=()=>offset(S,34,20)
 }else if(id==='step'){
  bench(244,264,85,40)
  A=[271,249];B=[190+51*z,289-48*z];H=[210+50*z,162-44*z];K=joint(H,A,68,65,-1);L=joint(H,B,68,65,-1)
  S=along(H,78,23-18*z);arm=()=>offset(S,35,19)
 }else if(['bridge','dead'].includes(id)){
  mat=true;mirror=true;bg+=rect(56,300,360,5,'#537584')
  S=[161,283]
  if(id==='bridge'){
   H=along(S,78,90-29*z);A=[323,285];K=joint(H,A,68,65,-1)
   arm=()=>offset(S,78,7)
  }else{
   H=[239,283];K=along(H,68,4+61*z);A=along(K,65,90-24*z)
   L=along(H,68,-3);B=along(L,65,90);heel=-75+36*z;otherHeel=-78
   arm=()=>along(S,78,5);arm2=()=>along(S,78,-6-68*z)
  }
 }else if(id==='pogo'){
  let f=i===1?4*p*(1-p):0,q=i===0?1-p:i===1?0:p
  heel=27*(1-q);squat(.12*q,223,289-10*(1-q)-19*f);arm=()=>offset(H,5,-10)
 }else if(['box','jump'].includes(id)){
  let box=id==='box',x=box?172:225
  if(box)bench(244,263,105,41)
  let q=[.62*E,.62*(1-p*p),box?.44*Math.sin(p*pi):.08*Math.sin(p*pi),.62*(1-(1-p)**2),.62*(1-E),0][i]
  let air=i===2?4*p*(1-p):0,a=i<2?0:i===2?p:1
  squat(q,x+(box?113*a:0),289-56*air-(box?41*a:0))
  if(i===5){
   let f=ease(p*2),g=ease(p*2-1)
   H=[284-54*f-59*g,115+41*f];S=along(H,78,5+9*Math.sin(pi*p))
   B=[285-113*f,248+41*f-13*Math.sin(pi*f)];L=joint(H,B,68,65,-1)
   A=[285-113*g,248+41*g-14*Math.sin(pi*g)];K=joint(H,A,68,65,-1)
  }
  let swing=[170+65*E,235-198*E,37+35*p,72+47*E,119+51*E,170][i]
  arm=()=>along(S,76,swing)
 }
 if(!B){B=offset(A,15,-3);L=offset(K,12,-2);otherHeel=heel}
 W=arm?arm():offset(S,13,76);R=joint(S,W,39,40,1)
 G=arm2?arm2():offset(W,8,-3);F=joint(offset(S,6,0),G,39,40,1)
 if(id==='bridge'){R=mix(S,W,.52);F=offset(R,4,-4)}
 if(id==='goblet'||id==='back'){R=offset(S,id==='back'?-21:16,34);F=offset(R,9,-1)}
 if(id==='pogo'){R=offset(S,-21,32);F=offset(R,6,0)}
 if(['rdl','barhinge'].includes(id)){R=mix(S,W,.5);F=offset(R,6,-2)}
 const weight=(pt,r)=>circle(pt,r,'#283b49')+circle(pt,r*.66,'#435e70')+circle(pt,r*.26,'#d7e0e2')
 if(id==='goblet')prop+=line(W,offset(W,0,22),'#344656',6)+line(offset(W,-6,0),offset(W,6,0),'#2a404f',10)+line(offset(W,-6,22),offset(W,6,22),'#2a404f',10)
 if(id==='back'||id==='barhinge')front+=weight(W,19)
 if(id==='rdl')front+=weight(W,12)
 if(id==='loadseat')front+=weight(W,11)
 angle=Math.atan2(S[0]-H[0],H[1]-S[1])/rad
 mark=['calf','seat','loadseat','sole','pogo'].includes(id)?A:['split','bulgarian','lunge','step','march','jump','box'].includes(id)?K:H
 return {A,K,H,S,R,W,B,L,F,G,heel,otherHeel,bg,prop,front,angle,mark,mat,mirror}
}
const line=(a,b,c,w)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>'
const rect=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
const circle=(a,r,c)=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+r+'" fill="'+c+'"/>'
const path=(d,c)=>'<path d="'+d+'" fill="'+c+'"/>'
const group=(a,d,inner)=>'<g transform="translate('+a.join(' ')+') rotate('+d+')">'+inner+'</g>'
function segment(a,b,w,v,c){
 let dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)
 return group(a,Math.atan2(dy,dx)/rad,path('M0 -'+w+' Q'+l*.35+' '+(-w*1.12)+' '+l+' -'+v+' a'+v+' '+v+' 0 0 1 0 '+2*v+' Q'+l*.4+' '+(w*1.14)+' 0 '+w+' a'+w+' '+w+' 0 0 1 0 -'+2*w,c))
}
export function draw(m,t,thumb=false,preview=false){
 const {A,K,H,S,R,W,B,L,F,G,heel,otherHeel,bg,prop,front,angle,mark,mat}=rig(m,t,preview)
 const ink='#213340',skin='#ce875a',light='#e4a779',cloth='#1977a4',pale='#6eb6ce'
 function leg(k,a,d,far){
  let c=far?'#a76040':skin,sh=far?'#142938':ink
  return segment(H,k,14,8,c)+segment(k,mix(k,a,.34),7,8,c)+segment(mix(k,a,.34),a,8,4,c)+
  segment(H,mix(H,k,.54),16,13,sh)+line(mix(H,k,.35),mix(H,k,.55),'#60798b',3)+
  group(a,d,rect(-5,-5,10,10,far?'#bccbd0':'#fff')+path('M-7 2 L4 3 Q11 8 21 8 Q28 9 27 14 L-9 14Z',far?'#718b9b':'#fefefe')+line([-8,14],[26,14],ink,2.6)+line([3,7],[12,10],cloth,2.6))
 }
 function arm(a,b,c,col){return segment(a,b,7.4,5.3,col)+segment(b,c,5.5,3.8,col)+circle(c,5.3,col)}
 let hd=mat?-88:Math.max(-12,angle*.7-1)
 let neck=mat?offset(S,-15,4):along(S,16,angle*.8),head=along(neck,14,hd)
 let body=group(H,angle,path('M-15 0 Q-11 -27 -17 -59 Q-21 -82 -4 -85 L10 -82 Q21 -74 18 -54 L13 -4 L17 2Z',cloth)+path('M-15 0 Q-11 -25 -17 -56 L-7 -51 L-6 0Z',pale)+path('M-15 -6 L14 -7 L15 3 L-15 4Z',ink)+path('M-13 -77 Q-8 -91 8 -83 L6 -77Z','#bce3ed'))
 return bg+'<ellipse cx="235" cy="305" rx="99" ry="3" fill="#2f4858" opacity=".09"/>'+
 arm(offset(S,6,0),F,G,'#af6947')+leg(L,B,otherHeel,true)+leg(K,A,heel,false)+line(S,neck,skin,16)+body+
 group(head,hd,path('M-12 -9 Q-7 -20 9 -12 L13 -5 L13 -1 L16 4 L12 5 L10 14 L2 14 L-9 8Z',light)+path('M-12 6 Q-21 -13 -6 -17 Q2 -21 14 -14 L15 -8 L6 -6 L0 -1 L-2 5 L-7 3 L-8 8Z',ink)+circle([-3,3],3,skin)+circle([10,-1],1.3,ink))+
 prop+arm(S,R,W,light)+line(mix(R,W,.72),mix(R,W,.79),ink,10)+front+
 (thumb?'':circle(mark,7,'#fff')+circle(mark,4.6,'#bd5215'))
}
