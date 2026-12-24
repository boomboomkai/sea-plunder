import * as THREE from 'three';
import { createErrorLog } from './errorLog.js';
import { RACE, SKILLS, VIEW, WATER, WORLD, UI, ENEMIES, PORT, QUALITY, FLOW, SAVE, BOARD, FEEL, WEATHER, TUTORIAL, QUESTS, BOUNTY, EVENTS, SAIL, HAPTICS, FLEET, FLEET_ORDERS, AUTOPILOT, REPAIR, unlockedZoneIndex } from './config.js';
import { createOcean } from './ocean.js';
import { createWorld,createWeather,collisionCircles } from './world.js';
import { Ship,resolveCollisions } from './ship.js';
import { createRace } from './race.js';
import { createJoystick } from './joystick.js';
import { createEnemies } from './enemies.js';
import { createMonsters } from './monsters.js';
import { createEvents,trophyStyle } from './events.js';
import { createCombat } from './combat.js';
import { createFleet } from './fleet.js';
import { renderLabels } from './labelLayout.js';
import { createVfx,createWake,screenPosition,hudObstacles } from './vfx.js';
import { createEconomy,inHarbor,playerStats,paintStyle,lootUnits } from './economy.js';
import { createBoarding } from './boarding.js';
import { createGates,createQuests } from './quests.js';
import { createNavigation } from './navigation.js';
import { createAutopilot } from './autopilot.js';
import { createExploration } from './exploration.js';
import { createChart } from './chart.js';
import { createMinimap } from './minimap.js';
import { createAudio } from './audio.js';
import { showStudioSplash } from './splash.js';
import { cleanSave,loadSave,writeSave,eraseSave,serializeSave,replaceSave,restoreImportBackup } from './save.js';
import { encodeBackup } from './backup.js';
import { createUpdater } from './update.js';
import { createHaptics } from './haptics.js';
import { loadAutoQuality,saveAutoQuality } from './autoQuality.js';
import { createRetention } from './retention.js';
import { challenge,claimed } from './weekly.js';
import { createEndless } from './endless.js';
import { createSkills } from './skills.js';
import { createSkillButtons } from './skillButtons.js';
import { createSkillVisual } from './skillVisual.js';
import { crewBonus,crewIds,healAmount,trainCrew,cleanCrew } from './crew.js';
import { claimCodex } from './codex.js';
import { createTutorial } from './tutorial.js';
import { readChallenge,withoutChallenge } from './raceShare.js';
import { createUI } from './ui.js';
import { createFog } from './fog.js';
import { enableLandscapeFullscreen, measureViewport, surface, viewport } from './viewport.js';

const get=id=>document.getElementById(id);
const canvas=get('sea'),overlay=get('labels');
const errorLog=createErrorLog(canvas,'v31',()=>started&&ui.mode!=='title'&&{
  zone:get('location').textContent,quality:lowQuality?'低':'高',fps,
  event:endless.active?(player.challenge?.name??'無盡海域'):events.site()?.name??'無'
});
enableLandscapeFullscreen();
const debug=new URLSearchParams(location.search).get('debug')==='1';
const raceInvite=readChallenge(location.search);
if(raceInvite) history.replaceState(null,'',location.pathname+withoutChallenge(location.search)+location.hash);
const previous=loadSave(),data=previous??cleanSave();
const haptics=createHaptics(data.settings);
const audio=createAudio(data.settings,{studioSplash:!debug});
if(debug) get('studio-splash').remove();
else showStudioSplash(get('studio-splash'),audio);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
scene.background=new THREE.Color(VIEW.sky);
scene.fog=new THREE.Fog(VIEW.sky,...VIEW.fog);
const camera=new THREE.PerspectiveCamera(VIEW.fov,1,VIEW.near,VIEW.far);
const sun=new THREE.DirectionalLight(0xffe4b9,VIEW.sunPower);
sun.castShadow=true;
sun.shadow.mapSize.setScalar(VIEW.shadow);
Object.assign(sun.shadow.camera,{left:-VIEW.shadowSpan,right:VIEW.shadowSpan,top:VIEW.shadowSpan,bottom:-VIEW.shadowSpan,far:VIEW.shadowSpan*3});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=VIEW.shadowBias;
sun.shadow.normalBias=.05;
const hemisphere=new THREE.HemisphereLight(0xf0ffff,0x77a6aa,VIEW.ambient);
scene.add(sun,sun.target,hemisphere);
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const feel=()=>data.settings.shake&&!reducedMotion.matches;
const weather=createWeather(scene,sun,hemisphere);
const hurtOverlay=get('hurt');

const ocean=createOcean(scene,collisionCircles),world=createWorld(scene);
const player=new Ship(scene,{x:WORLD.start[0],z:WORLD.start[1],heading:WORLD.startHeading,tier:FLEET[data.activeShip].tier,stats:playerStats(data.levels,data.activeShip),
  style:{...trophyStyle(data.eventClears),weeklyFlag:data.weekly.flag,plan:FLEET[data.activeShip].plan,paint:paintStyle(data.fleet[data.activeInstanceId].paint)},isPlayer:true});
player.instance=data.fleet[data.activeInstanceId];
const vfx=createVfx(scene,overlay,feel);
const renderShipDamage=vfx.shipDamage.bind(vfx);
const enemies=createEnemies(scene,overlay,player,collisionCircles,vfx,data.unlocked);
const ships=[player,...enemies.ships];
const combatShips=[],extraTargets=[],fleetTargets=[];
const visibleAt=(x,z)=>!!screenPosition(camera,x,1,z);
const focus=new THREE.Vector2(player.x,player.z);
let lastYardAutoOpen=-Infinity;
let active=false,started=false,saving=true,now=0,seaTime=0,lastFrame,fps=60,lastSave=0;
const FALLBACK_FPS=24,FALLBACK_DURATION=8;
const rememberedQuality=loadAutoQuality();
let verySlow=0,adaptiveFallback=rememberedQuality==='fallback',disableRain=false,shadowTurn=false;
if(adaptiveFallback) renderer.shadowMap.enabled=sun.castShadow=false;
let timeScale=1,slow=0,lowQuality=null,adaptive=rememberedQuality!==null,zoomLeft=0,boardingSlow=0,sinkLeft=0,stopUntil=0,hurtLeft=0,bossSpawned=false,victoryAt=Infinity,bossShip=null;

