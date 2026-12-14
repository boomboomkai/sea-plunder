import * as THREE from 'three';
import { ENEMIES as E, TAU, WORLD, VIEW, SHIP, BOARD, GATES, HANDLING as H, FLEET_ORDERS as F } from './config.js';
import { inHarbor } from "./economy.js";
import { Ship,angleDifference } from './ship.js';
import { waveHeight } from './ocean.js';
import { createFormationPilot,formationSlot,placeEscort,moveEscort } from './formation.js';
import { screenPosition, spriteIcon } from './vfx.js';

const {clamp}=THREE.MathUtils;
const randomInt=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function pickSpawn(zone,circles,ships) {
  let best=null,bestClearance=-Infinity;
  for(let i=0;i<E.spawnTries;i++){
    const angle=Math.random()*TAU;
    const min=zone.min+E.clearance,max=zone.max-E.clearance;
    const radius=Math.sqrt(min*min+Math.random()*(max*max-min*min));
    const pos={x:Math.cos(angle)*radius,z:Math.sin(angle)*radius};
    const clearance=Math.min(...circles.map(c=>distance(c,pos)-c.r),...ships.map(s=>distance(s,pos)-s.radius));
    if(clearance>bestClearance){best=pos;bestClearance=clearance;}
    if(clearance>E.clearance) return pos;
  }
  return best;
}

export function labelFor(overlay,level,loot,showLoot=true) {
  const el=document.createElement('div');
  el.className='enemy';
  el.hidden=true;
  const meta=document.createElement('div');
  meta.className='enemy-meta';
  const badge=document.createElement('b');
  badge.className='badge';
  const number=document.createElement('span');
  number.textContent=level;
  badge.append(number);
  meta.append(badge);
  for(const kind of showLoot?['coin',...(loot.gems?['gem']:[])]:[]){
    meta.insertAdjacentHTML('beforeend',spriteIcon(kind,'enemy-loot'));
  }
  const health=document.createElement('div');
  health.className='enemy-health';
  const segments=Array.from({length:E.healthSegments},()=>health.appendChild(document.createElement('i')));
  el.append(meta,health);
  overlay.append(el);
  return {el,segments};
}

function boardingRing(scene,ship) {
  const points=new Float32Array(BOARD.segments*6);
  const attribute=new THREE.BufferAttribute(points,3).setUsage(THREE.DynamicDrawUsage);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',attribute);
  const ring=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:SHIP.gold,transparent:true,opacity:.95}));
  ring.frustumCulled=false;
  ring.visible=false;
  scene.add(ring);
  return {
    dispose(){scene.remove(ring);geometry.dispose();ring.material.dispose();},
    update(t,visible) {
      ring.visible=visible;
      if(!visible) return;
      for(let i=0;i<attribute.count;i++){
        const a=(Math.floor(i/2)+(i%2)*.61)/(attribute.count/2)*TAU;
        const r=ship.radius+BOARD.margin,x=ship.x+Math.cos(a)*r,z=ship.z+Math.sin(a)*r;
        attribute.setXYZ(i,x,waveHeight(x,z,t)+BOARD.height,z);
      }
      attribute.needsUpdate=true;
    }
  };
}

function chooseWaypoint(ship,ai,circles) {
  const {home,zone}=ai;
  for(let i=0;i<E.spawnTries;i++){
    const a=Math.random()*TAU,r=E.patrol*(.4+Math.random()*.6);
    const point={x:home.x+Math.cos(a)*r,z:home.z+Math.sin(a)*r};
    const radius=Math.hypot(point.x,point.z);
    if(radius>zone.min&&radius<zone.max&&circles.every(c=>distance(c,point)>c.r+ship.radius)) return point;
  }
  return home;
}

function avoid(ship,heading,circles) {
  let x=Math.sin(heading),z=Math.cos(heading);
  const reach=Math.max(E.avoidance,ship.handling.radius*H.enemyAvoidanceSize);
  for(const c of circles){
    const dx=ship.x-c.x,dz=ship.z-c.z,d=Math.hypot(dx,dz),gap=d-c.r-ship.radius;
    if(gap>reach||d===0) continue;
    const nx=dx/d,nz=dz/d;
    if(x*nx+z*nz>=0) continue;
    const force=(1-Math.max(0,gap)/reach)*E.avoidanceStrength;
    const side=x*nz-z*nx>0?1:-1;
    x+=(nx+nz*side)*force;
    z+=(nz-nx*side)*force;
  }
  const r=Math.hypot(ship.x,ship.z);
  if(r>WORLD.edge-E.avoidance&&x*ship.x+z*ship.z>0) return Math.atan2(-ship.x,-ship.z);
  return Math.atan2(x,z);
}

