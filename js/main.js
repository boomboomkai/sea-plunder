import * as THREE from 'three';
import { VIEW, WATER, WORLD, PLAYER, UI, ENEMIES, PORT, QUALITY, FLOW, SAVE, FX, BOARD, TUTORIAL } from './config.js';
import { createOcean } from './ocean.js';
import { createWorld,collisionCircles } from './world.js';
import { Ship,resolveCollisions } from './ship.js';
import { createJoystick } from './joystick.js';
import { createEnemies } from './enemies.js';
import { createCombat } from './combat.js';
import { createVfx,createWake } from './vfx.js';
import { createEconomy,playerStats } from './economy.js';
import { createBoarding } from './boarding.js';
import { createGates,createQuests } from './quests.js';
import { createNavigation } from './navigation.js';
import { createAudio } from './audio.js';
import { cleanSave,loadSave,writeSave,eraseSave } from './save.js';
import { createUI } from './ui.js';

const get=id=>document.getElementById(id);
const canvas=get('sea'),overlay=get('labels');
const debug=new URLSearchParams(location.search).get('debug')==='1';
const previous=loadSave(),data=previous??cleanSave();
const audio=createAudio(data.settings);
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
scene.add(sun,sun.target,new THREE.HemisphereLight(0xf0ffff,0x77a6aa,VIEW.ambient));

const ocean=createOcean(scene,collisionCircles),world=createWorld(scene);
const player=new Ship(scene,{x:WORLD.start[0],z:WORLD.start[1],heading:WORLD.startHeading,stats:playerStats(data.levels),isPlayer:true});
const vfx=createVfx(scene,overlay);
const enemies=createEnemies(scene,overlay,player,collisionCircles,vfx,data.unlocked);
const ships=[player,...enemies.ships];
const focus=new THREE.Vector2(player.x,player.z);
let active=false,started=false,saving=true,now=0,seaTime=0,lastFrame,fps=60,lastSave=0;
let timeScale=1,height=VIEW.height,slow=0,lowQuality=null,adaptive=false,zoomEnd=0,boardingPulse=0,boardingSlow=0,bossSpawned=false,victoryAt=Infinity;

function save(){
  if(!started||!saving) return;
  const pending=economy.pendingCargo;
  writeSave(pending.length?{...data,cargo:[...pending,...data.cargo]}:data);
  lastSave=now;
}

function progress(type,value){
  if(type==='barrel'&&data.tutorial===TUTORIAL.sail) data.tutorial=TUTORIAL.combat;
  if(type==='unload'&&data.tutorial<TUTORIAL.upgrade){
    data.tutorial=data.upgradeHintSeen?TUTORIAL.done:TUTORIAL.upgrade;
  }
  quests.event(type,value);
  save();
}
function bossDown(){
  if(data.bossDefeated) return;
  data.bossDefeated=true;
  if(player.deadAt===null) player.hp=player.stats.hp;
  victoryAt=now+PORT.evolution;
  progress('boss',1);
}
const fx={
  time:()=>now,save,event:progress,sound:audio.play,
  toast:text=>ui.toast(text,now),yard:()=>ui.yard(now),
  hurt:()=>ui.hurt(),goldGained:()=>ui.goldGained(),
  evolve(){
    zoomEnd=now+PORT.evolution;
    ui.evolution(now);
    vfx.shake(FX.shakeHurt);
    vfx.emit('evolution',player.x,player.root.position.y+1.2,player.z);
    audio.play('evolution');
  },
  sunk(ship){
    if(ship!==player) return;
    economy.onDeath(now);
    audio.play('sink');
    vfx.emit('splash',player.x,player.root.position.y,player.z);
    ui.toast('船艦沉沒！一半貨物散落海面',now);
  },
  boarded(type,level){
    data.stats.boarded++;
    data.stats.sunk++;
    if(data.tutorial<TUTORIAL.unload) data.tutorial=TUTORIAL.unload;
    boardingPulse=BOARD.zoomTime;
    boardingSlow=BOARD.slowTime;
    const names={merchant:'商船',sloop:'海盜船',galleon:'皇家戰艦',boss:'黑潮女王號'};
    ui.toast(`已登船掠奪 ${names[type]}・${level} 級`,now);
    if(type==='boss'){
      quests.event('galleon',1);
      bossDown();
    } else progress(type,1);
  },
  enemySunk(type){
    data.stats.sunk++;
    if(type==='boss') bossDown();
    else save();
  }
};
const economy=createEconomy(scene,overlay,player,data,world.floats,vfx,fx);
const quests=createQuests(data,reward=>{
  economy.credit(reward.gold,reward.gems);
  ui.reward(reward);
  audio.play('quest');
});
const gates=createGates(scene,player,data,fx);
const navigation=createNavigation(get('navigation'),get('nav-bounds'),player,enemies.brains,quests,gates,economy,data);
const boarding=createBoarding(scene,overlay,player,enemies.brains,economy,vfx,fx);
const combat=createCombat(scene,player,vfx,fx,data.unlocked);
let autopilot=null;
const joystick=createJoystick(canvas,get('stick'),()=>{
  if(data.tutorial===TUTORIAL.sail){data.tutorial=TUTORIAL.combat;save();}
});
function wireShip(ship){
  ship.wake=createWake(scene,ship);
  ship.onCollide=impact=>{
    const d=Math.hypot(ship.x-player.x,ship.z-player.z);
    if(impact>FLOW.thudMin&&d<VIEW.visibleDistance) audio.play('collide',d,Math.min(1,impact/FLOW.thudMax));
  };
}
for(const ship of ships) wireShip(ship);
function spawnBoss(){
  if(!bossSpawned&&data.unlocked[1]&&!data.bossDefeated&&quests.snapshot().key==='boss'){
    bossSpawned=true;
    const boss=enemies.spawnBoss();
    wireShip(boss);
    ships.push(boss);
    ui.toast('黑潮女王號出現在王冠深海！',now);
  }
}

