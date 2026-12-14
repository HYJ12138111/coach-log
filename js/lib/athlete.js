// Vector pieces use a local axis from the proximal joint to the distal joint.
// A single active stage owns the paint servers. Thumbnails use flat colours.
const deg=180/Math.PI
const colors={skin:['#a75536','#df8958','#f6bd87','#c97147'],far:['#814229','#ac613e','#cd8055','#944929'],jersey:['#063956','#08769f','#16a6c3','#006183'],shorts:['#091c2b','#19354a','#36546b','#10293c']}
export const paints='<defs>'+Object.entries(colors).map(([name,c])=>`<linearGradient id="runner-${name}" x2="0" y2="1">${c.map((color,i)=>`<stop offset="${[0,.36,.72,1][i]}" stop-color="${color}"/>`).join('')}</linearGradient>`).join('')+'</defs>'
const path=(d,c)=>`<path d="${d}" fill="${c}"/>`
const at=(a,d,w,h,body)=>`<g transform="translate(${a.join(' ')}) rotate(${d}) scale(${w} ${h})">${body}</g>`
const ink='#112a3b'
const shapes={
 thigh:'M-6 -12 C8 -17 25 -16 44 -12 Q55 -8 66 -8 C79 -7 76 9 66 9 Q57 8 46 11 C27 15 7 16 -5 13 Q-19 0 -6 -12',
 shin:'M0 -8 Q16 -6 34 -5 L65 -4 Q72 0 65 4 C50 4 43 5 32 8 Q20 12 9 8 L0 8 Q-10 0 0 -8',
 upper:'M0 -9 Q8 -10 16 -7 Q24 -8 39 -5 Q46 0 39 5 L25 6 Q11 8 0 9 C-12 8 -12 -8 0 -9',
 lower:'M0 -5 Q8 -8 18 -5 L40 -3.6 Q44 0 40 3.6 Q29 3 15 6 Q4 8 0 5 Q-7 0 0 -5'
}
export function athlete(thumb,scale=1){
 const fill=k=>thumb?colors[k][1]:'url(#runner-'+k+')'
 const skin=fill('skin'),navy=fill('shorts'),cyan=fill('jersey')
 function segment(a,b,len,shape,c,extras=''){
   const x=b[0]-a[0],y=b[1]-a[1]
   return at(a,Math.atan2(y,x)*deg,Math.hypot(x,y)/len,scale,path(shapes[shape],c)+extras)
 }
 function leg(h,k,a,far,foot){
   const c=far?fill('far'):skin
   const shorts=path('M-8 -13 Q5 -19 34 -15 L39 -12 L36 14 Q10 19 -5 15 C-20 12 -21 -8 -8 -13',far?'#0b2537':navy)
   const seam=far||thumb?'':path('M4 -13 L34 -11 L37 -8 L11 -10Z','#65c5d7')+path('M34 -11 L36 -10 L34 12 L32 13Z','#608299')
   const sock=path('M48 -5 L65 -5 L67 5 L48 5Z',far?'#c8d7e1':'#f9fdff')+path('M50 -5 H52 V5 H50Z','#288195')
   return segment(k,a,65,'shin',c,sock)+segment(h,k,68,'thigh',c,shorts+seam)+foot
 }
 function shoe(a,angle,far,front=false){
   const c=far?'#a1bac6':'#fcfefe'
   const face=path('M-6 -5 H6 L10 10 Q0 14 -10 10Z',c)+path('M-10 9 Q0 12 10 9 L10 14 H-10Z',ink)+path('M-5 2 H5 V4 H-5Z','#329ab3')
   const profile=path('M-8 1 L2 2 L6 0 Q14 7 24 8 L28 12 Q15 16 -9 13Z',c)+path('M-9 11 Q9 14 28 10 L28 13 Q20 16 -9 15Z',ink)+path('M-8 3 L-3 4 L-1 10 L-8 9Z','#177797')+path('M1 5 L17 9 L6 9Z','#063f61')+path('M-8 11 L1 12 L2 14 L-8 13Z','#f0974b')
   return at(a,angle,scale,scale,front?face:profile)
 }
 function arm(s,e,w,far=false){
   const c=far?fill('far'):skin
   const hand=path('M38 -3 L42 -4 Q46 -7 49 -3 L51 1 Q51 5 46 5 L39 3Z',c)
   const band=far?'':path('M30 -5 H35 V5 H30Z',ink)+path('M31 -5 H34 V-3 H31Z','#86e6ec')
   return segment(s,e,39,'upper',c)+segment(e,w,40,'lower',c,hand+band)
 }
 function torso(h,s,front=false){
   const x=s[0]-h[0],y=s[1]-h[1],angle=Math.atan2(x,-y)*deg
   const cut=front?'M-24 -77L-10 -84Q0 -73 10 -84L24 -77Q20 -65 24 -57C22 -37 16 -24 20 -4L20 4H-20L-20 -4Q-18 -24 -24 -57Q-20 -66 -24 -77':'M-16 -75Q-12 -86 1 -84Q14 -84 19 -66C24 -44 13 -44 16 -8L16 4L-17 5Q-12 -23 -17 -42Q-21 -62 -16 -75'
   return at(h,angle,scale,Math.hypot(x,y)/78,
    path(cut,cyan)+path(front?'M-24 -60L-17 -48L-15 -6L-19 -6Z M24 -60L17 -48L15 -6L19 -6Z':'M-18 -59Q-10 -47 -9 -35L-11 -5L-16 -5Q-13 -30 -18 -59','#8ed9df')+
    path(front?'M-20 -6Q0 -3 20 -6L20 6H-20Z':'M-16 -5L16 -7L17 5L-17 7Z',navy)+
    (thumb?'':path('M-9 -18 L14 -24 L-4 -21Z M5 -63 H14 L10 -60 H5Z','#caeff3')))
 }
 function head(s,h,angle,front=false){
   const neck=segment(s,h,40,'lower','#bc6e45')
   const face=front?'M-13 -5Q0 -22 13 -5L11 6L5 14H-5L-11 6Z':'M-13 -6Q-6 -19 8 -13L13 -6L13 -2L16 3L13 4L12 11Q11 15 4 14L-7 9Z'
   const hair=front?'M-12 1Q-20 -15 -7 -17L-3 -20L6 -18Q20 -16 12 1L9 -8Q1 -6 -9 -9Z':'M-12 7Q-20 -6 -12 -13L-13 -16L-5 -16L-2 -20L5 -18Q15 -17 15 -10L8 -7L4 -8L1 2L-5 1L-7 7Z'
   const detail=front?'M-8 -2H-4V0H-8Z M4 -2H8V0H4Z M-3 8H3L0 9Z':'M7 -4L12 -3L8 -2Z M9 -1H11V1H9Z M9 8L13 7L11 9Z'
   return neck+at(h,angle,scale,scale,path(face,'#ea9e6c')+path(hair,ink)+path(detail,ink)+
     (front?'':path('M-5 0Q0 -4 0 3Q-4 7 -5 0','#d88352')))
 }
 return {leg,arm,shoe,torso,head}
}
export function shadow(x,y,width,lift=0){
 const f=Math.max(.32,1-lift/100)
 return `<ellipse cx="${x}" cy="${y}" rx="${width*f}" ry="3.3" fill="#204359" opacity="${.15*f}"/>`
}
