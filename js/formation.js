import { FLEET_ORDERS, WORLD } from './config.js';

const C=FLEET_ORDERS;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function formationSlot(leader,slot,formation,out){
  const row=1+Math.floor(slot/2);
  const side=formation==='line'?0:(slot%2===0?-1:1)*row*C.spacing;
  const back=(formation==='line'?slot+1:row)*C.spacing;
  const sin=Math.sin(leader.heading),cos=Math.cos(leader.heading);
  out.x=leader.x+cos*side-sin*back;
  out.z=leader.z-sin*side-cos*back;
  return out;
}

export function fleetClearance(a,b){
  return Math.max(a.radius+b.radius,Math.max(a.length,b.length)*C.clearance);
}

export function clearFleetPosition(ship,x,z,circles,ships,zone){
  const r=Math.hypot(x,z);
  if(r>(zone?.max??WORLD.edge)-ship.radius||r<(zone?.min??-Infinity)+ship.radius) return false;
  for(const c of circles) if(Math.hypot(x-c.x,z-c.z)<c.r+ship.radius) return false;
  for(const other of ships){
    if(other!==ship&&other.deadAt===null&&Math.hypot(x-other.x,z-other.z)<fleetClearance(ship,other)) return false;
  }
  return true;
}

export function placeEscort(ship,origin,heading,circles,ships,visible,zone){
  for(let ring=0;ring<=C.spawnRings;ring++){
    const count=ring?C.spawnSamples:1;
    for(let i=0;i<count;i++){
      const angle=heading+i*Math.PI*2/count;
      const x=origin.x+Math.sin(angle)*ring*C.spacing,z=origin.z+Math.cos(angle)*ring*C.spacing;
      if(visible?.(x,z)||!clearFleetPosition(ship,x,z,circles,ships,zone)) continue;
      ship.x=x;ship.z=z;ship.heading=heading;ship.vx=ship.vz=0;
      return true;
    }
  }
  return false;
}

export function createFormationPilot(){
  return {goal:{x:0,z:0},input:{heading:0,throttle:0,boost:1,align:true,anchored:false},next:0,stuckAt:0,x:0,z:0};
}

export function moveEscort(ship,leader,slot,formation,target,hold,pilot,t,dt,circles,ships,visible,zone){
  if(t>=pilot.next){
    pilot.next=t+C.tick;
    const {goal,input}=pilot;
    formationSlot(leader,slot,formation,goal);
    const gap=distance(ship,goal);
    if(Math.hypot(ship.x-pilot.x,ship.z-pilot.z)>=C.progressDistance||gap<C.arrival||hold){
      pilot.stuckAt=t;pilot.x=ship.x;pilot.z=ship.z;
    }
    if((distance(ship,leader)>C.recoveryDistance||t-pilot.stuckAt>C.stuckTime)&&
      !visible?.(ship.x,ship.z)&&placeEscort(ship,goal,leader.heading,circles,ships,visible,zone)){
      pilot.stuckAt=t;pilot.x=ship.x;pilot.z=ship.z;
    }

    let x=goal.x-ship.x,z=goal.z-ship.z,throttle=clamp(gap/C.arrival,0,1);
    if(hold&&distance(ship,leader)<=C.spacing*(formation==='line'?slot+2:3)) x=z=throttle=0;
    if(target){
      const side=slot%2===0?-1:1;
      const angle=Math.atan2(leader.x-target.x,leader.z-target.z)+side*(1+Math.floor(slot/2))*C.flankAngle;
      goal.x=target.x+Math.sin(angle)*C.flankRadius;
      goal.z=target.z+Math.cos(angle)*C.flankRadius;
      x=goal.x-ship.x;z=goal.z-ship.z;
      if(Math.hypot(x,z)<C.arrival){
        const toward=Math.atan2(target.x-ship.x,target.z-ship.z);
        const tangent=toward-side*(Math.PI/2-clamp((distance(ship,target)-C.flankRadius)/C.arrival,-.65,.65));
        x=Math.sin(tangent);z=Math.cos(tangent);
        throttle=C.attackSpeed;
      } else throttle=1;
    }

    const length=Math.hypot(x,z)||1;
    x=x/length*throttle;z=z/length*throttle;
    for(const other of ships){
      if(other===ship||other.deadAt!==null) continue;
      const dx=ship.x-other.x,dz=ship.z-other.z,d=Math.hypot(dx,dz);
      const gap=d-fleetClearance(ship,other);
      if(gap>=C.separation) continue;
      const force=C.separationForce*(1-gap/C.separation)**2;
      x+=(d?dx/d:Math.cos(ship.heading))*force;
      z+=(d?dz/d:-Math.sin(ship.heading))*force;
    }
    for(const c of circles){
      const dx=ship.x-c.x,dz=ship.z-c.z,d=Math.hypot(dx,dz);
      const reach=c.r+ship.radius+C.lookAhead;
      if(!d||d>=reach) continue;
      const nx=dx/d,nz=dz/d;
      const ahead=-Math.min(x*nx+z*nz,(ship.vx*nx+ship.vz*nz)/ship.stats.speed);
      if(ahead<=0&&d>=c.r+ship.radius+1) continue;
      const side=x*nz-z*nx>=0?1:-1;
      const force=C.avoidance*(1-d/reach);
      x+=(nx+nz*side)*force;
      z+=(nz-nx*side)*force;
    }
    const radial=Math.hypot(ship.x,ship.z)||1;
    const outward=(x*ship.x+z*ship.z)/radial;
    if((radial>(zone?.max??WORLD.edge)-ship.radius-C.lookAhead&&outward>0)||
      (zone&&radial<zone.min+ship.radius+C.lookAhead&&outward<0)){
      x-=2*outward*ship.x/radial;z-=2*outward*ship.z/radial;
    }
    input.throttle=clamp(Math.hypot(x,z),0,1);
    input.anchored=input.throttle<.05||(!target&&!hold&&gap<C.hold&&input.throttle<.35);
    input.heading=input.throttle?Math.atan2(x,z):ship.heading;
    input.boost=!target&&gap>C.catchUpDistance?C.catchUpBoost:1;
  }
  ship.move(pilot.input,dt);
}

export function selectFleetTarget(tactic,escort,leader,targets,recent,protect,accessible){
  const origin=tactic==='free'?escort:leader;
  const range=protect?C.protectRange:C.search;
  let best=null,bestDistance=Infinity;
  for(const target of targets){
    if(target===leader||target.friendlyEscort||target.deadAt!==null||target.disabled||!accessible(target)) continue;
    const d=distance(origin,target);
    if(tactic==='surround'&&target===recent&&(!protect||d<=range)) return target;
    if(d>range) continue;
    if(tactic==='highest'&&best&&(target.hp<best.hp||(target.hp===best.hp&&d>=bestDistance))) continue;
    if(tactic!=='highest'&&d>=bestDistance) continue;
    best=target;bestDistance=d;
  }
  return best;
}
