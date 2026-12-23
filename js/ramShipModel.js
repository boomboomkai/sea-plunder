import { assisted, palette } from './colors.js';
import {kit,T,deform,water,cos,sin,PI,ease} from './visualKit.js'
export function createRamShip({sailColor=0x15978d,hullColor=0x65312a,trim=0xffbd4b,cannons}={}){
 const k=kit(),{root,B,O,R,tri,bake,dispose}=k,body=new T.Group()
 root.add(body)
 const iron=0x243346,steel=0x91b8cb,ivory=0xffefcb
 const hull=[[-3.4,.72],[-2.7,.97],[-1,1.06],[1,.99],[2.2,.71],[3.18,0]]
 for(const s of [-1,1]){
  for(let i=1;i<hull.length;i++){
   const [z,w]=hull[i-1],[q,v]=hull[i],a=[s*w,.67,z],b=[s*v,.67,q],c=[s*w*.64,-.5,z],d=[s*v*.64,-.5,q]
   tri(hullColor,a,b,c,c,b,d,c,d,[0,-.5,z],[0,-.5,z],d,[0,-.5,q])
   tri(0xd69250,a,b,[0,.67,z],b,[0,.67,q],[0,.67,z])
   const len=Math.hypot(q-z,v-w),yaw=s*Math.atan2(v-w,q-z)
   for(const y of [.24,.71])B(y>.5?trim:iron,s*(v+w)*.5,y,(q+z)/2,.15,.17,len,0,yaw)
  }
  for(const z of [-1.52,.48]){
   B(hullColor,s*.86,.84,z,.63,.36,.51)
   R(cannons??iron,s*1.12,1,z,.22,1,.22,0,0,PI/2)
   R(cannons??trim,s*1.53,1,z,.24,.1,.24,0,0,PI/2)
  }
  for(let j=0;j<4;j++)B(iron,s*(.89-j*.116),.46,1.5+j*.34,.18,.83,.16,-.23,-s*.3,-s*.27)
 }
 // Faceted bronze socket, steel cutting ridge and raised collars.
 const tip=[0,.94,4.58]
 k.loft([[2.16,.77,.51,.53],[2.94,.64,.58,.53],[3.61,.46,.39,.64],[4.58,0,0,.94]],8,
  (y,z,i)=>y>.8?(i===1?0xe2faff:steel):y>0?0xc07b39:iron)
 for(const [z,w,h,y] of [[2.65,.76,.63,.53],[3.3,.62,.55,.59]]){
  k.loft([[z-.11,w-.06,h-.06,y],[z-.08,w,h,y],[z+.08,w,h,y],[z+.11,w-.07,h-.07,y]],8,
   (s,q)=>q===z+.08?iron:steel)
  for(let i=0;i<=4;i++)O(trim,w*cos(i*PI/4),y+h*sin(i*PI/4),z,.086,.09,.079)
 }
 B(hullColor,0,.09,-3.39,1.46,1.16,.1)
 B(trim,0,.72,-3.39,1.56,.17,.17)

 for(const [z,h,w] of [[-2.22,3.48,1.43],[.14,2.96,1.22]]){
  R(hullColor,0,h/2,z,.099,h,.099)
  R(iron,0,h-.25,z,.066,2*w+.32,.066,0,0,PI/2)
  O(trim,0,h,z,.15,.2,.15)
  tri(0xd63d2e,[0,h,z],[0,h-.4,z],[.24,h-.2,z-1.24])
 }
 const hullMesh=bake(body)
 const colors=hullMesh.geometry.attributes.color,base=colors.array.slice()
 let glowing=false,alternate=false
 const tint=new T.Color()
 function ready(value){
  if(glowing===value&&alternate===assisted)return
  alternate=assisted
  if(assisted)tint.setHex(value?palette.ready:palette.cooldown)
  glowing=value
  const pos=hullMesh.geometry.attributes.position
  for(let i=0;i<pos.count;i++)if(pos.getZ(i)>3.4){
   // 冷卻時深藍，備妥後亮黃並在尖端加一道白色標記。
   if(assisted&&value&&pos.getZ(i)>tip[2]-.32)colors.setXYZ(i,1,1,1)
   else if(assisted)colors.setXYZ(i,tint.r,tint.g,tint.b)
   else colors.setXYZ(i,base[i*3],base[i*3+1]+(value?.85:0),base[i*3+2]+(value?1.2:0))
  }
  colors.needsUpdate=true
 }
 for(const [z,h,w] of [[-2.22,3.48,1.43],[.14,2.96,1.22]]){
  function pt(i,j){
   const x=i/6-1,u=j/8
   return [w*x*(1-.19*u),h-.25-u*(h-1.38)+.26*Math.abs(x)*u,z+.86*sin(PI*u*.85)+.39*(1-Math.abs(x))]
  }
  for(let i=0;i<12;i++)for(let j=0;j<8;j++){
   const a=pt(i,j),b=pt(i+1,j),c=pt(i,j+1),d=pt(i+1,j+1)
   const stripe=Math.abs(i-5.5)+j
   tri(j===7?trim:stripe>=5&&stripe<7?ivory:sailColor,a,b,c,b,d,c)
  }
 }
 const canvas=bake(body),cloth=deform(canvas),fx=water(root),origin=new T.Vector3()
 // strip reads the previous pair while writing the next pair.
 const points=Array.from({length:4},()=>[0,0,0])
 let cursor=0,side,time,lift,spread
 function point(x,y,z){
  const out=points[cursor++&3]
  out[0]=x;out[1]=y;out[2]=z
  return out
 }
 function bow(u,s){
  const crest=sin(PI*u),wave=sin(u*25-time*8)
  return point(side*(.1+u*(1.84+2.16*lift)+s*crest*(.16+.41*lift+.07*wave)),
   .06+crest*(1+s)*(.08+lift*(.44+.07*wave))*(1-u),body.position.z+3.34-u*(6.9+3*lift))
 }
 function stern(u,s){
  return point(side*(.49+u*(.62+lift)+s*(.36+.27*lift)*(1-u)*(.94+.19*sin(27*u-time*9))),.08,body.position.z-3.29-u*(2+5*lift))
 }
 function billow(a,i,x,y,z){
  const peak=i<576?3.23:2.71
  a.setXYZ(i,x,y+(peak-y)*(1-spread),z+.095*sin(4*time+3*y+x)*(3.26-y)*spread)
 }
 function update(state='sail',t=0,p=0,furl=1,flashes=true,feel=true){
  const ram=state==='ram',boost=state==='charge'?ease(p,.06,.36)*(1-ease(p,.76,1)):ram?ease(p,0,.27)*(1-ease(p,.3,.49)):0
  const hit=ram?ease(p,.27,.3)*(1-ease(p,.3,.46)):0
  body.position.set(0,.07*sin(t*3)+.13*boost,ram?1.12*boost-.64*ease(p,.3,.43)*(1-ease(p,.43,.7)):0)
  body.rotation.set(.038*sin(t*2)-.14*boost+.18*hit,0,.065*sin(t*2.5))
  time=t;lift=boost;spread=furl
  cloth(billow)
  fx.reset(.53+.47*boost)
  for(side=-1;side<=1;side+=2){
   fx.strip(32,bow)
   fx.strip(24,stern)
  }
  if(!feel||!ram||p<.26||p>.59)return
  body.updateMatrix()
  origin.fromArray(tip).applyMatrix4(body.matrix)
  const {x,y,z}=origin,dt=(p-.26)*2.4,flash=ease(p,.26,.3)*(1-ease(p,.3,.355))
  if(flashes&&flash)for(let i=0;i<10;i++){
   const a=i*PI/5
   fx.splash(0xffffff,x,y,z,.58*flash,(i%2?1.2:1.84)*flash,.19,0,0,a)
  }
  for(let i=0;i<78;i++){
   const wood=i%4===0,a=i*2.4,r=dt*(2.6+1.7*sin(i*13)),h=y+dt*(3.6+1.8*cos(i*7))-12*dt*dt
   if(h<0)continue
   const d=ease(p,.26,.3)*(1-ease(p,.3,.59))
   const put=wood?fx.chip:fx.drop
   put(wood?(i%8?0x874128:0xe1974a):i%3?0xffffff:0x84efff,x+r*sin(a),h,z+r*cos(a),.12*d,(wood?.42:.26)*d,.11*d,a+dt*9,a,dt*7)
  }
 }
 update()
 return {root,body,mat:k.mat,ready,update,dispose}
}