function restart(){
  saving=false;
  if(eraseSave()) location.reload();
  else {
    saving=true;
    if(ui.mode==='play') ui.toast('無法清除航行紀錄',now);
    else get('restart-content').querySelector('p').textContent='無法清除航行紀錄。請確認瀏覽器允許本機儲存。';
  }
}
const ui=createUI(data,player,quests,gates,{
  enabled(value){active=value;joystick.setEnabled(value&&!document.hidden);if(!value) navigation.hide();},
  start(){
    started=true;
    quests.event();
    spawnBoss();
    save();
    if(data.bossDefeated&&!data.victorySeen) ui.victory();
  },
  click:()=>audio.play('click'),upgrade:economy.upgrade,save,restart,
  settings(){audio.sync();save();}
},!!previous);
economy.setLevels(data.levels,false);
joystick.setEnabled(false);
window.addEventListener('pointerdown',audio.unlock,{passive:true});
window.addEventListener('keydown',audio.unlock);
document.addEventListener('visibilitychange',()=>{
  lastFrame=undefined;
  joystick.setEnabled(active&&!document.hidden);
  audio.setHidden(document.hidden);
  if(document.hidden) save();
});
window.addEventListener('pagehide',save);

function setQuality(value){
  if(value===lowQuality) return;
  lowQuality=value;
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
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  height=camera.aspect<1?VIEW.portraitHeight:VIEW.height;
  setQuality(adaptive||innerWidth<QUALITY.width);
  renderer.setPixelRatio(Math.min(devicePixelRatio,lowQuality?QUALITY.dpr:VIEW.dpr));
  renderer.setSize(innerWidth,innerHeight,false);
}
function positionCamera(dt){
  if(ui.mode==='title'){
    const angle=seaTime*FLOW.orbit;
    const h=height*.71;
    camera.position.set(Math.sin(angle)*FLOW.orbitRadius,h,Math.cos(angle)*FLOW.orbitRadius);
    camera.lookAt(WORLD.home[0]*.42,0,WORLD.home[1]*.42);
  } else {
    const shift=1-Math.exp(-dt*VIEW.follow);
    focus.x+=(player.x-focus.x)*shift;
    focus.y+=(player.z-focus.y)*shift;
    const shake=vfx.cameraOffset(now,dt);
    const pulse=Math.sin(Math.PI*Math.max(0,(zoomEnd-now)/PORT.evolution))*FLOW.zoom;
    const boardZoom=Math.sin(Math.PI*boardingPulse/BOARD.zoomTime)*BOARD.zoom;
    const h=height*(1-Math.max(pulse,boardZoom));
    camera.position.set(focus.x+shake[0],h+shake[1],focus.y+h);
    camera.lookAt(focus.x,0,focus.y);
  }
  camera.updateMatrixWorld();
  sun.target.position.set(focus.x,0,focus.y);
  sun.position.fromArray(VIEW.sun).add(sun.target.position);
}
function simulate(dt){
  now+=dt;
  data.stats.time+=dt;
  spawnBoss();
  if(player.deadAt!==null&&now-player.deadAt>=PLAYER.respawn){
    player.reset(...WORLD.start,WORLD.startHeading);
    player.wake.clear();
    focus.set(player.x,player.z);
    ui.toast('船艦沉沒！一半貨物散落海面',now);
  }
  player.move(autopilot??joystick.read(),dt);
  enemies.step(now,dt);
  resolveCollisions(ships,collisionCircles);
  enemies.constrain();
  gates.step(now,dt);
  combat.update(ships,now);
  boarding.step(now,dt);
  economy.step(now,dt);
  if(data.tutorial===TUTORIAL.combat){
    for(const ai of enemies.brains){
      if(ai.type==='merchant'&&ai.ship.disabled&&ai.ship.deadAt===null&&Math.hypot(ai.ship.x-player.x,ai.ship.z-player.z)<ENEMIES.labelRange){
        data.tutorial=TUTORIAL.board;
        save();
        break;
      }
    }
  }
  if(data.tutorial===TUTORIAL.upgrade){
    data.upgradeHintElapsed=Math.min(UI.upgradeHintTime,data.upgradeHintElapsed+dt);
    if(data.upgradeHintElapsed>=UI.upgradeHintTime){
      data.tutorial=TUTORIAL.done;
      data.upgradeHintSeen=true;
      save();
    }
  }
  if(data.bossDefeated&&!data.victorySeen&&now>=victoryAt&&player.deadAt===null){
    victoryAt=Infinity;
    player.hp=player.stats.hp;
    ui.victory();
  }
  if(now-lastSave>=SAVE.interval) save();
}
function frame(stamp){
  if(document.hidden) return;
  const raw=lastFrame===undefined?0:(stamp-lastFrame)/1000;
  lastFrame=stamp;
  const real=Math.min(raw,VIEW.maxDelta);
  if(raw>0&&raw<1){
    fps+=(1/raw-fps)*(1-Math.exp(-raw*UI.fpsEase));
    slow=fps<QUALITY.fps?slow+raw:0;
    if(slow>=QUALITY.duration&&!adaptive){adaptive=true;resize();}
  }
  if(!active&&ui.mode!=='title') return;
  let dt=0;
  if(active){
    const slowReal=Math.min(real,boardingSlow);
    boardingSlow-=slowReal;
    boardingPulse=Math.max(0,boardingPulse-real);
    let remaining=(real-slowReal+slowReal*BOARD.slowScale)*timeScale;
    for(let i=0;remaining>0&&i<FLOW.steps&&active;i++){
      const step=Math.min(remaining,VIEW.maxDelta);
      simulate(step);
      remaining-=step;
      dt+=step;
    }
    seaTime=now;
  } else seaTime+=real;
  const title=ui.mode==='title';
  ocean.update(player.x,player.z,seaTime);
  world.update(seaTime);
  for(const ship of ships){
    const near=Math.hypot(ship.x-player.x,ship.z-player.z)<VIEW.visibleDistance;
    ship.render(seaTime,title?real:dt,near);
    if(!title) ship.wake.update(now,near);
  }
  positionCamera(title?real:dt);
  if(!title){
    enemies.render(now,camera);
    boarding.render(camera,now);
    economy.render(camera,now);
    vfx.update(dt,camera);
    if(active) navigation.update(now,camera);
    ui.update(now,dt,camera,fps);
  }
  renderer.render(scene,camera);
}

