import * as THREE from 'three';
import { PLAYER as P, PORT, WORLD, ENEMIES, TAU, BOARD, VIEW, NAV, FLEET, PAINT } from './config.js';
import { waveHeight } from './ocean.js';
import { screenPosition, spriteIcon } from './vfx.js';
import { validLevel } from './save.js';

export const inHarbor=ship=>Math.hypot(ship.x,ship.z)<ENEMIES.zones[0].min;
export const totalLevel=levels=>levels.reduce((sum,lv)=>sum+lv-1,0);
export const upgradeCost=(index,level)=>Math.round(P.baseCosts[index]*P.costGrowth**Math.min(level,P.costPivot)*P.lateCostGrowth**Math.max(0,level-P.costPivot));

export const canAffordUpgrade=data=>data.levels.some((level,index)=>
  level<P.maxLevel&&data.gold>=upgradeCost(index,level));

export function playerStats([hull,cannon,hold,sail],id='sloop') {
  const ship=FLEET[id];
  return {
    hp:Math.round(ship.hp*P.hpGrowth**(hull-1)),damage:Math.round(P.damage*P.damageGrowth**(cannon-1)),
    cargo:ship.cargo+P.cargoStep*(hold-1),speed:ship.speed+P.speedStep*(sail-1),
    turn:ship.turn+P.turnStep*(sail-1),guns:ship.guns,cooldown:P.cooldown
  };
}

export const shipUnlocked=(data,spec)=>data.quest.index>=spec.quest&&(!spec.zone||data.unlocked[spec.zone-1]);
export const paintStyle=paint=>Object.fromEntries(Object.entries(paint).map(([zone,index])=>[zone,PAINT[zone].colors[index][1]]));

export function lootUnits(gold,count) {
  const base=Math.floor(gold/count),remainder=gold%count;
  return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));
}

