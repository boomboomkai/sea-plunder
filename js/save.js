import { SAVE, AUDIO, PLAYER, TUTORIAL, UI, QUESTS, EVENT_KEYS, SETTINGS, ACHIEVEMENTS, DAILY, LEGACY_SHIPS, FLEET, FLEET_ORDERS, PAINT, fleetTypes, escortSlots, FLEET_TACTICS } from './config.js';
import { decodeExploration,encodeExploration } from './exploration.js';

export const validLevel=value=>Math.min(PLAYER.maxLevel,Math.max(1,Math.floor(Number(value)||1)));
const number=(value,fallback=0)=>Number.isFinite(value)&&value>=0?Math.min(value,Number.MAX_SAFE_INTEGER):fallback;
const int=value=>Math.floor(number(value));
const volume=(value,fallback)=>Math.min(1,number(value,fallback));

const statKeys=['boarded','earned','sunk','monsters','pickup','unloadCrates','merchant','sloop','galleon',
  'kraken','serpent','behemoth','dailyGold','flawless','bestWave'];
const days=value=>Number.isSafeInteger(value)?value:-1;

const cleanLevels=levels=>Array.from(PLAYER.baseCosts,(_,i)=>validLevel(levels?.[i]));

export function cleanSave(raw={}) {
  const oldLevels=cleanLevels(raw.levels);
  const oldTotal=oldLevels.reduce((sum,level)=>sum+level-1,0);
  const oldTier=Number.isInteger(raw.tier)?Math.max(0,Math.min(LEGACY_SHIPS.length-1,raw.tier)):
    PLAYER.tierLevels.filter(level=>oldTotal>=level).length;
  const legacyShip=LEGACY_SHIPS[oldTier];
  const fleet={};
  for(const id of fleetTypes){
    const spec=FLEET[id];
    if(id!=='sloop'&&(raw.fleet?!Object.hasOwn(raw.fleet,id):id==='brig'||spec.tier>FLEET[legacyShip].tier)) continue;
    const record=raw.fleet?.[id];
    fleet[id]={
      levels:cleanLevels(raw.fleet?record?.levels:id===legacyShip?oldLevels:null),
      paint:Object.fromEntries(Object.entries(PAINT).flatMap(([zone,{colors}])=>{
        const swatch=record?.paint?.[zone];
        return Number.isInteger(swatch)&&colors[swatch]?[[zone,swatch]]:[];
      }))
    };
  }
  const activeShip=raw.fleet?(Object.hasOwn(fleet,raw.activeShip)?raw.activeShip:'sloop'):legacyShip;
  const fleetTech=Math.min(FLEET_ORDERS.prices.length,int(raw.fleetTech));
  const slots=escortSlots({fleet,fleetTech});
  const assigned=new Set();
  const escorts=Array.from({length:slots},(_,slot)=>{
    const id=Array.isArray(raw.escorts)?raw.escorts[slot]:null;
    if(typeof id!=='string'||id===activeShip||!Object.hasOwn(fleet,id)||assigned.has(id)) return null;
    assigned.add(id);
    return id;
  });
  const time=number(raw.stats?.time);
  const escortRecovery=Object.fromEntries(fleetTypes.flatMap(id=>{
    const ready=number(raw.escortRecovery?.[id]);
    return Object.hasOwn(fleet,id)&&ready>time?[[id,Math.min(ready,time+FLEET_ORDERS.respawn)]]:[];
  }));
  const levels=fleet[activeShip].levels;
  const limit=FLEET[activeShip].cargo+(levels[2]-1)*PLAYER.cargoStep;
  const quest={...raw.quest,index:int(raw.quest?.index),progress:int(raw.quest?.progress)};
  if(raw.quest?.legacy) quest.legacy=Array.from({length:QUESTS.length},(_,i)=>int(raw.quest.legacy[i]));
  return {
    ...raw, version:SAVE.version, gold:int(raw.gold), gems:int(raw.gems), fleet, activeShip, levels, fleetTech, escorts, escortRecovery,
    fleetFormation:raw.fleetFormation==='line'?'line':'v',
    fleetTactic:FLEET_TACTICS.includes(raw.fleetTactic)?raw.fleetTactic:'surround',
    cargo:Array.isArray(raw.cargo)?raw.cargo.slice(0,limit).map(int).filter(Boolean):[],
    unlocked:[raw.unlocked?.[0]===true,raw.unlocked?.[0]===true&&raw.unlocked?.[1]===true],
    quest,
    exploration:encodeExploration(decodeExploration(raw.exploration)),
    eventClears:Object.fromEntries(EVENT_KEYS.flatMap(key=>Number.isFinite(raw.eventClears?.[key])?[[key,number(raw.eventClears[key])]]:[])),
    bossDefeated:raw.bossDefeated===true, victorySeen:raw.victorySeen===true, tutorial:Math.min(TUTORIAL.done,int(raw.tutorial)),
    upgradeHintSeen:raw.upgradeHintSeen===true||raw.tutorial>=TUTORIAL.done,
    upgradeHintElapsed:Math.min(UI.upgradeHintTime,number(raw.upgradeHintElapsed)),
    stats:{...raw.stats,time,...Object.fromEntries(statKeys.map(key=>[key,int(raw.stats?.[key])]))},
    achievements:Object.fromEntries(ACHIEVEMENTS.filter(({id})=>raw.achievements?.[id]===true).map(({id})=>[id,true])),
    daily:{
      day:days(raw.daily?.day),loginClaimed:days(raw.daily?.loginClaimed),
      streak:Math.min(DAILY.login.length,int(raw.daily?.streak)),bonus:raw.daily?.bonus===true,
      tasks:Array.isArray(raw.daily?.tasks)?DAILY.pool.flatMap(({id})=>{
        const task=raw.daily.tasks.find(entry=>entry?.id===id&&int(entry.goal)>0);
        return task?[{id,goal:int(task.goal),base:int(task.base),gold:int(task.gold),gems:int(task.gems),claimed:task.claimed===true}]:[];
      }).slice(0,DAILY.count):[]
    },
    settings:{
      ...raw.settings,
      controlMode:raw.settings?.controlMode==='joystick'?'joystick':SETTINGS.controlMode,
      quality:['auto','high','low'].includes(raw.settings?.quality)?raw.settings.quality:SETTINGS.quality,
      sensitivity:Math.max(SETTINGS.minSensitivity,Math.min(SETTINGS.maxSensitivity,number(raw.settings?.sensitivity,SETTINGS.sensitivity))),
      shake:typeof raw.settings?.shake==='boolean'?raw.settings.shake:SETTINGS.shake,
      showFps:typeof raw.settings?.showFps==='boolean'?raw.settings.showFps:SETTINGS.showFps,
      master:volume(raw.settings?.master,AUDIO.master),sfx:volume(raw.settings?.sfx,AUDIO.sfx),music:volume(raw.settings?.music,AUDIO.music),
      muted:raw.settings?.muted===true,sfxOn:raw.settings?.sfxOn!==false,musicOn:raw.settings?.musicOn!==false
    }
  };
}