const stops=[];
function hitstop(){
  if(!feel()) return;
  const t=performance.now()/1000;
  if(t<stopUntil) return;
  while(stops.length&&stops[0].end<=t-FEEL.hitstopWindow) stops.shift();
  const used=stops.reduce((sum,{start,end})=>sum+end-Math.max(start,t-FEEL.hitstopWindow),0);
  const duration=Math.min(FEEL.hitstop,FEEL.hitstopBudget-used);
  if(duration<=0) return;
  stopUntil=t+duration;
  stops.push({start:t,end:stopUntil});
}

function save(){
  if(!started||!saving) return;
  writeSave(economy.saveState());
  lastSave=now;
}

function tutorialStage(stage,celebrate=true){
  if(data.tutorial===stage) return;
  data.tutorial=stage;
  if(stage===TUTORIAL.done) data.upgradeHintSeen=true;
  if(celebrate){
    ui.tutorialPop(now);
    vfx.emit('tutorialComplete',player.x,player.root.position.y+1,player.z,4);
  }
  save();
}

function progress(type,value){
  if(type==='pickup') fx.stat('pickup');
  if(type==='unload'&&data.tutorial===TUTORIAL.unload) tutorialStage(TUTORIAL.upgrade);
  quests.event(type,value);
  retention.check();
  save();
}
function bossDown(){
  if(data.bossDefeated) return;
  data.bossDefeated=true;
  const {gold,gems}=BOUNTY;
  economy.credit(gold,gems);
  ui.reward({gold,gems});
  ui.toast('傳說懸賞完成：黑潮女王號',now,true);
  audio.jingle();
  audio.play('quest');
  retention.check();
  save();
}
const fx={
  time:()=>now,save,event:progress,sound:audio.play,
  stat(key,amount){
    retention.record(key,amount);
    if(key==='pickup'){
      if(data.tutorial===TUTORIAL.sail) tutorialStage(TUTORIAL.combat);
      retention.check();
    }
  },
  upgraded(){if(feel()) zoomLeft=FEEL.zoomTime;if(data.tutorial===TUTORIAL.upgrade) tutorialStage(TUTORIAL.done);},
  toast:text=>ui.toast(text,now),yard:()=>ui.yard(now),
  feel,hitstop,flashes:()=>feel()&&!lowQuality,heavyShip:ship=>ship===bossShip||ship===events.activeBoss(),
  volley:()=>haptics.play('fire'),
  spendVolley:t=>skills.spendVolley(t),heavyShot:from=>skillVisual?.shot(from,now),
  hurt(damage,heavy=false){
    haptics.play(player.hp===0?'crippled':heavy||damage>=player.stats.hp*HAPTICS.heavyDamage?'heavy':'hurt');
    if(!feel()) return;
    hurtLeft=FEEL.hurtTime;
    vfx.flash(player);
    vfx.shake(THREE.MathUtils.clamp(damage*FEEL.hurtShakePerDamage,FEEL.hurtShakeMin,FEEL.hurtShakeMax));
    if(heavy) hitstop();
  },
  goldGained:()=>ui.goldGained(),
  unloaded(){
    const allowed=()=>active&&!document.hidden&&ui.mode==='play'&&economy.atUnload()&&!endless.active&&!events.activeBoss()&&
      (data.tutorial===TUTORIAL.upgrade||data.tutorial===TUTORIAL.done)&&
      performance.now()-lastYardAutoOpen>=REPAIR.openCooldown*1000;
    if(!allowed()) return;
    setTimeout(()=>{
      if(!allowed()||economy.hasCargo()) return;
      ui.openAfterUnload();
      lastYardAutoOpen=performance.now();
    },REPAIR.openDelay*1000);
  },
  attacked(actor,t){
    const type=actor instanceof Ship?'ship':'monster';
    if(!targetIds.has(actor)) targetIds.set(actor,++nextTargetId);
    lastTarget={type,id:targetIds.get(actor),life:actor.life,t};
  },
  damaged(actor,t){lastDamaged={actor,life:actor.life,t};},
  fleetChanged:()=>fleet.invalidate(),
  sunk(ship,byEscort=false){
    if(ship!==player){
      if(byEscort&&ship.enemyType&&!ship.endless){
        const {gold,gems,cargo}=ship.loot;
        const count=Math.max(1,Math.round(cargo*BOARD.salvage));
        economy.drop(lootUnits(Math.round(gold*BOARD.salvage),count),ship.x,ship.z,now);
        economy.credit(0,gems);
        fx.enemySunk(ship.enemyType);
        if(ship.enemyType!=='boss') progress(ship.enemyType,1);
      }
      if(feel()&&ship.model){
        hitstop();
        sinkLeft=FEEL.sinkTime;
        const y=ship.root.position.y;
        for(const key of ['splash','wood','coins']) vfx.emit(key,ship.x,y,ship.z,1,FEEL.sinkBurst);
      }
      if(ship.endless){
        countSunk(ship.endlessType);
        vfx.emit('splash',ship.x,ship.root.position.y,ship.z);
        retention.check();
        save();
      }
      return;
    }
  },
  boarded(type,level){
    retention.record('boarded');
    haptics.play('boarded');
    countSunk(type);
    if(data.tutorial===TUTORIAL.board||data.tutorial===TUTORIAL.combat) tutorialStage(TUTORIAL.unload);
    if(feel()){
      zoomLeft=FEEL.zoomTime;
      boardingSlow=BOARD.slowTime;
    }
    const names={merchant:'商船',sloop:'海盜船',galleon:'皇家戰艦',boss:'黑潮女王號'};
    ui.toast(`已登船掠奪 ${names[type]}・${level} 級`,now);
    if(type==='boss'){
      bossDown();
    } else progress(type,1);
  },
  enemySunk(type){
    countSunk(type);
    retention.check();
    if(type==='boss') bossDown();
    else save();
  }
};
function countSunk(type){
  retention.record('sunk');
  if(type==='merchant'||type==='sloop'||type==='galleon') retention.record(type);
}
const skillVisual=SKILLS.visuals?createSkillVisual(scene):null;
const skillSounds={turn:['rudder_creak','sail_unfurl'],volley:['anchor_raise'],smoke:['water_miss','splash']};
const skills=createSkills(data,player,{
  used(id,t){
    for(const name of skillSounds[id]) audio.play(name);
    haptics.play(id==='volley'?'heavy':'fire');
    skillVisual?.play(id,t);
  },
  unlocked(id){ui.toast('新技能開放：'+SKILLS.list[id].name,now);}
});
const skillReady=()=>active&&!document.hidden&&ui.mode==='play'&&dailyPanel.hidden&&!isAutopilot()&&!inHarbor(player)&&!player.critical;
const useSkill=id=>race.ship?race.use(id):skillReady()&&skills.use(id,now);
const skillButtons=createSkillButtons(get('skills'),data,skills,{use:useSkill,usable:skillReady,visible:()=>!inHarbor(player)});
const economy=createEconomy(scene,overlay,player,data,world.floats,vfx,{
  ...fx,
  sound(name,...rest){
    if(['upgrade','ship_buy','ship_repair'].includes(name)) haptics.play('reward');
    return audio.play(name,...rest);
  }
});
const quests=createQuests(data,reward=>{
  economy.credit(reward.gold,reward.gems,false);
  ui.toast((reward.chapter??reward.title)+'・完成',now,Boolean(reward.chapter));
  ui.notifyGuide();
  if(reward.victory) victoryAt=now+PORT.victoryDelay;
  ui.reward(reward);
  audio.play('quest');
});
const monsters=createMonsters(scene,overlay,player,collisionCircles,vfx,{
  ...fx,
  waveKill(type){
    retention.record(type);
    retention.record('monsters');
    retention.check();
  },
  reward(actor,t){
    const {spec,type,level,x,z,zoneIndex}=actor;
    retention.record(type);
    retention.record('monsters');
    economy.drop(Array(spec.cargo).fill(spec.value),x,z,t,false,true);
    const gold=Math.round(type==='behemoth'?spec.gold:spec.gold*level/spec.baseLevel);
    const gems=THREE.MathUtils.randInt(...spec.gems);
    ui.toast('已討伐 '+spec.name+'・稀有建材 '+spec.cargo+' 箱',now);
    economy.credit(gold,gems);
    if(zoneIndex===2) progress('monster:zone3',1);
    if(type!=='behemoth'||data.quest.index>=QUESTS.length) progress('monster',1);
    save();
  }
},data.unlocked);
const gates=createGates(scene,player,data,fx);
const seaFog=createFog(scene,data);
const boarding=createBoarding(scene,overlay,player,enemies.brains,economy,vfx,fx);
const combat=createCombat(scene,player,vfx,fx,data.unlocked);
const events=createEvents(scene,overlay,player,collisionCircles,monsters,combat,vfx,data,quests,{
  ...fx,
  // Compiled against the real scene so lights, fog and shadows give the same programs as the fight.
  // Then drawn once far below the opaque sea, which uploads geometry and builds the shadow programs too.
  async warm(group,wanted){
    if(!wanted()) return;
    await renderer.compileAsync(group,camera,scene);
    if(!wanted()) return;
    const culled=[];
    group.traverse(part=>{if(part.frustumCulled&&part.isMesh){culled.push(part);part.frustumCulled=false;}});
    group.position.y=-400;
    scene.add(group);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    scene.remove(group);
    for(const part of culled) part.frustumCulled=true;
  },
  reward(key,reward,flawless,seconds){
    ui.recordResult(EVENTS[key].boss,seconds,flawless,now);
    if(flawless) retention.record('flawless');
    player.style=trophyStyle(data.eventClears);
    economy.refreshShip();
    economy.credit(reward.gold,reward.gems);
    ui.reward(reward);
    audio.jingle();
    progress('event:'+key,1);
  }
});
const retention=createRetention(data,{
  save,
  achievement(item){
    economy.credit(0,item.gems,false,false);
    ui.achievement(item,now);
    audio.play('quest');
  },
  reward(reward,source){
    economy.credit(reward.gold,reward.gems,true,false);
    ui.reward(reward,source);
    audio.play('quest');
    retention.check();
  }
});
const endless=createEndless(scene,player,data,enemies,monsters,{
  save,teleport,returnToHarbor:()=>teleport(...WORLD.start),
  toast:text=>ui.toast(text,now),
  addShip(ship){wireShip(ship);ships.push(ship);},
  removeShips(removed){
    combat.removeShips(removed);
    for(const ship of removed) ships.splice(ships.indexOf(ship),1);
    for(const side of player.broadsides) if(side.queue?.target.endless) side.queue=null;
  },
  setSail(sail){player.setSail(sail);joystick.updateSails();},
  weeklyReward(reward,name,seconds,flawless){
    ui.recordResult(name,seconds,flawless,now);
    economy.credit(reward.gold,reward.gems);
    ui.reward(reward);
    retention.check();
  },
  reward(gold,wave){
    economy.credit(gold);
    ui.toast(`通過第 ${wave} 波・獲得 ${gold.toLocaleString('zh-TW')} 金幣`,now);
    ui.reward({gold});
    retention.check();
    save();
  }
});
const tutorial=createTutorial(scene,player,data,enemies,economy);
const navigation=createNavigation(get('navigation'),get('nav-bounds'),player,enemies.brains,quests,gates,economy,data,monsters.actors,()=>events.activeBoss()?.plateCount!==undefined?events.activeBoss():events.site());
const exploration=createExploration(data);
const fleet=createFleet(scene,overlay,player,data,collisionCircles,camera,{
  atYard:economy.atYard,save,sound:audio.play,remove(ship){combat.removeShips([ship]);}
},economy);
const minimap=createMinimap(get('minimap'),{player,data,ships,escorts:fleet.ships,monsters,events,endless,gates,economy,navigation,exploration});
const drawChart=createChart(get('chart-canvas'),get('chart-progress'),{player,data,gates,navigation,events,endless,exploration,escorts:fleet.ships});
const dailyPanel=get('daily-panel');
const eventBanner=get('event-banner'),eventBoss=get('event-boss'),eventName=get('event-name');
const eventTrail=get('event-trail'),eventFill=get('event-fill'),eventPhase=get('event-phase'),eventShield=get('event-shield'),eventSlow=get('event-slow'),eventFlash=get('event-flash');
let eventZoom=1,eventFocusX=0,eventFocusZ=0,displayedBoss=null,displayedHealth=-1;
let debugSteering=null,debugEvent=false,flagFlameAt=0,lastTarget=null,lastDamaged=null,nextTargetId=0;
const targetIds=new WeakMap();
const pilot=createAutopilot({
  player,circles:collisionCircles,quest:quests.snapshot,event:events.siteIdentity,
  target(t){
    if(!lastTarget||t-lastTarget.t>AUTOPILOT.targetMemory) return null;
    const {type,id,life}=lastTarget;
    return {type,id,resolve(){
      const candidates=type==='ship'?[...ships,...events.ships]:[...monsters.targets,...events.targets];
      return candidates.find(actor=>targetIds.get(actor)===id&&actor.life===life&&actor.deadAt===null);
    }};
  },
  boundary:()=>ENEMIES.zones[unlockedZoneIndex(data.unlocked)].max,
  unloaded:()=>!economy.hasCargo(),
  setSail(sail){player.setSail(sail);joystick.updateSails();},
  sound:audio.play
});
const isAutopilot=pilot.isAutopilot;
const flagPosition=new THREE.Vector3();

