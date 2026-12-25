import { cleanWeekly } from './weekly.js';
import { cleanCrew } from './crew.js';
import { cleanCodex } from './codex.js';
import { RACE, SAVE, AUDIO, PLAYER, TUTORIAL, QUESTS, EVENT_KEYS, SETTINGS, TEXT_SCALES, ACHIEVEMENTS, DAILY, LEGACY_SHIPS, FLEET, FLEET_ORDERS, PAINT, fleetTypes, escortSlots, FLEET_TACTICS } from './config.js';
import { decodeExploration,encodeExploration } from './exploration.js';
import { curveCost,playerStats,shipRank,STAT_BANDS,levelList,makeShipInstance } from './progression.js';

const number=(value,fallback=0)=>Number.isFinite(value)&&value>=0?Math.min(value,Number.MAX_SAFE_INTEGER):fallback;
const int=value=>Math.floor(number(value));
const volume=(value,fallback)=>Math.min(1,number(value,fallback));

const statKeys=['boarded','earned','sunk','monsters','pickup','unloadCrates','merchant','sloop','galleon',
  'kraken','serpent','behemoth','dailyGold','flawless','bestWave'];
const days=value=>Number.isSafeInteger(value)?value:-1;

function loginHistory(daily,streak){
  const valid=day=>Number.isInteger(day)&&day>=1&&day<=streak;
  if(Array.isArray(daily?.loginDays)) return [...new Set(daily.loginDays.filter(valid))];
  // Older saves prove only the most recent claim in the current cycle.
  const claimed=days(daily?.loginClaimed),day=days(daily?.day);
  if(claimed<0) return [];
  if(claimed===day&&valid(streak)) return [streak];
  if(claimed===day-1&&valid(streak-1)) return [streak-1];
  return [];
}

const legacyLevels=levels=>Array.from(PLAYER.baseCosts,(_,i)=>Math.min(20,Math.max(1,Math.floor(Number(levels?.[i])||1))));
const statKeysBySlot=['hp','damage','cargo','speed'];

function migrateEquipment(id,source){
  const ship=FLEET[FLEET[id].rankAs??id], base=[ship.hp,PLAYER.damage,ship.cargo,ship.speed];
  const oldStat=(index,level)=>[
    Math.round(base[0]*PLAYER.hpGrowth**(level-1)),Math.round(base[1]*PLAYER.damageGrowth**(level-1)),
    base[2]+PLAYER.cargoStep*(level-1),base[3]+PLAYER.speedStep*(level-1)
  ][index];
  let refund=0;
  const levels=legacyLevels(source).map((oldLevel,index)=>{
    const key=statKeysBySlot[index], target=oldStat(index,oldLevel);
    const start=shipRank(id,1)-1, band=STAT_BANDS.slice(start,start+PLAYER.maxLevel);
    for(let level=2;level<=oldLevel;level++){
      if(oldStat(index,level)>band.at(-1)[key]) refund+=curveCost(index,level-1);
    }
    let closest=0;
    for(let i=1;i<band.length;i++){
      if(Math.abs(band[i][key]-target)<Math.abs(band[closest][key]-target)) closest=i;
    }
    return closest+1;
  });
  return {levels,refund};
}

import { cleanNick } from './raceOnline.js';
import { courses } from './raceCourses.js';
import { weekFrom,weekId,weeklyCourse } from './raceWeekly.js';

function cleanRace(raw){
  const race={best:{},medals:{},nick:'',week:null,prior:null,paid:null};
  const nick=typeof raw?.nick==='string'?raw.nick.trim():'';
  if(cleanNick(nick)===nick) race.nick=nick;
  const week=value=>Number.isSafeInteger(value)&&weekFrom(weekId(value))!==null?value:null;
  function best(record,gates){
    if(!record||!Number.isSafeInteger(record.ms)||record.ms<=0) return null;
    const {ms,splits}=record;
    return Array.isArray(splits)&&splits.length===gates.length&&splits.at(-1)===ms&&
      Array.from(splits).every((v,i)=>Number.isSafeInteger(v)&&v>(splits[i-1]??0))?{ms,splits:[...splits]}:null;
  }
  // Weekly race: this week's record, the week still waiting for its prize, and the last week that paid gold.
  const id=week(raw?.week?.id),record=id===null?null:best(raw.week,weeklyCourse(id).gates);
  if(record) race.week={id,...record};
  race.prior=week(raw?.prior);race.paid=week(raw?.paid);
  for(const {id,gates} of courses){
    const record=best(raw?.best?.[id],gates),m=raw?.medals?.[id];
    if(Number.isInteger(m)&&m>=0&&m<=3) race.medals[id]=m;
    if(record) race.best[id]=record;
  }
  return race;
}

