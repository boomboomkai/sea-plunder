// Text codes for moving a save between devices: SP1.<base64url JSON>.<checksum>
import { SAVE } from './config.js';
import { parseSave } from './save.js';

const PREFIX='SP1',MAX_LENGTH=600000;

function checksum(text){
  let hash=0x811c9dc5;
  for(let i=0;i<text.length;i++) hash=Math.imul(hash^text.charCodeAt(i),0x01000193);
  return (hash>>>0).toString(16).padStart(8,'0');
}

export function encodeBackup(json){
  let binary='';
  for(const byte of new TextEncoder().encode(json)) binary+=String.fromCharCode(byte);
  const body=btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return [PREFIX,body,checksum(body)].join('.');
}

// Returns {data,summary} or {error} with a message for the player.
export function decodeBackup(text){
  const code=String(text??'').replace(/\s+/g,'');
  if(!code) return {error:'請先貼上存檔碼，或選擇存檔檔案。'};
  if(code.length>MAX_LENGTH) return {error:'內容太長，這不是怒海掠奪者的存檔碼。'};
  const [prefix,body,sum,...extra]=code.split('.');
  if(prefix!==PREFIX||!body||!sum||extra.length) return {error:'這不是怒海掠奪者的存檔碼。'};
  if(checksum(body)!==sum) return {error:'存檔碼不完整或被更動過，請重新複製整段。'};
  try {
    const binary=atob(body.replaceAll('-','+').replaceAll('_','/'));
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,char=>char.charCodeAt(0))));
    if(raw?.version>SAVE.version) return {error:'這份存檔來自較新的遊戲版本，請先更新遊戲再匯入。'};
    const data=parseSave(raw);
    if(!data) return {error:'無法讀取這份存檔。'};
    return {data,summary:{gold:data.gold,gems:data.gems,quest:data.quest.index,ships:Object.keys(data.fleet).length}};
  } catch {
    return {error:'無法讀取這份存檔。'};
  }
}