function renderEvents(dt){
  events.render(now,dt,camera,weather.night);
  const state=events.hud(now);
  const {boss}=state;
  const notice=boss?null:state.notice;
  if(displayedBoss!==boss){
    displayedBoss=boss;
    displayedHealth=-1;
  }
  eventBanner.hidden=!notice;
  if(notice){
    eventBanner.dataset.kind=notice.kind;
    if(eventBanner.textContent!==notice.text) eventBanner.textContent=notice.text;
  }
  eventBoss.hidden=!boss;
  if(boss){
    const name=boss.name+(state.plateCount===undefined?'':'・甲板 '+state.plateCount)+(state.phase===2?'・狂暴':'');
    if(eventName.textContent!==name) eventName.textContent=name;
    const health=Math.max(0,boss.hp/boss.stats.hp);
    if(health!==displayedHealth){
      const recover=health>=displayedHealth;
      eventTrail.style.transitionProperty=recover?'none':'';
      eventTrail.style.scale=eventFill.style.scale=health+' 1';
      eventBoss.setAttribute('aria-valuenow',Math.round(100*health));
      displayedHealth=health;
    }
    eventPhase.hidden=state.key!=='sovereign';
    eventShield.hidden=!state.shielded;
    eventBoss.toggleAttribute('data-shielded',state.shielded);
  }
  eventSlow.hidden=!state.slowed;
  eventFlash.hidden=!state.flash||!feel()||lowQuality;
}
player.onSailSound=audio.play;
const joystick=createJoystick(canvas,get('stick'),player,data.settings,()=>ui.sailed(),audio.play,pilot.stop,pilot.manualSail);
function wireShip(ship){
  ship.wake=createWake(scene,ship);
  ship.onCollide=impact=>{
    const d=Math.hypot(ship.x-player.x,ship.z-player.z);
    if(impact>FLOW.thudMin&&d<VIEW.visibleDistance) audio.play('collide',d,Math.min(1,impact/FLOW.thudMax));
  };
}
for(const ship of ships) wireShip(ship);
function spawnBoss(){
  if(!bossSpawned&&data.unlocked[1]&&!data.bossDefeated&&data.quest.index>=BOUNTY.after){
    bossSpawned=true;
    const boss=enemies.spawnBoss();
    bossShip=boss;
    wireShip(boss);
    ships.push(boss);
    ui.toast('黑潮女王號出現在王冠深海！',now);
  }
}

