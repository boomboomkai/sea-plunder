import { RACE as R, SHARE_CARD } from './config.js';
import { findCourse,weekFrom } from './raceWeekly.js';

export const clock=ms=>ms==null?'尚無紀錄':Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0');

// A challenge link holds only the course and the time, never a name.
export const challengeLink=(id,ms)=>'https://'+SHARE_CARD.address+'/?race='+id+'&t='+ms;
export function readChallenge(search){
  const query=new URLSearchParams(search),id=query.get('race'),t=query.get('t')??'';
  const ms=/^\d{5,7}$/.test(t)?Number(t):0;
  if(ms<R.minTime||ms>R.maxTime) return null;
  // A link to a finished weekly race still opens the menu, with a word about it.
  if(!findCourse(id)) return weekFrom(id)?{expired:true}:null;
  return {id,ms};
}
// The query without the challenge, so a reload does not open it again.
export function withoutChallenge(search){
  const query=new URLSearchParams(search);
  query.delete('race');query.delete('t');
  const rest=query.toString();
  return rest?'?'+rest:'';
}
export function versus(ms,target){
  const gap=(Math.abs(ms-target)/1000).toFixed(2);
  return ms<target?'贏了朋友 '+gap+' 秒！':ms===target?'和朋友平手！':'還差 '+gap+' 秒追上朋友';
}
