
import { ACHIEVEMENTS, DAILY, ORIGINAL_EVENTS, PLAYER, QUESTS } from './config.js';
import { equivalentLevel,shipRank,levelList } from './progression.js';

const maxedBrigLevels=data=>Math.max(0,...Object.values(data.fleet).filter(ship=>ship.type==='brig')
  .map(ship=>levelList(ship.levels).filter(level=>level===PLAYER.maxLevel).length));
const allMax=data=>maxedBrigLevels(data)===4;
const pirateKing = data => data.quest.index >= QUESTS.length || data.victorySeen;
export const canEnterEndless = data => pirateKing(data) || allMax(data) || data.achievements.maxed===true;

export function achievementProgress(data, key) {
  switch(key){
    case 'events': return ORIGINAL_EVENTS.filter(id=>Object.hasOwn(data.eventClears,id)).length;
    case 'maxed': return maxedBrigLevels(data);
    case 'king': return Number(pirateKing(data));
    case 'bounty': return Number(data.bossDefeated);
    default: return data.stats[key]??0;
  }
}

// Compare local calendar dates as civil days, including across DST changes.
function localDay(date=new Date()){
  return Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
}

export function createRetention(data, actions){
  const stat=key=>data.stats[key]??0;
  function rollDay(day=localDay()){
    if(data.daily.day>=day) return false;
    const level=data.levels.reduce((sum,lv)=>sum+equivalentLevel(shipRank(data.activeShip,lv))-1,0);
    const scale=1+level*DAILY.levelScale;
    const pool=DAILY.pool.filter(task=>task.gate===undefined||data.unlocked[task.gate]);
    const tasks=Array.from({length:DAILY.count},()=>{
      const [task]=pool.splice(Math.floor(Math.random()*pool.length),1);
      return {id:task.id,goal:Math.round(task.goal*scale),base:stat(task.id),
        gold:Math.round(task.gold*scale),gems:task.gems,claimed:false};
    });
    const streak=data.daily.day===day-1?data.daily.streak%DAILY.login.length+1:1;
    data.daily={...data.daily,day,streak,tasks,bonus:false,loginDays:streak===1?[]:data.daily.loginDays};
    actions.save();
    return true;
  }
  const taskProgress=task=>Math.min(task.goal,Math.max(0,stat(task.id)-task.base));
  const streak=()=>data.daily.streak;
  const marks=()=>({
    login:data.daily.loginClaimed<data.daily.day,
    bonus:!data.daily.bonus&&data.daily.tasks.length===DAILY.count&&data.daily.tasks.every(task=>taskProgress(task)>=task.goal),
    tasks:data.daily.tasks.some(task=>!task.claimed&&taskProgress(task)>=task.goal)
  });
  function unlock(id){
    const item=ACHIEVEMENTS.find(entry=>entry.id===id);
    if(!item||data.achievements[id]) return false;
    data.achievements[id]=true;
    actions.achievement(item);
    actions.save();
    return true;
  }
  return {
    rollDay,taskProgress,streak,marks,unlock,
    check(){
      for(const item of ACHIEVEMENTS){
        if(!data.achievements[item.id]&&achievementProgress(data,item.stat)>=item.goal) unlock(item.id);
      }
    },
    record(key,amount=1){
      rollDay();
      data.stats[key]=stat(key)+amount;
    },
    claim(id,source){
      rollDay();
      const available=marks();
      let reward;
      if(id==='login'&&available.login){
        data.daily.loginClaimed=data.daily.day;
        data.daily.loginDays.push(streak());
        reward=DAILY.login[streak()-1];
      } else if(id==='bonus'&&available.bonus){
        data.daily.bonus=true;
        reward=DAILY.bonus;
      } else {
        const task=data.daily.tasks.find(entry=>entry.id===id);
        if(!task||task.claimed||taskProgress(task)<task.goal) return false;
        task.claimed=true;
        reward=task;
      }
      actions.reward(reward,source);
      actions.save();
      return true;
    },
    completeDaily(){
      rollDay();
      for(const task of data.daily.tasks){
        const needed=task.goal-taskProgress(task);
        if(needed) this.record(task.id,needed);
      }
      this.check();
      actions.save();
    }
  };
}