// Swaps in another save. The page must not write its own state again before it reloads.
function swapSave(replace){
  save();
  saving=false;
  if(replace()){location.reload();return true;}
  saving=true;
  return false;
}
function restart(){
  saving=false;
  if(eraseSave()){if(player.challenge) endless.leave();location.reload();}
  else {
    saving=true;
    if(ui.mode==='play') ui.toast('無法清除航行紀錄',now);
    else get('restart-content').querySelector('p').textContent='無法清除航行紀錄。請確認瀏覽器允許本機儲存。';
  }
}
// Leaving a race puts the ship back in the harbor, so it may only be entered from there.
const raceAvailable=()=>!endless.active&&inHarbor(player)&&player.deadAt===null;
const hiddenAtRace=new Map(),raceFocus=new THREE.Vector2(),raceLead=new THREE.Vector2(0,-1);
const raceWater={swell:0,water:new THREE.Color()};
// The day and weather outside stand still during a race; the next normal frame sets all of this again.
function raceLight(look='day'){
  const [sky,fog,light,power,ambient,water]=RACE.looks[look];
  scene.background.set(sky);scene.fog.color.set(fog);
  [scene.fog.near,scene.fog.far]=VIEW.fog;
  sun.color.set(light);sun.intensity=VIEW.sunPower*power;
  hemisphere.intensity=VIEW.ambient*ambient;
  raceWater.water.set(water);
}
const race=createRace(scene,player,data,{
  allowed:()=>!endless.active,available:raceAvailable,locked:()=>ui.toast('回到港灣才能參加賽道',now),
  active:()=>active&&!document.hidden,ranked:!debug,save,sound:id=>audio.play(id),
  open:()=>ui.openRace(),close:()=>ui.closeRace(),
  focus:ship=>{focus.set(ship.x,ship.z);raceLead.set(0,-1);},
  sea:ocean.race,motion:()=>!disableRain&&!reducedMotion.matches,
  share:(result,back)=>ui.shareRace(result,back),
  control:ship=>{debugSteering=null;joystick.control(ship);joystick.setEnabled(active&&!document.hidden);},
  enter(){
    ui.startFromTitle();
    pilot.reset();
    for(const child of scene.children){
      if(child===ocean.mesh||child===sun.target||child.isLight) continue;
      hiddenAtRace.set(child,child.visible);
      child.visible=false;
    }
  },
  exit(){
    for(const [child,visible] of hiddenAtRace) child.visible=visible;
    hiddenAtRace.clear();
    teleport(...WORLD.start);
    skillButtons.refresh();
    lastFrame=undefined;
  }
});
const ui=createUI(data,player,quests,gates,{
  errorLog,
  racing:()=>!!race.ship,raceBack:race.back,racePause:race.pause,raceRestart:race.restart,
  raceAvailable,
  enabled(value){active=value;joystick.setEnabled(value&&!document.hidden);if(!value) navigation.hide();},
  start(){
    started=true;
    retention.rollDay();
    quests.event();
    retention.check();
    spawnBoss();
    save();
    navigator.storage?.persist?.().catch(()=>{});
    if(data.quest.index>=QUESTS.length&&!data.victorySeen) ui.victory();
  },
  exportSave:()=>encodeBackup(serializeSave(economy.saveState())),
  importSave:state=>swapSave(()=>replaceSave(state)),
  undoImport:()=>swapSave(restoreImportBackup),
  click:()=>audio.play('click'),upgrade:economy.upgrade,save,restart,
  retention,endless,
  logbook:{
    train(id){
      if(!trainCrew(data,id)) return false;
      audio.play('upgrade');
      haptics.play('reward');
      save();
      return true;
    },
    claim(id){
      const gems=claimCodex(data,id);
      if(!gems) return;
      economy.credit(0,gems,false,false);
      audio.play('quest');
      haptics.play('reward');
      save();
    }
  },
  shipyard:economy,
  fleet,
  autopilotMode:pilot.mode,canResume:()=>pilot.canResume(now),
  returnToPort(){
    if(!active||endless.active||player.deadAt!==null) return;
    if(isAutopilot()){pilot.stop();return;}
    debugSteering=null;
    pilot.returnToPort(now);
  },
  stopAutopilot:pilot.stop,resumeTarget:()=>pilot.resume(now),

  skipTutorial:()=>tutorialStage(TUTORIAL.done,false),
  startWeekly:()=>!events.activeBoss()&&endless.start(now,1,false,challenge()),
  startEndless:()=>!events.activeBoss()&&endless.start(now),
  leaveEndless:()=>endless.leave(),
  settings(key){
    if(key==='quality'){
      slow=verySlow=0;
      adaptive=adaptiveFallback=false;
      saveAutoQuality(null);
      resize();
    } else if(key==='haptics'){
      if(data.settings.haptics) haptics.play('reward');
      else haptics.stop();
    } else if(key==='controlMode') joystick.setEnabled(active&&!document.hidden);
    else audio.sync();
    save();
  }
},!!previous);
joystick.setEnabled(false);
get('sail-control').addEventListener('pointerdown',event=>{
  if(event.target.closest('button')) haptics.play('tap');
},{passive:true});
if(!debug&&'serviceWorker' in navigator&&location.protocol==='https:'||new URLSearchParams(location.search).get('sw')==='1'){
  createUpdater({onTitle:()=>ui.mode==='title',beforeReload:save,notify:ui.updateReady});
} else if('serviceWorker' in navigator&&['localhost','127.0.0.1'].includes(location.hostname)){
  // Local development always reads the files on disk; add ?sw=1 to test offline and updates.
  navigator.serviceWorker.getRegistrations().then(list=>list.forEach(item=>item.unregister())).catch(()=>{});
}
window.addEventListener('pointerdown',audio.unlock,{passive:true});
window.addEventListener('keydown',audio.unlock);
document.addEventListener('visibilitychange',()=>{
  lastFrame=undefined;
  slow=verySlow=0;
  joystick.setEnabled(active&&!document.hidden);
  audio.setHidden(document.hidden);
  if(document.hidden){
    haptics.stop();
    save();
  }
});
window.addEventListener('pagehide',save);

