import { motion } from './motion.js'
import { athlete, paints, shadow } from './athlete.js'
// Side-view joint rig. Feet and hands can be pinned independently.
const pi=Math.PI,rad=pi/180,clamp=n=>Math.max(0,Math.min(1,n)),ease=t=>(1-Math.cos(pi*clamp(t)))/2
const offset=([x,y],a,b)=>[x+a,y+b],along=([x,y],l,d)=>offset([x,y],l*Math.sin(d*rad),-l*Math.cos(d*rad))
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
// Rotate about the forefoot while the heel rises. Keep the sole on the floor.
const onToes=(x,d)=>offset([x,304],-27*Math.cos(d*rad)+13*Math.sin(d*rad),-27*Math.sin(d*rad)-13*Math.cos(d*rad)-2*Math.cos(d*rad)**8)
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
 const depth=m.hold?(preview?ease(Math.min(t,m.sec-t)/2):1):z
 if(['seatdrive','bandknee','legcurl'].includes(id)){
   const machine=id==='legcurl'
   H=[186,218];S=along(H,78,machine?-11:0)
   bench(153,232,86,72)
   bg+=line([163,226],offset(S,-24,-10),'#496477',12)
   K=along(H,68,id==='seatdrive'?94-26*z:94)
   A=along(K,65,machine?103+86*z:id==='bandknee'?180-75*z:180)
   heel=machine?-77+86*z:id==='bandknee'?-75*z:0
   arm=()=>offset(S,29,70)
   if(id==='seatdrive'){
     L=[252,223];B=[252,288]
     front=line(mix(H,L,.78),mix(H,K,.78),'#b95418',9)
   }else if(machine){
     bg+=rect(229,240,20,60,'#a5b8c1')+line([218,201],[218,236],'#496477',9)
     front=circle([225,200],12,'#304c60')+line(K,mix(K,A,.83),'#678b9e',6)+circle(K,6,'#304c60')+circle(offset(mix(K,A,.83),-9*Math.cos(heel*rad),-9*Math.sin(heel*rad)),11,'#304c60')
   }else{
     L=[250,223];B=[250,288]
     arm=()=>offset(S,44,29)
     front=line(arm(),along(along(A,17,90+heel),14,180+heel),'#b95418',5)
   }
 }else if(id==='press'){
   H=[195,241];S=along(H,78,-51)
   A=along(H,130-35*z,45);K=joint(H,A,68,65,-1);heel=-135
   const plate=along(A,20,45)
   bg=line([129,278],[349,58],'#a3b8c5',9)+line([79,172],[192,264],'#496477',14)+line([189,264],[218,235],'#496477',12)+rect(98,295,248,8,'#496477')+rect(168,255,13,41,'#496477')
   front=line(offset(plate,-42,-42),offset(plate,32,32),'#324e61',9)+circle(offset(plate,26,26),15,'#526f81')
   arm=()=>offset(H,-12,8)
 }else if(id==='cablerow'){
   H=[168,282];S=along(H,78,-5)
   A=[295,272];K=joint(H,A,68,65,-1);heel=-65
   arm=()=>offset(S,68-44*z,33+15*z)
   bg=rect(85,298,294,7,'#496477')+rect(361,135,12,164,'#496477')+rect(351,236-39*z,31,36,'#7d99a8')+line([299,234],[319,294],'#496477',8)+line([360,253],arm(),'#496477',3)
   front=circle(arm(),6,'#254355')
 }else if(id==='kickback'){
   rail(281);arm2=arm;arm=null
   L=K;B=A;K=along(H,68,186+21*z);A=along(K,65,191+19*z);heel=12+18*z
   front=line(mix(B,L,.16),mix(A,K,.16),'#b95418',6)
 }else if(['ballbridge','bandbridge'].includes(id)){
   mat=true;bg=rect(50,300,365,5,'#537584')
   S=[130,283];arm=()=>offset(S,77,9)
   if(id==='ballbridge'){
     H=along(S,78,90-29*z);A=[294,285];K=joint(H,A,68,65,-1)
     L=offset(K,19,-5);B=offset(A,19,-3)
     prop=circle(offset(K,10,-6),11,'#c96829')
   }else{
     bench(305,269,76,35)
     H=along(S,78,90-17*[E,1,1,1-E][i])
     B=[331,256];L=joint(H,B,68,65,-1);otherHeel=-66
     const lift=[0,E,1-E,0][i]
     A=mix(B,offset(H,48,-83),lift);K=joint(H,A,68,65,-1);heel=-66
     front=line(offset(B,16,-13),offset(A,16,-13),'#b95418',6)
   }
 }else if(['chair','snap','mini','hopstick'].includes(id)){
   let q=id==='chair'?.91*z:.52*z,x=231,y=289
   if(id==='chair')bench(107,227,107,77)
   if(id==='snap')q=[0,.59*E,.59,.59*(1-E)][i]
   if(id==='hopstick'){
     q=[.42*E,.42*(1-E),0,.42*E,.42,.42*(1-E)][i]
     if(i===2)y-=27*4*p*(1-p)
   }
   squat(q,x,y)
   if(['mini','hopstick'].includes(id)){
     L=along(H,68,149-13*q);B=along(L,65,171-17*q)
     if(id==='mini'){rail(281);arm2=arm}
   }
   arm=()=>along(S,76,id==='snap'?[171-151*E,20+173*E,193,193-22*E][i]:124-40*q)
 }else if(['reverse','splithold'].includes(id)){
   const step=id==='reverse'?ease(depth*2.2):1
   const bend=id==='reverse'?ease((depth-.23)/.77):depth
   A=[263,289];K=along(A,65,3+13*bend-6*step)
   H=along(K,68,-5-20*step-43*bend);S=along(H,78,6+11*bend)
   B=[251-116*step,289-18*step-19*Math.sin(pi*step)]
   L=joint(H,B,68,65,-1);otherHeel=step*65
   arm=()=>offset(S,35,19)
 }else if(id==='lower'){
   bench(150,272,108,32)
   A=[229,257];K=along(A,65,5+25*z);H=along(K,68,-6-53*z)
   S=along(H,78,4+18*z)
   B=[266,243+46*z];L=joint(H,B,68,65,-1);otherHeel=-12
   rail(279);arm2=()=>[282,120];arm=()=>offset(S,23,49)
 }else if(id==='drive'){
   bench(242,270,83,34);A=[259,255]
   H=[207+48*z,171-48*z];K=joint(H,A,68,65,-1)
   S=along(H,78,18-14*z)
   L=along(H,68,165-76*z);B=along(L,65,214-29*z)
   B[1]=Math.min(289,B[1]);L=joint(H,B,68,65,-1)
   arm=()=>offset(S,45*z+3,68-46*z);arm2=()=>offset(S,-28*z,66)
 }else if(['hingeone','kickstand','row','crossrdl'].includes(id)){
   const q=id==='row'?.98:z
   A=[226,289];K=along(A,65,5+6*q);H=along(K,68,-8-28*q);S=along(H,78,6+58*q)
   if(id==='hingeone'||id==='crossrdl'){
     L=along(H,68,197+49*q);B=along(L,65,207+36*q);otherHeel=58*q
     arm=()=>along(S,76,173)
     if(id==='crossrdl'){
       arm=()=>offset(S,18,47)
       arm2=()=>along(S,78,178+20*q)
     }
   }else{
     B=[169,269];L=joint(H,B,68,65,-1);otherHeel=60
     arm=()=>along(S,78,169+27*q)
     if(id==='row'){
       bench(272,220,82,84)
       arm2=()=>[301,215]
       arm=()=>offset(S,-6-31*z,77-43*z)
     }
   }
 }else if(['onebridge','longbridge','slider','thrust','heelhold'].includes(id)){
   mat=true;bg+=rect(50,300,365,5,'#537584')
   S=[130,283]
   if(id==='thrust'){
     S=[142,211];bench(74,226,87,78)
     H=along(S,78,133-36*z);A=[282,289]
   }else if(id==='slider'){
     H=along(S,78,62+18*z);A=[291+38*z,282];heel=-32
     bg+=rect(A[0]-20,297,45,4,'#405769')
   }else{
     const long=id==='longbridge'||id==='heelhold'
     H=along(S,78,90-(long?18:29)*depth)
     A=[long?331:294,285]
   }
   K=joint(H,A,68,65,-1)
   if(id==='onebridge'){L=along(H,68,7-23*z);B=along(L,65,87-24*z);otherHeel=-60}
   arm=id==='thrust'?()=>offset(H,0,-17):()=>offset(S,77,9)
 }else if(['tib','bentone','calfhold','benttwo','ecc','curl','wallmarch','onehold'].includes(id)){
   let h=depth
   if(id==='onehold')h=preview?ease(Math.min(t,m.sec-t)):1
   if(id==='ecc')h=[E,1,1-E,0][i]
   if(['tib','curl','wallmarch'].includes(id))h=0
   const bent=['bentone','benttwo'].includes(id)
   heel=37*h;A=onToes(246,heel)
   K=along(A,65,bent?22:3);H=along(K,68,bent?-34:-4);S=along(H,78,bent?14:4)
   if(id==='tib'){
     bg+=rect(148,30,10,274,'#a4b6ba')
     H=[175,164];S=along(H,78,0);K=joint(H,A,68,65,-1)
     A=offset(A,-4*z,-3*z);heel=-30*z
   }else{
     if(id==='benttwo'||id==='wallmarch'||id==='onehold'){
       bg+=rect(324,30,10,274,'#a4b6ba')
       if(id==='onehold'){
         const lift=preview?ease(Math.min(t,m.sec-t)-1):1
         S=along(H,78,14)
         B=offset(A,-37*lift,-18*lift);L=joint(H,B,68,65,-1);otherHeel=heel
       }
       if(id==='wallmarch'){
         H=along(A,133,14);K=mix(H,A,.5);S=along(H,78,14)
         B=A;L=K;K=along(H,68,165-84*z);A=along(K,65,199-15*z)
       }
       if(id==='benttwo')S=along(H,78,24)
       arm=()=>[320,130]
     }else{
       rail(286);arm2=arm;arm=null
       if(id==='bentone'){L=along(H,68,173);B=along(L,65,232);otherHeel=18}
       if(id==='ecc'){
         let f=[0,E,1,1-E][i]
         B=offset(A,-6-36*f,-15*f);L=joint(H,B,68,65,-1);otherHeel=heel
       }
       if(id==='curl'){
         L=K;B=A;K=along(H,68,184);A=along(K,65,194+64*z);heel=65*z
         bg+=line(mix(B,L,.14),mix(A,K,.14),'#b95418',7)
       }
     }
   }
 }else if(['bird','bear','plank','push','incline','climber'].includes(id)){
   bg+=rect(55,300,360,5,'#537584')
   if(id==='bird'||id==='bear'){
     let lift=id==='bear'?depth*10:0
     H=[189,227-lift];S=[267,222-lift]
     B=[124,291];L=[189,291-lift];K=L;A=B;heel=90;otherHeel=90
     if(id==='bird'){
       K=along(H,68,180+88*z);A=along(K,65,270);heel=165-78*z;otherHeel=165
       arm2=()=>along(offset(S,6,0),79,180-94*z)
     }else{
       A=B=[126,275];K=L=[189,291-lift]
       heel=otherHeel=56
     }
     arm=()=>[268,295]
   }else{
     const incline=id==='incline',plank=id==='plank'
     if(incline)bench(292,218,95,86)
     A=[115,276];heel=59
   const theta=plank?88-depth*4:incline?51+15*z:74+(id==='push'?13*z:0)
     H=along(A,132,id==='climber'?71-6*Math.sin(pi*z):theta);K=mix(H,A,.51);S=along(H,78,theta)
     arm=()=>plank?offset(S,40,297-S[1]):incline?[315,213]:[320,295]
     if(id==='climber'){
       B=A;L=K;otherHeel=heel
       K=along(H,68,251-125*z);A=along(K,65,251+42*z+35*Math.sin(pi*z));heel=59+55*z
     }
   }
 }else if(id==='walkover'){
   const lead=i===0?E:1,trail=i===0?0:i===1?E:1
   const foot=(f,d)=>[166+122*f+d,289-65*Math.sin(pi*f)]
   A=foot(lead,3);B=foot(trail,-3)
   const shift=i===0?.5*E**2:i===1?1-.5*(1-E)**2:1
   const x=166+122*shift
   const y=Math.max(158,...[A,B].map(([a,b])=>b-Math.sqrt(Math.max(0,132**2-(x-a)**2))))
   H=[x,y];K=joint(H,A,68,65,-1);L=joint(H,B,68,65,-1);S=along(H,78,4)
   const swing=24*(Math.sin(pi*lead)-Math.sin(pi*trail))
   arm=()=>offset(S,10-swing,56);arm2=()=>offset(S,10+swing,56)
   bg=rect(215,300,24,4,'#576974')+rect(226,270,5,31,'#576974')+circle([228,270],6,'#ba5215')
 }else if(isSquat){
  squat(z)
  arm=()=>along(S,77,132-45*z)
  if(id==='goblet')arm=()=>offset(S,24,9)
  if(id==='back')arm=()=>offset(S,-4,1)
 }else if(['split','lunge','bulgarian','dbsplit'].includes(id)){
  let raised=id==='bulgarian'
  A=[277,289];K=along(A,65,-8+22*z);H=along(K,68,-30-47*z);S=along(H,78,9+8*z)
  B=raised?[124,230]:[153,270];otherHeel=raised?118:66
  if(raised)bench(88,248,70,56)
  L=joint(H,B,68,65,-1)
  if(id==='split'){rail(300);arm2=arm;arm=null}
  else if(id==='dbsplit')arm=()=>offset(S,1,78)
  else arm=()=>offset(S,36,19)
 }else if(['rdl','barhinge'].includes(id)){
  A=[245,289];K=along(A,65,5+5*z);H=along(K,68,-9-33*z);S=along(H,78,6+62*z)
  arm=()=>along(S,78,167+31*z)
 }else if(['calf','sole','march','dbcalf','hipiso'].includes(id)){
  let h=['march','hipiso'].includes(id)?0:z
  heel=h*39;A=onToes(249,heel);K=along(A,65,3);H=along(K,68,-4);S=along(H,78,4)
  if(id==='hipiso'){arm=()=>offset(S,31,33);arm2=()=>offset(S,-18,66)}
  else if(id==='dbcalf')arm=()=>offset(S,0,78)
  else{rail(291);arm2=arm;arm=null}
  if(id==='sole'){L=along(H,68,166);B=along(L,65,238);otherHeel=18}
  if(id==='march'||id==='hipiso'){
   L=K;B=A;K=along(H,68,171-82*depth);A=along(K,65,185+6*depth)
   bg+=line(offset(B,14,7),offset(A,14,7),'#ae5211',6)
   front+=line(offset(A,9,4),offset(A,15,13),'#ce661b',5)
  }
 }else if(['seat','loadseat'].includes(id)){
  H=[184,222];S=along(H,78,10);K=along(H,68,92-13*z);heel=38*z
  A=onToes(281,heel)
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
 }else if(id==='bandhold'){
  mat=true;bg=rect(50,300,365,5,'#537584')
  S=[141,283];H=[219,283];arm=()=>offset(S,77,9)
  K=along(H,68,-3);A=along(K,65,90);heel=-87
  L=along(H,68,5+63*z);B=along(L,65,90-19*z);otherHeel=-84+8*z
  front=line(offset(A,10,-17),offset(B,11,-17),'#b95418',6)
 }else if(['bridge','dead','dbdead'].includes(id)){
  mat=true;mirror=true;bg+=rect(56,300,360,5,'#537584')
  S=[161,283]
  if(id==='bridge'){
   H=along(S,78,90-29*z);A=[323,285];K=joint(H,A,68,65,-1)
   arm=()=>offset(S,78,7)
  }else{
   H=[239,283];K=along(H,68,4+61*z);A=along(K,65,90-24*z)
   L=along(H,68,-3);B=along(L,65,90);heel=-75+36*z;otherHeel=-78
   arm=()=>along(S,78,5);arm2=()=>along(S,78,-6-68*z)
   if(id==='dbdead'){arm=()=>along(S,77,3);arm2=arm}
  }
 }else if(id==='minihops'){
  const step=i===0?0:i===1?p:1
  const air=i===1?4*p*(1-p):0
  const bend=i===0?.28*(1-E):i===1?.31*air:.28*E
  squat(bend,226,289-48*air)
  for(let j=-1;j<=2;j++){
    const x=282+112*(j-step)
    if(x<40||x>420)continue
    bg+=rect(x-13,300,26,4,'#536c77')+rect(x-2,277,5,24,'#536c77')+circle([x,277],6,'#bd5215')
  }
  arm=()=>along(S,76,180+34*(1-step)-93*air+34*step)
 }else if(id==='pogo'||id==='singlepogo'){
  let f=i===1?4*p*(1-p):0,q=i===0?1-p:i===1?0:p
  heel=27*(1-q)
  const [x,y]=onToes(250,heel)
  squat(.12*q,x-9*f,y-19*f);arm=()=>offset(H,5,-10)
  if(id==='singlepogo'){L=along(H,68,152);B=along(L,65,210);otherHeel=26}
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
 if(!B){B=offset(A,10,-3);L=offset(K,5,-2);otherHeel=heel}
 W=arm?arm():offset(S,13,76);R=joint(S,W,39,40,1)
 G=arm2?arm2():offset(W,8,-3);F=joint(offset(S,6,0),G,39,40,1)
 if(['bridge','onebridge','longbridge','slider','ballbridge','bandbridge'].includes(id)){R=mix(S,W,.52);F=offset(R,4,-4)}
 if(id==='plank'){R=[S[0],294];F=offset(R,6,-4)}
 if(id==='row'){R=offset(S,-4-37*z,39-40*z);F=mix(S,G,.5)}
 if(['push','incline','bird','bear','climber'].includes(id)){
   R=joint(S,W,39,40,1);F=joint(offset(S,6,0),G,39,40,1)
 }
 if(id==='goblet'||id==='back'){R=offset(S,id==='back'?-21:16,34);F=offset(R,9,-1)}
 if(id==='pogo'||id==='singlepogo'){R=offset(S,-21,32);F=offset(R,6,0)}
 if(['rdl','barhinge'].includes(id)){R=mix(S,W,.5);F=offset(R,6,-2)}
 const weight=(pt,r)=>circle(pt,r,'#283b49')+circle(pt,r*.66,'#435e70')+circle(pt,r*.26,'#d7e0e2')
 if(id==='goblet')prop+=line(W,offset(W,0,22),'#344656',6)+line(offset(W,-6,0),offset(W,6,0),'#2a404f',10)+line(offset(W,-6,22),offset(W,6,22),'#2a404f',10)
 if(id==='back'||id==='barhinge')front+=weight(W,19)
 if(['rdl','kickstand','row','dbsplit','dbcalf'].includes(id))front+=weight(W,12)
 if(id==='crossrdl')prop+=weight(G,12)
 if(id==='dbdead')front+=weight(W,12)
 if(id==='loadseat')front+=weight(W,11)
 angle=Math.atan2(S[0]-H[0],H[1]-S[1])/rad
 mark=['calf','seat','loadseat','sole','pogo'].includes(id)?A:['split','bulgarian','lunge','step','march','jump','box'].includes(id)?K:H
 if(['tib','calfhold','benttwo','bentone','ecc','curl'].includes(id))mark=A
 if(['drive','mini','lower','hopstick','reverse','splithold','wallmarch','climber'].includes(id))mark=K
 if(['row','push','incline'].includes(id))mark=R
 if(['seatdrive','bandknee','press','legcurl','bandbridge'].includes(id))mark=K
 if(['onehold','kickback'].includes(id))mark=A
 if(['walkover','dbsplit','bandhold'].includes(id))mark=K
 if(id==='hipiso')mark=K
 if(id==='singlepogo'||id==='minihops')mark=A
 if(id==='dbcalf')mark=A
 if(id==='cablerow')mark=R
 return {A,K,H,S,R,W,B,L,F,G,heel,otherHeel,bg,prop,front,angle,mark,mat,mirror}
}
const line=(a,b,c,w)=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round"/>'
const rect=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
const circle=(a,r,c)=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+r+'" fill="'+c+'"/>'

