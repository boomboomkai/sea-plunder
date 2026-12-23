import { FLEET,FLEET_ORDERS as C,FLEET_TACTICS,escortSlots,SAIL,WORLD,VIEW,ENEMIES,SHIP } from './config.js';
import { distance } from './math.js';
import { inHarbor,paintStyle,playerStats } from './economy.js';
import { Ship } from './ship.js';
import { labelFor } from './enemies.js';
import { labelPosition,screenPosition } from './vfx.js';
import { createFormationPilot,formationSlot,moveEscort,placeEscort,selectFleetTarget } from './formation.js';

export function createFleet(scene,overlay,player,data,circles,camera,actions,economy){
  const ships=[],records=new Map(),eligible=new Set();
  const origin={x:WORLD.start[0],z:WORLD.start[1]};
  const visible=(x,z)=>!!screenPosition(camera,x,1,z);
  const accessible=actor=>actor.debug||actor.zoneIndex===0||data.unlocked[actor.zoneIndex-1];
  const engaged=(ship,target,range)=>target?.deadAt===null&&!target.disabled&&
    distance(data.fleetTactic==='free'?ship:player,target)<=range;
  let dirty=true,decision=0,protectedMode=false;
  function sync(){
    if(!dirty) return;
    dirty=false;
    for(const [id,record] of records){
      if(data.escorts.includes(id)&&id!==data.activeInstanceId) continue;
      record.ship.deadAt=-Infinity;
      economy?.releaseSalvage(record.ship);
      actions.remove(record.ship);
      ships.splice(ships.indexOf(record.ship),1);
      record.label.el.remove();
      record.ship.dispose();
      records.delete(id);
    }
    for(let slot=0;slot<data.escorts.length;slot++){
      const id=data.escorts[slot];
      if(!id||id===data.activeInstanceId) continue;
      const owned=data.fleet[id],spec=FLEET[owned.type];
      let record=records.get(id);
      if(!record){
        const ship=new Ship(scene,{...origin,tier:spec.tier,stats:playerStats(owned.levels,owned.type),
          style:{sharedMaterials:true,plan:spec.plan,sailColor:0x397d80,paint:paintStyle(owned.paint)}});
        ship.friendlyEscort=true;
        ship.escortId=id;
        ship.deadAt=-Infinity;
        ship.root.visible=false;
        const label=labelFor(overlay,0,{},false);
        label.el.classList.add('escort-label');
        record={ship,label,pilot:createFormationPilot(),paintKey:JSON.stringify(owned.paint),owned};
        records.set(id,record);
        ships.push(ship);
      }
      record.ship.stats=playerStats(owned.levels,owned.type);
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
      if(id&&(!Object.hasOwn(data.fleet,id)||id===data.activeInstanceId||data.escorts.includes(id))) return false;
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
      for(const {pilot} of records.values()) pilot.previousSlot=null;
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
    toggleSalvage(){
      data.fleetSalvage=!data.fleetSalvage;
      actions.sound('fleet_order');
      actions.save();
    },
    sync,
    step(t,dt,allShips,targets,recent,protect){
      const decide=t>=decision||protect!==protectedMode;
      if(decide){decision=t+C.tick;protectedMode=protect;}
      eligible.clear();
      const range=protect?C.protectRange:C.search;
      for(const record of records.values()){
        const {ship,pilot,slot}=record;
        let joined=false;
        if(ship.deadAt!==null){
          if(t<pilot.next) continue;
          pilot.next=t+C.tick;
          const start=formationSlot(player,slot,data.fleetFormation,pilot.goal);
          if(!placeEscort(ship,start,player.heading,circles,allShips)) continue;
          ship.reset(ship.x,ship.z,ship.heading);
          ship.instance=record.owned;
          joined=true;
          actions.sound('escort_join',Math.hypot(ship.x-player.x,ship.z-player.z));
        }
        if(decide||joined||ship.fleetTarget?.deadAt!=null||ship.fleetTarget?.disabled){
          let target=!ship.critical&&player.deadAt===null&&!inHarbor(player)?
            selectFleetTarget(data.fleetTactic,ship,player,targets,recent,protect,accessible):null;
          if(data.fleetSalvage&&target&&!engaged(ship,target,range)){
            target=selectFleetTarget(data.fleetTactic,ship,player,targets,null,protect,accessible)??target;
          }
          if(target!==ship.fleetTarget){
            for(const side of ship.broadsides) side.queue=null;
            ship.fleetTarget=target;
          }
        }
        if(data.fleetSalvage&&player.deadAt===null&&!engaged(ship,ship.fleetTarget,range)&&ship.hp>0) eligible.add(ship);
      }
      const salvage=economy?.salvageTargets(t,eligible);
      for(const {ship,pilot,slot} of records.values()){
        if(ship.deadAt!==null) continue;
        const target=ship.fleetTarget;
        const pickup=salvage?.get(ship);
        const chase=!pickup&&!ship.critical&&!protect&&player.sail!==SAIL.anchor&&target?.deadAt===null&&!target.disabled?target:null;
        moveEscort(ship,player,slot,data.fleetFormation,chase,player.sail===SAIL.anchor||player.deadAt!==null,
          pilot,t,dt,circles,allShips,visible,undefined,pickup);
      }
    },
    render(t,seaTime,dt,night,damageEffects){
      for(const {ship,label} of records.values()){
        const near=Math.hypot(ship.x-player.x,ship.z-player.z)<VIEW.visibleDistance;
        ship.render(seaTime,dt,near&&(ship.deadAt===null||t-ship.deadAt<=SHIP.sink));
        if(ship.root.visible){
          ship.model.userData.lantern(night);
          damageEffects?.(ship,t);
        }
        const point=near&&ship.deadAt===null&&screenPosition(camera,ship.x,ship.root.position.y+ship.model.userData.height+.4,ship.z);
        label.el.hidden=!point;
        if(!point) continue;
        labelPosition(point);
        label.el.style.transform=`translate(${point[0]}px,${point[1]}px) translate(-50%,-100%)`;
        const filled=Math.ceil(ship.hp/ship.stats.hp*ENEMIES.healthSegments);
        if(filled===label.filled) continue;
        label.filled=filled;
        for(let i=0;i<label.segments.length;i++) label.segments[i].classList.toggle('active',i<filled);
      }
    }
  };
}
