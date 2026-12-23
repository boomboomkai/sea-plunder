import { assisted, palette } from './colors.js';
import { unlockedFlag } from './weekly.js';
import { createHaggler } from './crew.js';
import * as THREE from 'three';
import { PLAYER as P, PORT, WORLD, ENEMIES, TAU, BOARD, FLEET_FOLLOW as FOLLOW, VIEW, NAV, ORIGINAL_EVENTS, FLEET, PAINT, REPAIR } from './config.js';
import { waveHeight } from './ocean.js';
import { mergeStatic } from './mergeStatic.js';
import { screenPosition, spriteIcon } from './vfx.js';
import { playerStats,upgradeCost,equipmentLevels,equipmentKeys,makeShipInstance,cleanShipName } from './progression.js';
export { playerStats } from './progression.js';

export const inHarbor=ship=>Math.hypot(ship.x,ship.z)<ENEMIES.zones[0].min;
export const canAffordUpgrade=data=>data.levels.some((level,index)=>
  level<P.maxLevel&&data.gold>=upgradeCost(index,level,data.activeShip));

export const shipUnlocked=(data,spec)=>data.quest.index>=spec.quest&&(!spec.zone||data.unlocked[spec.zone-1])&&
  (spec!==FLEET.ram||ORIGINAL_EVENTS.every(key=>Object.hasOwn(data.eventClears??{},key)));
export const paintStyle=paint=>Object.fromEntries(Object.entries(paint).map(([zone,index])=>[zone,PAINT[zone].colors[index][1]]));

export function lootUnits(gold,count) {
  const base=Math.floor(gold/count),remainder=gold%count;
  return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));
}

