// Remembers, per device, how far automatic quality had to drop. Not part of the save.
import { QUALITY } from './config.js';

const KEY='seaPlunder.autoQuality';

export function loadAutoQuality(now=Date.now()){
  try {
    const {level,at}=JSON.parse(localStorage.getItem(KEY))??{};
    const age=now-at;
    if(['low','fallback'].includes(level)&&age>=0&&age<QUALITY.memoryDays*86400000) return level;
  } catch {}
  return null;
}
export function saveAutoQuality(level,now=Date.now()){
  try {
    if(level) localStorage.setItem(KEY,JSON.stringify({level,at:now}));
    else localStorage.removeItem(KEY);
  } catch {}
}
