import { assisted, palette, pulse } from './colors.js';
import { ASSIST_EFFECTS as A } from './config.js';
import * as THREE from 'three';
import { SKILLS, RAM, WORLD, ENDLESS_SEA, COMBAT as C, SHIP, FX, FEEL, AIM, REPAIR } from './config.js';
import { waveHeight } from './ocean.js';
import { inHarbor } from './economy.js';
import { angleDifference } from './math.js';
import { gunPosition } from './shipModel.js';
import { smokeFactor } from './skills.js';

const sides=[-1,1];
const {clamp}=THREE.MathUtils;

function withinArc(ship,target,side) {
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

function damageAfterArmor(raw,target,player){
  return Math.max(raw*C.armorFloor,raw-(target?.armor??0))*(target?.damageMultiplier??1)*(player.challenge?.damage??1);
}

// Clip travel at the first island or world boundary along the impact direction.
function pushShip(ship,sin,cos,circles){
  const along=ship.x*sin+ship.z*cos, across=ship.x*cos-ship.z*sin;
  let travel=Math.min(RAM.push,Math.sqrt(Math.max(0,(WORLD.edge-ship.radius)**2-across**2))-along);
  if(ship.endless){
    const dx=ship.x-ENDLESS_SEA.center[0],dz=ship.z-ENDLESS_SEA.center[1];
    const limit=ENDLESS_SEA.radius-ENDLESS_SEA.enemyMargin;
    travel=Math.min(travel,Math.sqrt(Math.max(0,limit**2-(dx*cos-dz*sin)**2))-dx*sin-dz*cos);
  }
  for(const circle of circles){
    const dx=circle.x-ship.x,dz=circle.z-ship.z, forward=dx*sin+dz*cos;
    if(forward<=0) continue;
    const gap=(circle.r+ship.radius)**2-(dx*cos-dz*sin)**2;
    if(gap>0) travel=Math.min(travel,forward-Math.sqrt(gap));
  }
  if(travel>0){ship.x+=sin*travel;ship.z+=cos*travel;}
}

export function ramContact(player,ships,extras,circles,t,accessible,vfx,fx){
  if(!player.isPlayer||player.friendlyEscort||player.style.plan!=='ram'||player.deadAt!==null||
    player.disabled||player.critical||t<player.ramAt+RAM.cooldown||inHarbor(player)) return false;
  const speed=Math.hypot(player.vx,player.vz);
  if(speed<player.stats.speed*RAM.threshold) return false;
  const ratio=Math.min(1,speed/player.stats.speed);
  const sin=Math.sin(player.heading),cos=Math.cos(player.heading);
  const x=player.x+sin*RAM.reach,z=player.z+cos*RAM.reach;
  let hit=null,nearest=Infinity,push=false;
  for(let group=0;group<2;group++){
    const list=group?extras:ships;
    for(let i=0;i<list.length;i++){
      const target=list[i];
      if(target===player||target.friendlyEscort||target.disabled||target.submerged||target.deadAt!==null||!accessible(target)) continue;
      const dx=target.x-player.x,dz=target.z-player.z,d=Math.hypot(dx,dz);
      if(!d||dx*sin+dz*cos<d*RAM.cosAngle-1e-9) continue;
      // Ships also collide via their physics circles. Extra targets use the oriented hull.
      if((group||d>player.radius+target.radius)&&nearHull(target,player.x,player.z,x,z)===null) continue;
      const distance=Math.hypot(target.x-x,target.z-z);
      if(distance>=nearest) continue;
      nearest=distance;hit=target;push=!group&&!target.boss;
    }
  }
  if(!hit) return false;
  const hp=hit.hp,raw=player.stats.damage*(player.damageFactor??1)*RAM.power*ratio;
  if(!hit.hit(damageAfterArmor(raw,hit,player),t)) return false;
  player.ramAt=t;
  player.vx*=RAM.retain;player.vz*=RAM.retain;
  fx.attacked?.(hit,t);
  if(hp>hit.hp) fx.damaged?.(hit,t);
  if(push&&hit.deadAt===null) pushShip(hit,sin,cos,circles);
  if(fx.feel()){
    fx.hitstop();
    vfx.shake(FX.shakeHit);
    if(fx.flashes()) vfx.flash?.(hit);
    vfx.emit('wood',x,1,z);
    vfx.emit('splash',x,0,z);
  }
  vfx.damage(hit,hp-hit.hp,raw-(hit.armor??0)<=raw*C.armorFloor?'armored':hit.disabled?'critical':undefined);
  fx.sound('hit',0);
  if(hit.deadAt!==null) fx.sunk(hit,false);
  return hit;
}

function createFan(scene) {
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
    depthWrite:false,depthTest:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=1;
  mesh.visible=false;
  scene.add(mesh);
  return {
    mesh,
    hide(){mesh.visible=false;},
    update(ship,side,active,t){
      mesh.visible=ship.deadAt===null;
      if(!mesh.visible) return;
      const cos=Math.cos(ship.heading),sin=Math.sin(ship.heading);
      for(let i=0;i<xz.length;i++){
        const [x,z]=xz[i];
        const px=ship.x+side*x*cos+z*sin, pz=ship.z-side*x*sin+z*cos;
        position.setXYZ(i,px,waveHeight(px,pz,t)+C.fanHeight,pz);
      }
      position.needsUpdate=true;
      material.color.setHex(assisted?(active?palette.aim:palette.idle):(active?C.active:C.neutral));
      material.opacity=assisted
        ? (active?pulse(t,A.aimMin,A.aimMax):pulse(t,A.idleMin,A.idleMax))
        : (active?C.activeOpacity:C.fanOpacity);
    }
  };
}

export function createCombat(scene,player,vfx,fx,unlocked) {
  const accessible=ship=>ship.friendlyEscort||ship.debug||ship===player||ship.zoneIndex===0||unlocked[ship.zoneIndex-1];
  const fans=sides.map(()=>createFan(scene));
  const geo=new THREE.SphereGeometry(C.ballRadius,7,5);
  const material=new THREE.MeshStandardMaterial({color:SHIP.iron,flatShading:true});
  const hot=SKILLS.visuals?new THREE.MeshStandardMaterial({color:0xffa23a,emissive:0xff5a12,emissiveIntensity:1.6,flatShading:true}):material;
  const shots=[],free=[],targets=[];
  const circleGeometry=new THREE.CircleGeometry(1,AIM.circleSegments).rotateX(-Math.PI/2);
  function clearShot(shot){
    shot.mesh.visible=false;
    if(shot.mark) shot.mark.visible=false;
    shot.ship=shot.target=null;
    free.push(shot);
  }
  function warning(shot,x,z,t){
    if(!shot.mark){
      shot.mark=new THREE.Mesh(circleGeometry.clone(),new THREE.MeshBasicMaterial({
        color:C.warningColor,transparent:true,depthWrite:false,fog:false,side:THREE.DoubleSide
      }));
      shot.mark.renderOrder=45;
      shot.mark.frustumCulled=false;
      scene.add(shot.mark);
    }
    if(!shot.whistled){
      fx.sound('shell_whistle',Math.hypot(player.x-x,player.z-z));
      shot.whistled=true;
    }
    const radius=Math.max(AIM.hitRadius,(shot.target.radius??0)*AIM.hullRadiusFactor);
    shot.mark.visible=true;
    shot.mark.scale.set(radius,1,radius);
    shot.mark.position.set(x,0,z);
    const points=shot.mark.geometry.attributes.position;
    for(let i=0;i<points.count;i++){
      points.setY(i,waveHeight(x+points.getX(i)*radius,z+points.getZ(i)*radius,t)+AIM.circleHeight);
    }
    points.needsUpdate=true;
    const phase=(shot.start+shot.duration-t)/AIM.warningTime;
    shot.mark.material.color.setHex(assisted?palette.warning:C.warningColor);
    shot.mark.material.opacity=assisted?pulse(t):C.warningOpacity*(C.warningDim+(1-C.warningDim)*Math.cos(phase*Math.PI*C.warningPulses)**2);
  }
  function fire(ship,side,target,index,t,power=1) {
    if(ship===player) fx.attacked?.(target,t);
    const [localX,localZ]=ship.style.plan==='ram'?[side*1.58,index===0?-1.52:.48]:gunPosition(ship.length,ship.width,ship.stats.guns,index,side);
    const scale=ship.style.scale??1;
    const from=ship.muzzle(side,localX,localZ);
    from.y=waveHeight(ship.x,ship.z,t)+(ship.style.plan==='ram'?1:C.muzzleHeight)*scale;
    const distance=Math.hypot(target.x-from.x,target.z-from.z);
    const aimed=ship!==player, enemy=aimed&&!ship.friendlyEscort, elite=ship.boss||ship.tier>=AIM.eliteTier;
    const lead=aimed?THREE.MathUtils.lerp(AIM.minFlight,AIM.maxFlight,clamp(distance/C.range,0,1)):distance/C.flightSpeed;
    const tx=target.x+target.vx*lead,tz=target.z+target.vz*lead;
    const dx=tx-from.x,dz=tz-from.z,l=Math.hypot(dx,dz)||1;
    const blind=enemy&&target===player&&!ship.boss&&t<(player.effects?.smoke??-Infinity);
    const spread=blind?THREE.MathUtils.lerp(...SKILLS.scatter,Math.random()):aimed?Math.sqrt(Math.random())*(ship.boss?AIM.spreadBoss:elite?AIM.spreadElite:AIM.spreadSmall):C.overshoot;
    const angle=aimed?Math.random()*2*Math.PI:Math.atan2(dz,dx);
    const endX=tx+Math.cos(angle)*spread,endZ=tz+Math.sin(angle)*spread;
    const duration=aimed?lead:Math.max(C.minFlight,(l+C.overshoot)/C.flightSpeed);
    let shot=free.pop();
    if(!shot){
      const mesh=new THREE.Mesh(geo,material);
      scene.add(mesh);
      shot={mesh};
    }
    shot.mesh.position.set(from.x,from.y,from.z);
    shot.mesh.visible=true;
    const heavy=power>1&&SKILLS.visuals;
    shot.mesh.scale.setScalar(heavy?SKILLS.list.volley.ballScale:1);
    shot.mesh.material=heavy?hot:material;
    if(heavy) fx.heavyShot?.(from,ship);
    Object.assign(shot,{
      ship,target,targetLife:target.life,from,dx:endX-from.x,dz:endZ-from.z,damage:ship.stats.damage*power*(ship===player?player.damageFactor??1:1)*(enemy?(elite?AIM.damageElite:AIM.damageSmall):1),
      warned:enemy&&elite,whistled:false,
      waterY:waveHeight(endX,endZ,t+duration),apex:aimed?AIM.gravity*duration**2/8:Math.max(C.minApex,distance*C.apexRatio),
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
      if(!accessible(target)||target===ship||target.deadAt!==null||target.disabled||!withinArc(ship,target,side)) continue;
      if(ship===player?target.friendlyEscort:target!==player&&(!target.friendlyEscort||inHarbor(target))) continue;
      const distance=Math.hypot(target.x-ship.x,target.z-ship.z);
      if(distance<range){chosen=target;range=distance;}
    }
    return chosen;
  }
  return {
    ram(ships,extras,circles,t,manual){
      player.ramFeel=fx.feel();
      player.ramFlash=fx.flashes();
      if(manual) return ramContact(player,ships,extras,circles,t,accessible,vfx,fx);
    },
    removeShips(ships){
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i];
        if(!ships.includes(shot.ship)) continue;
        clearShot(shot);
        shots.splice(i,1);
      }
    },
    update(ships,t,extraTargets=[]) {
      targets.length=0;
      for(const target of ships) targets.push(target);
      for(const target of extraTargets) targets.push(target);
      for(let i=0;i<player.broadsides.length;i++) player.broadsides[i].aim=null;
      const safe=inHarbor(player), firingPlayer=!safe&&player.deadAt===null;
      for(const ship of ships){
        if(ship!==player&&!firingPlayer) for(const side of ship.broadsides) side.queue=null;
      }
      for(const ship of ships){
        if(!accessible(ship)||ship.deadAt!==null||ship.disabled||(ship.friendlyEscort&&ship.critical)||ship.stats.guns===0||(ship!==player&&!firingPlayer)) continue;
        for(let i=0;i<sides.length;i++){
          const side=sides[i];
          const state=ship.broadsides[i];
          if(ship===player&&player.challenge?.side&&side!==player.challenge.side){
            state.queue=null;
            fans[i].hide();
            continue;
          }
          const needsTarget=ship===player||(!state.queue&&t>=state.ready);
          const target=!needsTarget?null:ship.friendlyEscort?(ship.fleetTarget?.deadAt===null&&!ship.fleetTarget.disabled&&
            withinArc(ship,ship.fleetTarget,side)?ship.fleetTarget:null):choose(ship,ship===player?targets:ships,side);
          if(ship===player) state.aim=target;
          if(ship===player) fans[i].update(ship,side,!!target,t);
          if(!state.queue&&target&&t>=state.ready){
            state.queue={target,start:t,index:0,power:ship===player?fx.spendVolley?.(t)??1:1};
            if(ship===player) fx.volley?.();
            state.ready=t+ship.stats.cooldown*(ship.critical?REPAIR.reload:1);
          }
          const q=state.queue;
          if(!q) continue;
          if(q.target.deadAt!==null||q.target.disabled){state.queue=null;continue;}
          while(q.index<ship.stats.guns&&t>=q.start+q.index*C.gunDelay) fire(ship,side,q.target,q.index++,t,q.power);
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
        const escort=shot.ship.friendlyEscort;
        const enemy=shot.ship!==player&&!escort;
        const endX=shot.from.x+shot.dx,endZ=shot.from.z+shot.dz;
        const aim=shot.target;
        const radius=Math.max(AIM.hitRadius,(aim.radius??0)*AIM.hullRadiusFactor);
        if(shot.warned&&q<1&&shot.start+shot.duration-t<=AIM.warningTime) warning(shot,endX,endZ,t);
        let hit=null, first=Infinity;
        if(enemy){
          if(q>=1&&firingPlayer&&aim.deadAt===null&&aim.life===shot.targetLife&&!inHarbor(aim)&&
            Math.hypot(aim.x-endX,aim.z-endZ)<=radius) hit=aim;
        } else if(escort){
          if(q>=1&&aim.deadAt===null&&!aim.disabled&&aim.life===shot.targetLife&&
            Math.hypot(aim.x-endX,aim.z-endZ)<=radius) hit=aim;
        } else for(const candidate of targets){
          if(candidate.submerged||candidate===player||candidate.friendlyEscort||!accessible(candidate)||candidate.deadAt!==null) continue;
          const f=nearHull(candidate,shot.lastX,shot.lastZ,x,z);
          if(f===null||f>=first) continue;
          const height=THREE.MathUtils.lerp(shot.lastY,y,f)-waveHeight(candidate.x,candidate.z,t);
          if(height<=C.hitHeight&&height>=-C.ballRadius){first=f;hit=candidate;}
        }
        const previousHp=hit?.hp;
        const unarmored=shot.damage-(hit?.armor??0);
        const floor=shot.damage*C.armorFloor;
        const damage=damageAfterArmor(shot.damage,hit,player)*(hit===player&&shot.ship.boss?smokeFactor(player,t):1);
        if(hit&&hit.hit(damage,t,escort)){
          if(shot.ship===player&&previousHp>hit.hp) fx.damaged?.(hit,t);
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
          if(hit.deadAt!==null) fx.sunk(hit,escort);
        } else if(q>=1||hit) {
          fx.sound('splash',Math.hypot(player.x-x,player.z-z));
          fx.sound('water_miss',Math.hypot(player.x-x,player.z-z));
          vfx.emit('splash',x,shot.waterY,z);
        }
        if(hit||q>=1){
          clearShot(shot);
          shots.splice(i,1);
        } else {
          shot.lastX=x;shot.lastY=y;shot.lastZ=z;
          if(t>=shot.smoke){vfx.emit('trail',x,y,z);shot.smoke=t+C.smokeStep;}
        }
      }
    }
  };
}
