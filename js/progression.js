import { FLEET, PLAYER as P, fleetTypes } from './config.js';

export const validLevel=value=>Math.min(P.maxLevel,Math.max(1,Math.floor(Number(value)||1)));
const bands=fleetTypes.filter(id=>!FLEET[id].rankAs);
export const isFinalBand=id=>(FLEET[id].rankAs??id)===bands.at(-1);
export const shipRank=(id,level)=>bands.indexOf(FLEET[id].rankAs??id)*P.maxLevel+validLevel(level);
export const equipmentKeys=['hull','cannon','cargo','sail'];
export const levelList=levels=>Array.isArray(levels)?levels:equipmentKeys.map(key=>levels?.[key]);
export function equipmentLevels(levels){
  const values=levelList(levels);
  return Object.fromEntries(equipmentKeys.map((key,i)=>[key,validLevel(values[i])]));
}
export const totalRank=(id,levels)=>levelList(levels).reduce((sum,level)=>sum+shipRank(id,level),0);

// Keep the starter economy intact and align ranks 17 and 25 with old levels 14 and 20.
export const equivalentLevel=rank=>rank<=5?rank:5+(rank-5)*.75;
export const curveCost=(index,level)=>Math.round(P.baseCosts[index]*P.costGrowth**Math.min(level,P.costPivot)*
  P.lateCostGrowth**Math.max(0,level-P.costPivot));
export const upgradeCost=(index,level,id='sloop')=>curveCost(index,equivalentLevel(shipRank(id,level)));

function interpolate(rank,anchors){
  const end=anchors.findIndex(([at])=>rank<=at);
  if(end===0) return anchors[0][1];
  const [from,a]=anchors[end-1], [to,b]=anchors[end];
  return a+(b-a)*(rank-from)/(to-from);
}

// Hull and hold curves include the larger hulls used at the same points in the old campaign.
const hullScale=[[1,1],[5,1],[8,1.25],[12,1.65],[17,2.3],[20,2.26],[25,2.3]];
const holdBonus=[[1,0],[5,0],[8,8],[12,15],[17,26],[20,24],[25,26]];
const sailBonus={sloop:0,schooner:.25,frigate:.1,galleon:-.1,brig:0};
export const STAT_BANDS=Object.freeze(Array.from({length:bands.length*P.maxLevel},(_,index)=>{
  const rank=index+1, step=equivalentLevel(rank)-1;
  const id=bands[Math.floor(index/P.maxLevel)];
  return Object.freeze({
    hp:Math.round(100*1.18**step*interpolate(rank,hullScale)),
    damage:Math.round(10*1.15**step),
    cargo:Math.round(20+6*step+interpolate(rank,holdBonus)),
    speed:Number((9+.6*step+sailBonus[id]).toFixed(2))
  });
}));

export function playerStats(levels,id='sloop'){
  const [hull,cannon,hold,sail]=levelList(levels);
  const ship=FLEET[id], stat=level=>STAT_BANDS[shipRank(id,level)-1];
  return {hp:Math.round(stat(hull).hp*(ship.hpScale??1)),damage:stat(cannon).damage,cargo:Math.round(stat(hold).cargo*(ship.cargoScale??1)),speed:Math.round((stat(sail).speed+(ship.speedBonus??0))*1e4)/1e4,
    turn:ship.turn,guns:ship.guns,cooldown:ship.cooldown??P.cooldown};
}

const defaultShipName=(type,number)=>FLEET[type].name+' #'+number;
const instanceNumber=(type,id)=>id===type?1:Number(id.slice(type.length+1));
export const cleanShipName=(name,type,id)=>Array.from(typeof name==='string'?name.trim():'').slice(0,12).join('').trim()||
  defaultShipName(type,instanceNumber(type,id));

export function makeShipInstance(type,instanceId,levels,paint={},hp,cargo=[],name){
  levels=equipmentLevels(levels);
  const max=playerStats(levels,type).hp;
  return {instanceId,type,name:cleanShipName(name,type,instanceId),levels,paint,
    hp:Number.isFinite(hp)?Math.max(0,Math.min(max,hp)):max,cargo};
}
