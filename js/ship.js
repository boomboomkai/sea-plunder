import * as THREE from 'three';
import { SHIP as S, WORLD, ENEMIES, SAIL, HANDLING as H, REPAIR } from './config.js';
import { buildShip,disposeShip,update,buildAnchor } from './shipModel.js';
import { fleetClearance } from './formation.js';
import { waveHeight } from './ocean.js';
import { angleDifference } from './math.js';

const { clamp }=THREE.MathUtils;
const ease=(rate,dt)=>1-Math.exp(-rate*dt);

export function shipHandling(ship) {
  const size=ship.length/H.referenceLength;
  return {
    turn:ship.stats.turn/size**H.turnSizePower,
    radius:H.radius*size**H.radiusSizePower,
    thrust:H.thrust/size**H.thrustSizePower
  };
}

export function stepHandling(ship,input,dt,result={},handling=shipHandling(ship),grip=1) {
  const {radius,thrust}=handling;
  const turnBoost=(input.turnBoost??1)*(ship.turnFactor??1);
  const turn=handling.turn*turnBoost;
  const speed=Math.hypot(ship.vx,ship.vz), top=ship.stats.speed;
  const anchored=input.anchored;
  const efficiency=H.minSteer+(1-H.minSteer)*clamp(speed/(top*H.speedSteer),0,1);
  const pivot=clamp(1-speed/(top*H.pivotSpeed),0,1);
  const limit=Math.min(turn*efficiency,Math.max(turn*H.minSteer*pivot,speed/radius*turnBoost));
  const error=input.heading===undefined?0:angleDifference(input.heading,ship.heading);
  const rudder=input.rudder??clamp(error*H.headingResponse,-1,1);
  const yaw=rudder*limit*(anchored?H.anchorSteer:1);
  const previousHeading=ship.heading;
  ship.heading+=yaw*dt;
  if(input.rudder===undefined&&Math.abs(yaw*dt)>Math.abs(error)) ship.heading=previousHeading+error;

  const sin=Math.sin(ship.heading), cos=Math.cos(ship.heading);
  let forward=ship.vx*sin+ship.vz*cos, lateral=ship.vx*cos-ship.vz*sin;
  const previousForward=forward;
  if(anchored){
    const brake=Math.exp(-H.anchorBrake*dt);
    forward*=brake;
    lateral*=brake;
    if(Math.hypot(forward,lateral)<H.stopSpeed) forward=lateral=0;
  } else {
    const alignment=input.align?Math.max(H.enemyAlignFloor,Math.cos(error)):1;
    const throttle=ship.challenge?.sailLimit?Math.min(input.throttle,SAIL.speeds[ship.challenge.sailLimit]):input.throttle;
    const target=(input.cruiseSpeed??top)*throttle*alignment*(input.boost??1)*(ship.boostFactor??1)*(ship.speedFactor??1)*(ship.critical?REPAIR.speed:1);
    const drag=H.waterDrag/top;
    forward+=(drag*(target*target-forward*Math.abs(forward))+thrust*(input.thrustBoost??1)*(ship.thrustFactor??1)*Math.max(0,target-forward))*dt;
    lateral*=Math.exp(-H.lateralDrag*grip*dt);
  }
  ship.vx=forward*sin+lateral*cos;
  ship.vz=forward*cos-lateral*sin;
  ship.x+=ship.vx*dt;
  ship.z+=ship.vz*dt;
  result.yaw=(ship.heading-previousHeading)/dt;
  result.turn=turn; result.speed=speed; result.acceleration=(forward-previousForward)/dt;
  return result;
}

export class Ship {
  constructor(scene,{x,z,heading=0,tier=0,stats,style={},isPlayer=false}) {
    Object.assign(this,{scene,x,z,heading,style,stats,isPlayer});
    this.motion={};
    this.root=new THREE.Group();
    scene.add(this.root);
    this.reset(x,z,heading);
    this.setTier(tier);
  }

  reset(x,z,heading) {
    Object.assign(this,{x,z,heading,hp:this.stats.hp,vx:0,vz:0,roll:0,pitch:0,kick:0,ramAt:-Infinity,lastDamageAt:-Infinity,deadAt:null,boardStart:null,disabled:false,fleeUntil:0});
    this.life=(this.life??0)+1;
    this.fleetTarget=null;
    this.sail??=SAIL.initial;
    this.sailVisual=SAIL.cloth[this.sail];
    this.anchorVisual=this.sail===SAIL.anchor?1:0;
    this.broadsides=[{ready:0,queue:null},{ready:0,queue:null}];
    this.root.visible=true;
  }

