import { assisted, palette } from './colors.js';
import {T,kit,deform,water,ease,sin,cos,PI} from './visualKit.js'
export const landingProgress=.62
export function createWhale(foamHeight=0){
 const k=kit(),{root,B,O,R,bake,loft,tri,dispose}=k
 const spine=new T.Group();root.add(spine)
 const deep=0x153550,skin=0x286182,light=0x4788a0,cream=0xffe3b3,iron=0x263342,gold=0xf9b554
 const rows=[[-7,0,0,0],[-6.6,.55,.31,0],[-6,.53,.44,0],[-5,.71,.63,0],[-4,1,.9,0],[-3,1.34,1.22,0],[-2,1.68,1.51,0],[-1,1.94,1.73,0],[0,2.08,1.88,0],[1,2.2,1.98,0],[2,2.27,2.06,0],[3,2.32,2.11,0],[4,2.34,2.13,0],[5,2.29,2.09,0],[6,2.11,1.97,0],[6.9,1.79,1.72,0],[7.5,1.25,1.29,0],[7.9,.62,.76,0],[8,0,0,0]]
 loft(rows,16,(s,z)=>s<-.55?0xffe7c0:s<-.2?0x85c8c9:s>.8?light:skin)
 const bends=[deform(bake(spine))] 
 loft([[2,0,0,-.6],[3,1.94,.54,-.94],[5,2.15,.6,-.99],[6.6,1.91,.52,-.9],[7.6,1.26,.39,-.7],[8.04,0,0,-.42]],16,s=>s>.35?deep:cream)
 const jawBend=deform(bake(spine))
 for(const s of [-1,1]){
  // Ridged flukes and swept pectorals
  for(const [outline,mid] of [
   [[[0,-6],[1.2,-6.24],[2.6,-7.04],[3.25,-8.1],[1.36,-7.68],[.36,-7.8],[0,-7.35]],[1.16,-7]],
   [[[1.7,2.8],[2.73,2.05],[3.9,.28],[4.25,-1.22],[3.41,-.89],[1.65,1.1]],[2.84,.88]]]){
   const fin=mid[1]>0
   const pt=([x,z],dy=0)=>[s*x,(fin?-.42-.24*(x-2):.12*(x-1))+dy,z]
   outline.forEach((p,i)=>{
    const q=outline[(i+1)%outline.length]
    tri(i===1?light:deep,pt(p),pt(q),pt(mid,.38))
    tri(0x8acccb,pt(q),pt(p),pt(mid,-.26))
   })
  }
  O(deep,s*2.25,.25,4.57,.29,.49,.58)
  B(deep,s*2.27,.69,4.6,.24,.18,1.24,.26)
  for(let i=0;i<6;i++)B(0xd39c78,s*(2.06-.027*i*i),-1.03,4.4+i*.54,.095,.48,.055,0,0,-s*.39)
  for(let i=0;i<9;i++){
   const x=.36+(i%3)*.31,z=5.2+Math.floor(i/3)*.41+s*.18,y=2.06-.23*x*x-.17*(z-5)
   R(cream,s*x,y,z,.13,.23,.13,0,0,-s*.25)
   R(0x956f59,s*x,y+.12,z,.073,.025,.073)
  }
 }
 // Wrecked gun deck
 for(let i=-4;i<=4;i++)B(i%2?0xaa5631:0xd68545,i*.32,2.06,.32,.31,.27,2.7-.1*(i%3))
 for(const s of [-1,1]){
  for(let i=0;i<4;i++)B(0x663528,s*1.31,2.31,i*.74-.8,.2,i===2?.39:1,.2,.12*i)
  B(0xaf6234,s*1.32,2.62,-.38,.19,.21,1.38,.15*s)
  B(gold,s*.55,2.47,.34,.23,.57,1.26)
  for(let i=0;i<12;i++){
   const a=i*.19
   const link=new T.TorusGeometry(.167,.048,4,8)
   link.scale(1,1.22,1);link.rotateY(i%2?1.25:0);link.rotateZ(-s*a)
   link.translate(s*2.17*sin(a),2.21*cos(a),-.66)
   const p=link.attributes.position
   for(let j=0;j<link.index.count;j+=3)tri(iron,...[0,1,2].map(n=>new T.Vector3().fromBufferAttribute(p,link.index.getX(j+n)).toArray()))
   link.dispose()
  }
 }
 R(iron,0,2.79,.7,.44,2.44,.44,1.31)
 R(gold,0,3.05,1.7,.5,.2,.5,1.31)
 R(0x101827,0,3.12,1.91,.35,.08,.35,1.31)
 O(iron,0,2,3.87,.44,.21,.58)
 bends.push(deform(bake(spine)))
 for(const s of [-1,1]){
  O(0xffc249,s*2.48,.26,4.67,.14,.29,.3)
  for(let j=0;j<3;j++)B(0xff9476,s*1.67,1.45,4.58+j*.38,.135,1.31-j*.16,.105,.45,0,s*.78)
 }
 const glow=bake(spine,k.mat.clone())
 for(const s of [-1,1]){
  O(iron,s*2.58,.26,4.74,.06,.18,.13)
  O(0xffffff,s*2.63,.36,4.8,.046,.06,.06)
 }
 bends.push(deform(glow),deform(bake(spine)))
 const plates=[]
 for(const s of [-1,1])for(const front of [true,false]){
  B(iron,0,0,0,.32,1.96,2.18)
  B(0x63778c,s*.15,0,0,.19,1.73,1.98)
  for(const a of [-1,1]){
   B(0xb4ccd3,s*.25,a*.76,0,.09,.115,1.98)
   for(const b of [-1,1])O(gold,s*.31,a*.66,b*.79,.12,.13,.13)
  }
  B(iron,s*.27,0,0,.1,.65,.65,PI/4)
  O(gold,s*.36,0,0,.12,.23,.23)
  const m=bake(spine);m.userData={s,front};plates.push(m)
 }
 const fx=water(root,foamHeight),hole=new T.Vector3()
 // Four scratch vertices cover both edges of the current and previous ribbon segment.
 const points=Array.from({length:4},()=>[0,0,0])
 let cursor=0
 function point(x,y,z){
  const out=points[cursor++ & 3]
  out[0]=x;out[1]=y;out[2]=z
  return out
 }
 function update(state='swim',t=0,p=0,parts=null,breakTime=1){
  const pulse=(name,a,b,c,d)=>state===name?ease(p,a,b)*(1-ease(p,c,d)):0
  const leap=pulse('breach',.14,.5,.51,.76),dive=pulse('dive',.14,.67,.83,1)
  const dead=state==='death'?ease(p,.16,1):0, rage=state==='enraged'?ease(p,0,.23):0
  const tired=state==='exhausted',breath=tired?sin(t*PI/2):0,w=t*(tired?1.57:2+rage)
  const arch=pulse('breach',.32,.52,.57,.72),tail=pulse('tail',0,.39,.7,1)
  const stroke=ease(p,.43,.64),sweep=tail*(1-2*stroke)
  spine.position.y=(tired?.92+.31*breath:.12*sin(w))-5*dive+5.6*leap-8*dead-2*pulse('breach',0,.12,.12,.29)-1.3*pulse('breach',.72,.82,.82,1)
  spine.rotation.set((tired?-.115+.04*breath:.046*sin(w))+.64*pulse('dive',.05,.36,.4,.73)-.97*pulse('breach',.09,.31,.38,.56)+.68*pulse('breach',.55,.69,.71,.9)-.14*pulse('spout',0,.23,.5,.88),0,(tired?.32+.05*breath:.04*sin(w*.7)) +dead*1.76+.34*arch)
  const curve=z=>arch*(.36-.049*z*z)
  function bend(a,i,x,y,z){
   const u=Math.max(0,-z/8),angle=u*.12*sin(w+u*3)*(1-tail)+1.19*sweep*ease(-z,0,5)
   const fin=z>-1.3&&z<2.81&&y<0?Math.max(0,Math.abs(x)-2.1):0
   const lift=u*u*((1-tail)*(tired?.35:1.3)*sin(w-u*3)+3*dive)+ease(-z,1,6)*tail*(2.6-2.45*stroke)
   x+=Math.sign(x)*fin*(.42*arch-(tired?.39:0))
   a.setXYZ(i,x*cos(angle)+z*sin(angle),y+curve(z)+lift+fin*(tired?-1.05:.26*sin(w-1)+.67*arch),z*cos(angle)-x*sin(angle))
  }
  bends.forEach(fn=>fn(bend))
  jawBend((a,i,x,y,z)=>a.setXYZ(i,x,y+curve(z)-(tired?(z-2)*(.31+.035*breath):0),z))
  const flare=rage*(1.3+.4*sin(t*9))
  if(assisted)glow.material.emissive.setHex(palette.warning).multiplyScalar(flare)
  else glow.material.emissive.setRGB(flare,0,0)
  glow.material.color.setRGB(1,1-rage,1-rage)
  plates.forEach((m,i)=>{
   const {s,front}=m.userData,f=parts&&parts[i].deadAt!==null?ease((t-parts[i].deadAt)/breakTime,0,1):state==='plateBreak'?ease(p,.09+i*.16,.51+i*.16):0
   m.position.set(s*((front?2.08:1.81)+2*f),.67+curve(front?2.39:.11)+sin(f*PI)*.68-5*f*f,(front?2.39:.11)-f)
   m.rotation.set(f*2,s*(front?-.06:-.19),s*(.44-3*f))
   m.visible=f<1
  })
  const landing=p>=landingProgress,age=landing?(p-landingProgress)/(1-landingProgress):(p-.26)/.34
  fx.reset(state==='swim'?.56:state==='breach'?1-ease(age,.52,1):1)
  if(state==='swim'||tired){
   fx.strip(64,(u,s)=>{
    const a=u*2*PI,z=.5+7.5*cos(a)
    let j=1;while(rows[j][0]<z)j++
    const [lo,l]=rows[j-1],[hi,h]=rows[j]
    const width=l+(h-l)*(z-lo)/(hi-lo)
    const r=.13+.055*sin(11*a-w)+s*.093
    return point(Math.sign(sin(a))*(width+r*Math.min(1,8*Math.abs(sin(a)))),.065+.035*sin(w+7*a),z+r*cos(a))
   })
  }
  if(state==='breach'&&age>0&&age<1||state==='dive'){
   const v=state==='dive'?(p-.1)/.6:age,wall=landing&&state==='breach'
   const h=(wall?5:3.4)*ease(v,0,.2)*(1-ease(v,.22,.63)),z0=wall?0:2
   if(v>0&&v<1){
    for(let i=0;i<36&&h>.01;i++){
     const a=i*PI/18,r=2.1+v*4,b=wall?5.6:2.6,H=h*(.84+.21*sin(i*17))
     fx.splash(i%3?0x8eeaff:0xc9ffff,r*sin(a),0,z0+(r+b)*cos(a),1.55,H,.56*H,0,a)
     const d=r+.56*H
     fx.drop(0xffffff,d*sin(a),H,z0+(d+b)*cos(a),.29,.15+.08*H,.26,0,a)
    }
    for(const lag of [0,.12])if(v>lag)fx.strip(60,(u,s)=>{
     const a=u*2*PI,r=2+(v-lag)*9+s*(1-v)*(.54+.16*sin(13*a))
     return point(r*sin(a),.09,z0+(r+(wall?5:2))*cos(a))
    })
   }
  }
  if(state==='tail'&&stroke>0){
   fx.strip(56,(u,s)=>{
    const a=1.19*(1-2*u*stroke),r=7.3+s*(.48+.18*sin(u*37))*(1-ease(p,.68,1))
    return point(-r*sin(a),.12+.19*u,-r*cos(a))
   })
  }
  const jet=pulse('spout',.13,.3,.62,.98),mist=tired?pulse('exhausted',.18,.26,.31,.51):0
  if(jet||mist){
   spine.updateMatrix()
   hole.set(0,2.04,3.87).applyMatrix4(spine.matrix)
   const {x,y,z}=hole,h=jet*5+mist*1.2
   for(let i=0;i<8;i++){
    const a=i*PI/4
    fx.splash(i%2?0xefffff:0x89eaff,x+.18*sin(a),y,z+.18*cos(a),.55,h,.36*jet,0,a)
   }
   for(let i=0;i<64;i++){
    const u=(t*1.32+i*.618)%1,a=i*2.4,r=h*u*(.42+.16*sin(i)),d=(jet*.26+mist*.135)*(1-.65*u)
    fx.drop(i%3?0xffffff:0xb7faff,x+r*sin(a),y+h*(.86+u-1.7*u*u),z+r*cos(a),d,d*1.65,d,0,a)
   }
  }
 }
 update()
 return {root,plates,update,dispose}
}

