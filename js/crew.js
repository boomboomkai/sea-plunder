import { CREW } from './config.js';

export const crewIds=Object.keys(CREW.members);
const level=(data,id)=>data.crew?.[id]??0;

export const cleanCrew=raw=>Object.fromEntries(crewIds.map(id=>{
  const value=raw&&typeof raw==='object'?raw[id]:0;
  return [id,Number.isSafeInteger(value)?Math.max(0,Math.min(CREW.maxLevel,value)):0];
}));

// Price of the next level; level 0 is recruiting. Null once the member is fully trained.
export function crewCost(current){
  if(current>=CREW.maxLevel) return null;
  return {gold:Math.round(CREW.cost*CREW.costGrowth**current/10)*10,gems:current+1===CREW.maxLevel?CREW.lastGems:0};
}
export const crewBonus=(data,id,at=level(data,id))=>at*CREW.members[id].step;
export function crewCooldown(data,skill){
  const id=crewIds.find(key=>CREW.members[key].skill===skill);
  return id?1-level(data,id)*CREW.cooldownStep:1;
}
export const canAffordCrew=data=>crewIds.some(id=>{
  const cost=crewCost(level(data,id));
  return cost&&data.gold>=cost.gold&&data.gems>=cost.gems;
});
export function trainCrew(data,id){
  if(!crewIds.includes(id)) return false;
  const cost=crewCost(level(data,id));
  if(!cost||data.gold<cost.gold||data.gems<cost.gems) return false;
  data.gold-=cost.gold;
  data.gems-=cost.gems;
  data.crew[id]++;
  return true;
}

// The surgeon works only after a quiet spell and never on a crippled ship.
export function healAmount(data,player,quiet,dt){
  if(quiet<CREW.healDelay||player.deadAt!==null||player.hp<=0) return 0;
  return Math.min(Math.max(0,player.stats.hp-player.hp),player.stats.hp*crewBonus(data,'surgeon')*dt);
}

// Crates are small, so the merchant's fractions carry over to the next one.
export function createHaggler(data){
  let carry=0;
  return value=>{
    const extra=value*crewBonus(data,'trader')+carry;
    const whole=Math.floor(extra+1e-9);
    carry=Math.max(0,extra-whole);
    return value+whole;
  };
}
