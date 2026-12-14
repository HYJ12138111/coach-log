import { jointsAt, phase } from './pose.js'
import { add,sub,mul,unit,cross,dot,mix,X,Y,Z } from './mesh.js'
const rad=Math.PI/180
const shift=(p,x=0,y=0,z=0)=>add(p,[x,y,z])
const size=1.67
const swap=(m,key)=>m.right?-key:key
// In world space +X is forward, Y is height and Z is lateral separation.
function sidePose(m,q){
 const id=m.id,pt=([x,y],d=0)=>[x-230,304-y,d]
 const H=pt(q.H),S=pt(q.S)
 const p={H,S,across:Z}
 const together=['goblet','lunge','reverse','bulgarian','splithold','dbdead','wall'].includes(id)
 const symmetric=!q.mat&&!m.side&&!['bird','climber','walkover','step','drive','reverse','kickstand','seatdrive'].includes(id)
 const mainRight=['drive','onebridge','bandhold'].includes(id)
 const legSign=swap(m,mainRight?1:-1)
 for(let n=1;n<=2;n++){
   const primary=n===1,sg=primary?legSign:-legSign
   const footSpread=['squat','goblet','back','repeat','chair','jump','box','snap','minihops','rdl','barhinge','press','wall'].includes(id)?24:15
   const same=symmetric&&q.B[0]-q.A[0]===10 || ['bridge','slider','longbridge','thrust','heelhold','ballbridge'].includes(id)
   const foot=primary||same?q.A:q.B,knee=primary||same?q.K:q.L
   const angle=(primary||same?q.heel:q.otherHeel)*rad
   const out=id==='kickback'&&primary?Math.max(0,(q.B[0]-q.A[0])*.45):0
   p['H'+n]=shift(H,0,0,sg*13)
   p['K'+n]=pt(knee,(footSpread+out*.6)*sg)
   p['A'+n]=pt(foot,(footSpread+out)*sg)
   p['D'+n]=[Math.cos(angle),-Math.sin(angle),footSpread===24?.11*sg:0]
   const aSign=(id==='split'||id==='mini'||id==='lower'?-sg:sg)
   const armSpread=['row','dbsplit','rdl','dbcalf','kickstand','crossrdl'].includes(id)?37:26
   const elbow=primary?q.R:q.F,wrist=primary?q.W:q.G
   const joined=['back','barhinge','dbdead'].includes(id)
   p['S'+n]=shift(S,0,0,aSign*24)
   p['E'+n]=pt(joined?q.R:elbow,aSign*(together?21:armSpread))
   p['W'+n]=pt(joined?q.W:wrist,aSign*(together?6:armSpread))
   if(id==='back')p['W'+n]=shift(S,-9,2,aSign*45)
   if(id==='bird'&&n===2){
     p.W2=pt(q.G,aSign*24)
     p.E2=mix(p.S2,p.W2,.5)
   }
   if(['bird','bear','push','plank','incline','climber'].includes(id)&&p['W'+n][1]<12)p['W'+n][1]=6
 }
 if(id==='seatdrive'||id==='bandknee'||id==='seat'||id==='loadseat'){
   p.K1[2]*=1.15;p.K2[2]*=1.15
 }
 if(id==='bandhold'||id==='bandbridge'){
   for(let n=1;n<=2;n++)p['A'+n][2]*=.75
 }
 if(id==='goblet'){
   p.W1=shift(pt(q.W),3,0,6);p.W2=shift(pt(q.W),3,0,-6)
 }
 if(['march','hipiso','wallmarch','bandbridge'].includes(id)){
   const flex=Math.min(1,Math.abs(p.K1[0]-H[0])/60)
   p.D1=[1,.18*flex,0]
 }
 if(id==='walkover'&&q.B[0]!==q.A[0])p.D1=p.D2=X
 if(id==='crossrdl'){p.W2[2]=-legSign*7;p.E2=mix(p.S2,p.W2,.5)}
 if(q.mat)p.headDir=[-1,0,0]
 return p
}
// Solve the forward knee position from hip and foot instead of flattening
// a front-view squat, lateral lunge or high knee onto a single plane.
function frontKnee(h,a){
 const d=sub(a,h),l=Math.max(.01,Math.hypot(...d)),axis=unit(d)
 const k=(l*l+68*68-65*65)/(2*l)
 const f=unit(sub(X,mul(axis,dot(X,axis))))
 return add(add(h,mul(axis,k)),mul(f,Math.sqrt(Math.max(0,68*68-k*k))))
}
function frontalPose(m,q,t){
 const id=m.id,side=q.side,flip=swap(m,['bandtravel','yreach','sideplank'].includes(id)?-1:1)
 const pt=([x,y],depth=0)=>[depth,304-y,(230-x)*flip]
 const flex=['lateral','bandtravel','bandwalk','seatout','skater','yreach','stickover'].includes(id)
 const back=side?0:id==='seatout'?-65:flex?-Math.min(47,Math.max(0,(q.h[1]-159)*.72)):0
 const p={H:pt(q.h,back),S:pt(q.top,back*.48),across:side?Y:Z}
 if(side){p.H[1]=Math.max(p.H[1],30);p.S[1]=Math.max(q.lying?32:65,p.S[1]+(q.lying?0:8));p.forward=X}
 const {i,p:progress}=phase(m,t)
 for(let n=1;n<=2;n++){
   const sign=n===1?1:-1,k='K'+n,h='H'+n,a='A'+n
   const [sh,e,w]=q.reach[n-1]
   let d=0
   if(id==='carry')d=(290-(n===1?q.l:q.r)[1])*1.13
   if(id==='yreach'&&n===2)d=(i===0?50:-51)*Math.sin(Math.PI*progress)**2
   if(id==='skater')d=-(290-(n===1?q.l:q.r)[1])*.84
   if(id==='adduct'&&n===2)d=13
   p[h]=side?shift(p.H,0,-sign*11):pt(n===1?q.hip1:q.hip2,back)
   p[a]=pt(n===1?q.l:q.r,d)
   p[k]=frontKnee(p[h],p[a])
   if(id==='seatout')p[k]=pt([230-sign*(28+23*q.z),224],0)
   if(side){
     p[a][1]=Math.max(9,p[a][1]+(n===1?-5:6))
     p[k]=mix(p[h],p[a],.51)
   }
   p['D'+n]=[1,0,sign*flip*.07]
   p['S'+n]=side?shift(p.S,0,-sign*20):pt(sh,p.S[0])
   p['E'+n]=pt(e,p.S[0]+(side?8:14))
   p['W'+n]=pt(w,side?20:back+18)
   if(id==='carry'){p['E'+n][0]=0;p['W'+n][0]=0}
   if(['linehop','skater','stickover'].includes(id)){
     p['E'+n][0]=p.S[0]+14;p['W'+n][0]=p.S[0]+46
   }
   if(side&&n===1){
     p.E1=[0,7,p.S[2]];p.W1=[39,7,p.S[2]]
     if(q.lying){p.E1=pt(e,8);p.W1=shift(p.E1,37,-3,0)}
   }
 }
 return p
}
function keyPose(m,q,t){
 const id=m.id.slice(4),P=q.P,front=['bandwalk','suitcase','pallof'].includes(id),side=id==='copen'
 const map=([x,y],d=0)=>front?[d,y*size,(q.cx-x)*size]:[(x-q.cx)*size,y*size,d]
 const p={H:map(P.H),S:map(P.S),across:side?Y:Z}
 if(front&&m.right){p.H[2]*=-1;p.S[2]*=-1}
 if(side){p.forward=Z;p.S[1]+=14}
 if(id==='hambridge'||id==='hipthrust')p.headDir=[-1,0,0]
 const {i,p:u}=phase(m,t)
 for(let n=1;n<=2;n++){
   const sign=n===1?1:-1
   const spread=['qsq','tbjump','tbdl','kbswing','hipthrust','spanish'].includes(id)?23:15
   const offset=['hipflexiso','suitcase','pallof','bandwalk'].includes(id)?1:-1
   const sg=swap(m,sign*offset)
   const spreadArm=['rfess','stepup','tbdl','tbjump','qsq','smithcalf','hpc','jshrug','isocalf','runiso'].includes(id)?38:25
   for(const [part,d] of Object.entries({H:13,K:spread,A:spread,T:spread,HE:spread,S:24,E:spreadArm,W:spreadArm})){
     const key=part+n
     p[key]=map(P[key],front?0:sg*d)
     if(front)p[key][2]*=swap(m,id==='suitcase'?-1:1)
   }
   if(front){
     p['K'+n]=frontKnee(p['H'+n],p['A'+n])
     if(id==='suitcase'){
       const step=Math.sin(Math.PI*t)
       p['A'+n][0]=sign*step*25
       p['K'+n]=frontKnee(p['H'+n],p['A'+n])
     }
     if(id==='pallof'){
       const reach=(i===0?u:1-u)
       const a=Math.max(0,(reach-.36)/.64)*Math.PI/2
       p['W'+n]=shift(p.S,26+Math.min(1,reach/.36)*57*Math.cos(a),-13+98*Math.sin(a),sg*5)
       p['E'+n]=shift(mix(p['S'+n],p['W'+n],.5),0,-32*Math.max(0,1-reach/.36),sg*7)
     }
   }
   if(side){
     p['H'+n]=shift(p.H,0,-sign*10)
     p['S'+n]=shift(p.S,0,-sign*18)
     for(const part of ['E','W','K','A'])p[part+n][2]=0
     p.E1=shift(p.S1,0,7-p.S1[1],5);p.W1=shift(p.E1,0,0,40)
     if(n===1){p.A1[1]=33;p.A1[0]-=38}
     else p.A2[1]=54
     p['K'+n]=mix(p['H'+n],p['A'+n],.5)
   }
   p['D'+n]=front?X:side?Z:unit(sub(p['T'+n],p['HE'+n]))
   if(!side){
     const a=p['A'+n],dir=p['D'+n]
     a[1]=Math.max(11,a[1]+(front?6:8))
     if(!front&&Math.abs(dir[1])<.1&&P['A'+n][1]<4)a[1]=13
   }
   if(id==='rollout'||id==='kbswing'){
     p['W'+n][2]=sg*(id==='rollout'?16:7)
     p['E'+n]=mix(p['S'+n],p['W'+n],.5)
   }
   if(id==='nordic'||id==='rollout')p['K'+n][1]=11
   if(id==='hipthrust')p['W'+n]=shift(p.H,0,16,sg*33)
   if(id==='imtp')p['W'+n][1]=p.S[1]-86
   if(id==='hpc'){
     // Rotate the elbows forward as the bar comes onto the front rack.
     const f=i===2?Math.min(1,Math.max(0,(u-.35)/.55)):i===3?1:i===4?Math.min(1,(1-u)/.34):0
     p['W'+n]=mix(p['W'+n],shift(p.S,16,3,sg*34),f)
     p['E'+n]=mix(p['E'+n],shift(p.S,42,0,sg*30),f)
   }
 }
 return p
}
// Restore length lost to linear keyframe interpolation. Preserve planted
// hands and feet, and use the source bend as the pole for the joint.
function twoBone(start,joint,end,length,axis){
 const d=sub(end,start),l=Math.hypot(...d)
 if(l<.01)return joint
 const v=unit(d),mid=mix(start,end,.5)
 const bend=sub(joint,mid)
 let normal=sub(bend,mul(v,dot(bend,v)))
 if(Math.hypot(...normal)<1)normal=sub(axis,mul(v,dot(axis,v)))
 return add(mid,mul(unit(normal),Math.sqrt(Math.max(0,length**2-l*l/4))))
}
function solve(m,p,q){
 const id=m.id
 for(const n of [1,2]){
   const s=p['S'+n],w=p['W'+n],e='E'+n,h=p['H'+n],k='K'+n,a='A'+n
   if(id==='plank'){p[e]=[s[0],8,s[2]];w[1]=8}
   if(id==='ref_hangleg'){
     const dir=unit(sub(p[a],h))
     p[a]=add(h,mul(dir,132))
     p[k]=add(h,mul(dir,67))
   }else if(q.kind==='key'&&!['ref_nordic','ref_rollout','ref_copen','ref_bodysaw','ref_hambridge'].includes(id)){
     p[k]=twoBone(h,p[k],p[a],65,X)
   }
   if(q.kind==='key'&&!['ref_copen','ref_hambridge','ref_bodysaw','ref_hpc'].includes(id)){
     const length=Math.min(43,Math.max(40,Math.hypot(...sub(s,w))*.5))
     p[e]=twoBone(s,p[e],w,length,[-1,0,0])
   }
   if(['benttwo','wallmarch','onehold'].includes(id)){
     w[0]=94;w[1]=174
     p[e]=twoBone(s,p[e],w,40,[0,-1,0])
   }
 }
}
export function skeleton(m,t,preview){
 const q=jointsAt(m,t,preview)
 const p=q.kind==='key'?keyPose(m,q,t):q.kind==='front'?frontalPose(m,q,t):sidePose(m,q)
 solve(m,p,q)
 p.up=unit(sub(p.S,p.H))
 p.forward=p.forward||unit(cross(p.up,p.across))
 p.headDir=p.headDir||unit(mix(p.up,Y,Math.max(0,p.up[1])*.32))
 p.head=add(p.S,mul(p.headDir,31))
 return {p,q}
}