export function createEnemies(scene,overlay,player,circles,vfx,unlocked) {
  const ships=[];
  const brains=[];
  const steering={heading:0,throttle:0,boost:1,align:true};
  for(const [index,zone] of E.zones.entries()){
    for(let group=0;group<F.enemyGroups[index];group++){
      const flagship=spawn('galleon',zone,false,null,{tier:4});
      const count=F.enemyEscorts[(index+group-1)%F.enemyEscorts.length];
      for(let slot=0;slot<count;slot++){
        const home=formationSlot(flagship,slot,'v',{});
        spawn('sloop',zone,false,null,{tier:slot%2===0?1:2,plan:slot%2===0?'sloop':'schooner',flagship,slot,home});
      }
    }
    for(const [type,count] of Object.entries(zone.ships)){
      for(let i=0;i<count;i++) spawn(type,zone);
    }
  }
  function spawn(type,zone,boss=false,wave=null,formation=null) {
    const spec=E.types[boss?"galleon":type];
    const level=boss?GATES.boss.level:wave?spec.levels[1]:randomInt(...spec.levels), delta=level-spec.levels[0];
    const loot={gold:spec.gold*level,gems:randomInt(...spec.gems),cargo:spec.cargo};
    const home=wave?.home??formation?.home??(boss?GATES.boss:pickSpawn(zone,circles,ships));
    const stats={
      hp:Math.round(spec.hp*spec.hpGrowth**delta*(boss?GATES.boss.hpScale:1)), damage:Math.round(spec.damage*spec.damageGrowth**delta),
      guns:spec.guns+(type==='sloop'&&level>=E.sloopGunLevel?1:0),
      cooldown:spec.cooldown,speed:spec.speed,turn:spec.turn
    };
    if(wave){stats.hp=Math.round(stats.hp*wave.hp);stats.damage=Math.round(stats.damage*wave.damage);}
    const ship=new Ship(scene,{...home,heading:Math.random()*TAU,tier:formation?.tier??spec.tier,stats,style:boss?{...spec,...GATES.boss}:formation?{...spec,sharedMaterials:true,plan:formation.plan}:spec});
    ship.boss=boss;
    ship.enemyType=type;
    if(formation?.flagship){
      ship.formationEscort=true;
      if(!placeEscort(ship,home,formation.flagship.heading,circles,ships,null,zone)){
        const fallback=pickSpawn(zone,circles,ships);
        ship.reset(fallback.x,fallback.z,formation.flagship.heading);
      }
    }
    if(wave) Object.assign(ship,{debug:true,eventShip:true,endless:true,endlessType:type});
    ship.zoneIndex=E.zones.indexOf(zone);
    const ai={ship,zone,spec,home,loot,level,type,aggro:false,flame:0,nextWaypoint:0,side:1};
    if(formation?.flagship) Object.assign(ai,{flagship:formation.flagship,slot:formation.slot,pilot:createFormationPilot()});
    ai.waypoint=chooseWaypoint(ship,ai,circles);
    ship.armor=spec.armor??0;
    ai.label=labelFor(overlay,level,loot);
    if(boss){
      ai.label.el.classList.add('boss-label');
      const banner=document.createElement('strong');
      banner.className='boss-banner';
      banner.innerHTML=spriteIcon('skull')+'黑潮女王號';
      ai.label.el.prepend(banner);
    }
    ai.ring=boardingRing(scene,ship);
    ship.loot=loot;
    ship.onHit=(t,fromEscort)=>{
      if(type==='merchant') ship.fleeUntil=t+spec.fleeTime;
      else ai.aggro=true;
      if(!wave&&!fromEscort&&ship.hp<=stats.hp*E.cripple){
        ship.disabled=true;
        ship.boardStart=t;
        ship.vx=ship.vz=0;
        for(const side of ship.broadsides) side.queue=null;
      }
    };
    ships.push(ship);
    brains.push(ai);
    return ship;
  }
  return {
    ships,brains,
    spawnBoss(){return spawn("boss",E.zones.at(-1),true);},
    spawnWave(type,home,hp,damage){return spawn(type,E.zones.at(-1),false,{home,hp,damage});},
    removeWave(ship){
      const index=brains.findIndex(ai=>ai.ship===ship);
      if(index<0) return;
      const [ai]=brains.splice(index,1);
      ships.splice(ships.indexOf(ship),1);
      ai.label.el.remove();
      ai.ring.dispose();
      ship.wake?.dispose();
      ship.dispose();
    },
    step(t,dt,allShips=ships,visible,endless=false) {
      const safe=inHarbor(player);
      for(const ai of brains){
        const {ship,spec,zone,type}=ai;
        if(endless&&!ship.endless) continue;
        if(ship.deadAt!==null){
          if(ship.endless||type==="boss"||t-ship.deadAt<E.respawn) continue;
          ai.home=pickSpawn(zone,circles,[player,...ships.filter(s=>s!==ship&&s.deadAt===null)]);
          ship.reset(ai.home.x,ai.home.z,Math.random()*TAU);
          ship.wake?.clear();
          ai.aggro=false;
          ai.flame=0;
          ai.nextWaypoint=0;
          ai.waypoint=chooseWaypoint(ship,ai,circles);
        }
        const d=distance(ship,player);
        if(ship.disabled){
          ship.vx=ship.vz=0;
          if(d<VIEW.visibleDistance&&t>=ai.flame){
            const y=waveHeight(ship.x,ship.z,t)+.8;
            vfx.emit('burn',ship.x,y,ship.z);
            vfx.emit('soot',ship.x,y+.6,ship.z);
            ai.flame=t+E.fireInterval;
          }
          continue;
        }
        if(ai.flagship?.deadAt===null){
          moveEscort(ship,ai.flagship,ai.slot,'v',null,ai.flagship.disabled,ai.pilot,t,dt,circles,allShips,visible,zone);
          continue;
        }
        let heading,throttle=.61,boost=1;
        const toward=Math.atan2(player.x-ship.x,player.z-ship.z);
        if(type==='merchant'&&t<ship.fleeUntil&&player.deadAt===null) {
          heading=toward+Math.PI;
          throttle=1;
          boost=spec.fleeBoost;
        } else {
          if(spec.aggro&&!safe&&player.deadAt===null&&(ship.debug||ship.zoneIndex===0||unlocked[ship.zoneIndex-1])){
            if(d<spec.aggro&&!ai.aggro){
              ai.aggro=true;
              ai.side=angleDifference(toward,ship.heading)>0?1:-1;
            }
            if(d>spec.forget) ai.aggro=false;
          } else ai.aggro=false;
          if(ai.aggro){
            if(d>spec.keep+E.distanceBand*2){
              heading=toward;
              throttle=1;
            } else {
              const correction=clamp((d-spec.keep)/E.distanceBand,-1,1)*.53;
              heading=toward-ai.side*(Math.PI/2-correction);
              throttle=E.broadsideSpeed;
            }
          } else {
            if(distance(ship,ai.waypoint)<E.waypointRadius&&t>=ai.nextWaypoint){
              ai.waypoint=chooseWaypoint(ship,ai,circles);
              ai.nextWaypoint=t+E.modeTick;
            }
            heading=Math.atan2(ai.waypoint.x-ship.x,ai.waypoint.z-ship.z);
          }
        }
        const radial=Math.hypot(ship.x,ship.z);
        if((safe&&radial<zone.min+E.avoidance*2)||radial<zone.min+E.avoidance||radial>zone.max-E.avoidance){
          heading=Math.atan2(ship.x,ship.z)+(radial>zone.max-E.avoidance?Math.PI:0);
          throttle=1;
        }
        steering.heading=avoid(ship,heading,circles);
        steering.throttle=throttle;
        steering.boost=boost;
        ship.move(steering,dt);
      }
    },
    constrain(){
      for(const {ship,zone} of brains){
        if(ship.deadAt!==null) continue;
        const r=Math.hypot(ship.x,ship.z),bound=clamp(r,zone.min+ship.radius,zone.max-ship.radius);
        if(bound===r||!r) continue;
        const nx=ship.x/r,nz=ship.z/r,radial=ship.vx*nx+ship.vz*nz;
        ship.x=nx*bound;
        ship.z=nz*bound;
        if((r-bound)*radial>0){ship.vx-=nx*radial;ship.vz-=nz*radial;}
      }
    },
    render(t,camera,endless=false) {
      for(const {ship,label,ring,type} of brains){
        const d=endless&&!ship.endless?Infinity:distance(ship,player);
        ring.update(t,ship.disabled&&ship.deadAt===null&&d<VIEW.visibleDistance);
        const p=d<E.labelRange&&ship.deadAt===null&&screenPosition(camera,ship.x,ship.root.position.y+ship.model.userData.height*(ship.style.scale??1)+.72,ship.z);
        label.el.hidden=!p;
        if(!p) continue;
        if(type==='boss'){
          label.el.style.setProperty('--boss-x',`${p[0]}px`);
          label.el.style.setProperty('--boss-y',`${p[1]}px`);
        } else label.el.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
        const filled=Math.ceil(ship.hp/ship.stats.hp*E.healthSegments);
        if(label.filled!==filled){
          label.filled=filled;
          for(let i=0;i<label.segments.length;i++) label.segments[i].classList.toggle('active',i<filled);
        }
      }
    }
  };
}