  setTier(tier) {
    this.anchor?.dispose();
    if(this.model){
      this.root.remove(this.model);
      disposeShip(this.model);
      for(const material of this.tintMaterials) if(material!==this.model.userData.ram?.mat) material.dispose();
    }
    this.tier=tier;
    const [length,width]=S.tiers[tier];
    this.length=length*(this.style.scale??1);
    this.width=width*(this.style.scale??1);
    this.radius=length*.39*(this.style.scale??1);
    this.model=buildShip({tier,...this.style,guns:this.stats.guns});
    const materials=new Map();
    for(const child of this.style.sharedMaterials?[]:this.model.children){
      if(!child.material||child===this.model.userData.lanternMesh) continue;
      const original=child.material;
      if(!materials.has(original)) materials.set(original,original.clone());
      child.material=materials.get(original);
    }
    this.tintMaterials=[...materials.values()];
    for(const material of this.tintMaterials){
      material.emissive.set(this.style.ghost?.color??0x000000);
      material.emissiveIntensity=this.style.ghost?.glow??0;
      if(this.style.ghost){
        material.transparent=true;
        material.opacity=this.style.ghost.opacity;
        material.depthWrite=false;
      }
    }
    if(this.model.userData.ram) this.tintMaterials.push(this.model.userData.ram.mat);
    this.handling=shipHandling(this);
    this.handlingStats=this.stats;
    this.anchor=this.isPlayer?buildAnchor(this.model,length):null;
    this.model.scale.setScalar(this.style.scale??1);
    this.root.add(this.model);
  }

  setSail(sail) {
    if(this.challenge?.sailLimit) sail=Math.max(sail,this.challenge.sailLimit);
    if(sail===this.sail) return;
    const old=this.sail;
    this.sail=sail;
    if(old===SAIL.anchor) this.onSailSound?.('anchor_raise');
    if(sail===SAIL.anchor) this.onSailSound?.('anchor_drop');
    this.onSailSound?.(sail<old?'sail_unfurl':'sail_furl');
  }

  move(input,dt,grip) {
    if(this.deadAt!==null || this.disabled || dt<=0) return;
    if(!this.isPlayer){
      const speed=input.throttle*(input.align?Math.max(H.enemyAlignFloor,Math.cos(angleDifference(input.heading,this.heading))):1);
      const sail=speed>=SAIL.speeds[0]?0:speed>=SAIL.speeds[1]?1:speed>=SAIL.speeds[2]?2:SAIL.anchor;
      this.setSail(sail);
    }
    if(this.handlingStats!==this.stats){
      this.handling=shipHandling(this);
      this.handlingStats=this.stats;
    }
    const {yaw,turn,speed,acceleration}=stepHandling(this,input,dt,this.motion,this.handling,grip);
    this.roll=THREE.MathUtils.lerp(this.roll,-yaw/turn*clamp(speed/this.stats.speed,0,1)*S.turnLean,ease(S.poseEase,dt));
    this.pitch=THREE.MathUtils.lerp(this.pitch,-clamp(acceleration/this.stats.speed,-1,1)*S.pitch,ease(S.poseEase,dt));
  }

  render(t,dt,visible) {
    this.root.visible=visible&&(this.deadAt===null||t-this.deadAt<S.sink);
    if(!this.root.visible) return;
    const y=waveHeight(this.x,this.z,t);
    const sinking=this.deadAt===null?0:clamp((t-this.deadAt)/S.sink,0,1);
    this.kick*=Math.exp(-S.recoilDecay*dt);
    this.root.position.set(this.x,y-S.sinkDepth*sinking*sinking,this.z);
    this.root.rotation.y=this.heading;
    const noseX=Math.sin(this.heading)*this.length*.37, noseZ=Math.cos(this.heading)*this.length*.37;
    const swellPitch=(waveHeight(this.x+noseX,this.z+noseZ,t)-y)/(this.length*.37);
    this.model.rotation.set(this.pitch-swellPitch+sinking*.55,0,this.roll+this.kick+Math.sin(t*2.4+this.x)*S.sway+sinking*.65);
    const sailTarget=this.disabled||this.deadAt!==null?SAIL.cloth[SAIL.anchor]:SAIL.cloth[this.sail];
    this.sailVisual=THREE.MathUtils.lerp(this.sailVisual,sailTarget,ease(SAIL.animation,dt));
    this.anchorVisual=THREE.MathUtils.lerp(this.anchorVisual,Number(this.sail===SAIL.anchor),ease(SAIL.animation,dt));
    update(this.model,t,this.sailVisual,this);
    this.anchor?.update(this.anchorVisual);
  }

  dispose(){
    this.scene.remove(this.root);
    this.anchor?.dispose();
    disposeShip(this.model);
    for(const material of this.tintMaterials) if(material!==this.model.userData.ram?.mat) material.dispose();
  }

