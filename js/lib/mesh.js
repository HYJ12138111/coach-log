// Small orthographic 3D renderer. Triangles share a depth buffer, including
// equipment and the far side of the body. No GPU context or CDN is required.
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const unit=a=>mul(a,1/(Math.hypot(...a)||1))
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const mix=(a,b,f)=>add(a,mul(sub(b,a),f))
export const X=[1,0,0],Y=[0,1,0],Z=[0,0,1]
const ring=Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8),Math.sin(i*Math.PI/8)])
const sphere=Array.from({length:11},(_,i)=>{
 const angle=(i/10-.5)*Math.PI
 return [(.5+.5*Math.sin(angle)),Math.cos(angle)]
})
export function scene(){
 const shapes=[]
 function surface(a,b,profile,color,across=Z,r=1,d=r){
   shapes.push({a,b,profile,color,across,r,d})
 }
 function rod(a,b,r,c,r2=r){
   surface(a,b,[[0,0],[0,r],[1,r2],[1,0]],c)
 }
 function ball(a,r,c,vertical=Y,height=r,across=Z,width=r){
   const h=mul(vertical,height)
   surface(sub(a,h),add(a,h),sphere,c,across,width,r)
 }
 function box(a,w,h,d,c){
   shapes.push({a,box:[w/2,h/2,d/2],color:c})
 }
 return {shapes,surface,ball,rod,box}
}
export function camera(yaw,pitch){
 const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch)
 return [[c,0,-s],[-s*v,u,-c*v],[s*u,v,c*u]]
}
export function renderer(canvas){
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 let image,z,pixels,width,height
 function triangle(a,b,c,rgb){
   const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1]
   const det=dx*ey-dy*ex
   if(Math.abs(det)<.001)return
   const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0])))
   const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])))
   const du=ey/det,dv=-dy/det,red=rgb>>16,green=rgb>>8&255,blue=rgb&255
   for(let y=y0;y<=y1;y++){
     let u=(x0-a[0])*du-(y-a[1])*ex/det,v=(x0-a[0])*dv+(y-a[1])*dx/det
     for(let x=x0,idx=y*width+x0;x<=x1;x++,idx++,u+=du,v+=dv){
       if(u<-.00001||v<-.00001||u+v>1.00001)continue
       const w=1-u-v,depth=w*a[2]+u*b[2]+v*c[2]
       if(depth<z[idx])continue
       z[idx]=depth
       const light=w*a[3]+u*b[3]+v*c[3],k=idx*4
       pixels[k]=red*light;pixels[k+1]=green*light;pixels[k+2]=blue*light;pixels[k+3]=255
     }
   }
 }
 return function paint(shapes,view,fit,w,h,zoom){
   const ratio=Math.min(2,Math.max(1.4,devicePixelRatio||1),900/w,760/h)
   const W=Math.round(w*ratio),H=Math.round(h*ratio)
   if(!W||!H)return
   if(width!==W||height!==H){
     canvas.width=width=W;canvas.height=height=H
     image=ctx.createImageData(W,H);pixels=image.data;z=new Float32Array(W*H)
   }
   pixels.fill(0);z.fill(-Infinity)
   const [right,up,eye]=view
   const [x0,y0,x1,y1]=fit
   const scale=zoom*Math.min(W/(x1-x0),H/(y1-y0))
   const ox=(W-scale*(x0+x1))/2,oy=(H+scale*(y0+y1))/2
   const project=(p,l)=>[ox+dot(right,p)*scale,oy-dot(up,p)*scale,dot(eye,p),l]
   const sun=unit(add(add(mul(right,-.58),mul(eye,.65)),Y))
   function light(n){
     return .66+.41*Math.max(0,dot(n,sun))+.08*n[1]+.07*(1-Math.abs(dot(eye,n)))
   }
   for(const {a,b,box,profile,color,across,r,d} of shapes){
     if(box){
       for(let j=0;j<3;j++){
         const normal=[X,Y,Z][j],sign=dot(normal,eye)>=0?1:-1
         const mid=add(a,mul(normal,sign*box[j])),l=light(mul(normal,sign))
         const axis=k=>mul([X,Y,Z][k%3],box[k%3])
         const v=axis(j+1),u=axis(j+2)
         const A=project(add(add(mid,u),v),l),B=project(sub(add(mid,u),v),l)
         const C=project(sub(sub(mid,u),v),l),D=project(add(sub(mid,u),v),l)
         triangle(A,B,C,color);triangle(A,C,D,color)
       }
       continue
     }
     const dir=sub(b,a),length=Math.hypot(...dir)
     if(length<.001)continue
     const axis=mul(dir,1/length),side=unit(cross(axis,Math.abs(dot(axis,across))>.999? (Math.abs(axis[0])<.95?X:Y):across))
     const wide=cross(side,axis)
     let prev
     for(let k=0;k<profile.length;k++){
       const [t,rx,ry=rx]=profile[k],center=mix(a,b,t)
       const before=profile[Math.max(0,k-1)],after=profile[Math.min(k+1,profile.length-1)]
       const slope=r*(before[1]-after[1])/Math.max(.0001,length*(after[0]-before[0]))
       const next=[]
       for(const [c,s] of ring){
         const p=add(center,add(mul(wide,c*rx*r),mul(side,s*ry*d)))
         const n=unit(add(add(mul(wide,c),mul(side,s*r/d)),mul(axis,slope)))
         next.push(project(p,light(n)))
       }
       if(prev)for(let i=0;i<next.length;i++){
         const j=(i+1)%next.length
         triangle(prev[i],prev[j],next[j],color);triangle(prev[i],next[j],next[i],color)
       }
       prev=next
     }
   }
   ctx.putImageData(image,0,0)
 }
}
