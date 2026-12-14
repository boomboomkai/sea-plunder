import { FLEET,FLEET_ORDERS as C,FLEET_TACTICS,escortSlots,SAIL,WORLD,VIEW,ENEMIES,SHIP } from './config.js';
import { inHarbor,paintStyle,playerStats } from './economy.js';
import { Ship } from './ship.js';
import { labelFor } from './enemies.js';
import { screenPosition } from './vfx.js';
import { createFormationPilot,formationSlot,moveEscort,placeEscort,selectFleetTarget } from './formation.js';

export function createFleet(scene,overlay,player,data,circles,camera,actions){
  const ships=[],records=new Map();
  const origin={x:WORLD.start[0],z:WORLD.start[1]};
  const visible=(x,z)=>!!screenPosition(camera,x,1,z);
  const accessible=actor=>actor.debug||actor.zoneIndex===0||data.unlocked[actor.zoneIndex-1];
  let dirty=true,decision=0,protectedMode=false;
  const recoveryTime=id=>Math.max(0,(data.escortRecovery[id]??0)-data.stats.time);
  function sync(){
    if(!dirty) return;
    dirty=false;
    for(const [id,record] of records){
      if(data.escorts.includes(id)&&id!==data.activeShip) continue;
      record.ship.deadAt=-Infinity;
      actions.remove(record.ship);
      ships.splice(ships.indexOf(record.ship),1);
      record.label.el.remove();
      record.ship.dispose();
      records.delete(id);
    }
    for(let slot=0;slot<data.escorts.length;slot++){
      const id=data.escorts[slot];
      if(!id||id===data.activeShip) continue;
      const spec=FLEET[id],owned=data.fleet[id];
      let record=records.get(id);
      if(!record){
        const ship=new Ship(scene,{...origin,tier:spec.tier,stats:playerStats(owned.levels,id),
          style:{sharedMaterials:true,plan:spec.plan,sailColor:0x397d80,paint:paintStyle(owned.paint)}});
        ship.friendlyEscort=true;
        ship.escortId=id;
        ship.deadAt=-Infinity;
        ship.root.visible=false;
        const label=labelFor(overlay,0,{},false);
        label.el.classList.add('escort-label');
        record={ship,label,pilot:createFormationPilot(),paintKey:JSON.stringify(owned.paint),pending:!Object.hasOwn(data.escortRecovery,id)};
        records.set(id,record);
        ships.push(ship);
      }
      const paintKey=JSON.stringify(owned.paint);
      if(record.paintKey!==paintKey){
        record.paintKey=paintKey;
        record.ship.style.paint=paintStyle(owned.paint);
        record.ship.setTier(spec.tier);
      }
      record.slot=slot;
    }
  }

  return {
    ships,
    invalidate(){dirty=true;decision=0;},
    assign(slot,id){
      if(!actions.atYard()||!Number.isInteger(slot)||slot<0||slot>=escortSlots(data)) return false;
      if(id&&(!Object.hasOwn(data.fleet,id)||id===data.activeShip||data.escorts.includes(id))) return false;
      data.escorts[slot]=id||null;
      dirty=true;
      sync();
      actions.save();
      return true;
    },
    upgrade(){
      const price=C.prices[data.fleetTech];
      if(!actions.atYard()||!escortSlots(data)||!price||data.gold<price[0]||data.gems<price[1]) return false;
      data.gold-=price[0];data.gems-=price[1];data.fleetTech++;
      actions.sound('upgrade');actions.save();
      return true;
    },
    formation(value){
      if(value!=='v'&&value!=='line') return;
      data.fleetFormation=value;decision=0;
      for(const {pilot} of records.values()) pilot.next=0;
      actions.save();
    },
    tactic(value){
      if(!data.escorts.some(Boolean)||!FLEET_TACTICS.includes(value)||value===data.fleetTactic) return false;
      data.fleetTactic=value;
      decision=0;
      for(const ship of ships) for(const side of ship.broadsides) side.queue=null;
      actions.sound('fleet_order');actions.save();
      return true;
    },
    remaining(slot){return Math.ceil(recoveryTime(data.escorts[slot]));},
    lost(ship){
      data.escortRecovery[ship.escortId]=data.stats.time+C.respawn;
      actions.save();
      actions.sound('escort_lost',Math.hypot(ship.x-player.x,ship.z-player.z));
    },
    sync,
    step(t,dt,allShips,targets,recent,protect){
      const decide=t>=decision||protect!==protectedMode;
      if(decide){decision=t+C.tick;protectedMode=protect;}
      for(const record of records.values()){
        const {ship,pilot,slot}=record;
        if(ship.deadAt!==null){
          if(recoveryTime(ship.escortId)||t<pilot.next) continue;
          pilot.next=t+C.tick;
          const start=record.pending?formationSlot(player,slot,data.fleetFormation,pilot.goal):origin;
          if(!placeEscort(ship,start,player.heading,circles,allShips)) continue;
          ship.reset(ship.x,ship.z,ship.heading);
          delete data.escortRecovery[ship.escortId];
          record.pending=false;
          pilot.next=0;pilot.stuckAt=t;
          actions.sound('escort_join',Math.hypot(ship.x-player.x,ship.z-player.z));
        }
        if(inHarbor(ship)) ship.hp=Math.min(ship.stats.hp,ship.hp+ship.stats.hp*C.harborRepair*dt);
        if(decide||pilot.next===0){
          const target=player.deadAt===null&&!inHarbor(player)?
            selectFleetTarget(data.fleetTactic,ship,player,targets,recent,protect,accessible):null;
          if(target!==ship.fleetTarget){
            for(const side of ship.broadsides) side.queue=null;
            ship.fleetTarget=target;
          }
          pilot.next=0;
        }
        const target=ship.fleetTarget;
        const chase=!protect&&player.sail!==SAIL.anchor&&target?.deadAt===null&&!target.disabled?target:null;
        moveEscort(ship,player,slot,data.fleetFormation,chase,player.sail===SAIL.anchor||player.deadAt!==null,
          pilot,t,dt,circles,allShips,visible);
      }
    },
    render(t,seaTime,dt,night){
      for(const {ship,label} of records.values()){
        const near=Math.hypot(ship.x-player.x,ship.z-player.z)<VIEW.visibleDistance;
        ship.render(seaTime,dt,near&&(ship.deadAt===null||t-ship.deadAt<=SHIP.sink));
        if(ship.root.visible) ship.model.userData.lantern(night);
        const point=near&&ship.deadAt===null&&screenPosition(camera,ship.x,ship.root.position.y+ship.model.userData.height+.4,ship.z);
        label.el.hidden=!point;
        if(!point) continue;
        label.el.style.transform=`translate(${point[0]}px,${point[1]}px) translate(-50%,-100%)`;
        const filled=Math.ceil(ship.hp/ship.stats.hp*ENEMIES.healthSegments);
        if(filled===label.filled) continue;
        label.filled=filled;
        for(let i=0;i<label.segments.length;i++) label.segments[i].classList.toggle('active',i<filled);
      }
    }
  };
}