export function createEconomy(scene,overlay,player,data,floats,vfx,fx) {
  const {cargo}=data;
  const crates=[],free=[],deliveries=[];
  const cube=new THREE.BoxGeometry();
  const wood=new THREE.MeshStandardMaterial({color:0xa46036,flatShading:true});
  const rareWood=new THREE.MeshStandardMaterial({color:0x783bb2,flatShading:true});
  const straps=new THREE.MeshStandardMaterial({color:0xffbf65,flatShading:true});
  const ringMat=new THREE.MeshBasicMaterial({color:0x85ffb5,side:THREE.DoubleSide,transparent:true,depthWrite:false});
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
    for(let i=0;i<values.length;i++){
      const crate=piece(rare);
      const angle=i*TAU/Math.max(values.length,1)+t;
      const r=PORT.crateScatter*(.45+.55*(i%3)/2);
      Object.assign(crate,{x:x+Math.cos(angle)*r,z:z+Math.sin(angle)*r,value:values[i],recovery,ready:t+.8,expires:t+PORT.crateLife,glint:t+i*.15,angle});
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
  const freeSpace=()=>Math.max(0,player.stats.cargo-cargo.length-deliveries.length);
  function load(values,x,z,t) {
    const fit=Math.min(values.length,freeSpace());
    for(let i=0;i<fit;i++) cargo.push(values[i]);
    if(fit<values.length) drop(values.slice(fit),x,z,t);
  }
  function setLevels(levels) {
    const previous=player.stats;
    for(let i=0;i<data.levels.length;i++) data.levels[i]=validLevel(levels[i]);
    player.stats=playerStats(data.levels,data.activeShip);
    if(player.deadAt===null) player.hp=Math.min(player.stats.hp,Math.max(1,player.hp+player.stats.hp-previous.hp));
    if(cargo.length>player.stats.cargo) drop(cargo.splice(player.stats.cargo),player.x,player.z,fx.time());
  }

  const atYard=()=>player.deadAt===null&&Math.hypot(player.vx,player.vz)<PORT.speed&&isNear(player.x,player.z,PORT.yard);
  function refreshShip(){
    player.style={...player.style,plan:FLEET[data.activeShip].plan,paint:paintStyle(data.fleet[data.activeShip].paint)};
    player.setTier(FLEET[data.activeShip].tier);
  }
  function buyShip(id) {
    const spec=Object.hasOwn(FLEET,id)?FLEET[id]:null;
    if(!spec||Object.hasOwn(data.fleet,id)||!atYard()||!shipUnlocked(data,spec)||data.gold<spec.gold||data.gems<spec.gems) return false;
    data.gold-=spec.gold;
    data.gems-=spec.gems;
    data.fleet[id]={levels:P.baseCosts.map(()=>1),paint:{}};
    fx.fleetChanged?.();
    fx.sound('ship_buy');
    fx.event();
    return true;
  }
  function switchShip(id) {
    if(!Object.hasOwn(data.fleet,id)||data.activeShip===id||!atYard()||data.escortRecovery[id]>data.stats.time) return false;
    if(cargo.length+deliveries.length>playerStats(data.fleet[id].levels,id).cargo) return false;
    const health=player.hp/player.stats.hp;
    const slot=data.escorts.indexOf(id);
    if(slot>=0) data.escorts[slot]=data.activeShip;
    data.activeShip=id;
    data.levels=data.fleet[id].levels;
    player.stats=playerStats(data.levels,id);
    player.hp=health*player.stats.hp;
    fx.fleetChanged?.();
    player.broadsides.forEach(side=>{side.queue=null;});
    refreshShip();
    fx.event();
    return true;
  }
  function applyPaint(id,zone,index) {
    if(!Object.hasOwn(data.fleet,id)||!Object.hasOwn(PAINT,zone)||!Number.isInteger(index)||!PAINT[zone].colors[index]) return false;
    data.fleet[id].paint[zone]=index;
    if(id===data.activeShip) refreshShip();
    fx.fleetChanged?.();
    fx.sound('paint_apply');
    fx.save();
    return true;
  }
  function upgrade(index) {
    const level=data.levels[index],cost=upgradeCost(index,level);
    if(!level||level>=P.maxLevel||data.gold<cost) return false;
    data.gold-=cost;
    const levels=data.levels.slice();
    levels[index]++;
    setLevels(levels);
    fx.sound('upgrade');
    fx.upgraded();
    if(player.deadAt===null&&isNear(player.x,player.z,PORT.yard)) fx.event('upgrade',1);
    else fx.event();
    return true;
  }
  function warn(t) {
    if(t-fullAt>=PORT.fullRepeat){
      fullAt=t;
      fx.sound('full');
    }
  }
  function isNear(x,z,[cx,cz]) { return Math.hypot(x-cx,z-cz)<=PORT.radius; }
  function beginDelivery(t) {
    const crate=piece();
    Object.assign(crate,{x:player.x,z:player.z,y:player.root.position.y+.9,value:cargo.shift(),start:t});
    crate.mesh.visible=true;
    deliveries.push(crate);
  }
  function endBatch() {
    if(!unloading&&deliveries.length===0&&batch){
      const value=batch;
      batch=0;
      fx.event('batch',value);
    }
  }

  return {
    credit,drop,load,setLevels,upgrade,atYard,buyShip,switchShip,applyPaint,refreshShip,
    get pendingCargo(){return deliveries.map(crate=>crate.value);},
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
    get recoveryCrates(){return crates.filter(crate=>crate.recovery);},
    onDeath(t){
      cargo.sort((a,b)=>b-a);
      const lost=Math.floor(cargo.length*P.cargoLoss);
      drop(cargo.splice(cargo.length-lost),player.x,player.z,t,true);
      fx.save();
    },
    step(t,dt) {
      const live=player.deadAt===null;
      const repair=inHarbor(player)?PORT.repair:!player.noRegen&&t-player.lastDamageAt>=P.regenDelay?P.regenRate:0;
      if(live&&repair) player.hp=Math.min(player.stats.hp,player.hp+player.stats.hp*repair*dt);
      player.regenerating=live&&repair>0&&player.hp<player.stats.hp;
      const speed=Math.hypot(player.vx,player.vz);
      unloading=live&&speed<PORT.speed&&isNear(player.x,player.z,PORT.unload);
      const atYard=live&&speed<PORT.speed&&isNear(player.x,player.z,PORT.yard);
      if(atYard&&!wasInYard) fx.yard();
      wasInYard=atYard;
      if(unloading&&cargo.length){
        if(t>=nextUnload){
          nextUnload=t+PORT.unloadStep;
          beginDelivery(t);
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
        credit(crate.value);
        batch+=crate.value;
        vfx.damage({x,z,root:{position:{y}}},crate.value,'loot');
        fx.sound('unload');
        if(!cargo.length) unloading=false;
        fx.stat('unloadCrates');
        fx.event('unload',crate.value);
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
        if(picked||t>=crate.expires){
          crates.splice(i,1);
          release(crate);
          if(picked){cargo.push(crate.value);fx.sound('pickup');fx.stat('pickup');fx.save();}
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

