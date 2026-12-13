import * as THREE from 'three';
import { COMBAT as C, SHIP, FX, FEEL } from './config.js';
import { waveHeight } from './ocean.js';
import { inHarbor } from './economy.js';
import { angleDifference } from './ship.js';
import { gunPosition } from './shipModel.js';

const sides=[-1,1];
const {clamp}=THREE.MathUtils;

export function withinArc(ship,target,side) {
  const x=target.x-ship.x,z=target.z-ship.z;
  return x*x+z*z<=C.range*C.range &&
    Math.abs(angleDifference(Math.atan2(x,z),ship.heading+side*Math.PI/2))<=C.halfAngle;
}

function nearHull(ship,x0,z0,x,z) {
  const sin=Math.sin(ship.heading),cos=Math.cos(ship.heading);
  const width=ship.width*.56+C.ballRadius,length=ship.length*.53+C.ballRadius;
  const px=x0-ship.x,pz=z0-ship.z,qx=x-ship.x,qz=z-ship.z;
  const ax=(px*cos-pz*sin)/width,az=(px*sin+pz*cos)/length;
  const bx=(qx*cos-qz*sin)/width,bz=(qx*sin+qz*cos)/length;
  const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;
  const f=l?clamp(-(ax*dx+az*dz)/l,0,1):0;
  return (ax+dx*f)**2+(az+dz*f)**2<=1?f:null;
}

