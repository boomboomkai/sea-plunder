import * as THREE from 'three';
import { MONSTERS as M, ENEMIES as E, GATES, TAU, VIEW, PLAYER, monsterStats } from './config.js';
import { waveHeight } from './ocean.js';
import { inHarbor } from './economy.js';
import { screenPosition } from './vfx.js';
import { labelFor } from './enemies.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const randomInt=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
const angleTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const {clamp,lerp}=THREE.MathUtils;

export function createMonsters(scene,overlay,player,circles,vfx,fx,unlocked) {
  const actors=[],targets=[];
  const model=new THREE.Object3D(),color=new THREE.Color();
  const ball=new THREE.IcosahedronGeometry(1,1),spike=new THREE.ConeGeometry(1,1,5);
  const ring=new THREE.RingGeometry(1-M.warningWidth,1,M.warningSegments).rotateX(-Math.PI/2);
  const strip=new THREE.PlaneGeometry().rotateX(-Math.PI/2);
  const skin=new THREE.MeshStandardMaterial({flatShading:true,roughness:.83});
  const warning=new THREE.MeshBasicMaterial({transparent:true,opacity:.78,depthWrite:false,side:THREE.DoubleSide});
  const batches=[];
  function batch(geometry,material){
    const entry={geometry,material,size:0,capacity:0,mesh:null};
    batches.push(entry);
    return entry;
  }
  const plates=batch(new THREE.CylinderGeometry(.84,1,1,6),skin),glow=batch(ball,new THREE.MeshBasicMaterial()),
    magma=batch(ball,new THREE.MeshStandardMaterial({color:0x913215,emissive:0xff5715,emissiveIntensity:1.25})),
    bodies=batch(ball,skin),fins=batch(spike,skin),rings=batch(ring,warning),lines=batch(strip,warning);
  function draw(entry,tint,x,y,z,sx,sy,sz,yaw=0,bend=0){
    if(entry.size>=entry.capacity){
      const capacity=Math.max(32,entry.capacity*2);
      const mesh=new THREE.InstancedMesh(entry.geometry,entry.material,capacity);
      mesh.frustumCulled=false;
      mesh.count=0;
      if(entry.mesh){
        mesh.instanceMatrix.array.set(entry.mesh.instanceMatrix.array);
        mesh.setColorAt(0,color);
        mesh.instanceColor.array.set(entry.mesh.instanceColor.array);
        scene.remove(entry.mesh);
        entry.mesh.dispose();
      }
      scene.add(mesh);
      Object.assign(entry,{mesh,capacity});
    }
    model.position.set(x,y,z);
    model.scale.set(sx,sy,sz);
    model.rotation.set(0,yaw,bend);
    model.updateMatrix();
    entry.mesh.setMatrixAt(entry.size,model.matrix);
    entry.mesh.setColorAt(entry.size++,color.setHex(tint));
  }
  const accessible=actor=>actor.debug||unlocked[actor.zoneIndex-1];
  function deep(zoneIndex,x,z,margin=0){
    const {min,max}=E.zones[zoneIndex],r=Math.hypot(x,z);
    return r>=min+M.clearance+margin&&r<=max-M.clearance-margin&&
      Math.hypot(x-GATES.boss.x,z-GATES.boss.z)>=M.spacing+margin&&
      circles.every(c=>Math.hypot(x-c.x,z-c.z)>=c.r+M.clearance+margin);
  }
  function spawnPoint(zoneIndex,type){
    const {min,max}=E.zones[zoneIndex],margin=type==='kraken'?M.types.kraken.reach:0;
    for(let i=0;i<E.spawnTries;i++){
      const a=Math.random()*TAU,r=lerp(min+M.clearance+margin,max-M.clearance-margin,Math.random());
      const pos={x:Math.cos(a)*r,z:Math.sin(a)*r};
      if(deep(zoneIndex,pos.x,pos.z,margin)&&actors.every(other=>other.deadAt!==null||distance(pos,other)>=M.spacing)) return pos;
    }
    // Deterministic fallback keeps a zone populated even after a poor sequence of random draws.
    for(let i=0;i<E.spawnTries;i++){
      const a=TAU*i/E.spawnTries,r=(min+max)/2,x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(deep(zoneIndex,x,z,margin)&&actors.every(other=>other.deadAt!==null||distance({x,z},other)>=M.spacing)) return {x,z};
    }
    return null;
  }

  function hurt(x,z,r,damage,t,heavy=false){
    if(player.deadAt!==null||inHarbor(player)||Math.hypot(player.x-x,player.z-z)>r) return;
    const hp=player.hp;
    if(player.hit(damage,t)){
      vfx.damage(player,hp-player.hp);
      fx.hurt(hp-player.hp,heavy);
      fx.sound('hit');
      if(player.deadAt!==null) fx.sunk(player);
    }
  }
  function impact(x,z,r,damage,t,fire=false){
    vfx.emit('splash',x,waveHeight(x,z,t),z);
    if(fire) vfx.emit('fire',x,waveHeight(x,z,t),z);
    fx.sound(fire?'hit':'splash',Math.hypot(x-player.x,z-player.z));
    hurt(x,z,r,damage,t,true);
  }
  function target(type,radius){
    const root={position:new THREE.Vector3()};
    return {type,root,x:0,z:0,vx:0,vz:0,width:radius*2,length:radius*2,heading:0,style:{},
      deadAt:0,disabled:false,armor:0,damageMultiplier:1,stats:{hp:0},hp:0,
      hit(damage,t){
        if(this.deadAt!==null||this.disabled||damage<=0) return false;
        this.hp=Math.max(0,this.hp-damage);
        if(!this.hp){this.deadAt=t;this.onDeath(t);}
        return true;
      }};
  }
  function addLabel(part,name,level){
    const label=labelFor(overlay,level,{},false);
    const title=document.createElement('strong');
    title.className='monster-name';
    title.textContent=name;
    label.el.querySelector('.enemy-meta').replaceChildren(title);
    part.label=label;
    part.title=title;
  }
  function reset(actor,level,home,zoneIndex,t){
    actor.life=(actor.life??0)+1;
    const {spec,type}=actor;
    const stats=monsterStats(type,level);
    Object.assign(actor,{...home,home,level,zoneIndex,zone:E.zones[zoneIndex],deadAt:null,disabled:!accessible({debug:actor.debug,zoneIndex}),
      hp:stats.hp,stats,phase:'idle',heading:Math.random()*TAU,vx:0,vz:0,damageMultiplier:1,
      nextAttack:t,nextSummon:t+M.small.recast,nextWake:t,active:false,bit:false});
    actor.title.textContent=spec.name+' Lv.'+level;
    actor.root.position.set(actor.x,waveHeight(actor.x,actor.z,t),actor.z);
    for(const lava of actor.lava) lava.live=false;
    for(const [i,arm] of actor.arms.entries()){
      arm.life=(arm.life??0)+1;
      arm.angle=i*TAU/actor.arms.length+actor.heading;
      arm.zoneIndex=zoneIndex;
      arm.debug=actor.debug;
      arm.disabled=actor.disabled;
      arm.deadAt=type==='kraken'?null:-Infinity;
      arm.warning=false;
      arm.ripple=-Infinity;
      arm.hp=arm.stats.hp=type==='kraken'?stats.hp*spec.tentacleRatio:M.small.hp;
      arm.nextAttack=t+i*M.types.kraken.recast/Math.max(1,actor.arms.length);
      arm.x=actor.x+Math.sin(arm.angle)*arm.reach;
      arm.z=actor.z+Math.cos(arm.angle)*arm.reach;
      arm.root.position.set(arm.x,waveHeight(arm.x,arm.z,t),arm.z);
    }
  }
  function spawn(type,level,home,zoneIndex,t,debug=false,event=false){
    const spec=M.types[type];
    const reusable=debug&&!event&&actors.find(a=>a.debug&&a.type===type&&!a.event&&t-a.deadAt>=M.sinkTime&&a.deadAt!==null);
    if(reusable){reset(reusable,level,home,zoneIndex,t);return reusable;}
    const actor=target(type,spec.radius);
    Object.assign(actor,{spec,debug,armor:spec.armor,arms:[],lava:Array.from({length:spec.lavaCount??0},()=>({live:false}))});
    addLabel(actor,spec.name,level);
    for(let i=0;i<(type==='kraken'?spec.tentacles:type==='behemoth'?M.small.max:0);i++){
      const arm=target('tentacle',M.small.radius);
      arm.reach=type==='kraken'?spec.reach:M.small.reach;
      arm.onDeath=()=>{arm.warning=false;};
      addLabel(arm,type==='kraken'?'觸手':'小觸手',level);
      actor.arms.push(arm);
      targets.push(arm);
    }
    actor.onDeath=t=>{
      actor.vx=actor.vz=0;
      for(const arm of actor.arms) if(arm.deadAt===null){arm.deadAt=t;arm.onDeath(t);}
      for(const lava of actor.lava) lava.live=false;
      vfx.emit('splash',actor.x,waveHeight(actor.x,actor.z,t),actor.z);
      fx.sound('sink',distance(player,actor));
      if(actor.endless) fx.waveKill(actor.type);
      else if(!actor.event) fx.reward(actor,t);
    };
    reset(actor,level,home,zoneIndex,t);
    actors.push(actor);
    targets.push(actor);
    return actor;
  }
  for(const [type,spec] of Object.entries(M.types)){
    for(const [zoneIndex,count,min,max] of spec.zones){
      for(let i=0;i<count;i++){
        const pos=spawnPoint(zoneIndex,type);
        if(pos) spawn(type,randomInt(min,max),pos,zoneIndex,0);
      }
    }
  }

  function move(actor,heading,speed,dt,avoid=true){
    const travel=speed*dt;
    actor.vx=actor.vz=0;
    const start=angleTo(actor,actor.home);
    const angles=avoid?[heading,heading+Math.PI/3,heading-Math.PI/3,start]:[heading];
    for(const a of angles){
      const vx=Math.sin(a)*speed,vz=Math.cos(a)*speed;
      const x=actor.x+Math.sin(a)*travel,z=actor.z+Math.cos(a)*travel;
      if(!deep(actor.zoneIndex,x,z)||Math.hypot(x-actor.home.x,z-actor.home.z)>M.leash) continue;
      Object.assign(actor,{x,z,vx,vz,heading:a});
      return true;
    }
    return false;
  }
  function aim(arm,actor){
    const a=angleTo(arm,player),r=Math.min(distance(arm,player),arm.reach);
    const x=arm.x+Math.sin(a)*r,z=arm.z+Math.cos(a)*r;
    return deep(actor.zoneIndex,x,z)?{x,z}:{x:arm.x,z:arm.z};
  }
  function stepArms(actor,t,engaged){
    const K=M.types.kraken;
    for(const arm of actor.arms){
      if(arm.deadAt!==null) continue;
      if(arm.warning&&t>=arm.impactAt){
        arm.warning=false;
        arm.ripple=t;
        impact(arm.strike.x,arm.strike.z,K.slamRadius,actor.type==='kraken'?actor.stats.damage:M.small.damage*(actor.damageScale??1),t);
      }
      if(engaged&&!arm.warning&&t>=arm.nextAttack){
        arm.strike=aim(arm,actor);
        arm.warning=true;
        arm.impactAt=t+K.warning;
        arm.nextAttack=t+K.recast;
      }
    }
  }
  function serpent(actor,t,dt,engaged){
    const {spec}=actor;
    if(actor.phase==='warning'){
      if(t>=actor.nextWake){
        actor.nextWake=t+M.wakeStep;
        const x=actor.x-Math.sin(actor.dashAngle)*spec.radius,z=actor.z-Math.cos(actor.dashAngle)*spec.radius;
        vfx.emit('splash',x,waveHeight(x,z,t),z);
      }
      if(t>=actor.phaseEnd){actor.phase='dash';actor.remaining=spec.dashLength;actor.bit=false;}
      return;
    }
    if(actor.phase==='dash'){
      const before={x:actor.x,z:actor.z};
      const step=Math.min(dt,actor.remaining/spec.dashSpeed);
      actor.remaining=Math.max(0,actor.remaining-dt*spec.dashSpeed);
      const moved=move(actor,actor.dashAngle,spec.dashSpeed,step,false);
      const along=clamp((player.x-before.x)*Math.sin(actor.dashAngle)+(player.z-before.z)*Math.cos(actor.dashAngle),0,moved?step*spec.dashSpeed:0);
      const x=before.x+Math.sin(actor.dashAngle)*along,z=before.z+Math.cos(actor.dashAngle)*along;
      if(!actor.bit&&distance(player,{x,z})<=player.radius+M.biteRadius){
        actor.bit=true;
        hurt(x,z,player.radius+M.biteRadius,actor.stats.damage,t);
      }
      if(!moved||actor.remaining<=0){
        actor.vx=actor.vz=0;
        actor.phase='exhausted';
        actor.phaseEnd=t+spec.exhausted;
        actor.damageMultiplier=spec.vulnerable;
      }
      return;
    }
    if(actor.phase==='exhausted'){
      if(t<actor.phaseEnd) return;
      actor.phase='idle';
      actor.damageMultiplier=1;
    }
    const toward=angleTo(actor,player),r=distance(player,actor);
    if(engaged&&t>=actor.nextAttack){
      const dx=Math.sin(toward),dz=Math.cos(toward);
      let clear=true;
      for(let n=1;n<=M.dashChecks;n++){
        const x=actor.x+dx*spec.dashLength*n/M.dashChecks,z=actor.z+dz*spec.dashLength*n/M.dashChecks;
        if(!deep(actor.zoneIndex,x,z)||Math.hypot(x-actor.home.x,z-actor.home.z)>M.leash){clear=false;break;}
      }
      if(clear){
        Object.assign(actor,{phase:'warning',phaseEnd:t+spec.warning,dashAngle:toward,heading:toward,
          nextAttack:t+spec.recast,vx:0,vz:0});
        return;
      }
    }
    const heading=engaged?toward+Math.PI/2-clamp((r-M.orbitRange)/M.orbitRange,-1,1):angleTo(actor,actor.home);
    if(engaged||distance(actor,actor.home)>spec.radius) move(actor,heading,spec.speed,dt);
    else actor.vx=actor.vz=0;
  }
  function behemoth(actor,t,dt,engaged){
    const {spec}=actor;
    if(engaged&&t>=actor.nextAttack){
      actor.nextAttack=t+spec.recast;
      const angle=Math.random()*TAU;
      for(const [i,lava] of actor.lava.entries()){
        const a=angle+i*TAU/actor.lava.length;
        const spread=i===0?0:M.lavaSpread;
        const aimX=player.x+Math.sin(a)*spread,aimZ=player.z+Math.cos(a)*spread;
        let x=actor.x,z=actor.z;
        for(let n=M.lavaAimSteps;n>0;n--){
          const px=lerp(actor.x,aimX,n/M.lavaAimSteps),pz=lerp(actor.z,aimZ,n/M.lavaAimSteps);
          if(deep(actor.zoneIndex,px,pz)){x=px;z=pz;break;}
        }
        Object.assign(lava,{live:true,x,z,fromX:actor.x,fromZ:actor.z,start:t,end:t+spec.warning});
      }
    }
    for(const lava of actor.lava){
      if(!lava.live||t<lava.end) continue;
      lava.live=false;
      impact(lava.x,lava.z,spec.lavaRadius,actor.stats.damage,t,true);
    }
    if(engaged&&t>=actor.nextSummon){
      actor.nextSummon=t+M.small.recast;
      let count=0;
      for(const arm of actor.arms){
        if(arm.deadAt===null) continue;
        for(let j=0;j<M.small.max;j++){
          const a=arm.angle+j*TAU/M.small.max;
          const x=actor.x+Math.sin(a)*arm.reach,z=actor.z+Math.cos(a)*arm.reach;
          if(!deep(actor.zoneIndex,x,z)||actor.arms.some(other=>other.deadAt===null&&distance(other,{x,z})<M.small.radius*2)) continue;
          arm.life++;
          Object.assign(arm,{x,z,hp:arm.stats.hp,deadAt:null,nextAttack:t+M.types.kraken.warning,warning:false,ripple:-Infinity});
          count++;
          break;
        }
        if(count===M.small.count) break;
      }
    }
    if(engaged&&distance(actor,player)>spec.radius+player.radius) move(actor,angleTo(actor,player),spec.speed,dt);
    else if(!engaged&&distance(actor,actor.home)>spec.radius) move(actor,angleTo(actor,actor.home),spec.speed,dt);
    else actor.vx=actor.vz=0;
    stepArms(actor,t,engaged);
  }

  function label(part,t,camera,y){
    const {el,segments}=part.label;
    const p=!part.disabled&&part.deadAt===null&&(part.type!=='tentacle'||part.hp<part.stats.hp)&&distance(part,player)<E.labelRange&&screenPosition(camera,part.x,y,part.z);
    el.hidden=!p;
    if(!p) return;
    el.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
    const filled=Math.ceil(part.hp/part.stats.hp*segments.length);
    if(filled!==part.label.filled){
      for(const [i,segment] of segments.entries()) segment.classList.toggle('active',i<filled);
      part.label.filled=filled;
    }
  }
  function paintRing(x,z,r,t,tint){
    draw(rings,tint,x,waveHeight(x,z,t)+M.warningY,z,r,1,r);
  }
  function paintArms(actor,t,camera){
    const K=M.types.kraken;
    for(const arm of actor.arms){
      if(t-arm.deadAt>=M.sinkTime&&arm.deadAt!==null){arm.label.el.hidden=true;continue;}
      const sink=arm.deadAt===null?0:M.sinkDepth*clamp((t-arm.deadAt)/M.sinkTime,0,1);
      const base=waveHeight(arm.x,arm.z,t)-sink;
      arm.root.position.y=base;
      const small=actor.type==='behemoth',height=small?3.7:5.6;
      const strike=arm.strike;
      const slam=arm.warning?Math.max(0,1-(arm.impactAt-t)/K.warning)**4:0;
      const follow=arm.warning&&strike;
      let px=arm.x,py=base-.9,pz=arm.z;
      for(let j=1;j<=6;j++){
        const q=j/6, taper=1-.8*q;
        const x=arm.x+q*q*(Math.sin(t*2+arm.angle)*1.9+(follow?slam*(strike.x-arm.x):0));
        const z=arm.z+q*q*(Math.cos(t*1.7+arm.angle)*1.7+(follow?slam*(strike.z-arm.z):0));
        const y=base+height*Math.sin(q*1.85)*(1-slam)-.9;
        const dx=x-px,dy=y-py,dz=z-pz;
        draw(bodies,j%2?0x491c42:0x71304f,(x+px)/2,(y+py)/2,(z+pz)/2,
          taper,Math.hypot(dx,dy,dz)*.63,taper,Math.atan2(-dz,dx),-Math.atan2(Math.hypot(dx,dz),dy));
        draw(bodies,0xb66079,x+Math.cos(arm.angle)*taper*.79,y,z-Math.sin(arm.angle)*taper*.79,
          taper*.44,taper*.34,taper*.44);
        px=x;py=y;pz=z;
      }
      label(arm,t,camera,base+height);
      if(arm.warning) paintRing(strike.x,strike.z,K.slamRadius,t,0xff4848);
      const age=t-arm.ripple;
      if(age<M.rippleTime) paintRing(strike.x,strike.z,K.slamRadius*lerp(1,M.rippleScale,age/M.rippleTime),t,0xa1f5ff);
    }
  }
  function paintBody(actor,t,camera){
    const {x,z,type,heading:h,spec}=actor;
    const sink=actor.deadAt===null?0:M.sinkDepth*clamp((t-actor.deadAt)/M.sinkTime,0,1);
    const y=waveHeight(x,z,t)-sink;
    actor.root.position.y=y;
    const sin=Math.sin(h),cos=Math.cos(h);
    const radial=(side,forward)=>[x+cos*side+sin*forward,z-sin*side+cos*forward];
    if(type==='kraken'){
      draw(bodies,0x431935,x,y+1.3,z,3.25,3.4,2.8,h);
      const [bx,bz]=radial(0,1.2);
      draw(bodies,0x64213f,bx,y+1.7,bz,2.6,1.9,1.9,h);
      for(const side of [-1,1]){
        const [ex,ez]=radial(side*1.47,2.56);
        draw(bodies,0xffbf68,ex,y+2.05,ez,.62,.47,.55,h);
        const [px,pz]=radial(side*1.48,2.99);
        draw(bodies,0x210e23,px,y+2.06,pz,.19,.38,.19,h);
        const [fx,fz]=radial(side*2.35,-.8);
        draw(bodies,0x752741,fx,y+2.2,fz,1.35,.45,2.0,h+side*.4);
      }
    } else if(type==='serpent'){
      const tired=actor.phase==='exhausted';
      const tint=tired?0xadc5c0:0x188179;
      for(let i=7;i>=0;i--){
        const side=Math.sin(t*(tired?2:6)-i*.65)*i*.19;
        const [bx,bz]=radial(side,1.5-i*1.05),scale=1-i*.09,by=y+(tired?-.25:.34)+.3*Math.cos(i*.75-t*3);
        draw(bodies,tint,bx,by,bz,scale*1.35,scale*1.12,scale*1.7,h);
        if(i>1) draw(fins,tired?0xb8caca:0x9dded0,bx,by+scale,bz,scale*.38,scale*1.6,scale*.68,h);
      }
      const [ex,ez]=radial(.7,2.5);
      draw(bodies,0xffe677,ex,y+.72,ez,.23,.25,.23);
      if(actor.phase==='warning'){
        const lx=x+Math.sin(actor.dashAngle)*spec.dashLength/2,lz=z+Math.cos(actor.dashAngle)*spec.dashLength/2;
        draw(lines,0xff4848,lx,waveHeight(lx,lz,t)+M.warningY,lz,.8,1,spec.dashLength,actor.dashAngle);
      }
    } else {
      draw(bodies,0x29242a,x,y+.25,z,4.55,1.65,3.85,h);
      draw(magma,0xffffff,x,y+1.22,z,4.32,2.12,3.69,h);
      for(let row=-2;row<=2;row++) for(let col=-2;col<=2;col++){
        const side=(col+(Math.abs(row)%2)*.5)*1.65,forward=row*1.31;
        const dome=1-(side/4.65)**2-(forward/4.1)**2;
        if(dome<.21) continue;
        const [sx,sz]=radial(side,forward);
        draw(plates,(row+col)%2?0x333039:0x24232a,sx,y+1.16+2.14*Math.sqrt(dome),sz,.91,.53,.91,h);
      }
      const [hx,hz]=radial(0,4.08);
      draw(bodies,0x4a3838,hx,y+.75,hz,1.39,1.13,1.63,h);
      const [mx,mz]=radial(0,5.1);
      draw(bodies,0x312729,mx,y+.44,mz,1.04,.5,.88,h);
      for(const side of [-1,1]){
        const [ex,ez]=radial(side*.94,4.77);
        draw(glow,0xff9d37,ex,y+1.11,ez,.23,.19,.24,h);
        for(const forward of [-2.25,2.15]){
          const paddle=Math.sin(t*3.8+side+forward);
          const [lx,lz]=radial(side*(3.58+.39*paddle),forward+.48*paddle);
          draw(bodies,0x3e3437,lx,y+.4+.31*paddle,lz,1.78,.49,.82,h+side*(.18+.49*paddle),side*paddle*.21);
        }
      }
      for(const lava of actor.lava){
        if(!lava.live) continue;
        const q=clamp((t-lava.start)/(lava.end-lava.start),0,1);
        const bx=lerp(lava.fromX,lava.x,q),bz=lerp(lava.fromZ,lava.z,q);
        draw(bodies,0xff722f,bx,waveHeight(bx,bz,t)+3*(1-q)+4*M.lavaApex*q*(1-q),bz,.56,.56,.56);
        paintRing(lava.x,lava.z,spec.lavaRadius,t,0xff4848);
      }
    }
    label(actor,t,camera,y+(type==='behemoth'?4.4:type==='kraken'?4.9:2.7));
  }
  return {
    actors,targets,
    spawn(type,level,x,z,t){
      const spec=M.types[type];
      if(!Object.hasOwn(M.types,type)||![level,x,z].every(Number.isFinite)) return false;
      const r=Math.hypot(x,z);
      const zoneIndex=spec.zones.find(([i])=>r>=E.zones[i].min&&r<E.zones[i].max)?.[0]??spec.zones[0][0];
      if(!deep(zoneIndex,x,z,type==='kraken'?spec.reach:0)) return false;
      const pos={x,z};
      const actor=spawn(type,clamp(Math.floor(level),1,PLAYER.maxLevel),pos,zoneIndex,t,true);
      return {type,level:actor.level,x:actor.x,z:actor.z};
    },
    spawnEvent(type,level,home,t){
      const actor=spawn(type,level,home,2,t,true,true);
      actor.event=true;
      return actor;
    },
    spawnWave(type,level,home,t,hp,damage){
      const actor=spawn(type,level,home,2,t,true,true);
      actor.endless=true;
      for(const arm of actor.arms) arm.endless=true;
      actor.hp=actor.stats.hp*=hp;
      actor.stats.damage*=damage;
      actor.damageScale=damage;
      for(const arm of actor.arms) arm.hp=arm.stats.hp*=hp;
      return actor;
    },
    removeEvent(actor){
      actors.splice(actors.indexOf(actor),1);
      for(const part of [actor,...actor.arms]){
        targets.splice(targets.indexOf(part),1);
        part.label.el.remove();
      }
    },
    killNearest(t){
      let nearest=null,range=Infinity;
      for(const actor of actors){
        if(actor.deadAt!==null) continue;
        const d=distance(actor,player);
        if(d<range){nearest=actor;range=d;}
      }
      if(!nearest) return false;
      nearest.disabled=false;
      return nearest.hit(nearest.hp,t);
    },
    step(t,dt,endless=false){
      for(const actor of actors){
        if(endless&&!actor.endless) continue;
        if(actor.deadAt!==null){
          if(!actor.debug&&t-actor.deadAt>=M.respawn){
            const pos=spawnPoint(actor.zoneIndex,actor.type)??actor.home;
            const [, ,min,max]=actor.spec.zones.find(([i])=>i===actor.zoneIndex);
            reset(actor,randomInt(min,max),pos,actor.zoneIndex,t);
          }
          continue;
        }
        actor.disabled=!accessible(actor);
        for(const arm of actor.arms) arm.disabled=actor.disabled;
        if(actor.disabled) continue;
        const d=distance(actor,player);
        const live=player.deadAt===null&&!inHarbor(player);
        const engaged=live&&d<=(actor.type==='kraken'&&!actor.active?actor.spec.wake:M.aggro);
        actor.active=engaged;
        if(actor.type==='kraken') stepArms(actor,t,engaged);
        else if(actor.type==='serpent') serpent(actor,t,dt,engaged);
        else behemoth(actor,t,dt,engaged);
      }
    },
    render(t,camera,endless=false){
      for(const entry of batches) entry.size=0;
      for(const actor of actors){
        if((endless&&!actor.endless)||distance(actor,player)>VIEW.visibleDistance||(actor.deadAt!==null&&t-actor.deadAt>=M.sinkTime)){
          actor.label.el.hidden=true;
          for(const arm of actor.arms) arm.label.el.hidden=true;
          continue;
        }
        paintBody(actor,t,camera);
        paintArms(actor,t,camera);
      }
      for(const {mesh,size} of batches){
        if(!mesh) continue;
        mesh.count=size;
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.needsUpdate=true;
      }
    }
  };
}