function migrateV1(raw){
  const data=cleanSave(raw),{levels,unlocked,quest}=data;
  const oldIndex=quest.index, oldProgress=quest.progress;
  const proven=(index,goal)=>oldIndex>index?goal:oldIndex===index?Math.min(oldProgress,goal):0;
  // Resume at the first unproven v2 objective. Credit only evidence recorded by v1:
  // barrels + chests, unload gold, merchant/sloop/galleon boardings and best batch;
  // levels prove upgrades, cargo and cannon, and the gate flag proves Q6.
  // Keep later partial credit until that quest starts. Q9 is always new territory.
  const legacy=[
    proven(0,3)+proven(8,2),proven(2,60),levels.reduce((n,lv)=>n+lv-1,0),
    proven(1,2)+proven(4,5),levels[2],Number(unlocked[0]),levels[1],
    proven(7,3),0,proven(9,400),proven(11,1)
  ];
  quest.index=QUESTS.findIndex(([, ,goal],i)=>(legacy[i]??0)<goal);
  quest.progress=legacy[quest.index]??0;
  quest.legacy=legacy.map((count,i)=>i>quest.index?count:0);
  data.victorySeen=false;
  return data;
}

export function loadSave() {
  try {
    const raw=JSON.parse(localStorage.getItem(SAVE.key));
    if(raw?.version===SAVE.version) return cleanSave(raw);
    if(raw?.version===2||raw?.version===3||raw?.version===4) return cleanSave(raw);
    if(raw?.version===1) return migrateV1(raw);
  } catch { /* Storage can be disabled or the record can be corrupt. */ }
  return null;
}

export function writeSave(state) {
  const {levels,tier,...record}=state;
  try { localStorage.setItem(SAVE.key,JSON.stringify(record)); return true; }
  catch { return false; }
}

export function eraseSave() {
  try { localStorage.removeItem(SAVE.key); return true; }
  catch { return false; }
}