function createFan(scene,warning=false) {
  const xz=[[0,0]];
  const indices=[];
  for(let i=0;i<=C.arcSegments;i++){
    const a=-C.halfAngle+2*C.halfAngle*i/C.arcSegments;
    xz.push([C.range*Math.cos(a),C.range*Math.sin(a)]);
    if(i>0) indices.push(0,i,i+1);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setIndex(indices);
  const position=new THREE.BufferAttribute(new Float32Array(xz.length*3),3);
  geometry.setAttribute('position',position);
  const material=new THREE.MeshBasicMaterial({color:C.neutral,transparent:true,opacity:C.fanOpacity,
    depthWrite:false,depthTest:warning,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=1;
  mesh.visible=false;
  scene.add(mesh);
  return {
    mesh,
    hide(){mesh.visible=false;},
    update(ship,side,active,t,pulse=1){
      mesh.visible=ship.deadAt===null;
      if(!mesh.visible) return;
      const cos=Math.cos(ship.heading),sin=Math.sin(ship.heading);
      for(let i=0;i<xz.length;i++){
        const [x,z]=xz[i];
        const px=ship.x+side*x*cos+z*sin, pz=ship.z-side*x*sin+z*cos;
        position.setXYZ(i,px,waveHeight(px,pz,t)+C.fanHeight,pz);
      }
      position.needsUpdate=true;
      material.color.setHex(warning?C.warningColor:active?C.active:C.neutral);
      material.opacity=warning?C.warningOpacity*pulse:active?C.activeOpacity:C.fanOpacity;
    }
  };
}

export function createCombat(scene,player,vfx,fx,unlocked) {
  const accessible=ship=>ship.debug||ship===player||ship.zoneIndex===0||unlocked[ship.zoneIndex-1];
  const fans=sides.map(()=>createFan(scene));
  const geo=new THREE.SphereGeometry(C.ballRadius,7,5);
  const material=new THREE.MeshStandardMaterial({color:SHIP.iron,flatShading:true});
  const shots=[],free=[],warnings=new Map();
  const glowGeo=new THREE.SphereGeometry(C.portGlow,7,5);
  function warn(ship,side,remaining,t){
    let warning=warnings.get(ship)?.get(side);
    if(!warning){
      if(!warnings.has(ship)) warnings.set(ship,new Map());
      const material=new THREE.MeshBasicMaterial({color:C.warningColor,transparent:true,depthWrite:false});
      const glows=Array.from({length:ship.stats.guns},()=>{
        const glow=new THREE.Mesh(glowGeo,material);
        scene.add(glow);
        return glow;
      });
      warning={fan:createFan(scene,true),glows,material};
      warnings.get(ship).set(side,warning);
    }
    const phase=remaining/C.warningTime;
    const pulse=C.warningDim+(1-C.warningDim)*Math.cos(phase*Math.PI*C.warningPulses)**2;
    warning.fan.update(ship,side,true,t,pulse);
    warning.material.opacity=C.glowOpacity*pulse;
    const scale=ship.style.scale??1;
    for(const [index,glow] of warning.glows.entries()){
      const [x,z]=gunPosition(ship.length,ship.width,ship.stats.guns,index,side);
      const port=ship.muzzle(side,x,z);
      glow.visible=true;
      glow.position.set(port.x,waveHeight(ship.x,ship.z,t)+C.muzzleHeight*scale,port.z);
    }
  }
  function fire(ship,side,target,index,t) {
    const [localX,localZ]=gunPosition(ship.length,ship.width,ship.stats.guns,index,side);
    const scale=ship.style.scale??1;
    const from=ship.muzzle(side,localX,localZ);
    from.y=waveHeight(ship.x,ship.z,t)+C.muzzleHeight*scale;
    const distance=Math.hypot(target.x-from.x,target.z-from.z);
    const lead=distance/C.flightSpeed;
    const tx=target.x+target.vx*lead,tz=target.z+target.vz*lead;
    const dx=tx-from.x,dz=tz-from.z,l=Math.hypot(dx,dz)||1;
    const endX=tx+dx/l*C.overshoot, endZ=tz+dz/l*C.overshoot;
    const duration=Math.max(C.minFlight,(l+C.overshoot)/C.flightSpeed);
    let shot=free.pop();
    if(!shot){
      const mesh=new THREE.Mesh(geo,material);
      scene.add(mesh);
      shot={mesh};
    }
    shot.mesh.position.set(from.x,from.y,from.z);
    shot.mesh.visible=true;
    Object.assign(shot,{
      ship,from,dx:endX-from.x,dz:endZ-from.z,damage:ship.stats.damage,
      waterY:waveHeight(endX,endZ,t+duration),apex:Math.max(C.minApex,distance*C.apexRatio),
      duration,start:t,smoke:t,lastX:from.x,lastY:from.y,lastZ:from.z
    });
    shots.push(shot);
    fx.sound('cannon',Math.hypot(ship.x-player.x,ship.z-player.z));
    const feel=fx.feel?.()??true;
    if(feel){
      ship.kick+=side*SHIP.recoil/Math.sqrt(ship.stats.guns);
      if(ship===player) vfx.recoil?.(side,ship.heading);
      vfx.emit('flash',from.x,from.y,from.z,1,FEEL.muzzleFlash);
    }
    vfx.emit('smoke',from.x,from.y,from.z,ship.stats.guns,feel?FEEL.muzzleSmoke:1);
  }
  function choose(ship,candidates,side) {
    let chosen=null, range=Infinity;
    for(const target of candidates){
      if(!accessible(target)||target===ship||target.deadAt!==null||target.disabled||(ship!==player&&target!==player)||!withinArc(ship,target,side)) continue;
      const distance=Math.hypot(target.x-ship.x,target.z-ship.z);
      if(distance<range){chosen=target;range=distance;}
    }
    return chosen;
  }
  return {
    removeShips(ships){
      for(const ship of ships){
        for(const {fan,glows} of warnings.get(ship)?.values()??[]){
          scene.remove(fan.mesh,...glows);
          fan.mesh.geometry.dispose();
          fan.mesh.material.dispose();
          glows[0]?.material.dispose();
        }
        warnings.delete(ship);
      }
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i];
        if(!ships.includes(shot.ship)) continue;
        shot.mesh.visible=false;
        free.push(shot);
        shots.splice(i,1);
      }
    },
    update(ships,t,extraTargets=[]) {
      const targets=extraTargets.length?[...ships,...extraTargets]:ships;
      for(const sides of warnings.values()) for(const {fan,glows} of sides.values()){
        fan.hide();
        for(const glow of glows) glow.visible=false;
      }
      const safe=inHarbor(player), firingPlayer=!safe&&player.deadAt===null;
      for(const ship of ships){
        if(ship!==player&&!firingPlayer) for(const side of ship.broadsides) side.queue=null;
      }
      for(const ship of ships){
        if(!accessible(ship)||ship.deadAt!==null||ship.disabled||ship.stats.guns===0||(ship!==player&&!firingPlayer)) continue;
        for(let i=0;i<sides.length;i++){
          const side=sides[i];
          const state=ship.broadsides[i],target=choose(ship,ship===player?targets:ships,side);
          if(ship===player) fans[i].update(ship,side,!!target,t);
          const warningTime=ship===player?0:C.warningTime;
          if(!state.queue&&target&&t>=state.ready-warningTime){
            const start=Math.max(state.ready,t+warningTime);
            state.queue={target,start,index:0};
            state.ready=start+ship.stats.cooldown;
          }
          const q=state.queue;
          if(!q) continue;
          if(q.target.deadAt!==null||q.target.disabled){state.queue=null;continue;}
          if(t<q.start){
            warn(ship,side,q.start-t,t);
            continue;
          }
          if(ship!==player&&q.index===0&&!withinArc(ship,q.target,side)){
            state.queue=null;
            continue;
          }
          while(q.index<ship.stats.guns&&t>=q.start+q.index*C.gunDelay) fire(ship,side,q.target,q.index++,t);
          if(q.index===ship.stats.guns) state.queue=null;
        }
      }
      if(player.deadAt!==null) for(let i=0;i<fans.length;i++) fans[i].update(player,sides[i],false,t);
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i];
        const q=Math.min(1,(t-shot.start)/shot.duration);
        const x=shot.from.x+shot.dx*q,z=shot.from.z+shot.dz*q;
        const y=THREE.MathUtils.lerp(shot.from.y,shot.waterY,q)+4*shot.apex*q*(1-q);
        shot.mesh.position.set(x,y,z);
        let hit=null, first=Infinity;
        for(const candidate of shot.ship===player?targets:ships){
          if(candidate===shot.ship||(shot.ship===player?candidate===player:candidate!==player||!firingPlayer)) continue;
          if(!accessible(candidate)||candidate.deadAt!==null) continue;
          const f=nearHull(candidate,shot.lastX,shot.lastZ,x,z);
          if(f===null||f>=first) continue;
          const height=THREE.MathUtils.lerp(shot.lastY,y,f)-waveHeight(candidate.x,candidate.z,t);
          if(height<=C.hitHeight&&height>=-C.ballRadius){first=f;hit=candidate;}
        }
        const previousHp=hit?.hp;
        const unarmored=shot.damage-(hit?.armor??0);
        const floor=shot.damage*C.armorFloor;
        const damage=Math.max(floor,unarmored)*(hit?.damageMultiplier??1);
        if(hit&&hit.hit(damage,t)){
          if(fx.feel?.()??true){
            vfx.emit('fire',x,y,z);
            vfx.emit('wood',x,y,z);
          }
          if(hit!==player) vfx.flash?.(hit);
          vfx.emit('smoke',x,y,z,C.impactSmokeGuns);
          vfx.damage(hit,previousHp-hit.hp,unarmored<=floor?'armored':hit.disabled?'critical':undefined);
          fx.sound("hit",Math.hypot(player.x-hit.x,player.z-hit.z));
          if(hit===player) fx.hurt(previousHp-hit.hp,fx.heavyShip?.(shot.ship));
          else vfx.shake(FX.shakeHit);
          if(hit.deadAt!==null) fx.sunk(hit);
        } else if(q>=1||hit) {
          fx.sound('splash',Math.hypot(player.x-x,player.z-z));
          vfx.emit('splash',x,shot.waterY,z);
        }
        if(hit||q>=1){
          shot.mesh.visible=false;
          free.push(shot);
          shots.splice(i,1);
        } else {
          shot.lastX=x;shot.lastY=y;shot.lastZ=z;
          if(t>=shot.smoke){vfx.emit('trail',x,y,z);shot.smoke=t+C.smokeStep;}
        }
      }
    }
  };
}
