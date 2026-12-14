import { FLEET_ORDERS, FLEET_FOLLOW as F, WORLD } from './config.js';
import { distance, clamp } from './math.js';

const C=FLEET_ORDERS;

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

function clearFleetPosition(ship,x,z,circles,ships,zone){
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
  return {
    goal:{x:0,z:0},slot:{x:0,z:0},input:{heading:0,throttle:0,align:true,anchored:false},
    next:0,previousSlot:null,catchingUp:false,farSince:null,progressAt:0,progressGap:Infinity,
    progressX:0,progressZ:0,sidewaysUntil:0
  };
}

export function moveEscort(ship,leader,slot,formation,target,hold,pilot,t,dt,circles,ships,visible,zone,salvage){
  const position=formationSlot(leader,slot,formation,pilot.slot);
  const sameSlot=pilot.previousSlot===formation;
  pilot.previousSlot=formation;
  const offsetX=position.x-leader.x,offsetZ=position.z-leader.z;
  const slotVx=leader.vx+(sameSlot?(offsetX-pilot.offsetX)/dt:0);
  const slotVz=leader.vz+(sameSlot?(offsetZ-pilot.offsetZ)/dt:0);
  pilot.offsetX=offsetX;pilot.offsetZ=offsetZ;
  const following=!target&&!salvage;
  const slotGap=distance(ship,position);
  const offscreen=following&&distance(ship,leader)>F.teleportDistance&&!visible?.(ship.x,ship.z);
  pilot.farSince=offscreen?(pilot.farSince??t):null;
  if(offscreen&&t-pilot.farSince>=F.teleportDelay){
    const sin=Math.sin(leader.heading),cos=Math.cos(leader.heading);
    const blocked=(x,z)=>(x-leader.x)*sin+(z-leader.z)*cos>=0||visible?.(x,z);
    if(placeEscort(ship,position,leader.heading,circles,ships,blocked,zone)){
      pilot.farSince=null;
      pilot.progressGap=Infinity;
    }
  }

  const {goal,input}=pilot;
  Object.assign(goal,salvage??position);
  if(target){
    const side=slot%2===0?-1:1;
    const angle=Math.atan2(leader.x-target.x,leader.z-target.z)+side*(1+Math.floor(slot/2))*C.flankAngle;
    goal.x=target.x+Math.sin(angle)*C.flankRadius;
    goal.z=target.z+Math.cos(angle)*C.flankRadius;
  }
  const gap=distance(ship,goal);
  const speed=ship.stats.speed;
  // An outer slot can travel faster than the flagship through a turn.
  const cruise=following?Math.max(speed,leader.stats.speed,Math.hypot(slotVx,slotVz)):speed;
  if(!following||slotGap<=F.catchupEnd) pilot.catchingUp=false;
  else if(slotGap>F.catchupStart) pilot.catchingUp=true;
  const catchup=pilot.catchingUp?clamp((slotGap-F.catchupEnd)/(F.catchupMaxDistance-F.catchupEnd),0,1):0;
  const boost=1+(F.catchupBoost-1)*catchup;

  let x=(goal.x-ship.x)*F.positionGain/cruise,z=(goal.z-ship.z)*F.positionGain/cruise;
  if(following&&!hold){
    x+=slotVx/cruise;
    z+=slotVz/cruise;
  }
  if(following&&hold&&gap<F.catchupEnd) x=z=0;
  if(target&&gap<C.arrival){
    const side=slot%2===0?-1:1;
    const toward=Math.atan2(target.x-ship.x,target.z-ship.z);
    const tangent=toward-side*(Math.PI/2-clamp((distance(ship,target)-C.flankRadius)/C.arrival,-.65,.65));
    x=Math.sin(tangent)*C.attackSpeed;z=Math.cos(tangent)*C.attackSpeed;
  }

  const intent=target??salvage?.wreck??formation;
  const movedToward=(ship.x-pilot.progressX)*(goal.x-ship.x)+(ship.z-pilot.progressZ)*(goal.z-ship.z);
  if(intent!==pilot.intent||gap<F.catchupEnd||gap<pilot.progressGap-F.progressDistance||
    (following&&movedToward>gap*F.progressDistance)){
    if(intent!==pilot.intent) pilot.sidewaysUntil=0;
    pilot.intent=intent;
    pilot.progressAt=t;pilot.progressGap=gap;pilot.progressX=ship.x;pilot.progressZ=ship.z;
    if(gap<F.catchupEnd) pilot.sidewaysUntil=0;
  } else if(t-pilot.progressAt>=F.stuckTime){
    pilot.progressAt=t;pilot.progressGap=gap;pilot.progressX=ship.x;pilot.progressZ=ship.z;
    pilot.sidewaysUntil=t+F.sidewaysTime;
    pilot.escapeSide=-(pilot.escapeSide??(slot%2===0?1:-1));
  }
  if(t<pilot.sidewaysUntil){
    const angle=Math.atan2(x,z)+pilot.escapeSide*Math.PI/2;
    x=Math.sin(angle);z=Math.cos(angle);
  }
  const length=Math.hypot(x,z);
  if(length>boost){x*=boost/length;z*=boost/length;}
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
  input.throttle=clamp(Math.hypot(x,z)/boost,0,1);
  input.anchored=input.throttle<.04;
  input.heading=input.anchored?leader.heading:Math.atan2(x,z);
  input.cruiseSpeed=cruise;
  input.boost=boost;
  input.thrustBoost=boost;
  input.turnBoost=1+(F.catchupTurn-1)*catchup;
  ship.move(input,dt);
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
