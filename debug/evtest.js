// Balance harness: set every stat to `lv`, open both gates, start one event and let the bot fight it.
// Usage (?debug=1, fresh save): import('./debug/evtest.js').then(m=>m.test('maelstrom',2)); read window.__evLog.
import { ENEMIES, FLEET, PORT } from '../js/config.js';

export async function test(name,lv,{seconds=300,speed=5,id='brig'}={}){
  const g=window.__game,w=t=>new Promise(r=>setTimeout(r,t));
  const hull=FLEET[id];
  const gates=ENEMIES.gates.reduce(([gold,gems],[cost,stones])=>[gold+cost,gems+stones],[0,0]);
  g.give(gates[0]+hull.gold,gates[1]+hull.gems);g.teleport(178,2);await w(400);g.unlockGate();g.teleport(312,2);await w(400);g.unlockGate();
  g.teleport(...PORT.yard);
  g.setQuest(hull.quest);
  for(let i=0;i<20&&!g.state().ownedShips.includes(id)&&!g.buyShip(id);i++){g.teleport(...PORT.yard);await w(100);}
  if(!g.state().ownedShips.includes(id)) throw new Error('Could not buy event test ship');
  if(g.state().activeShip!==id&&!g.switchShip(id)) throw new Error('Could not equip event test ship');
  g.setLevels([lv,lv,lv,lv]);g.startEvent(name);
  (await import('./bot.js')).run({speed,minutes:seconds/60,optionalEvents:true});
  const log=window.__evLog=[];let deaths=0,lastHp=Infinity;
  for(let t=0;t<seconds;t+=10){
    await w(10000/speed);
    const e=g.eventState(),hp=g.state().player.hp;
    if(hp<=0&&lastHp>0) deaths++;lastHp=hp;
    log.push([t+10,e.status,e.boss?Math.round(e.boss.hp):null,Math.round(hp)]);
    if(e.trophies.length){log.push(['CLEAR',t+10,'deaths',deaths]);break;}
  }
  return log;
}
