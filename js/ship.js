import * as THREE from 'three';
import { SHIP as S, WORLD, ENEMIES } from './config.js';
import { buildShip,disposeShip,update } from './shipModel.js';
import { waveHeight } from './ocean.js';

const hitTint=new THREE.Color(S.hitTint);
const { clamp }=THREE.MathUtils;
const ease=(rate,dt)=>1-Math.exp(-rate*dt);
export const angleDifference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

export class Ship {
  constructor(scene,{x,z,heading=0,tier=0,stats,style={},isPlayer=false}) {
    Object.assign(this,{scene,x,z,heading,style,stats,isPlayer});
    this.root=new THREE.Group();
    scene.add(this.root);
    this.reset(x,z,heading);
    this.setTier(tier);
  }

  reset(x,z,heading) {
    Object.assign(this,{x,z,heading,hp:this.stats.hp,vx:0,vz:0,roll:0,pitch:0,kick:0,flashAt:-Infinity,lastDamageAt:-Infinity,regenerating:false,deadAt:null,boardStart:null,disabled:false,fleeUntil:0});
    this.broadsides=[{ready:0,queue:null},{ready:0,queue:null}];
    this.root.visible=true;
  }

  setTier(tier) {
    if(this.model){
      this.root.remove(this.model);
      disposeShip(this.model);
      for(const material of this.tintMaterials) material.dispose();
    }
    this.tier=tier;
    const [length,width]=S.tiers[tier];
    this.length=length*(this.style.scale??1);
    this.width=width*(this.style.scale??1);
    this.radius=length*.39*(this.style.scale??1);
    this.model=buildShip({tier,...this.style,guns:this.stats.guns});
    const materials=new Map();
    for(const child of this.model.children){
      const original=child.material;
      if(!materials.has(original)) materials.set(original,original.clone());
      child.material=materials.get(original);
    }
    this.tintMaterials=[...materials.values()];
    for(const material of this.tintMaterials){
      material.emissive.set(this.style.ghost?.color??hitTint);
      material.emissiveIntensity=this.style.ghost?.glow??0;
      if(this.style.ghost){
        material.transparent=true;
        material.opacity=this.style.ghost.opacity;
        material.depthWrite=false;
      }
    }
    this.model.scale.setScalar(this.style.scale??1);
    this.root.add(this.model);
  }

  move(input,dt) {
    if(this.deadAt!==null || this.disabled) return;
    let turn=0;
    if(input.throttle>S.steerDead || input.rotate){
      const limit=this.stats.turn*dt;
      turn=clamp(angleDifference(input.heading,this.heading),-limit,limit);
      this.heading+=turn;
    }
    const throttle=(input.align?Math.max(0,Math.cos(angleDifference(input.heading,this.heading))):1)*input.throttle;
    const oldForward=this.vx*Math.sin(this.heading)+this.vz*Math.cos(this.heading);
    const drag=Math.exp(-S.coast*dt);
    const push=(1-drag)*this.stats.speed*throttle*(input.boost??1)*(this.speedFactor??1);
    this.vx=this.vx*drag+Math.sin(this.heading)*push;
    this.vz=this.vz*drag+Math.cos(this.heading)*push;
    this.x+=this.vx*dt;
    this.z+=this.vz*dt;
    this.roll=THREE.MathUtils.lerp(this.roll,-turn/dt/this.stats.turn*S.turnLean,ease(S.poseEase,dt));
    this.pitch=THREE.MathUtils.lerp(this.pitch,-(throttle-oldForward/this.stats.speed)*S.pitch,ease(S.poseEase,dt));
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
    const tint=S.hitTintMax*Math.max(0,1-(t-this.flashAt)/S.hitFlash);
    for(const material of this.tintMaterials) material.emissiveIntensity=tint+(this.style.ghost?.glow??0);
    update(this.model,t);
  }

  dispose(){
    this.scene.remove(this.root);
    disposeShip(this.model);
    for(const material of this.tintMaterials) material.dispose();
  }

  muzzle(side,localX,localZ) {
    const sin=Math.sin(this.heading),cos=Math.cos(this.heading);
    return {x:this.x+cos*localX+sin*localZ,z:this.z-sin*localX+cos*localZ,y:this.root.position.y+S.pitch+this.width*.39,side};
  }

  hit(damage,t) {
    if(this.deadAt!==null||this.disabled||damage<=0) return false;
    const floor=this.isPlayer||this.eventShip?0:Math.floor(this.stats.hp*ENEMIES.cripple);
    this.hp=Math.max(floor,this.hp-damage);
    this.lastDamageAt=t;
    if(this.isPlayer) this.hitsTaken=(this.hitsTaken??0)+1;
    if(t-this.flashAt>=S.hitFlash+S.hitFlashGap) this.flashAt=t;
    if(this.hp===0){
      this.deadAt=t;
      this.vx=this.vz=0;
    }
    this.onHit?.(t);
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

export function resolveCollisions(ships,circles) {
  for(const ship of ships) ship.impact=0;
  for(let pass=0;pass<S.collisionPasses;pass++){
    for(let i=0;i<ships.length;i++){
      const ship=ships[i];
      if(ship.deadAt!==null) continue;
      for(const circle of circles) contact(ship,circle,ship.radius+circle.r,false);
      for(let j=i+1;j<ships.length;j++) if(ships[j].deadAt===null) contact(ship,ships[j],ship.radius+ships[j].radius,true);
      const d=Math.hypot(ship.x,ship.z), boundary=WORLD.edge-ship.radius;
      if(d>boundary){
        const nx=ship.x/d,nz=ship.z/d, outward=Math.max(0,ship.vx*nx+ship.vz*nz);
        ship.x=nx*boundary;
        ship.z=nz*boundary;
        ship.vx-=nx*outward*(1+S.bounce);
        ship.vz-=nz*outward*(1+S.bounce);
        ship.impact=Math.max(ship.impact,outward);
      }
    }
  }
  for(const ship of ships) if(ship.impact) ship.onCollide?.(ship.impact);
}
