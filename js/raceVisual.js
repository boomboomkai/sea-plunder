import * as THREE from 'three';
import { RACE as R, VIEW, TAU } from './config.js';
import { across,gateAt,hazardAt } from './raceCourses.js';
import { Ship } from './ship.js';
import { createWake } from './vfx.js';

// Additive light that fades out: brightness per vertex, black adds nothing.
function fading(geometry,bright){
  const {position}=geometry.attributes,color=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++) color.fill(Math.max(0,bright(position.getX(i),position.getY(i),position.getZ(i))),i*3,i*3+3);
  return geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
}

export function createRaceVisual(scene,run,p,motion=false){
  const night=run.course.look==='night';
  const batches=[],dummy=new THREE.Object3D(),color=new THREE.Color(),screen=new THREE.Vector3();
  const arrow=document.getElementById('race-arrow');
  let ghost,frames,every;
  // Own route in blue, somebody else's in gold; it may arrive during the countdown.
  function setGhost(rows,step,rival){
    ghost?.dispose();
    frames=rows;every=step;
    ghost=rows.length?new Ship(scene,{...R.start,tier:R.ship.tier,stats:R.ship,
      style:{...p.style,ghost:rival?{color:0xffc53d,glow:.6,opacity:.4}:{color:0x67f9ff,glow:.55,opacity:.32}}}):null;
    if(ghost) ghost.sail=0;
  }
  const wake=createWake(scene,p);
  function batch(geometry,n,lit=true,opacity=1,glow=false){
    const Material=lit?THREE.MeshLambertMaterial:THREE.MeshBasicMaterial;
    const mesh=new THREE.InstancedMesh(geometry,new Material({vertexColors:!!geometry.attributes.color,transparent:opacity<1,opacity,depthWrite:opacity===1,
      ...(glow&&{blending:THREE.AdditiveBlending})}),n);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    batches.push(mesh);scene.add(mesh);
    return (x,y,z,w,h,d,tint,yaw=0,roll=0)=>{
      if(mesh.count===n) return;
      dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,roll);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count,dummy.matrix);
      mesh.setColorAt(mesh.count++,color.set(tint));
    };
  }
  const block=batch(new THREE.BoxGeometry(),300),light=batch(new THREE.BoxGeometry(),350,false);
  const post=batch(new THREE.CylinderGeometry(.5,.5,1,8),300);
  const stone=batch(new THREE.DodecahedronGeometry(1),128);
  const cone=batch(new THREE.ConeGeometry(.5,1,6),180);
  const leaf=run.course.look==='lagoon'?batch(new THREE.ConeGeometry(.5,1,4),160):()=>{};
  const band=batch(new THREE.BoxGeometry(),16,false,.36);
  const guide=batch(new THREE.BoxGeometry(),32,false,.5);
  const ring=batch(new THREE.TorusGeometry(1,.038,4,36).rotateX(Math.PI/2),64,false,.65);
  const flag=batch(new THREE.ConeGeometry(.55,1,3),80,false);
  // Extra parts only for the courses that use them.
  const {look}=run.course,none=()=>{};
  const halo=night?batch(fading(new THREE.CircleGeometry(1,24).rotateX(-Math.PI/2),(x,y,z)=>1-Math.hypot(x,z)),64,false,.8,true):none;
  const beam=night?batch(fading(new THREE.CylinderGeometry(3.6,.35,1,14,4,true).rotateX(Math.PI/2).translate(0,0,.5),(x,y,z)=>(1-z)**1.4),12,false,.42,true):none;
  const disc=look==='lagoon'?batch(new THREE.CylinderGeometry(.5,.53,1,56),4):none;
  const flakes=motion&&look==='ice'?Array.from({length:R.flakes},(_,i)=>[(i*37%101)/101,(i*61%89)/89,(i*23%97)/97]):[];
  const bursts=[];
  function burst({x,z},mine){
    bursts.push({x,z,mine,time:run.t});
  }
  function drawGate(g,i,t){
    // On a loop every gate stands once and starts over with each lap.
    const {lap,laps,gates}=run.course,n=(lap??gates).length;
    const {x,z,width}=gateAt(g,t),yaw=-(g.angle??0),left=gates.length-run.gate,at=left?run.gate%n:n;
    const passed=i<at,next=i===at,hint=left>1&&i===(at+1)%n,finish=i===n-1;
    const height=(finish?5.6:4.6)*(passed?.4:1),red=passed?0x52d897:next?0xff3227:0xb22029;
    if(next||hint) band(x,.54,z,width,.06,next?2.2:.7,next?0xffef9d:0x99edff,yaw);
    if(finish) for(let j=0;j<16;j++) for(let k=0;k<2;k++){
      const o=width*((j+.5)/16-.5),q=(k-.5)*width/16;
      light(x+o*Math.cos(yaw)+q*Math.sin(yaw),.62,z-o*Math.sin(yaw)+q*Math.cos(yaw),width/16,.06,width/16,(j+k)%2?0xfff9df:0x222233,yaw);
    }
    for(const s of [-1,1]){
      const {x:bx,z:bz}=across({x,z,angle:g.angle},s*width/2),cos=Math.cos(yaw),sin=Math.sin(yaw);
      const cloth=(o,cy,length,w,depth,tint)=>flag(bx+o*cos,cy,bz-o*sin,length,w,depth,tint,yaw+wave,-s*Math.PI/2);
      post(bx,.35,bz,1.36,1.25,1.36,0x975329);
      post(bx,.81,bz,1.4,.18,1.4,0x432939);
      for(let j=0;j<6;j++) (night?light:post)(bx,1+height*(j+.5)/6,bz,.34,height/6,.34,j%2?red:0xfff1cd);
      const y=height+1,w=passed?1.5:next?4:2.9,wave=.32*Math.sin(t*5+i);
      if(finish) cloth(s*w*.49,y,2.95,w+.4,1.5,0xffc43c);
      cloth(s*w*.48,y+.15,2.5,w,1.6,red);
      if(next){
        band(bx,y,bz,1.2,1.2,1.2,0xffdf68);
        ring(bx,.51,bz,1.2,1,1.2,0xffdf68);
      }
      if(night&&!passed){
        light(bx,y+.75,bz,.62,.62,.62,next?0xfff0a8:0xffb14d,t);
        halo(bx,.6,bz,next?5.4:3.4,1,next?5.4:3.4,next?0xffc65c:0xc7702c);
        halo(bx,y+.75,bz,1.7,1,1.7,0xffd27a);
      }
    }
  }
  function drawHazard(base,t){
    const {x,z,r,type,hidden,flying,ux,uz,phase}=hazardAt(base,t,run.contacts.get(base));
    if(hidden) return;
    const y=.56+.18*Math.sin(t*3+phase);
    if(type==='reef'){
      stone(x,.12,z,r,1.75,r,look==='ice'?0x6d8296:0x675e60,phase);
      stone(x+.65,1,z-.4,1.5,1.3,1.6,look==='ice'?0xf4fbff:0xa28b78,phase);
    }else if(type==='floe'){
      // A flat pale slab with a shadowed waterline; it only drifts sideways.
      const bob=.05*Math.sin(t*1.3+phase),turn=phase*2.4;
      post(x,.38+bob,z,r*2.08,.5,r*2.08,0x6fbad6,turn);
      post(x,.74+bob,z,r*1.96,.36,r*1.96,0xf3fbff,turn);
      post(x+r*.18,.98+bob,z-r*.14,r*1.05,.24,r*1.05,0xffffff,turn+.5);
    }else if(type==='iceberg'){
      post(x,.45,z,r*2.1,.7,r*2.1,0x79c4de,phase);
      stone(x,1.4,z,r*.92,4.2,r*.86,0xd8f1fb,phase);
      stone(x+1.6,3.6,z-.8,r*.48,5,r*.5,0xffffff,phase*2);
      stone(x-2.3,1.8,z+1.2,r*.42,2.7,r*.4,0xb9e4f5,phase*3);
    }else if(type==='lighthouse'){
      stone(x,.2,z,r,1.9,r,0x575a70,phase);
      stone(x+2.6,.6,z+2.2,2.2,1.7,2,0x6e6f82,phase);
      for(let j=0;j<5;j++) post(x,2.4+j*1.7,z,3.5-j*.32,1.7,3.5-j*.32,j%2?0xd8433a:0xf6efe0);
      post(x,10.6,z,3,.35,3,0x31304a);
      light(x,11.4,z,1.3,1.4,1.3,0xfff2b0);
      cone(x,12.9,z,3.1,1.7,3.1,0xb93832);
      halo(x,11.4,z,4.4,1,4.4,0xffd98a);halo(x,.62,z,11,1,11,0xb98a45);
      const a=motion?t*R.beamRate+phase*2:phase*2;
      for(const s of [0,Math.PI]) beam(x+Math.sin(a+s)*.6,11.4,z+Math.cos(a+s)*.6,1,1,R.beam,0xffe9ae,a+s);
    }else if(type==='atoll'){
      disc(x,.3,z,r*2,1.1,r*2,0xe9cf8f);
      disc(x,.5,z,r*1.86,1.2,r*1.86,0xf8e6b4);
      disc(x,.55,z,r*1.42,1.24,r*1.42,0x8df0df);
      disc(x,.6,z,r*1.2,1.26,r*1.2,0x38cfc9);
      for(let j=0;j<26;j++){
        const a=j*TAU/26+.13*(j%3),d=r*(.79+.09*(j%3)),px=x+Math.sin(a)*d,pz=z+Math.cos(a)*d;
        if(Math.hypot(px-p.x,pz-p.z)>70) continue;
        if(j%4===3){stone(px,1.3,pz,2.2,1.7,1.8,0x8f8272,j);stone(px+1.7,1.1,pz+1,1.2,1,1.3,0xb5a48c,j);continue;}
        const h=4.6+j%3,lean=Math.sin(j*3)*.8;
        for(let k=0;k<3;k++) post(px+lean*k*.5,1+h*(k+.5)/3,pz,.62-k*.09,h/3+.1,.62-k*.09,0x9a6b3c);
        for(let k=0;k<6;k++){
          const b=k*TAU/6+j+.05*Math.sin(t*1.7+j);
          leaf(px+lean+Math.cos(b)*1.35,1.1+h,pz-Math.sin(b)*1.35,1.1,3.3,.28,k%2?0x2f9a4c:0x46b95a,b,-1.95);
        }
      }
    }else if(type==='barrel'){
      const h=flying?y+1:y;
      post(x,h,z,1.72,1.94,1.72,0xc57530);
      for(const s of [-1,1]) post(x,h+s*.59,z,1.78,.2,1.78,0x433644);
    }else if(type==='mine'){
      stone(x,y,z,1,1,1,0x232638);
      for(let j=0;j<8;j++){
        const a=j*TAU/8;
        cone(x+Math.sin(a),y,z+Math.cos(a),.5,1,.5,0x222337,a-Math.PI/2,-Math.PI/2);
      }
      light(x,y+1,z,.48,.47,.48,Math.sin(t*6)>0?0xff3519:0xffc662);
    }else if(type==='current'){
      for(let j=0;j<15;j++){
        const a=((j*3+t*R.current)%(r*1.4))-r*.7,b=(j%5-2)*r*.3;
        light(x+a*ux-b*uz,.51,z+a*uz+b*ux,.19,.08,2.8,0x97fff9,Math.atan2(ux,uz));
      }
    }else for(let j=0;j<4;j++){
      const size=r*(j+1)/4;
      ring(x,.46,z,size,1,size,0x0b668d);
      for(let k=0;k<5;k++){
        const a=k*TAU/5-t*2+j;
        light(x+size*Math.sin(a),.56,z+size*Math.cos(a),1,.1,.27,0xc2fffd,a);
      }
    }
  }
  function update(camera){
    const {course,t,gate}=run;
    for(const mesh of batches) mesh.count=0;
    const near=o=>Math.hypot(o.x-p.x,o.z-p.z)<VIEW.visibleDistance;
    (course.lap??course.gates).forEach((g,i)=>{if(near(g)) drawGate(g,i,t);});
    // Chevrons on the water lead from the last gate to the next one.
    if(course.gates[gate]){
      const from=gate?gateAt(course.gates[gate-1],t):R.start,to=gateAt(course.gates[gate],t);
      const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
      for(let i=0;i<R.chevrons;i++){
        const f=.12+.76*(i+t*R.chevronSpeed%1)/R.chevrons,x=from.x+dx*f,z=from.z+dz*f;
        for(const s of [-1,1]) guide(x+s*Math.cos(yaw)*.55,.5,z-s*Math.sin(yaw)*.55,.42,.06,1.7,0xfff3b8,yaw-s*.75);
      }
    }
    for(const h of course.hazards) if(near(h)) drawHazard(h,t);
    // Snow drifts down inside a box that follows the ship.
    for(const [a,b,c] of flakes){
      const y=1-(b+t*.16)%1;
      light(p.x+((a+t*.03+100-p.x/60)%1-.5)*60,y*22+1,p.z+((c+100-p.z/60)%1-.5)*60,.34,.34,.34,0xffffff,a*6,t+b*6);
    }
    while(bursts.length&&t-bursts[0].time>R.burst) bursts.shift();
    for(const b of bursts){
      const u=(t-b.time)/R.burst;
      for(let i=0;i<18;i++){
        const a=i*TAU/18,size=(1-u)*(b.mine?.88:.38);
        light(b.x+Math.cos(a)*u*5,.7+Math.sin(u*Math.PI)*(2+i%4),b.z+Math.sin(a)*u*5,
          size,size,size,b.mine?0xff7522:i%2?0xffdf62:0xeaffff,a,a);
      }
    }
    wake.update(t,true);
    for(const mesh of batches) if(mesh.count){
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
    if(ghost){
      const n=t*1000/every,i=Math.floor(n),a=frames[i],b=frames[i+1]??a;
      if(a) ['x','z','heading'].forEach((key,j)=>ghost[key]=a[j]+(b[j]-a[j])*(n-i));
      ghost.render(t,0,!!a);
    }
    const g=course.gates[gate];
    arrow.hidden=true;
    if(!g) return;
    const {x,z}=gateAt(g,t);
    screen.set(x,0,z).project(camera);
    if(screen.z<=1&&Math.abs(screen.x)<1&&Math.abs(screen.y)<1) return;
    const dx=x-p.x,dy=(z-p.z)*Math.SQRT1_2;
    const {clientWidth:innerWidth,clientHeight:innerHeight}=document.getElementById('game-surface');
    const w=innerWidth/2-32,h=innerHeight/2-82,k=Math.min(w/Math.abs(dx),h/Math.abs(dy));
    arrow.hidden=false;
    arrow.style.left=(innerWidth/2+dx*k)+'px';
    arrow.style.top=(innerHeight/2+Math.min(dy*k,Math.abs(dx*k)>w*.45?0:h))+'px';
    arrow.style.transform='translate(-50%,-50%) rotate('+Math.atan2(dy,dx)+'rad)';
  }
  return {update,burst,setGhost,dispose(){
    ghost?.dispose();wake.dispose();
    for(const mesh of batches){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