if(debug){
  window.__game={
    state(){
      const {x,z,hp,vx,vz,stats,tier}=player;
      const {index,title,progress,goal}=quests.snapshot();
      return {
        player:{x,z,hp,maxHp:stats.hp,speed:Math.hypot(vx,vz),cargo:data.cargo.length,cargoMax:stats.cargo,levels:data.levels.slice(),tier},
        gold:data.gold,gems:data.gems,quest:{index,title,progress,goal},unlocked:data.unlocked.slice(),
        enemies:enemies.brains.map(({type,level,ship})=>({type,level,x:ship.x,z:ship.z,hp:ship.hp,maxHp:ship.stats.hp,crippled:ship.disabled,dead:ship.deadAt!==null})),fps,
        pickups:economy.chestSites.filter(f=>f.group.visible).map(f=>({type:f.type,x:f.group.position.x,z:f.group.position.z}))
      };
    },
    teleport(x,z){
      if(!Number.isFinite(x)||!Number.isFinite(z)) return;
      player.x=x;player.z=z;player.vx=player.vz=0;
      focus.set(x,z);
      player.wake.clear();
    },
    give(gold,gems=0){economy.credit(Number.isFinite(gold)?Math.max(0,Math.floor(gold)):0,Number.isFinite(gems)?Math.max(0,Math.floor(gems)):0);save();},
    setLevels(levels){economy.setLevels(levels);progress();},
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
    steer(heading,throttle=1){autopilot=heading==null?null:{heading,throttle};},
    skipTitle:ui.skipTitle,resetSave:restart
  };
  get('fps').hidden=false;
  ui.skipTitle();
}
resize();
window.addEventListener('resize',resize);
renderer.setAnimationLoop(frame);