export function cleanSave(raw={}) {
  const upgrading=raw.version<6||raw.version===undefined;
  const instances=[7,8,9,SAVE.version].includes(raw.version);
  const oldLevels=legacyLevels(raw.levels);
  const oldTotal=oldLevels.reduce((sum,level)=>sum+level-1,0);
  const oldTier=Number.isInteger(raw.tier)?Math.max(0,Math.min(LEGACY_SHIPS.length-1,raw.tier)):
    PLAYER.tierLevels.filter(level=>oldTotal>=level).length;
  const legacyShip=LEGACY_SHIPS[oldTier];
  const fleet={};
  let gold=int(raw.gold);
  const legacyStarter=[0,0,0,0];
  const cleanPaint=record=>Object.fromEntries(Object.entries(PAINT).flatMap(([zone,{colors}])=>{
    const swatch=record?.paint?.[zone];
    return Number.isInteger(swatch)&&colors[swatch]?[[zone,swatch]]:[];
  }));
  if(instances){
    for(const [id,record] of Object.entries(raw.fleet??{})){
      const type=record?.type;
      if(!Object.hasOwn(FLEET,type)) continue;
      if(id!==type){
        const number=Number(id.slice(type.length+1));
        if(!Number.isSafeInteger(number)||number<2||id!==type+'-'+number) continue;
      }
      const cargo=Array.isArray(record.cargo)?record.cargo:[];
      fleet[id]=makeShipInstance(type,id,record.levels,cleanPaint(record),record.hp,cargo,record.name);
    }
  } else {
    for(const id of fleetTypes){
      const spec=FLEET[id];
      if(id!=='sloop'&&(raw.fleet?!Object.hasOwn(raw.fleet,id):!LEGACY_SHIPS.includes(id)||spec.tier>FLEET[legacyShip].tier)) continue;
      const record=raw.fleet?.[id];
      const source=raw.fleet?record?.levels:id===legacyShip?oldLevels:null;
      const equipment=upgrading?migrateEquipment(id,source):{levels:source,refund:0};
      gold+=equipment.refund;
      if(upgrading) legacyLevels(source).forEach((level,index)=>{legacyStarter[index]=Math.max(legacyStarter[index],level);});
      fleet[id]=makeShipInstance(id,id,equipment.levels,cleanPaint(record),
        raw.escortRecovery?.[id]>number(raw.stats?.time)?0:record?.hp);
    }
  }
  if(!Object.keys(fleet).length) fleet.sloop=makeShipInstance('sloop','sloop');
  const requested=instances?raw.activeInstanceId:raw.fleet?raw.activeShip:legacyShip;
  const activeInstanceId=Object.hasOwn(fleet,requested)?requested:Object.keys(fleet)[0];
  const {type:activeShip,levels}=fleet[activeInstanceId];
  const fleetTech=Math.min(FLEET_ORDERS.prices.length,int(raw.fleetTech));
  const slots=escortSlots({fleet,fleetTech});
  const assigned=new Set();
  const escorts=Array.from({length:slots},(_,slot)=>{
    const id=Array.isArray(raw.escorts)?raw.escorts[slot]:null;
    if(typeof id!=='string'||id===activeInstanceId||!Object.hasOwn(fleet,id)||assigned.has(id)) return null;
    assigned.add(id);
    return id;
  });
  const time=number(raw.stats?.time);
  const limit=upgrading?Math.max(playerStats(levels,activeShip).cargo,FLEET[FLEET[activeShip].rankAs??activeShip].cargo+
    (legacyLevels(raw.fleet?raw.fleet[activeShip]?.levels:oldLevels)[2]-1)*PLAYER.cargoStep):Infinity;
  const quest={...raw.quest,index:int(raw.quest?.index),progress:int(raw.quest?.progress)};
  if(raw.quest?.legacy) quest.legacy=Array.from({length:QUESTS.length},(_,i)=>int(raw.quest.legacy[i]));
  if(upgrading){
    for(const [index,slot] of [[4,2],[6,1]]){
      if(quest.index>index||legacyStarter[slot]<=1) continue;
      quest.legacy??=Array(QUESTS.length).fill(0);
      quest.legacy[index]=Math.max(quest.legacy[index],Math.min(4,legacyStarter[slot]));
    }
  }
  const {activeShip:oldActive,levels:oldEquipment,escortRecovery,tier,...rest}=raw;
  return {
    ...rest,
    get activeShip(){return this.fleet[this.activeInstanceId].type;},
    get levels(){return levelList(this.fleet[this.activeInstanceId].levels);}, version:SAVE.version, gold:int(gold), gems:int(raw.gems), fleet, activeInstanceId, fleetTech, escorts,
    fleetFormation:raw.fleetFormation==='line'?'line':'v',
    fleetTactic:FLEET_TACTICS.includes(raw.fleetTactic)?raw.fleetTactic:'surround',
    fleetSalvage:raw.fleetSalvage!==false,
    cargo:Array.isArray(raw.cargo)?raw.cargo.slice(0,limit).map(int).filter(Boolean):[],
    unlocked:[raw.unlocked?.[0]===true,raw.unlocked?.[0]===true&&raw.unlocked?.[1]===true],
    quest,
    exploration:encodeExploration(decodeExploration(raw.exploration)),
    eventClears:Object.fromEntries(EVENT_KEYS.flatMap(key=>Number.isFinite(raw.eventClears?.[key])?[[key,number(raw.eventClears[key])]]:[])),
    bossDefeated:raw.bossDefeated===true, victorySeen:raw.victorySeen===true, tutorial:Math.min(TUTORIAL.done,int(raw.tutorial)),
    upgradeHintSeen:raw.upgradeHintSeen===true||raw.tutorial>=TUTORIAL.done,
    stats:{...raw.stats,time,...Object.fromEntries(statKeys.map(key=>[key,int(raw.stats?.[key])]))},
    achievements:Object.fromEntries(ACHIEVEMENTS.filter(({id})=>raw.achievements?.[id]===true).map(({id})=>[id,true])),
    race:cleanRace(raw.race),weekly:cleanWeekly(raw.weekly),crew:cleanCrew(raw.crew),codex:cleanCodex(raw),
    daily:{
      day:days(raw.daily?.day),loginClaimed:days(raw.daily?.loginClaimed),
      streak:Math.min(DAILY.login.length,int(raw.daily?.streak)),bonus:raw.daily?.bonus===true,
      loginDays:loginHistory(raw.daily,Math.min(DAILY.login.length,int(raw.daily?.streak))),
      tasks:Array.isArray(raw.daily?.tasks)?DAILY.pool.flatMap(({id})=>{
        const task=raw.daily.tasks.find(entry=>entry?.id===id&&int(entry.goal)>0);
        return task?[{id,goal:int(task.goal),base:int(task.base),gold:int(task.gold),gems:int(task.gems),claimed:task.claimed===true}]:[];
      }).slice(0,DAILY.count):[]
    },
    settings:{
      ...raw.settings,raceGhost:raw.settings?.raceGhost===false?'off':Object.hasOwn(RACE.ghosts,raw.settings?.raceGhost)?raw.settings.raceGhost:'own',
      textScale:TEXT_SCALES.includes(raw.settings?.textScale)?raw.settings.textScale:SETTINGS.textScale,
      colorBlind:typeof raw.settings?.colorBlind==='boolean'?raw.settings.colorBlind:SETTINGS.colorBlind,
      controlMode:raw.settings?.controlMode==='joystick'?'joystick':SETTINGS.controlMode,
      drawerOpen:typeof raw.settings?.drawerOpen==='boolean'?raw.settings.drawerOpen:SETTINGS.drawerOpen,
      guideOpen:typeof raw.settings?.guideOpen==='boolean'?raw.settings.guideOpen:SETTINGS.guideOpen,
      quality:['auto','high','low'].includes(raw.settings?.quality)?raw.settings.quality:SETTINGS.quality,
      sensitivity:Math.max(SETTINGS.minSensitivity,Math.min(SETTINGS.maxSensitivity,number(raw.settings?.sensitivity,SETTINGS.sensitivity))),
      shake:typeof raw.settings?.shake==='boolean'?raw.settings.shake:SETTINGS.shake,
      haptics:typeof raw.settings?.haptics==='boolean'?raw.settings.haptics:SETTINGS.haptics,
      showFps:typeof raw.settings?.showFps==='boolean'?raw.settings.showFps:SETTINGS.showFps,
      master:volume(raw.settings?.master,AUDIO.master),sfx:volume(raw.settings?.sfx,AUDIO.sfx),music:volume(raw.settings?.music,AUDIO.music),
      muted:raw.settings?.muted===true,sfxOn:raw.settings?.sfxOn!==false,musicOn:raw.settings?.musicOn!==false
    }
  };
}