export function createEconomy(scene,overlay,player,data,floats,vfx,fx) {
  const {cargo}=data;
  const haggle=createHaggler(data);
  const crates=[],free=[],deliveries=[];
  const claims=new Map();
  const pendingFlagship=()=>deliveries.filter(crate=>!crate.owner).map(crate=>crate.value);
  function pendingCount(owner){
    let count=0;
    for(const crate of deliveries) if(crate.owner===owner) count++;
    return count;
  }
  function nextHold(){
    if(cargo.length) return '';
    if(data.fleet[data.activeInstanceId].cargo.length) return data.activeInstanceId;
    for(const id of data.escorts) if(id&&data.fleet[id].cargo.length) return id;
  }
  const hasCargo=()=>nextHold()!==undefined||deliveries.length>0;

  function saveState(){
    if(!deliveries.length) return data;
    const fleet={...data.fleet};
    for(const owner of new Set(deliveries.map(crate=>crate.owner).filter(Boolean))){
      const values=deliveries.filter(crate=>crate.owner===owner).map(crate=>crate.value);
      fleet[owner]={...fleet[owner],cargo:[...values,...fleet[owner].cargo]};
    }
    return {...data,fleet,cargo:[...pendingFlagship(),...cargo]};
  }

  function canSalvage(ship){
    return ship.deadAt===null&&ship.hp>0&&ship.instance.cargo.length+
      pendingCount(ship.escortId)<ship.stats.cargo;
  }
  function releaseSalvage(ship){
    for(const [wreck,claim] of claims) if(claim.ship===ship) claims.delete(wreck);
  }
  function salvageTargets(t,eligible){
    const targets=new Map();
    if(!eligible.size){claims.clear();return targets;}
    const available=crates.filter(crate=>crate.wreck&&t>=crate.ready&&t<crate.expires&&
      Math.hypot(crate.x-player.x,crate.z-player.z)<=FOLLOW.salvageRange);
    function nearest(ship,predicate){
      let best=null,gap=Infinity;
      for(const crate of available){
        if(!predicate(crate.wreck)) continue;
        const distance=Math.hypot(crate.x-ship.x,crate.z-ship.z);
        if(distance<gap){best=crate;gap=distance;}
      }
      return best;
    }
    for(const [wreck,claim] of claims){
      const target=eligible.has(claim.ship)&&canSalvage(claim.ship)&&nearest(claim.ship,key=>key===wreck);
      if(target&&t<claim.until){targets.set(claim.ship,target);continue;}
      claims.delete(wreck);
      if(target){
        wreck.timedOut=claim.ship;
        wreck.retryAt=t+FOLLOW.claimTimeout;
      }
    }
    for(const ship of eligible){
      if(targets.has(ship)||!canSalvage(ship)) continue;
      const target=nearest(ship,wreck=>!claims.has(wreck)&&(wreck.timedOut!==ship||t>=wreck.retryAt));
      if(!target) continue;
      claims.set(target.wreck,{ship,until:t+FOLLOW.claimTimeout});
      targets.set(ship,target);
    }
    return targets;
  }
  const cube=new THREE.BoxGeometry();
  const wood=new THREE.MeshStandardMaterial({color:0xa46036,flatShading:true});
  const rareWood=new THREE.MeshStandardMaterial({color:0x783bb2,flatShading:true});
  const straps=new THREE.MeshStandardMaterial({color:0xffbf65,flatShading:true});
  const ringMat=new THREE.MeshBasicMaterial({color:0x85ffb5,side:THREE.DoubleSide,transparent:true,depthWrite:false});
  let alternate=false;
  const yardMat=ringMat.clone();
  yardMat.color.setHex(0xffcd77);
  const ringGeometry=new THREE.RingGeometry(PORT.radius-.25,PORT.radius,BOARD.segments);
  const rings=[ringMat,yardMat].map((material,i)=>{
    const [x,z]=i?PORT.yard:PORT.unload;
    const mesh=new THREE.Mesh(ringGeometry,material);
    mesh.rotation.x=-Math.PI/2;
    scene.add(mesh);
    const label=document.createElement('span');
    label.className='world-label';
    label.innerHTML=spriteIcon(i?'hammer':'anchor')+(i?'造船廠':'卸貨');
    overlay.append(label);
    return {mesh,label,x,z};
  });
  const dock=new THREE.Group();
  dock.position.set(PORT.yard[0]-2,0,PORT.yard[1]-5);
  scene.add(dock);
  function timber(x,y,z,sx,sy,sz,rot=0) {
    const mesh=new THREE.Mesh(cube,wood);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    mesh.rotation.z=rot;
    dock.add(mesh);
  }
  for(const x of [-2.4,2.4]){
    timber(x,.25,0,.7,.5,6);
    for(const z of [-2,2]){
      timber(x,1.4,z,.29,3.4,.31);
      timber(x*.8,1.4,z,.18,3.25,.25,x*.23);
    }
    timber(x,2.8,0,.3,.22,5.8);
  }
  timber(0,.35,-2.6,5.1,.42,.6);
  mergeStatic(dock);
  let nextUnload=0,fullAt=-Infinity,batch=0,unloading=false,wasInYard=false;
  function piece(rare=false) {
    const reused=free.pop();
    if(reused){reused.body.material=rare?rareWood:wood;return reused;}
    const mesh=new THREE.Group();
    const body=new THREE.Mesh(cube,rare?rareWood:wood);
    body.scale.set(.82,.7,.77);
    mesh.add(body);
    for(const x of [-.28,.28]){
      const band=new THREE.Mesh(cube,straps);
      band.position.x=x;
      band.scale.set(.095,.73,.81);
      mesh.add(band);
    }
    scene.add(mesh);
    return {mesh,body};
  }
  function release(crate) {
    crate.mesh.visible=false;
    free.push(crate);
  }
  function drop(values,x,z,t,recovery=false,rare=false) {
    const wreck=recovery?null:{};
    for(let i=0;i<values.length;i++){
      const crate=piece(rare);
      const angle=i*TAU/Math.max(values.length,1)+t;
      const r=PORT.crateScatter*(.45+.55*(i%3)/2);
      Object.assign(crate,{x:x+Math.cos(angle)*r,z:z+Math.sin(angle)*r,value:values[i],recovery,wreck,ready:t+.8,expires:t+PORT.crateLife,glint:t+i*.15,angle});
      crate.mesh.position.set(crate.x,waveHeight(crate.x,crate.z,t)+WORLD.bob,crate.z);
      crate.mesh.visible=true;
      crates.push(crate);
    }
  }
  function credit(gold=0,gems=0,trackGems=true,trackDaily=true) {
    data.gold+=gold;
    data.gems+=gems;
    data.stats.earned+=gold;
    if(gold>0){
      if(trackDaily) fx.stat('dailyGold',gold);
      fx.goldGained();
    }
    if(gems>0&&trackGems) fx.event('gems',gems);
  }
  const freeSpace=()=>Math.max(0,player.stats.cargo-cargo.length-pendingCount(''));
  function load(values,x,z,t) {
    const fit=Math.min(values.length,freeSpace());
    for(let i=0;i<fit;i++) cargo.push(values[i]);
    if(fit<values.length) drop(values.slice(fit),x,z,t);
  }
  function setLevels(levels,id=data.activeInstanceId) {
    const record=data.fleet[id];
    record.hp=id===data.activeInstanceId?player.hp:record.hp;
    record.levels=equipmentLevels(levels);
    const stats=playerStats(record.levels,record.type);
    // Keep current HP when equipment raises the maximum.
    record.hp=Math.min(stats.hp,record.hp);
    if(id===data.activeInstanceId){
      player.stats=stats;
      player.hp=record.hp;
    }
    fx.fleetChanged?.();
  }

  const docked=point=>player.deadAt===null&&Math.hypot(player.vx,player.vz)<PORT.speed&&isNear(player.x,player.z,point);
  const atUnload=()=>docked(PORT.unload);
  const atYard=()=>docked(PORT.yard)||atUnload();
  function refreshShip(){
    player.style={...player.style,weeklyFlag:data.weekly?.flag,plan:FLEET[data.activeShip].plan,paint:paintStyle(data.fleet[data.activeInstanceId].paint)};
    player.setTier(FLEET[data.activeShip].tier);
  }
  const shipPrice=type=>{
    const spec=FLEET[type];
    return (Object.hasOwn(data.fleet,type)?spec?.duplicateGold:undefined)??spec?.gold;
  };
  function buyShip(type) {
    const spec=Object.hasOwn(FLEET,type)?FLEET[type]:null;
    if(!spec||!atYard()||!shipUnlocked(data,spec)||data.gold<shipPrice(type)||data.gems<spec.gems) return false;
    let number=1,id=type;
    while(Object.hasOwn(data.fleet,id)) id=type+'-'+(++number);
    data.gold-=shipPrice(type);
    data.gems-=spec.gems;
    data.fleet[id]=makeShipInstance(type,id);
    data.escorts.length=Math.max(data.escorts.length,1+data.fleetTech);
    for(let slot=0;slot<data.escorts.length;slot++) data.escorts[slot]??=null;
    fx.fleetChanged?.();
    fx.sound('ship_buy');
    fx.event();
    return id;
  }
  function switchShip(id) {
    if(!Object.hasOwn(data.fleet,id)||data.activeInstanceId===id||!atYard()) return false;
    const record=data.fleet[id],stats=playerStats(record.levels,record.type);
    if(cargo.length+pendingCount('')>stats.cargo) return false;
    data.fleet[data.activeInstanceId].hp=player.hp;
    const slot=data.escorts.indexOf(id);
    if(slot>=0) data.escorts[slot]=data.activeInstanceId;
    data.activeInstanceId=id;
    player.stats=stats;
    player.instance=record;
    player.hp=record.hp;
    fx.fleetChanged?.();
    player.broadsides.forEach(side=>{side.queue=null;});
    refreshShip();
    fx.event();
    return true;
  }
  function rename(id,name) {
    if(!Object.hasOwn(data.fleet,id)) return false;
    const record=data.fleet[id];
    record.name=cleanShipName(name,record.type,id);
    fx.save();
    return true;
  }
  function applyFlag(id){
    if(id!==null&&!unlockedFlag(data.weekly,id)) return false;
    data.weekly.flag=id;
    refreshShip();
    fx.sound('paint_apply');
    fx.save();
    return true;
  }
  function applyPaint(id,zone,index) {
    if(!Object.hasOwn(data.fleet,id)||!Object.hasOwn(PAINT,zone)||!Number.isInteger(index)||!PAINT[zone].colors[index]) return false;
    data.fleet[id].paint[zone]=index;
    if(id===data.activeInstanceId) refreshShip();
    fx.fleetChanged?.();
    fx.sound('paint_apply');
    fx.save();
    return true;
  }
  function upgrade(index,id=data.activeInstanceId) {
    if(!Object.hasOwn(data.fleet,id)) return false;
    const record=data.fleet[id],level=record.levels[equipmentKeys[index]];
    if(!level||level>=P.maxLevel) return false;
    const cost=upgradeCost(index,level,record.type);
    if(data.gold<cost) return false;
    data.gold-=cost;
    const levels={...record.levels,[equipmentKeys[index]]:level+1};
    setLevels(levels,id);
    fx.sound('upgrade');
    fx.upgraded();
    if(atYard()) fx.event('upgrade',1);
    else fx.event();
    return true;
  }
  const repairOrder=()=>[...new Set([data.activeInstanceId,...data.escorts.filter(Boolean),...Object.keys(data.fleet)])];
  function repairCost(id){
    const record=data.fleet[id];
    const hp=id===data.activeInstanceId?player.hp:record.hp;
    const missing=Math.max(0,playerStats(record.levels,record.type).hp-hp);
    return Math.ceil(missing*REPAIR.goldPerHp);
  }
  function repair(id){
    if(!atYard()||(id!==undefined&&!Object.hasOwn(data.fleet,id))) return false;
    let repaired=false;
    for(const key of id===undefined?repairOrder():[id]){
      const cost=repairCost(key);
      if(!cost||cost>data.gold) continue;
      const record=data.fleet[key];
      data.gold-=cost;
      record.hp=playerStats(record.levels,record.type).hp;
      if(key===data.activeInstanceId) player.hp=record.hp;
      repaired=true;
    }
    if(repaired){
      fx.sound('ship_repair');
      fx.save();
    }
    return repaired;
  }
  function warn(t) {
    if(t-fullAt>=PORT.fullRepeat){
      fullAt=t;
      fx.sound('full');
    }
  }
  function isNear(x,z,[cx,cz]) { return Math.hypot(x-cx,z-cz)<=PORT.radius; }
  function beginDelivery(t,owner) {
    const hold=owner?data.fleet[owner].cargo:cargo;
    const crate=piece();
    Object.assign(crate,{x:player.x,z:player.z,y:player.root.position.y+.9,owner,value:hold.shift(),start:t});
    crate.mesh.visible=true;
    deliveries.push(crate);
  }
  function endBatch() {
    if(!unloading&&deliveries.length===0&&batch){
      const value=batch;
      batch=0;
      fx.event('batch',value);
      if(!hasCargo()) fx.unloaded?.();
    }
  }

  return {
    credit,drop,load,setLevels,upgrade,atYard,atUnload,buyShip,shipPrice,switchShip,rename,applyFlag,applyPaint,refreshShip,repair,repairCost,
    totalRepairCost:()=>repairOrder().reduce((total,id)=>total+repairCost(id),0),
    get pendingCargoCount(){return pendingCount('');},
    hasCargo,saveState,salvageTargets,releaseSalvage,
    get chestSites(){return floats;},
    get floatingCrates(){return crates;},
    nearestPickup(t){
      let nearest=null,range=Infinity;
      function consider(point){
        const d=Math.hypot(point.x-player.x,point.z-player.z);
        if(d<range){range=d;nearest=point;}
      }
      for(const site of floats) if(t>=site.ready) consider(site.group.position);
      for(const crate of crates) if(t>=crate.ready&&t<crate.expires) consider(crate);
      return nearest;
    },
    step(t) {
      const live=player.deadAt===null;
      const speed=Math.hypot(player.vx,player.vz);
      unloading=live&&speed<PORT.speed&&isNear(player.x,player.z,PORT.unload);
      const atYard=live&&speed<PORT.speed&&isNear(player.x,player.z,PORT.yard);
      if(atYard&&!wasInYard) fx.yard();
      wasInYard=atYard;
      const owner=unloading?nextHold():undefined;
      if(owner!==undefined){
        if(t>=nextUnload){
          nextUnload=t+PORT.unloadStep;
          beginDelivery(t,owner);
        }
      } else nextUnload=t;

      for(let i=0;i<deliveries.length;){
        const crate=deliveries[i],q=Math.min(1,(t-crate.start)/PORT.flight);
        const [x,y,z]=PORT.warehouse;
        crate.mesh.position.set(crate.x+(x-crate.x)*q,crate.y+(y-crate.y)*q+4*PORT.arc*q*(1-q),crate.z+(z-crate.z)*q);
        crate.mesh.rotation.set(q*TAU,q*TAU,0);
        if(q<1){i++;continue;}
        deliveries.splice(i,1);
        release(crate);
        const value=haggle(crate.value);
        credit(value);
        batch+=value;
        vfx.damage({x,z,root:{position:{y}}},value,'loot');
        fx.sound('unload');
        if(nextHold()===undefined) unloading=false;
        fx.stat('unloadCrates');
        fx.event('unload',value);
      }
      endBatch();

      if(live&&cargo.length>=player.stats.cargo) warn(t);
      for(const site of floats){
        const {group,type}=site;
        group.visible=t>=site.ready;
        if(!live||!group.visible) continue;
        const {x,z}=group.position;
        if(Math.hypot(player.x-x,player.z-z)>player.radius+PORT.pickup) continue;
        const chest=type==='chest',gems=chest?PORT.chestGems:0;
        const units=chest?PORT.chestUnits:1;
        if(freeSpace()===0){warn(t);continue;}
        const values=Array(units).fill(chest?PORT.chestValue:PORT.barrelValue);
        load(values,x,z,t);
        credit(0,gems);
        site.ready=t+(chest?PORT.chestRespawn:PORT.crateRespawn);
        group.visible=false;
        fx.sound(chest?'coin':'pickup');
        fx.event('pickup',1);
      }
      for(let i=crates.length-1;i>=0;i--){
        const crate=crates[i],{x,z}=crate;
        const close=Math.hypot(player.x-x,player.z-z);
        const picked=live&&t>=crate.ready&&t<crate.expires&&close<player.radius+PORT.pickup&&freeSpace()>0;
        const escort=crate.wreck&&claims.get(crate.wreck)?.ship;
        const salvaged=!picked&&live&&data.fleetSalvage&&escort&&canSalvage(escort)&&
          t>=crate.ready&&t<crate.expires&&Math.hypot(escort.x-x,escort.z-z)<escort.radius+PORT.pickup;
        if(picked||salvaged||t>=crate.expires){
          crates.splice(i,1);
          release(crate);
          if(claims.has(crate.wreck)&&!crates.some(other=>other.wreck===crate.wreck)) claims.delete(crate.wreck);
          if(picked||salvaged){
            (picked?cargo:escort.instance.cargo).push(crate.value);
            if(picked) fx.sound('pickup');
            else {
              fx.sound('salvage_grab',close,FOLLOW.salvageVolume);
              if(!canSalvage(escort)) releaseSalvage(escort);
            }
            fx.stat('pickup');
            fx.save();
          }
          continue;
        }
        crate.mesh.visible=close<VIEW.visibleDistance;
        if(!crate.mesh.visible) continue;
        const y=waveHeight(x,z,t)+WORLD.bob*Math.sin(t+crate.angle);
        crate.mesh.position.y=y+.33;
        crate.mesh.rotation.set(.18*Math.sin(t+crate.angle),crate.angle+t*.38,.11*Math.cos(t));
        if(t>=crate.glint){
          crate.glint=t+PORT.sparkleStep;
          vfx.emit('glint',x,y+.68,z);
        }
      }
    },
    render(camera,t){
      if(assisted!==alternate){
        alternate=assisted;
        ringMat.color.setHex(assisted?palette.ally:0x85ffb5);
        yardMat.color.setHex(assisted?palette.monster:0xffcd77);
      }
      for(const {mesh,label,x,z} of rings){
        mesh.position.set(x,waveHeight(x,z,t)+.24,z);
        mesh.material.opacity=.58+.28*Math.sin(t*3);
        mesh.scale.setScalar(1+.035*Math.sin(t*2));
        const p=screenPosition(camera,x,NAV.labelHeight,z);
        label.hidden=!p;
        if(p) label.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
      }
    }
  };
}