// Front view for lateral motion. Side planks use the same body proportions, rotated about the shoulder.
const frontal = new Set(['bandwalk','lateral','abduct','hipdrop','carry','linehop','sideplank','adduct','seatout','sideleg','bandleg','stickover','starplank','yreach','bandtravel','skater'])
const frontKeys=new Set(['ref_bandwalk','ref_pallof','ref_suitcase'])
export const perspective=m=>frontal.has(m.id)||frontKeys.has(m.id)?'正面':'侧面'
function frontView(m,t,thumb,preview,joints=false){
 const {i,p}=phase(m,t),id=m.id,e=ease(p),z=i===0?e:i===1?1:1-e
 const navy='#213340',dark='#345364',model=athlete(thumb)
 let h=[230,159],r=[254,290],l=[206,290],tilt=0,feet=0,hand,prop='',bg='',knee=0
 if(id==='adduct'){
   h=[216,159];l=[202,290];r=along([230,159],130,153+43*z);feet=-27+43*z
   bg=rect(371,228,7,76,dark)+line([374,267],offset(r,0,-10),'#b95418',5)
 }else if(id==='seatout'){
   h=[230,209];l=[202,290];r=[258,290]
   bg=rect(172,225,116,8,dark)+rect(183,233,9,71,dark)+rect(268,233,9,71,dark)
   prop=line([206-21*z,216],[254+21*z,216],'#b95418',9)
 }else if(id==='lateral'){
   l=[155,290];r=[305,290];h=[230+57*z,183+37*z];knee=z
 }else if(id==='bandtravel'){
   const advance=i===0?e:1,follow=i===1?e:0
   // Follow the athlete so consecutive steps meet without a jump back.
   const shift=21*(advance+follow)
   h=[230-8*Math.sin(pi*t),175]
   l=[198-42*advance+shift,290-10*Math.sin(pi*advance)]
   r=[262-42*follow+shift,290-10*Math.sin(pi*follow)]
   for(let j=-3;j<=3;j++)bg+=rect(228+j*42+shift,304,6,2,dark)
 }else if(id==='yreach'){
   const reach=Math.sin(pi*p)**2
   const origin=[217,290],targets=[[240,311],[291,258],[153,258]]
   h=[231-10*reach,162+27*reach];l=origin;r=mix([245,276],targets[i],reach)
   for(const [j,target] of targets.entries())bg+=line(offset(origin,0,5),offset(target,0,7),i===j?'#bd5215':'#91a9b3',3)+circle(offset(target,0,7),4,dark)
 }else if(id==='skater'){
   const forward=i<2,flight=i%2===0?4*p*(1-p):0,u=i%2===0?p:1
   const x=(forward?u:1-u),bend=i%2?ease(p*8)*(1-.7*ease((p-.7)/.3)):.3*(1-u)
   h=[171+118*x,171+18*bend-34*flight]
   l=offset(h,-18,290-h[1]-45*flight-38*x)
   r=offset(h,18,290-h[1]-45*flight-38*(1-x))
 }else if(id==='bandwalk'){
   h=[230+11*z,174];l=[197,290];r=[263+40*z,290-9*Math.sin(pi*z)]
 }else if(id==='abduct'){
   h=[213,159];l=[199,290];r=along([227,159],131,180-27*z);feet=-25*z
 }else if(id==='hipdrop'){
   bg=rect(227,266,79,38,'#91a9b3')+rect(227,266,79,6,dark)
   h=[239,137+5*z];r=[253,252];l=[214,266+10*z];tilt=-10*z
 }else if(id==='carry'){
   const lift=Math.sin(pi*p)**2
   const left=(i===0)!==!!m.right
   h=[230+(left?14:-14)*lift,159];r=[248,290-(left?0:57*lift)];l=[212,290-(left?57*lift:0)]
 }else if(id==='stickover'){
   const stage=i%3,sign=i<3?1:-1
   const flight=stage===1?4*p*(1-p):0
   const dx=sign*(stage===0?-58:stage===1?116*p-58:58)
   const bend=stage===0?ease(p*1.4)*(1-ease((p-.7)/.3)):stage===2?ease(p*9)*(1-ease((p-.67)/.33)):0
   h=[230+dx,159+26*bend-43*flight]
   l=[h[0]-20,290-57*flight];r=[h[0]+20,290-57*flight]
   bg=rect(218,300,25,4,dark)+rect(228,276,5,25,dark)+circle([230,276],6,'#bd5215')
 }else if(id==='linehop'){
   const flight=i%2===0?4*p*(1-p):0,dx=[-32+64*p,32,32-64*p,-32][i]
   h=[230+dx,168-32*flight];l=[216+dx,290-23*flight];r=[244+dx,290-23*flight]
   bg=rect(228,277,4,31,'#bf5215')
 }
 const lying=id==='sideleg'||id==='bandleg',side=id==='sideplank'||id==='starplank'||lying
 if(side){
   const rise=preview?ease(Math.min(t,m.sec-t)/2):1
   h=[215,279-20*rise];l=[83,288];r=[97,278]
   bg=rect(48,300,361,5,dark)
 }
 if(id==='starplank')r=along([215,251],128,-101+29*z)
 if(lying){
   h=[215,278];l=[82,286];r=along([215,270],133,-90+28*z);feet=90+28*z
   if(id==='bandleg')prop=line(mix([215,286],l,.39),mix([215,270],r,.39),'#b95418',9)
 }
 const hip1=offset(h,-14,-tilt/2),hip2=offset(h,14,tilt/2)
 const top=lying?[291,270]:side?[291,256-9*(preview?ease(Math.min(t,m.sec-t)/2):1)]:offset(h,0,-78)
 let left=offset(top,-24,0),right=offset(top,24,0)
 if(side){left=offset(top,0,19);right=offset(top,0,-19)}
 function limb(hip,a,sign,angle){
   const origin=side?offset(h,0,sign*-8):hip
   const k=mix(origin,a,.52)
   if(id==='seatout'){k[0]=230+sign*(28+23*z);k[1]=224}
   k[0]+=sign*knee*(sign>0?13:0)
   if(id==='carry')k[1]-=Math.max(0,(290-a[1])*.52)
   if(id==='lateral'&&sign<0)k[1]-=6
   const foot=model.shoe(a,angle,false,true)
   return model.leg(origin,k,a,false,foot)
 }
 let arms=''
 const reach=[]
 for(const [j,sh] of [left,right].entries()){
   const sign=j===0?-1:1
   let elbow=offset(sh,sign*18,36),wrist=offset(h,sign*22,-10)
   if(id==='carry'){
     elbow=offset(sh,sign*12,37);wrist=offset(elbow,sign*6,39)
     if(j===1)prop+=line(offset(wrist,-14,0),offset(wrist,14,0),dark,6)+[-15,15].map(x=>line(offset(wrist,x,-10),offset(wrist,x,10),navy,10)).join('')
   }
   if((['abduct','adduct'].includes(id)&&j===0)||(id==='hipdrop'&&j===1)){
     wrist=offset(sh,sign*66,34);elbow=offset(sh,sign*31,30)
     bg+=rect(wrist[0]-4,wrist[1],8,304-wrist[1],dark)
   }
   if(side){
     elbow=j===0?[291,294]:offset(sh,-33,-13)
     wrist=j===0?[330,295]:offset(h,9,-21)
     if(lying&&j===0){elbow=[327,294];wrist=[322,278]}
   }
   if(['skater','linehop','stickover'].includes(id)){
     const reach=id==='skater'?(h[0]-230)/59:0
     const swing=clamp((290-Math.max(l[1],r[1]))/45)
     elbow=offset(sh,sign*(17+16*swing)-reach*14,33-12*swing)
     wrist=offset(elbow,-sign*14-reach*24,-14-22*swing)
   }
   if(joints)reach.push([sh,elbow,wrist])
   else arms+=model.arm(sh,elbow,wrist)
 }
 if(joints)return {h,top,hip1,hip2,l,r,reach,side,lying,knee,z}
 if(id==='bandwalk'||id==='bandtravel')prop+=line(mix(hip1,l,.34),mix(hip2,r,.34),'#a4511e',10)
 const angle=Math.atan2(top[0]-h[0],h[1]-top[1])/rad
 const torso=model.head(top,along(top,30,angle),angle,true)+model.torso(h,top,true)
 const mark=side?h:id==='yreach'?r:id==='skater'?(i<2?r:l):['abduct','adduct','linehop'].includes(id)?r:id==='hipdrop'?hip1:id==='seatout'?[258+23*z,224]:hip2
 return bg+shadow(h[0],304,side?148:72,290-Math.max(r[1],l[1]))+limb(hip1,l,-1,side?90:0)+limb(hip2,r,1,side&&!lying?90:feet)+torso+arms+prop+
  (thumb?'':circle(mark,7,'white')+circle(mark,4.6,'#bd5215'))
}
const bounds=new Map()
function renderMotion(m,t,thumb,preview,joints=false){
 const id=m.id.slice(4),[tools,frames]=motion[id],n=frames.length
 const {i,p}=phase(m,t)
 let f=i+ease(p)
 if(m.hold)f=preview?ease(Math.min(t,m.sec-t)/2):1
 if(id==='suitcase')f=t%2*2
 if(id==='isocalf')f=i===0?1-ease(p*5):ease(p*5)
 if(id==='stepup')f=i===0?ease(p):i===1?1:1-ease(p)
 if(['seatcalf','smithcalf','hipthrust'].includes(id))f=i===0?ease(p):i===1?1:2-ease(p)
 if(id==='dj'||id==='djbroad')f=Math.min(f,n-1)
 if(id==='slhop')f=i===0?.08*ease(p):i===1?.08+1.84*p:1.92+.08*ease(p)
 if(id==='bound')f=t/m.sec*4
 if(id==='hpc'&&i===4)f=4+ease((p-.6)/.4)
 if(id==='jshrug'&&i===2)f=2+ease((p-.6)/.4)
 const j=Math.floor(f)%n,u=f%1,first=frames[j],last=frames[(j+1)%n]
 const a=mix(first,last,u)
 // Ballistic flight has continuous horizontal velocity and a rounded apex.
 if(['slhop','bound','splitjump','sujump','dj','djbroad','tbjump'].includes(id)){
   const jump=id==='dj'||id==='djbroad'?i===2||i===3:id==='tbjump'?i===1||i===2:true
   if(jump){
     const x=['bound','slhop'].includes(id)?u:p
     const q=first[1]<last[1]?x*(2-x):x*x
     for(let k=0;k<a.length;k++)a[k]=first[k]+(last[k]-first[k])*(k%2?q:x)
   }
 }
 const keys='H S HD H1 K1 A1 T1 HE1 H2 K2 A2 T2 HE2 S1 E1 W1 S2 E2 W2'.split(' ')
 if(!bounds.has(id)){
   const xs=[],ys=[]
   for(const k of frames)for(let n=0;n<k.length;n+=2){xs.push(k[n]);ys.push(k[n+1])}
   for(const obj of tools){
     for(const key of ['x','x0','x1'])if(obj[key]!=null)xs.push(obj[key])
     ys.push(obj.h||obj.y||0)
   }
   const lo=Math.min(...xs),hi=Math.max(...xs)
   bounds.set(id,[(lo+hi)/2,Math.min(2.1,385/(hi-lo+30),276/(Math.max(...ys)+13))])
 }
 const [cx,scale]=bounds.get(id)
 const P=Object.fromEntries(keys.map((s,k)=>[s,[a[2*k],a[2*k+1]]]))
 // Track the athlete during travelling repetitions so the last stride joins the next.
 if(['slhop','bound','bandwalk'].includes(id)){
   const dx=P.H[0]-cx
   for(const pt of Object.values(P))pt[0]-=dx
 }
 if(joints)return {P,tools,cx}
 const ink='#213340',edge='#476377',tint='#c5d4dc'
 const bar=(p,q,w=3)=>line(p,q,edge,w)
 let bg='',fg=''
 if(['slhop','bound','bandwalk'].includes(id)){
   const spacing=id==='bandwalk'?16:id==='slhop'?52:54
   const shift=a[0]-frames[0][0]
   for(let k=-5;k<=5;k++){
     const x=cx+spacing*k-shift
     if(Math.abs(x-cx)<145/scale)bg+=rect(x,-2,6,1.7,edge)
   }
 }
 for(const tool of tools){
   const {k,x,y,h,x0,x1}=tool
   const at=tool.at&&offset(P[tool.at],tool.dx||0,tool.dy||0)
   if(k==='box')bg+=rect(x0,0,x1-x0,h,tint)+rect(x0,h-3,x1-x0,3,edge)
   if(k==='bar')bg+=bar([x0,y],[x1,y],4)
   if(k==='post'||k==='pin')bg+=bar([x,0],[x,y+(k==='pin'?13:0)],4)+circle([x,y],4,ink)
   if(k==='plate'||k==='trap'){
     const r=tool.r||11
     if(k==='trap')fg+=bar(offset(at,-20,0),offset(at,20,0),5)
     fg+=circle(at,r,ink)+circle(at,r*.72,edge)+circle(at,r*.23,tint)
   }
   if(k==='db')fg+=circle(at,6,ink)+circle(at,2,tint)
   if(k==='kb')fg+=bar(at,offset(at,0,-6))+circle(offset(at,0,-11),7,ink)
   if(k==='band')fg+=line(P[tool.a],P[tool.b]||tool.b,'#b95418',3)
   if(k==='wheel'){
     const angle=at[0]/8,dx=5*Math.cos(angle),dy=5*Math.sin(angle)
     fg+=circle(at,8,ink)+circle(at,6,edge)+line(offset(at,dx,-dy),offset(at,-dx,dy),tint,1.5)+circle(at,2,ink)
   }
   if(k==='pad')bg+=rect(at[0]-10,0,20,4,edge)
   if(k==='strap')fg+=bar(offset(at,0,-6),offset(at,0,5),6)
 }
 if(id==='imtp')fg+=bar(offset(P.W1,-9,0),offset(P.W1,9,0),5)
 const front=frontKeys.has(m.id)
 const mark=({isocalf:P.A1,ecccalf:P.A1,seatcalf:P.A1,smithcalf:P.A1,hipflexiso:P.K2,nordic:P.K1,rollout:P.W1,imtp:P.W1})[id]||P.H
 // Convert the y-up keyframes to screen axes before dressing the same joint rig.
 const model=athlete(thumb,.59),point=k=>[P[k][0],-P[k][1]]
 const leg=k=>{
   const a=point('A'+k),toe=point('T'+k),heel=point('HE'+k),far=k===2&&!front
   const angle=Math.atan2(toe[1]-heel[1],toe[0]-heel[0])/rad
   const shoe=front?model.shoe(offset(a,0,-6),0,false,true):
    '<g transform="translate('+heel.join(' ')+') rotate('+angle+') scale('+(Math.hypot(toe[0]-heel[0])/21)+' 1)">'+model.shoe([4.72,-6.85],0,far)+'</g>'
   return line(a,mix(heel,toe,.21),far?'#8c5740':'#ce8050',5)+model.leg(point('H'+k),point('K'+k),a,far,shoe)
 }
 const arm=k=>model.arm(point('S'+k),point('E'+k),point('W'+k),k===2&&!front)
 const h=point('H'),s=point('S'),angle=Math.atan2(s[0]-h[0],h[1]-s[1])/rad
 const torso=model.head(s,along(s,17,angle),angle,front||id==='copen')+model.torso(h,s,front)
 const body=bg+'<g transform="scale(1 -1)">'+shadow(h[0],0,40,Math.min(P.T1[1],P.T2[1]))+
   (front?'':arm(2))+leg(2)+leg(1)+torso+(front?arm(2):'')+arm(1)+'</g>'+fg
 return '<g transform="translate(230 303) scale('+scale+' '+(-scale)+') translate('+(-cx)+' 0)">'+body+
   (thumb?'':circle(mark,3.4,'#fff')+circle(mark,2.3,'#bd5215'))+'</g>'
}
export function jointsAt(m,t,preview){
 if(m.id.startsWith('ref_'))return {kind:'key',...renderMotion(m,t,false,preview,true)}
 if(frontal.has(m.id))return {kind:'front',...frontView(m,t,false,preview,true)}
 return {kind:'side',...rig(m,t,preview)}
}
export function draw(m,t,thumb=false,preview=false){
 const defs=thumb?'':paints
 if(m.id.startsWith('ref_'))return defs+renderMotion(m,t,thumb,preview)
 if(frontal.has(m.id))return defs+frontView(m,t,thumb,preview)
 const {A,K,H,S,R,W,B,L,F,G,heel,otherHeel,bg,prop,front,angle,mark,mat}=rig(m,t,preview)
 const model=athlete(thumb)
 const hd=mat?-86:angle*.78
 const head=mat?offset(S,-30,3):along(S,30,hd)
 const lie=mat||['push','bird','bear','plank','climber','incline'].includes(m.id)
 const floor=lie?shadow(220,304,142):shadow((A[0]+B[0])/2,304,52+Math.abs(A[0]-B[0])*.45,Math.max(0,289-Math.max(A[1],B[1])))
 return bg+defs+floor+model.arm(offset(S,6,0),F,G,true)+
  model.leg(H,L,B,true,model.shoe(B,otherHeel,true))+
  model.leg(H,K,A,false,model.shoe(A,heel,false))+
  model.head(S,head,hd)+model.torso(H,S)+prop+model.arm(S,R,W)+front+
  (thumb?'':circle(mark,6,'#fff')+circle(mark,4,'#bd5215'))
}
