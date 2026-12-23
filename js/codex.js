import { CODEX } from './config.js';

export const codexIds=CODEX.entries.map(({id})=>id);
export function codexCount(data,{id,source}){
  if(source==='stat') return data.stats?.[id]>0?Math.floor(data.stats[id]):0;
  if(source==='boss') return data.bossDefeated===true?1:0;
  return Number.isFinite(data.eventClears?.[id])?1:0;
}
const entry=id=>CODEX.entries.find(item=>item.id===id);
export const codexFound=data=>CODEX.entries.filter(item=>codexCount(data,item)>0).length;

// Claims are kept only for entries the same save can prove.
export function cleanCodex(raw){
  const list=Array.isArray(raw?.codex?.claimed)?raw.codex.claimed:[];
  const claimed=codexIds.filter(id=>list.includes(id)&&codexCount(raw,entry(id))>0);
  return {claimed,complete:raw?.codex?.complete===true&&claimed.length===codexIds.length};
}
export const codexReady=(data,id)=>id==='complete'?
  !data.codex.complete&&data.codex.claimed.length===codexIds.length:
  !data.codex.claimed.includes(id)&&!!entry(id)&&codexCount(data,entry(id))>0;
export const codexWaiting=data=>data.codex.claimed.length<codexFound(data)||codexReady(data,'complete');

// Returns the gems earned, or 0 when there is nothing to collect.
export function claimCodex(data,id){
  if(!codexReady(data,id)) return 0;
  if(id==='complete'){data.codex.complete=true;return CODEX.complete;}
  data.codex.claimed.push(id);
  return CODEX.gems;
}
