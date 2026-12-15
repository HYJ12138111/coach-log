import { add,sub,mul,unit,cross,mix,X,Y,Z,scene } from './mesh.js'
import { skeleton } from './rig3d.js'
import { phase } from './pose.js'

const skin=0xe7a375,hair=0x172637,blue=0x088bb1,shorts=0x183951,white=0xf4f8fc,accent=0xff783a
const edge=0x48687a,steel=0x88a1b0,foam=0xb8d2dc,plate=0x27394d
const shift=(a,x=0,y=0,z=0)=>add(a,[x,y,z])
const torso=[[0,16,14],[.12,19,15],[.32,18,13],[.58,22,15],[.78,25,17],[.96,25,14],[1.07,14,10],[1.1,0]]
const thigh=[[-.09,0],[0,12],[.34,15],[.6,13.5],[.87,9.6],[1,8],[1.07,3],[1.08,0]]
const shin=[[-.07,0],[0,8],[.16,8],[.31,9.5],[.48,8.7],[.78,5],[1,4.5],[1.06,0]]
const upper=[[-.21,0],[-.12,7.7],[.06,10],[.26,8.2],[.55,7.3],[.86,5.8],[1,5.3],[1.09,0]]
const fore=[[-.1,0],[0,5.4],[.21,6.6],[.42,6],[.83,4],[1,3.8],[1.04,0]]
const shoe=[[-.36,0],[-.31,6,5],[-.13,7.5,8],[.19,7.5,8],[.56,8.2,5.5],[.87,8,4],[1.04,6,3],[1.13,0]]
function athlete(g,p){
 const {H,S,head,headDir,up,forward,across}=p
 const {surface,rod,ball}=g
 const face=p.forward===X||p.forward===Z?forward:unit(cross(headDir,across))
 const headPoint=(x,y,z=0)=>add(add(add(head,mul(face,x)),mul(headDir,y)),mul(across,z))
 rod(S,head,8,skin,7)
 ball(head,14.3,skin,headDir,18,across,13)
 ball(headPoint(-2,7),15,hair,headDir,13,across,14.2)
 ball(headPoint(-9,2),7.5,hair,headDir,12,across,12.7)
 ball(headPoint(5,14),12,hair,headDir,6.7,across,12)
 ball(headPoint(13,-2),3.3,skin,headDir,3,across,2.4)
 for(const sign of [-1,1]){
   ball(headPoint(0,-1,12.6*sign),2.5,skin,headDir,4.2,across,2)
   ball(headPoint(13,1,sign*5.3),1.35,hair)
   rod(headPoint(13,3.1,sign*3),headPoint(11.5,3.7,sign*8),.99,hair)
 }
 rod(headPoint(13,-7,-3),headPoint(13,-7,3),.68,0xa75842)
 surface(H,S,torso,blue,across)
 const chest=add(mix(H,S,.78),mul(forward,16.7))
 rod(add(chest,mul(across,4)),add(chest,mul(across,12)),1.25,white)
 ball(H,16,shorts,up,16,across,24)
 rod(add(H,mul(up,3)),add(H,mul(up,8)),18,shorts)
 for(let i=1;i<=2;i++){
   const h=p['H'+i],k=p['K'+i],a=p['A'+i],s=p['S'+i],e=p['E'+i],w=p['W'+i]
   surface(h,k,thigh,skin);surface(k,a,shin,skin)
   ball(k,8.4,skin)
   surface(h,k,[[-.15,0],[-.05,12],[.14,15.9],[.43,16],[.55,15.7],[.55,0]],shorts)
   rod(mix(h,k,.485),mix(h,k,.515),16.1,0x50bfce)
   surface(s,e,upper,skin);surface(e,w,fore,skin)
   ball(e,5.5,skin)
   ball(w,5.1,skin,unit(sub(w,e)),8,Z,5.5)
   rod(mix(e,w,.74),mix(e,w,.85),5.3,i===1?shorts:0xeeeeed)
   if(p.bare){
     const foot=unit(p['D'+i]),base=shift(a,0,-6)
     surface(base,add(base,mul(foot,22)),shoe,skin,across)
     continue
   }
   rod(mix(a,k,.24),a,6.3,white,5.4)
   rod(mix(a,k,.19),mix(a,k,.22),6.35,blue)
   const foot=unit(p['D'+i]),width=across
   const down=p.forward===X||p.forward===Z?unit(sub(k,a)):unit(cross(width,foot))
   const base=add(a,mul(down,-6))
   surface(base,add(base,mul(foot,24)),shoe,white,width)
   const sole=add(base,mul(down,-5))
   surface(sole,add(sole,mul(foot,24)),[[-.37,0],[-.3,7,2.6],[.52,8.7,2.5],[.98,8,2.4],[1.14,0]],shorts,width)
   rod(add(base,mul(foot,-4)),add(base,mul(foot,4)),8.2,blue,7)
 }
}
function accessories(g,m,p,q,t){
 const {rod,box,ball}=g,id=m.id
 const {W1,W2,H,S,A1,A2,K1,K2}=p
 const mid=mix(W1,W2,.5)
 const bar=(v,r=20,trap=false)=>{
   for(const sign of [-1,1]){
     const dz=(a,b,width,color)=>rod(shift(v,0,0,sign*a),shift(v,0,0,sign*b),width,color)
     dz(trap?36:0,107,2.4,steel)
     dz(59,69,r,plate);dz(69,71,r*.76,edge);dz(71,73,r*.3,accent);dz(73,79,4,steel)
     if(trap){
       const a=shift(v,-23,0,sign*37),b=shift(v,23,0,sign*37)
       rod(a,b,2.2,edge);rod(a,shift(v,-40),2.2,edge);rod(b,shift(v,40),2.2,edge)
     }
   }
 }
 const dumbbell=(v,axis=X)=>{
   rod(sub(v,mul(axis,13)),add(v,mul(axis,13)),2.5,steel)
   for(const sign of [-1,1]){
     const end=amount=>add(v,mul(axis,sign*amount))
     rod(end(8),end(15),8.7,plate)
     rod(end(15),end(16),5.9,edge)
   }
 }
 const bench=(x,y,width,depth=95,z=0)=>{
   box([x,y/2,z],width,y,depth,foam)
   box([x,y-3,z],width+1,6,depth+1,edge)
 }
 const post=v=>{rod([v[0],0,v[2]],v,3.2,steel);ball(v,4.2,edge);box([v[0],2,v[2]],22,4,24,edge)}
 const band=(a,b,r=2.9)=>rod(a,b,r,accent)
 const loop=(a,b,w=8)=>{
   for(const sign of [1,-1])band(shift(a,w*sign),shift(b,w*sign),3.2)
   band(shift(a,-w),shift(a,w));band(shift(b,-w),shift(b,w))
 }
 const hurdle=(x,axis=Z)=>{
   const a=sub([x,29,0],mul(axis,53)),b=add([x,29,0],mul(axis,53))
   rod(a,b,3.5,accent)
   for(const u of [a,b]){
     rod(u,shift(u,0,-28),2,edge)
     box(shift(u,0,-27),axis===Z?22:5,4,axis===Z?5:22,edge)
   }
 }
 if(q.mat||q.side||['push','plank','bear','bird','climber','ref_rollout','ref_nordic','ref_hambridge','ref_copen','ref_bodysaw'].includes(id)){
   if(q.side)box([0,-1,0],110,2,360,0x94bec9)
   else box([0,-1,0],360,2,104,0x94bec9)
 }
 if(q.kind==='key'){
   const scale=1.67,x=n=>(n-q.cx)*scale
   for(const tool of q.tools){
     const at=p[tool.at]
     switch(tool.k){
       case 'box':bench(x((tool.x0+tool.x1)/2),tool.h*scale,(tool.x1-tool.x0)*scale);break
       case 'db':dumbbell(at);break
       case 'kb':{
         const hand=id==='ref_suitcase'?W1:mid
         const base=shift(hand,0,-18)
         ball(base,12,plate)
         for(const s of [-1,1])rod(shift(hand,0,0,s*8),shift(base,0,0,s*8),2.4,edge)
         rod(shift(hand,0,0,-8),shift(hand,0,0,8),2.4,edge)
         break
       }
       case 'post':post(id==='ref_pallof'?[0,180,(m.right?-1:1)*(q.cx-tool.x)*scale]:[x(tool.x),scale*tool.y,0]);break
       case 'band':
         if(id==='ref_bandwalk')loop(A1,A2)
         else if(id==='ref_pallof')band(mid,[0,148,(m.right?-1:1)*(q.cx-tool.b[0])*scale])
         else if(id==='ref_spanish')for(const leg of [K1,K2])band(leg,[x(tool.b[0]),tool.b[1]*scale,0])
         else band(p[tool.a],[x(tool.b[0]),tool.b[1]*scale,0])
         break
       case 'plate':
         if(tool.at==='K1'){
           const v=mix(K1,K2,.5)
           rod(shift(v,-7,10),shift(v,-7,17),24,plate)
         }else if(tool.at==='H')bar(shift(H,0,17),20)
         else if(tool.at==='S')bar(shift(S,-10,3),20)
         else bar(mid,20)
         break
       case 'trap':bar(mid,18,true);break
       case 'wheel':rod(W1,W2,2.6,steel);rod(shift(mid,0,0,-4),shift(mid,0,0,4),13,plate);break
       case 'bar':rod(shift(mid,0,0,-65),shift(mid,0,0,65),3,edge);break
       case 'pin':
         for(const s of [-1,1])post([x(tool.x),scale*(tool.y+14),s*52])
         if(id==='ref_imtp')rod(shift(mid,0,0,-55),shift(mid,0,0,55),3,edge)
         break
       case 'strap':rod(shift(A1,0,5,-55),shift(A1,0,5,55),6,edge);break
       case 'pad':box([K1[0],2,0],38,4,72,edge);break
     }
   }
   return
 }
 if(['rdl','dbcalf','dbsplit','kickstand'].includes(id)){dumbbell(W1);dumbbell(W2)}
 if(id==='carry')dumbbell(W2)
 if(id==='row')dumbbell(W1)
 if(id==='crossrdl')dumbbell(W2)
 if(id==='goblet')dumbbell(shift(mid,0,-7),Y)
 if(id==='dbdead'||id==='loadseat')dumbbell(mid,Z)
 if(id==='back')bar(shift(S,-9,2))
 if(id==='barhinge')bar(mid)
 if(['split','mini','lower','sole','march','bentone','calf','calfhold','curl','kickback'].includes(id))post(W2)
 if(['abduct','adduct'].includes(id))post(W1)
 if(id==='hipdrop'){post(W2);bench(0,38,80,48,A2[2])}
 if(['benttwo','wallmarch','onehold'].includes(id)){
   const x=94
   for(const z of [-50,50])post([x,225,z])
   rod([x,W1[1],-50],[x,W1[1],50],3,steel)
   for(let h=60;h<=220;h+=28)rod([x,h,-50],[x,h,50],2.8,steel)
 }
 if(id==='wall'||id==='tib')box([id==='wall'?-66:-77,126,0],8,252,106,foam)
 const benches={chair:[-70,77,107],lower:[-26,32,108],drive:[53,34,83],row:[83,84,82],thrust:[-116,78,87],bulgarian:[-107,56,70],step:[56,40,85],box:[66,41,105],incline:[109,86,95],bandbridge:[113,35,76],seat:[-51,66,78],loadseat:[-51,66,78],seatout:[-71,79,80]}
 if(benches[id])bench(...benches[id])
 if(['seatdrive','bandknee','legcurl'].includes(id))bench(-34,72,86)
 if(id==='legcurl')rod(shift(mix(K1,A1,.85),-6,0,-53),shift(mix(K2,A2,.85),-6,0,53),9,edge)
 if(id==='cablerow'){
   post([134,138,0]);rod(mid,[134,51,0],1.6,edge);rod(W1,W2,2.4,plate)
   box([77,28,0],6,56,83,edge)
 }
 if(id==='press'){
   const v=shift(mix(A1,A2,.5),15,15)
   rod(shift(v,-30,30),shift(v,30,-30),6,edge)
   for(const s of [-1,1]){
     rod([-104,22,s*47],[119,245,s*47],5,steel)
     rod(v,shift(v,0,0,s*58),4,edge)
   }
   rod(shift(S,-8,-13),shift(H,-8,-13),13,edge)
 }
 if(['march','hipiso','bandhold','bandbridge'].includes(id))loop(add(A1,mul(p.D1,11)),add(A2,mul(p.D2,11)))
 if(id==='kickback'||id==='curl')loop(mix(A1,K1,.13),mix(A2,K2,.13))
 if(['bandwalk','bandtravel','seatdrive','seatout','bandleg'].includes(id))loop(mix(p.H1,K1,.77),mix(p.H2,K2,.77),12)
 if(id==='adduct'){const a=[12,34,(m.right?1:-1)*138];post(a);band(A2,a)}
 if(id==='bandknee')band(W1,A1)
 if(id==='ballbridge')ball(mix(K1,K2,.5),11,accent)
 if(id==='walkover')hurdle(-2)
 if(id==='stickover')hurdle(0,X)
 if(id==='linehop')box([0,1,0],100,2,4,accent)
 if(id==='minihops'){
   const f=phase(m,t),step=f.i===0?0:f.i===1?f.p:1
   for(let i=-1;i<=1;i++)hurdle(52+112*(i-step))
 }
}
export function model(m,t,preview){
 const {p,q}=m.pose?{p:m.pose(t)}:skeleton(m,t,preview),g=scene()
 if(m.travel){
   const {i,p:f}=phase(m,t)
   const dx=m.travel*((i<2?0:i===2?f:1)-.5)
   for(const k of Object.keys(p))if(/^(?:H|S|head|[HSKAWE][12])$/.test(k))p[k]=shift(p[k],dx)
 }
 athlete(g,p)
 if(m.pose)p.props?.(g)
 else accessories(g,m,p,q,t)
 if(m.id==='ref_copen'){
   const rotate=([x,y,z])=>[z,y,m.right?x:-x]
   for(const item of g.shapes){
     item.a=rotate(item.a)
     if(item.box)item.box.reverse()
     else{item.b=rotate(item.b);item.across=rotate(item.across)}
   }
   for(const k of Object.keys(p))p[k]=rotate(p[k])
 }
 return {shapes:g.shapes,p}
}
