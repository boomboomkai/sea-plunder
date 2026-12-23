
import * as THREE from 'three';
import { ENDLESS_SEA as E, TAU, WEEKLY } from './config.js';
import { completeWeekly } from './weekly.js';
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
    run.ships.length=run.monsters.length=run.actors.length=run.targets.length=0;
  }
  function spawnWave(){
    const rule=run.challenge?.rule;
    const wave=run.wave+(rule?WEEKLY.waveOffset:0);
    const monsterCount=rule?.monsters??1;
    const base=Math.min(E.maxShips,E.minShips+Math.floor((wave-1)/E.shipStep));
    const count=Math.min(rule?.maxShips??E.maxShips,base*(rule?.ships??1));
    const [type,level]=E.monsters[Math.min(E.monsters.length-1,Math.floor((wave-1)/E.monsterStep))];
    const hp=1+(wave-1)*E.hpGrowth,damage=1+(wave-1)*E.damageGrowth;
    for(let i=0;i<count;i++){
      const kind=wave>=E.galleonWave&&i%2===0?'galleon':'sloop';
      const home=position(TAU*i/(count+monsterCount),E.spawnRadius);
      const ship=enemies.spawnWave(kind,home,hp*(rule?.hp??1),damage);
      actions.addShip(ship);
      run.ships.push(ship);
    }
    for(let i=0;i<monsterCount;i++){
      const home=position(TAU*(count+i)/(count+monsterCount),E.spawnRadius);
      const actor=monsters.spawnWave(type,level,home,run.at,hp,damage);
      run.monsters.push(actor);
      run.targets.push(actor,...actor.arms);
    }
    run.actors.push(...run.ships,...run.monsters);
    run.lastTick=run.at;
  }
  function containEnemies(){
    const limit=E.radius-E.enemyMargin;
    for(const actor of run.actors){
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
    const previous=run.previousSail;
    if(run.challenge) player.challenge=null;
    run=null;
    ring.visible=false;
    if(returnToHarbor) actions.returnToHarbor();
    if(previous!==undefined) actions.setSail(previous);
    actions.toast(reason);
    actions.save();
    return true;
  }
  return {
    get active(){return !!run;},
    get ships(){return run?.ships??[];},
    get monsters(){return run?.monsters??[];},
    get targets(){return run?.targets??[];},
    get available(){return !run&&player.hp>0&&player.deadAt===null&&inHarbor(player)&&canEnterEndless(data);},
    start(t,wave=1,debug=false,challenge=null){
      if(run||player.hp===0||player.deadAt!==null||(!debug&&!this.available)||!Number.isSafeInteger(wave)||wave<1) return false;
      actions.teleport(x,z);
      run={wave,at:t,ships:[],monsters:[],actors:[],targets:[],rest:false,challenge,
        seconds:challenge?.rule.seconds,hitsTaken:player.hitsTaken,combatTime:0,hud:{}};
      if(challenge){
        player.challenge=challenge.rule;
        if(player.challenge.sailLimit){
          run.previousSail=player.sail;
          actions.setSail(player.sail);
        }
      }
      ring.visible=true;
      spawnWave();
      return true;
    },
    leave(){return finish(run?.challenge?'已返回港灣，每週挑戰失敗':'已返回港灣，無盡海域挑戰結束',true);},
    sunk(){return finish(run?.challenge?'船艦重創，每週挑戰失敗':'船艦重創，無盡海域挑戰結束',true);},
    step(t){
      if(!run) return;
      if(Math.hypot(player.x-x,player.z-z)>E.radius){
        finish(run.challenge?'駛離戰區，每週挑戰失敗':'已駛離無盡海域，挑戰結束',true);
        return;
      }
      if(run.rest){
        if(t>=run.at){run.rest=false;spawnWave();run.lastTick=t;}
        return;
      }
      if(run.challenge) run.combatTime+=t-run.lastTick;
      if(run.seconds!==undefined){
        run.seconds-=t-run.lastTick;
        if(run.seconds<=0) return finish('時間到，每週挑戰失敗',true);
      }
      if(run.challenge) run.lastTick=t;
      containEnemies();
      for(const actor of run.actors) if(actor.deadAt===null) return;
      if(run.challenge){
        if(run.wave===WEEKLY.waves){
          const reward=completeWeekly(data.weekly,run.challenge.week);
          actions.weeklyReward(reward,run.challenge.rule.name,run.combatTime,player.hitsTaken===run.hitsTaken);
          const label=reward===WEEKLY.first?'本週首通':'再戰通關';
          const gems=reward.gems?`、${reward.gems} 寶石`:'';
          return finish(`${label}！獲得 ${reward.gold.toLocaleString('zh-TW')} 金幣${gems}`,true);
        }
      }else{
        data.stats.bestWave=Math.max(data.stats.bestWave,run.wave);
        actions.reward(E.gold+(run.wave-1)*E.goldStep,run.wave);
      }
      clearWave();
      run.wave++;
      run.rest=true;
      run.at=t+E.rest;
    },
    state(t){
      if(!run) return null;
      const hud=run.hud;
      hud.wave=run.wave;
      hud.rest=run.rest?Math.max(0,Math.ceil(run.at-t)):0;
      hud.remaining=0;
      for(const actor of run.actors) if(actor.deadAt===null) hud.remaining++;
      if(run.challenge){
        hud.rule=run.challenge.rule.name;
        hud.ruleIndex=run.challenge.ruleIndex;
        hud.week=run.challenge.week;
        if(run.seconds!==undefined) hud.seconds=Math.ceil(run.seconds);
      }
      return hud;
    }
  };
}
