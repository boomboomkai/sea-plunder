import { WEEKLY } from './config.js';

// Map the local calendar date to a day number without daylight-saving offsets.
export function weekNumber(date=new Date()){
  const day=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
  return Math.floor((day+3)/7);
}

export function challenge(date=new Date(),index){
  const week=weekNumber(date),n=WEEKLY.rules.length;
  const ruleIndex=index??((week%n)+n)%n;
  if(!Number.isInteger(ruleIndex)||!WEEKLY.rules[ruleIndex]) return null;
  return {week,ruleIndex,rule:WEEKLY.rules[ruleIndex],days:7-(date.getDay()+6)%7};
}

export function unlockedFlag(weekly,id){
  return WEEKLY.flags.find(flag=>flag.id===id&&weekly.weeks>=flag.weeks);
}

export function cleanWeekly(raw){
  const weekly={lastWeek:null,weeks:0,flag:null};
  if(!raw||Array.isArray(raw)||typeof raw!=='object') return weekly;
  if(Number.isSafeInteger(raw.lastWeek)&&raw.lastWeek>=0&&raw.lastWeek<=14285714){
    weekly.lastWeek=raw.lastWeek;
    if(Number.isSafeInteger(raw.weeks)&&raw.weeks>0&&raw.weeks<=raw.lastWeek+1) weekly.weeks=raw.weeks;
    if(unlockedFlag(weekly,raw.flag)) weekly.flag=raw.flag;
  }
  return weekly;
}

// A high-water mark blocks replay even when the device clock moves back.
export const claimed=(weekly,week)=>weekly.lastWeek!==null&&week<=weekly.lastWeek;

export function completeWeekly(weekly,week){
  if(claimed(weekly,week)) return WEEKLY.repeat;
  weekly.lastWeek=week;
  weekly.weeks++;
  return WEEKLY.first;
}