function migrateV1(raw){
  const data=cleanSave(raw),{unlocked,quest}=data;
  const levels=legacyLevels(raw.levels);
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
  quest.legacy=legacy.map((count,i)=>i>=quest.index?count:0);
  data.victorySeen=false;
  return data;
}

export function parseSave(raw) {
  if(!Number.isInteger(raw?.version)||raw.version<1||raw.version>SAVE.version) return null;
  return raw.version===1?migrateV1(raw):cleanSave(raw);
}

export function loadSave() {
  try { return parseSave(JSON.parse(localStorage.getItem(SAVE.key))); }
  catch { return null; /* Storage can be disabled or the record can be corrupt. */ }
}

export function serializeSave(state) {
  const {levels,tier,activeShip,...record}=state;
  return JSON.stringify(record);
}

export function writeSave(state) {
  try { localStorage.setItem(SAVE.key,serializeSave(state)); return true; }
  catch { return false; }
}

const BEFORE_IMPORT='seaPlunder.beforeImport';
export function hasImportBackup() {
  try { return localStorage.getItem(BEFORE_IMPORT)!==null; }
  catch { return false; }
}
// Replaces the save and keeps the old one, so an import can be undone.
export function replaceSave(state) {
  try {
    const old=localStorage.getItem(SAVE.key);
    if(old!==null) localStorage.setItem(BEFORE_IMPORT,old);
  } catch { return false; }
  return writeSave(state);
}
export function restoreImportBackup() {
  try {
    const old=parseSave(JSON.parse(localStorage.getItem(BEFORE_IMPORT)));
    return old?replaceSave(old):false;
  } catch { return false; }
}

export function eraseSave() {
  try { localStorage.removeItem(SAVE.key); return true; }
  catch { return false; }
}

