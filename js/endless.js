
import * as THREE from 'three';
import { ENDLESS_SEA as E, TAU } from './config.js';
import { inHarbor } from './economy.js';
import { canEnterEndless } from './retention.js';

export function createEndless(scene,player,data,enemies,monsters,actions){
  // The entire ring sits within the outer sea, away from event sites and gates.
  const [x,z]=E.center;
  const ring=new THREE.Mesh(
    new THREE.RingGeometry(E.radius-E.ringWidth,E.radius,96),
    new THREE.MeshBasicMaterial({color:0xffd468,side:THREE.DoubleSide,transparent:true,opacity:.7,depthWrite:false})
  );
  ring.rotation.x=-Math.PI/2;
  ring.position.set(x,E.ringHeight,z);
  ring.visible=false;
  scene.add(ring);
  let run=null;
  const position=(angle,radius)=>({x:x+Math.cos(angle)*radius,z:z+Math.sin(angle)*radius});

  function clearWave(){
    actions.removeShips(run.ships);
    for(const ship of run.ships) enemies.removeWave(ship);
    for(const monster of run.monsters) monsters.removeEvent(monster);
    run.ships.length=run.monsters.length=0;
  }
  function spawnWave(){
    const {wave}=run;
    const count=Math.min(E.maxShips,E.minShips+Math.floor((wave-1)/E.shipStep));
    const [type,level]=E.monsters[Math.min(E.monsters.length-1,Math.floor((wave-1)/E.monsterStep))];
    const hp=1+(wave-1)*E.hpGrowth,damage=1+(wave-1)*E.damageGrowth;
    for(let i=0;i<count;i++){
      const kind=wave>=E.galleonWave&&i%2===0?'galleon':'sloop';
      const home=position(TAU*i/(count+1),E.spawnRadius);
      const ship=enemies.spawnWave(kind,home,hp,damage);
      actions.addShip(ship);
      run.ships.push(ship);
    }
    const home=position(TAU*count/(count+1),E.spawnRadius);
    run.monsters.push(monsters.spawnWave(type,level,home,run.at,hp,damage));
  }
  function containEnemies(){
    const limit=E.radius-E.enemyMargin;
    for(const actor of [...run.ships,...run.monsters]){
      if(actor.deadAt!==null) continue;
      const dx=actor.x-x,dz=actor.z-z,distance=Math.hypot(dx,dz);
      if(distance<=limit) continue;
      const nx=dx/distance,nz=dz/distance;
      actor.x=x+nx*limit;
      actor.z=z+nz*limit;
      const outward=Math.max(0,actor.vx*nx+actor.vz*nz);
      actor.vx-=outward*nx;
      actor.vz-=outward*nz;
    }
  }
  function finish(reason,returnToHarbor=false){
    if(!run) return false;
    clearWave();
    run=null;
    ring.visible=false;
    if(returnToHarbor) actions.returnToHarbor();
    actions.toast(reason);
    actions.save();
    return true;
  }
  return {
    get active(){return !!run;},
    get ships(){return run?.ships??[];},
    get monsters(){return run?.monsters??[];},
    get targets(){return run?run.monsters.flatMap(actor=>[actor,...actor.arms]):[];},
    get available(){return !run&&player.hp>0&&player.deadAt===null&&inHarbor(player)&&canEnterEndless(data);},
    start(t,wave=1,debug=false){
      if(run||player.hp===0||player.deadAt!==null||(!debug&&!this.available)||!Number.isSafeInteger(wave)||wave<1) return false;
      actions.teleport(x,z);
      run={wave,at:t,ships:[],monsters:[],rest:false};
      ring.visible=true;
      spawnWave();
      return true;
    },
    leave(){return finish('已返回港灣，無盡海域挑戰結束',true);},
    sunk(){return finish('船艦重創，無盡海域挑戰結束',true);},
    step(t){
      if(!run) return;
      if(Math.hypot(player.x-x,player.z-z)>E.radius){
        finish('已駛離無盡海域，挑戰結束',true);
        return;
      }
      if(run.rest){
        if(t>=run.at){run.rest=false;spawnWave();}
        return;
      }
      containEnemies();
      if([...run.ships,...run.monsters].some(actor=>actor.deadAt===null)) return;
      data.stats.bestWave=Math.max(data.stats.bestWave,run.wave);
      actions.reward(E.gold+(run.wave-1)*E.goldStep,run.wave);
      clearWave();
      run.wave++;
      run.rest=true;
      run.at=t+E.rest;
    },
    state(t){
      return run&&{wave:run.wave,rest:run.rest?Math.max(0,Math.ceil(run.at-t)):0,
        remaining:[...run.ships,...run.monsters].filter(actor=>actor.deadAt===null).length};
    }
  };
}