  muzzle(side,localX,localZ) {
    const sin=Math.sin(this.heading),cos=Math.cos(this.heading);
    return {x:this.x+cos*localX+sin*localZ,z:this.z-sin*localX+cos*localZ,y:this.root.position.y+S.pitch+this.width*.39,side};
  }

  get hp(){return this.instance?.hp??this.health;}
  set hp(value){
    if(this.instance) this.instance.hp=value;
    else this.health=value;
  }
  get critical(){return !!(this.isPlayer||this.friendlyEscort)&&this.hp===0;}

  hit(damage,t,fromEscort=false) {
    if(this.deadAt!==null||this.disabled||this.critical||damage<=0) return false;
    const floor=this.isPlayer||this.friendlyEscort||this.eventShip||fromEscort?0:Math.floor(this.stats.hp*ENEMIES.cripple);
    this.hp=Math.max(Math.min(this.hp,floor),this.hp-damage);
    this.lastDamageAt=t;
    if(this.isPlayer) this.hitsTaken=(this.hitsTaken??0)+1;
    if(this.critical){
      for(const side of this.broadsides){
        side.queue=null;
        if(this.isPlayer&&side.ready>t) side.ready=t+(side.ready-t)*REPAIR.reload;
      }
    } else if(this.hp===0){
      this.deadAt=t;
      this.vx=this.vz=0;
    }
    this.onHit?.(t,fromEscort);
    return true;
  }
}

function contact(a,b,radius,dynamic) {
  const dx=a.x-b.x,dz=a.z-b.z, distance=Math.hypot(dx,dz);
  if(distance>=radius) return;
  const nx=distance?dx/distance:1, nz=distance?dz/distance:0;
  const push=(radius-distance+S.separation)/(dynamic?2:1);
  a.x+=nx*push;
  a.z+=nz*push;
  if(dynamic){
    b.x-=nx*push;
    b.z-=nz*push;
  }
  const impact=-(a.vx-(dynamic?b.vx:0))*nx-(a.vz-(dynamic?b.vz:0))*nz;
  if(impact<=0) return;
  const impulse=impact*(1+S.bounce)/(dynamic?2:1);
  a.vx+=nx*impulse;
  a.vz+=nz*impulse;
  if(dynamic) {
    b.vx-=nx*impulse;
    b.vz-=nz*impulse;
    b.impact=Math.max(b.impact,impact);
  }
  a.impact=Math.max(a.impact,impact);
}

export function resolveCollisions(ships,circles,ramTarget,limitWorld=true) {
  for(const ship of ships) ship.impact=0;
  for(let pass=0;pass<S.collisionPasses;pass++){
    for(let i=0;i<ships.length;i++){
      const ship=ships[i];
      if(ship.deadAt!==null) continue;
      for(const circle of circles) contact(ship,circle,ship.radius+circle.r,false);
      for(let j=i+1;j<ships.length;j++){
        const other=ships[j];
        if(other.deadAt!==null) continue;
        // The ram already applied its impulse. Separate the player alone on this frame.
        if(ramTarget&&((ship.isPlayer&&other===ramTarget)||(other.isPlayer&&ship===ramTarget))){
          const player=ship.isPlayer?ship:other;
          const dx=player.x-ramTarget.x,dz=player.z-ramTarget.z,d=Math.hypot(dx,dz);
          const gap=player.radius+ramTarget.radius-d;
          if(gap>0&&d>0){
            player.x+=dx*gap/d;
            player.z+=dz*gap/d;
          }
          continue;
        }
        const escort=ship.friendlyEscort||other.friendlyEscort||ship.formationEscort||other.formationEscort;
        contact(ship,other,escort?fleetClearance(ship,other):ship.radius+other.radius,true);
      }
      const d=Math.hypot(ship.x,ship.z), boundary=WORLD.edge-ship.radius;
      if(limitWorld&&d>boundary){
        const nx=ship.x/d,nz=ship.z/d, outward=Math.max(0,ship.vx*nx+ship.vz*nz);
        ship.x=nx*boundary;
        ship.z=nz*boundary;
        ship.vx-=nx*outward*(1+S.bounce);
        ship.vz-=nz*outward*(1+S.bounce);
        ship.impact=Math.max(ship.impact,outward);
      }
    }
  }
  for(const ship of ships){
    if(ship.deadAt!==null||(!ship.friendlyEscort&&!ship.formationEscort)) continue;
    for(const circle of circles) contact(ship,circle,ship.radius+circle.r,false);
  }
  for(const ship of ships) if(ship.impact) ship.onCollide?.(ship.impact);
}