function setQuality(value){
  if(value===lowQuality) return;
  lowQuality=value;
  seaFog.setLowQuality(value);
  vfx.setDensity(value?QUALITY.particles:1);
  const resolution=value?QUALITY.shadow:VIEW.shadow;
  if(sun.shadow.mapSize.x!==resolution){
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    sun.shadow.mapSize.setScalar(resolution);
    sun.shadow.needsUpdate=true;
  }
  ocean.quality(value?QUALITY.segments:WATER.segments);
}
function resize(){
  measureViewport();
  const {width,height}=viewport;
  if(!width||!height) return;
  camera.aspect=width/height;
  camera.updateProjectionMatrix();
  const {quality}=data.settings;
  setQuality(quality==='low'||(quality==='auto'&&(adaptive||width<QUALITY.width)));
  disableRain=quality==='low'||(quality==='auto'&&adaptiveFallback);
  // Turning shadows off recompiles every material, about a second on a slow phone. When the automatic
  // fallback happens mid-game, fade them out instead; the next launch starts without them.
  const faded=disableRain&&quality!=='low';
  if(!faded) renderer.shadowMap.enabled=sun.castShadow=quality!=='low';
  sun.shadow.intensity=faded?0:1;
  renderer.shadowMap.autoUpdate=!lowQuality;
  renderer.shadowMap.needsUpdate=true;
  renderer.setPixelRatio(disableRain?QUALITY.manualDpr:Math.min(devicePixelRatio,lowQuality?QUALITY.dpr:VIEW.dpr));
  renderer.setSize(width,height,false);
}
function positionCamera(dt,real){
  if(ui.mode==='title'){
    const angle=seaTime*FLOW.orbit;
    const h=VIEW.height*.71;
    camera.position.set(Math.sin(angle)*FLOW.orbitRadius,h,Math.cos(angle)*FLOW.orbitRadius);
    camera.lookAt(WORLD.home[0]*.42,0,WORLD.home[1]*.42);
  } else {
    const shift=1-Math.exp(-dt*VIEW.follow);
    focus.x+=(player.x-focus.x)*shift;
    focus.y+=(player.z-focus.y)*shift;
    const shake=vfx.cameraOffset(performance.now()/1000,real);
    const pulse=Math.sin(Math.PI*zoomLeft/FEEL.zoomTime)*FEEL.zoomAmount;
    const boss=events.activeBoss();
    let offsetX=0,offsetZ=0,zoom=1;
    if(boss){
      const dx=boss.x-player.x,dz=boss.z-player.z;
      offsetX=dx*.5;
      offsetZ=dz*.5;
      const halfView=Math.tan(THREE.MathUtils.degToRad(VIEW.fov*.5));
      const nearDepth=Math.abs(dz)*.5;
      const horizontal=(Math.abs(offsetX)+9)/(halfView*camera.aspect);
      const vertical=(nearDepth+15)/halfView;
      zoom=Math.max(1.25,(Math.max(horizontal,vertical)+nearDepth*Math.SQRT1_2)/(Math.SQRT2*VIEW.height));
    }
    eventZoom+=(zoom-eventZoom)*shift;
    eventFocusX+=(offsetX-eventFocusX)*shift;
    eventFocusZ+=(offsetZ-eventFocusZ)*shift;
    const h=VIEW.height*eventZoom*(1-pulse);
    const x=focus.x+eventFocusX,z=focus.y+eventFocusZ;
    camera.position.set(x+shake[0],h+shake[1],z+h+shake[2]);
    camera.lookAt(x,0,z);
  }
  camera.updateMatrixWorld();
  scene.fog.near=VIEW.fog[0]*eventZoom*weather.fogScale;
  scene.fog.far=VIEW.fog[1]*eventZoom*weather.fogScale;
  sun.target.position.set(focus.x,0,focus.y);
  sun.position.fromArray(VIEW.sun).add(sun.target.position);
}
function simulate(dt){
  if(race.ship) return race.step(dt,debugSteering??joystick.read(dt));
  now+=dt;
  data.stats.time+=dt;
  spawnBoss();
  if(isAutopilot()&&joystick.isSteering()) pilot.stop();
  const steering=pilot.update(now,navigation.questTarget);
  const manual=joystick.read(dt);
  skills.step(now);
  player.damageFactor=1+crewBonus(data,'gunner');
  player.turnFactor*=1+crewBonus(data,'helmsman');
  const fought=Math.max(player.lastDamageAt,lastDamaged?.t??-Infinity);
  if(data.crew.surgeon&&!endless.active&&!events.activeBoss()) player.hp+=healAmount(data,player,now-fought,dt);
  player.move(debugSteering??steering??manual,dt);
  fleet.sync();
  combatShips.length=0;
  extraTargets.length=0;
  fleetTargets.length=0;
  if(endless.active){
    combatShips.push(player,...endless.ships);
    extraTargets.push(...endless.targets);
  } else {
    combatShips.push(...ships,...events.ships);
    extraTargets.push(...monsters.targets,...events.targets);
  }
  if(fleet.ships.length){
    fleetTargets.push(...combatShips,...extraTargets);
    combatShips.push(...fleet.ships);
    const recent=lastDamaged&&now-lastDamaged.t<=FLEET_ORDERS.targetMemory&&lastDamaged.actor.life===lastDamaged.life&&
      fleetTargets.includes(lastDamaged.actor)?lastDamaged.actor:null;
    fleet.step(now,dt,combatShips,fleetTargets,recent,isAutopilot()||(!endless.active&&boarding.inside()));
  }
  enemies.step(now,dt,combatShips,visibleAt,endless.active);
  enemies.constrain();
  const ramTarget=player.style.plan==='ram'&&combat.ram(combatShips,extraTargets,collisionCircles,now,!isAutopilot());
  resolveCollisions(combatShips,collisionCircles,ramTarget);
  if(!debugEvent&&!endless.active) gates.step(now,dt);
  if(!endless.active&&player.deadAt===null) exploration.update(player.x,player.z,now);
  seaFog.step(now,dt,endless.active);
  monsters.step(now,dt,endless.active);
  combat.update(combatShips,now,extraTargets);
  if(player.hp===0&&endless.active) endless.sunk();
  events.step(now,dt);
  if(debugEvent&&!events.state(now).boss) debugEvent=false;
  if(!endless.active) boarding.step(now,dt);
  economy.step(now);
  endless.step(now);
  if(data.tutorial===TUTORIAL.combat||data.tutorial===TUTORIAL.board){
    const disabled=tutorial.merchant(true);
    if(data.tutorial===TUTORIAL.combat&&disabled&&Math.hypot(disabled.x-player.x,disabled.z-player.z)<ENEMIES.labelRange){
      tutorialStage(TUTORIAL.board);
    } else if(data.tutorial===TUTORIAL.board&&!disabled) tutorialStage(TUTORIAL.combat,false);
  }
  if(data.quest.index>=QUESTS.length&&!data.victorySeen&&now>=victoryAt&&player.deadAt===null){
    victoryAt=Infinity;
    ui.victory();
    audio.jingle();
  }
  if(now-lastSave>=SAVE.interval) save();
}
const MUSIC_BOSS_RANGE=150;
function frame(stamp){
  if(ui.mode==='chart') drawChart(stamp);
  if(ui.mode==='upgrade'&&!document.hidden) ui.renderShipyard(stamp);
  if(document.hidden) return;
  const raw=lastFrame===undefined?0:(stamp-lastFrame)/1000;
  const previousStamp=lastFrame??stamp;
  lastFrame=stamp;
  const real=Math.min(raw,VIEW.maxFrame);
  if(raw>0){
    fps+=(1/raw-fps)*(1-Math.exp(-raw*UI.fpsEase));
    if(data.settings.quality==='auto'){
      if(!adaptive){
        slow=fps<QUALITY.fps?slow+raw:0;
        if(slow>=QUALITY.duration){
          adaptive=true;
          if(active) saveAutoQuality('low');
          resize();
        }
      } else if(!adaptiveFallback){
        verySlow=fps<FALLBACK_FPS?verySlow+raw:0;
        if(verySlow>=FALLBACK_DURATION){
          adaptiveFallback=true;
          if(active) saveAutoQuality('fallback');
          resize();
        }
      }
    }
  }
  if(!dailyPanel.hidden) ui.updateDaily();
  if(!active&&ui.mode!=='title') return;
  let dt=0;
  if(race.ship){
    let remaining=real*timeScale;
    for(let i=0;remaining>0&&i<FLOW.steps&&active;i++){
      const step=Math.min(remaining,VIEW.maxDelta);
      simulate(step);dt+=step;remaining-=step;
    }
    const ship=race.ship;
    focus.lerp(raceFocus.set(ship.x,ship.z),1-Math.exp(-dt*VIEW.follow));
    // Look a little ahead of the ship: north on open courses, towards the next gate on a loop.
    const {height,ahead}=RACE.view;
    race.lead(raceFocus);
    raceLead.lerp(raceFocus,1-Math.exp(-dt*RACE.turnView));
    const lookX=focus.x+raceLead.x*ahead,lookZ=focus.y+raceLead.y*ahead;
    camera.position.set(lookX,height,lookZ+height);
    camera.lookAt(lookX,0,lookZ);
    camera.updateMatrixWorld();
    sun.target.position.set(focus.x,0,focus.y);
    sun.position.fromArray(VIEW.sun).add(sun.target.position);
    raceLight(race.look);
    ocean.update(ship.x,ship.z,race.time,null,raceWater);
    race.render(camera,dt);
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
    return;
  }
  if(!feel()) zoomLeft=boardingSlow=sinkLeft=stopUntil=hurtLeft=0;
  const frozen=Math.min(real,Math.max(0,Math.min(stamp/1000,stopUntil)-previousStamp/1000));
  const runningTime=real-frozen;
  const scale=1-(1-FEEL.sinkScale)*(sinkLeft/FEEL.sinkTime)**2;
  sinkLeft=Math.max(0,sinkLeft-runningTime);
  zoomLeft=Math.max(0,zoomLeft-real);
  hurtLeft=Math.max(0,hurtLeft-real);
  hurtOverlay.style.opacity=FEEL.hurtOpacity*(hurtLeft/FEEL.hurtTime)**2;
  if(active){
    const boardTime=Math.min(runningTime,boardingSlow);
    boardingSlow-=boardTime;
    let remaining=(runningTime-boardTime+boardTime*BOARD.slowScale)*scale*timeScale;
    for(let i=0;remaining>0&&i<FLOW.steps&&active;i++){
      const step=Math.min(remaining,VIEW.maxDelta);
      simulate(step);
      remaining-=step;
      dt+=step;
      if(stopUntil>performance.now()/1000) break;
    }
    seaTime=now;
  } else seaTime+=real;
  const title=ui.mode==='title',running=endless.active;
  const special=!!events.activeBoss();
  weather.update(raw,player,special,lowQuality,feel(),disableRain);
  ocean.update(player.x,player.z,seaTime,events.waterStorm(),weather);
  world.update(seaTime,weather.night);
  for(const ship of ships){
    const near=(!running||ship===player||ship.endless)&&Math.hypot(ship.x-player.x,ship.z-player.z)<VIEW.visibleDistance;
    ship.render(seaTime,title?real:dt,near);
    if(near) ship.model.userData.lantern(weather.night);
    if(!title) ship.wake.update(now,near);
    if(active&&ship===player&&player.style.flag&&!player.style.weeklyFlag&&player.deadAt===null&&now>=flagFlameAt){
      const flag=player.model.userData.cloth.find(cloth=>cloth.flag).mesh;
      flag.getWorldPosition(flagPosition);
      vfx.emit('ghost',flagPosition.x,flagPosition.y,flagPosition.z,2);
      flagFlameAt=now+EVENTS.ghost.fireStep;
    }
  }
  positionCamera(title?real:dt,real);
  fleet.render(now,seaTime,dt,weather.night,renderShipDamage);
  if(!title&&player.root.visible) vfx.shipDamage(player,now);
  const nearHarbor=inHarbor(player)||Math.hypot(player.x,player.z)<ENEMIES.zones[0].min+WEATHER.harborPadding;
  audio.setAmbience(special?'storm':nearHarbor?'harbor':weather.wet?'storm':'sea');
  audio.setMusic(title?'title':(endless.active||events.activeBoss())?'event'
    :bossShip&&bossShip.deadAt===null&&Math.hypot(bossShip.x-player.x,bossShip.z-player.z)<MUSIC_BOSS_RANGE?'boss':'sail');
  if(!title){
    enemies.render(now,camera,running);
    monsters.render(now,camera,running);
    renderEvents(dt);
    boarding.render(camera,now);
    economy.render(camera,now);
    vfx.update(dt,camera,real);
    if(active) navigation.measure(now);
    if(active&&!endless.active) navigation.update(now,camera);
    else navigation.hide();
    if(active&&dailyPanel.hidden) minimap.update(stamp,now);
    skillVisual?.update(now,player,skills.effects,lowQuality,feel());
    skillButtons.update(now);
    tutorial.render(now,camera,!endless.active);
    ui.update(now,dt,camera,fps);
  }
  renderLabels(real,player,boarding.target,hudObstacles,viewport,data.settings.textScale);
  // Low quality redraws shadows every second frame; between those the old map still fits the world.
  if(lowQuality&&!disableRain&&(shadowTurn=!shadowTurn)) renderer.shadowMap.needsUpdate=true;
  renderer.render(scene,camera);
}

