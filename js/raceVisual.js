import * as THREE from 'three';
import { RACE as R, VIEW, TAU } from './config.js';
import { gateAt,hazardAt } from './raceCourses.js';
import { Ship } from './ship.js';
import { createWake } from './vfx.js';

export function createRaceVisual(scene,run,p,frames){
  const batches=[],dummy=new THREE.Object3D(),color=new THREE.Color(),screen=new THREE.Vector3();
  const arrow=document.getElementById('race-arrow');
  const ghost=frames.length?new Ship(scene,{...R.start,tier:R.ship.tier,stats:R.ship,
    style:{...p.style,ghost:{color:0x67f9ff,glow:.55,opacity:.32}}}):null;
  if(ghost) ghost.sail=0;
  const wake=createWake(scene,p);
  function batch(geometry,n,lit=true,opacity=1){
    const Material=lit?THREE.MeshLambertMaterial:THREE.MeshBasicMaterial;
    const mesh=new THREE.InstancedMesh(geometry,new Material({transparent:opacity<1,opacity,depthWrite:opacity===1}),n);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    batches.push(mesh);scene.add(mesh);
    return (x,y,z,w,h,d,tint,yaw=0,roll=0)=>{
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
  const band=batch(new THREE.BoxGeometry(),16,false,.36);
  const guide=batch(new THREE.BoxGeometry(),32,false,.5);
  const ring=batch(new THREE.TorusGeometry(1,.038,4,36).rotateX(Math.PI/2),64,false,.65);
  const flag=batch(new THREE.ConeGeometry(.55,1,3),80,false);
  const bursts=[];
  function burst({x,z},mine){
    bursts.push({x,z,mine,time:run.t});
  }
  function drawGate(g,i,t){
    const {x,z,width}=gateAt(g,t),passed=i<run.gate,next=i===run.gate,hint=i===run.gate+1;
    const finish=i===run.course.gates.length-1;
    const height=(finish?5.6:4.6)*(passed?.4:1),red=passed?0x52d897:next?0xff3227:0xb22029;
    if(next||hint) band(x,.54,z,width,.06,next?2.2:.7,next?0xffef9d:0x99edff);
    if(finish) for(let j=0;j<16;j++) for(let k=0;k<2;k++)
      light(x+width*((j+.5)/16-.5),.62,z+(k-.5)*width/16,width/16,.06,width/16,(j+k)%2?0xfff9df:0x222233);
    for(const s of [-1,1]){
      const bx=x+s*width/2;
      post(bx,.35,z,1.36,1.25,1.36,0x975329);
      post(bx,.81,z,1.4,.18,1.4,0x432939);
      for(let j=0;j<6;j++) post(bx,1+height*(j+.5)/6,z,.34,height/6,.34,j%2?red:0xfff1cd);
      const y=height+1,w=passed?1.5:next?4:2.9,wave=.32*Math.sin(t*5+i);
      if(finish) flag(bx+s*w*.49,y,z,2.95,w+.4,1.5,0xffc43c,wave,-s*Math.PI/2);
      flag(bx+s*w*.48,y+.15,z,2.5,w,1.6,red,wave,-s*Math.PI/2);
      if(next){
        band(bx,y,z,1.2,1.2,1.2,0xffdf68);
        ring(bx,.51,z,1.2,1,1.2,0xffdf68);
      }
    }
  }
  function drawHazard(base,t){
    const {x,z,r,type,hidden,flying,ux,uz,phase}=hazardAt(base,t,run.contacts.get(base));
    if(hidden) return;
    const y=.56+.18*Math.sin(t*3+phase);
    if(type==='reef'){
      stone(x,.12,z,r,1.75,r,0x675e60,phase);
      stone(x+.65,1,z-.4,1.5,1.3,1.6,0xa28b78,phase);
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
    course.gates.forEach((g,i)=>{if(near(g)) drawGate(g,i,t);});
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
      const n=t*1000/R.sample,i=Math.floor(n),a=frames[i],b=frames[i+1]??a;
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
  return {update,burst,dispose(){
    ghost?.dispose();wake.dispose();
    for(const mesh of batches){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();}
  }};
}
