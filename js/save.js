import { SAVE, AUDIO, PLAYER, TUTORIAL, UI } from './config.js';

export const validLevel=value=>Math.min(PLAYER.maxLevel,Math.max(1,Math.floor(Number(value)||1)));
const number=(value,fallback=0)=>Number.isFinite(value)&&value>=0?Math.min(value,Number.MAX_SAFE_INTEGER):fallback;
const int=value=>Math.floor(number(value));
const volume=(value,fallback)=>Math.min(1,number(value,fallback));

export function cleanSave(raw={}) {
  const levels=Array.from({length:PLAYER.baseCosts.length},(_,i)=>validLevel(raw.levels?.[i]));
  const limit=PLAYER.cargo+(levels[2]-1)*PLAYER.cargoStep;
  return {
    version:SAVE.version, gold:int(raw.gold), gems:int(raw.gems), levels,
    cargo:Array.isArray(raw.cargo)?raw.cargo.slice(0,limit).map(int).filter(Boolean):[],
    unlocked:[raw.unlocked?.[0]===true,raw.unlocked?.[0]===true&&raw.unlocked?.[1]===true],
    quest:{index:int(raw.quest?.index),progress:int(raw.quest?.progress)},
    bossDefeated:raw.bossDefeated===true, victorySeen:raw.victorySeen===true, tutorial:Math.min(TUTORIAL.done,int(raw.tutorial)),
    upgradeHintSeen:raw.upgradeHintSeen===true||raw.tutorial>=TUTORIAL.done,
    upgradeHintElapsed:Math.min(UI.upgradeHintTime,number(raw.upgradeHintElapsed)),
    stats:{time:number(raw.stats?.time),boarded:int(raw.stats?.boarded),earned:int(raw.stats?.earned),sunk:int(raw.stats?.sunk)},
    settings:{
      master:volume(raw.settings?.master,AUDIO.master),sfx:volume(raw.settings?.sfx,AUDIO.sfx),music:volume(raw.settings?.music,AUDIO.music),
      muted:raw.settings?.muted===true,sfxOn:raw.settings?.sfxOn!==false,musicOn:raw.settings?.musicOn!==false
    }
  };
}

export function loadSave() {
  try {
    const raw=JSON.parse(localStorage.getItem(SAVE.key));
    if(raw?.version===SAVE.version) return cleanSave(raw);
  } catch { /* Storage can be disabled or the record can be corrupt. */ }
  return null;
}

export function writeSave(state) {
  try { localStorage.setItem(SAVE.key,JSON.stringify(state)); return true; }
  catch { return false; }
}

export function eraseSave() {
  try { localStorage.removeItem(SAVE.key); return true; }
  catch { return false; }
}