function teleport(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)) return;
  pilot.reset();
  lastTarget=null;
  lastDamaged=null;
  player.x=x;player.z=z;player.vx=player.vz=0;
  focus.set(x,z);
  player.wake.clear();
}

if(debug){
  window.__game={
    startRace:race.start,raceState:race.state,leaveRace:race.leave,
    scene,
    weather:(seconds,name)=>weather.debugSet(seconds,name),
    state(){
      const {x,z,hp,vx,vz,heading,stats,tier}=player;
      const {index,title,progress,goal,key}=quests.snapshot();
      return {
        player:{x,z,hp,heading,vx,vz,sail:player.sail,maxHp:stats.hp,speed:Math.hypot(vx,vz),cargo:data.cargo.length,cargoMax:stats.cargo,levels:data.levels.slice(),tier},
        gold:data.gold,gems:data.gems,activeShip:data.activeShip,activeInstanceId:data.activeInstanceId,ownedShips:Object.keys(data.fleet),
        shipInstances:structuredClone(Object.values(data.fleet)),escorts:data.escorts.slice(),fleetTech:data.fleetTech,fleetSalvage:data.fleetSalvage,quest:{index,title,progress,goal,key},unlocked:data.unlocked.slice(),
        enemies:enemies.brains.map(({type,level,ship})=>({type,level,x:ship.x,z:ship.z,hp:ship.hp,maxHp:ship.stats.hp,radius:ship.radius,crippled:ship.disabled,dead:ship.deadAt!==null})),fps,
        monsterKills:data.stats.monsters,stats:{...data.stats},tutorial:data.tutorial,
        achievements:{...data.achievements},daily:structuredClone(data.daily),endless:endless.active?{...endless.state(now)}:null,
        monsters:monsters.actors.map(({type,level,x,z,hp,stats,phase,deadAt,zoneIndex})=>({type,level,x,z,hp,maxHp:stats.hp,phase,dead:deadAt!==null,zoneIndex})),
        pickups:economy.chestSites.filter(f=>f.group.visible).map(f=>({type:f.type,x:f.group.position.x,z:f.group.position.z}))
      };
    },
    teleport,
    completeDaily:()=>retention.completeDaily(),
    claimDaily:id=>retention.claim(id),
    unlockAchievement:id=>retention.unlock(id),
    startWeekly(ruleIndex){
      const config=challenge(new Date(),ruleIndex);
      return !!config&&!events.activeBoss()&&endless.start(now,1,true,config);
    },
    weeklyState(){
      const current=challenge();
      return {...data.weekly,current,claimed:claimed(data.weekly,current.week),
        run:player.challenge?{...endless.state(now)}:null};
    },
    startEndless:(wave=1)=>!events.activeBoss()&&endless.start(now,wave,true),
    endEndless:()=>endless.leave(),
    clearEndlessWave(){
      if(!endless.active) return false;
      for(const ship of endless.ships) if(ship.hit(ship.hp,now)) fx.sunk(ship);
      for(const target of endless.targets) if(target.type!=='tentacle') target.hit(target.hp,now);
      return true;
    },
    give(gold,gems=0){economy.credit(Number.isFinite(gold)?Math.max(0,Math.floor(gold)):0,Number.isFinite(gems)?Math.max(0,Math.floor(gems)):0);save();},
    setLevels(levels){economy.setLevels(levels);progress();},
    spawnMonster:(type,level,x,z)=>monsters.spawn(type,level,x,z,now),
    killNearestMonster:()=>monsters.killNearest(now),
    prepareEvent:name=>events.prepare(name,true),
    startEvent(name){
      if(player.deadAt!==null||!events.start(name,now)) return false;
      debugEvent=true;
      const site=events.site();
      if(Math.hypot(player.x-site.x,player.z-site.z)>EVENTS.start){
        const r=Math.hypot(site.x,site.z),offset=EVENTS.start*.63;
        teleport(site.x*(1-offset/r),site.z*(1-offset/r));
      }
      return true;
    },
    repair:()=>economy.repair(),
    useSkill,skillState:()=>Object.fromEntries(Object.keys(SKILLS.list).map(id=>[id,{left:skills.left(id,now),active:skills.active(id,now)}])),
    setCrew(level){data.crew=cleanCrew(Object.fromEntries(crewIds.map(id=>[id,level])));save();},
    finishEvent:()=>events.finish(now),
    eventState:()=>events.state(now),
    setQuest(index){
      if(!Number.isSafeInteger(index)||index<0) return false;
      data.quest.index=index;
      data.quest.progress=0;
      delete data.quest.legacy;
      victoryAt=Infinity;
      if(index<QUESTS.length) data.victorySeen=false;
      progress();
      return true;
    },
    damagePlayer(amount){
      if(!Number.isFinite(amount)) return false;
      const hit=player.hit(amount,now);
      if(hit) save();
      return hit;
    },
    damageNearest(fraction){
      if(!Number.isFinite(fraction)||fraction<=0) return false;
      let nearest=null,range=Infinity;
      for(const {ship} of enemies.brains){
        if(ship.deadAt!==null||ship.disabled) continue;
        const d=Math.hypot(ship.x-player.x,ship.z-player.z);
        if(d<range){range=d;nearest=ship;}
      }
      return nearest?.hit(nearest.stats.hp*fraction,now)??false;
    },
    timeScale(value){if(Number.isFinite(value)) timeScale=Math.min(FLOW.debugScale,Math.max(0,value));},
    upgrade:i=>economy.upgrade(i),unlockGate:()=>gates.unlock(),
    buyShip:type=>!!economy.buyShip(type),switchShip:economy.switchShip,isAutopilot,assignEscort:fleet.assign,upgradeFleet:fleet.upgrade,
    steer(heading,throttle=1){
      if(heading==null){debugSteering=null;joystick.setEnabled(active&&!document.hidden);return;}
      if(race.ship){debugSteering={heading,throttle};return;}
      const sail=SAIL.speeds.findIndex(speed=>throttle>=speed);
      if(sail!==player.sail){player.setSail(sail);joystick.updateSails();}
      pilot.stop();
      debugSteering={heading,throttle:Math.min(throttle,SAIL.speeds[sail]),anchored:sail===SAIL.anchor,align:true};
    },
    skipTitle:ui.skipTitle,resetSave:restart
  };
  ui.skipTitle();
}
if(raceInvite) ui.whenTitle(()=>race.invite(raceInvite));
resize();
new ResizeObserver(resize).observe(surface);
renderer.setAnimationLoop(frame);

