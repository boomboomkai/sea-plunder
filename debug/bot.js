// Autopilot playtest bot. Load with ?debug=1 then: import('./debug/bot.js').then(m=>m.run({speed:4}))
const G=()=>window.__game;
import { PORT, ENEMIES, PLAYER, QUESTS, COMBAT } from '../js/config.js';
import { upgradeCost } from '../js/economy.js';
const UNLOAD={x:PORT.unload[0],z:PORT.unload[1]},YARD={x:PORT.yard[0],z:PORT.yard[1]};
const R=[ENEMIES.zones[0].min,...ENEMIES.zones.map(zone=>zone.max)],COSTS=ENEMIES.gates;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const head=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
export function run({speed=4,minutes=40,optionalEvents=false}={}) {
  const g=G(); g.skipTitle?.(); g.timeScale(speed);
  const log=[]; const t0=performance.now(); let mode='hunt', lastQuest=-1, deaths=0, lastHp=1, stuck=0, lastPos=null;
  const initialKills=g.state().monsterKills;
  const report=window.__botReport={log,done:false,monsterKills:0};
  const note=m=>{const s=g.state();log.push(`[${((performance.now()-t0)/1000*speed/60).toFixed(1)}m] q${s.quest.index} ${s.quest.title} ${s.quest.progress}/${s.quest.goal} gold${s.gold} gem${s.gems} lv${s.player.levels} | ${m}`);};
  const tick=setInterval(()=>{
    const s=g.state(), p=s.player;
    const kills=s.monsterKills-initialKills;
    if(kills!==report.monsterKills){report.monsterKills=kills;note(`monster kills=${kills}`);}
    if(s.quest.index!==lastQuest){lastQuest=s.quest.index;note('quest');}
    if(p.hp<=0&&lastHp>0){deaths++;note('DIED');}
    lastHp=p.hp;
    // stuck detection
    if(lastPos&&Math.hypot(p.x-lastPos.x,p.z-lastPos.z)<.05&&mode!=='unload'&&mode!=='board') stuck++; else stuck=0;
    lastPos={x:p.x,z:p.z};
    if(stuck>60){note(`STUCK at ${p.x.toFixed(0)},${p.z.toFixed(0)} mode ${mode}`);stuck=0;}
    const canBuy=p.levels.some((lv,i)=>lv<PLAYER.maxLevel&&s.gold>=upgradeCost(i,lv));
    if(s.quest.key==='upgrade'&&canBuy&&dist(p,YARD)>PORT.radius-1){
      mode='yard';g.steer(head(p,YARD),Math.min(1,dist(p,YARD)/10));return;
    }
    // buy upgrades: cheapest first, prioritize cannon/hull
    for(let k=0;k<3;k++){
      const bias=[.5,0,1,1.5];const order=[1,0,2,3].sort((a,b)=>p.levels[a]+bias[a]-p.levels[b]-bias[b]);
      // keep gold reserve for gates when needed
      const gateIdx=s.unlocked.indexOf(false);
      const reserve=(s.quest.key!=='upgrade'&&gateIdx>=0&&p.levels.reduce((a,b)=>a+b,0)-4>=(gateIdx?11:5))?COSTS[gateIdx][0]:0;
      for(const i of order){ if(p.levels[i]>=PLAYER.maxLevel||g.state().gold-reserve<upgradeCost(i,g.state().player.levels[i])) continue; if(g.upgrade(i)) {note(`upgrade ${i}`);break;} }
    }
    // gate unlocking
    const gi=s.unlocked.indexOf(false);
    if(s.quest.key!=='upgrade'&&gi>=0&&s.gold>=COSTS[gi][0]&&s.gems>=COSTS[gi][1]&&(gi===0||s.unlocked[0])){
      const gate={x:R[gi+1],z:0};
      if(dist(p,gate)<12){ if(g.unlockGate()) note(`unlocked gate ${gi}`); }
      else { mode='gate'; g.steer(head(p,{x:gate.x-8,z:0}),1); return; }
    }
    const zoneMax=R[1+s.unlocked.filter(Boolean).length];
    const event=g.eventState?.();
    if(event?.site&&(event.boss||(s.unlocked[1]&&(optionalEvents||s.quest.key.startsWith('event:'))))){
      mode='event';
      if(!event.boss){g.steer(head(p,event.site),1);return;}
      const warning=event.warnings.find(h=>dist(p,h)<h.radius+5);
      if(warning){
        const a=dist(p,warning)>.25?head(warning,p):p.heading;
        g.steer(a,1);
        return;
      }
      if(event.charge){
        const {x,z,a,width,length}=event.charge;
        const dx=p.x-x,dz=p.z-z,across=dx*Math.cos(a)-dz*Math.sin(a),along=dx*Math.sin(a)+dz*Math.cos(a);
        if(Math.abs(across)<width&&along>-width&&along<length+width){
          g.steer(a+(across>=0?1:-1)*Math.PI/2,1);
          return;
        }
      }
      const targets=event.adds.filter(add=>!add.dead).sort((a,b)=>dist(p,a)-dist(p,b));
      // Like a player: clear adds that are close (or shielding the boss) before focusing the boss.
      const target=event.shielded?targets[0]??event.boss:(targets[0]&&dist(p,targets[0])<COMBAT.range*1.6?targets[0]:event.boss);
      if(event.slowed&&event.boss){g.steer(head(event.boss,p),1);return;}
      const d=dist(p,target),a=head(p,target),keep=COMBAT.range*.77;
      const direction=Math.sin(a-p.heading)>=0?1:-1;
      const correction=Math.max(-.44,Math.min(.44,(d-keep)/12));
      g.steer(d>COMBAT.range?a:a-direction*(Math.PI/2-correction),d>COMBAT.range?1:.83);
      return;
    }
    if(p.cargo>=p.cargoMax*.9||(s.quest.key==='unload'&&p.cargo>0)||(mode==='unload'&&p.cargo>0)){
      mode='unload'; const d=dist(p,UNLOAD);
      g.steer(head(p,UNLOAD),d<4?0:Math.min(1,d/12)); return;
    }
    if(mode==='unload'){mode='hunt';}
    if(p.hp<p.maxHp*.35){ mode='repair'; g.steer(head(p,UNLOAD),1); return; }
    if(mode==='repair'&&p.hp<p.maxHp*.95){ const d=dist(p,UNLOAD); g.steer(head(p,UNLOAD),d<6?0:1); return; }
    mode='hunt';
    const key=s.quest.key;
    const want=key==='pickup';
    if(want&&p.cargo<p.cargoMax-3){
      const f=s.pickups.filter(f=>Math.hypot(f.x,f.z)<zoneMax-2).sort((a,b)=>dist(p,a)-dist(p,b))[0];
      if(f){ g.steer(head(p,f),1); return; }
    }
    const hunt=key==='monster'||key==='monster:zone3';
    if(hunt){
      const target=s.monsters.filter(m=>!m.dead&&s.unlocked[m.zoneIndex-1]&&
        (key==='monster:zone3'?m.zoneIndex===2:s.quest.index>=QUESTS.length||m.type!=='behemoth'))
        .sort((a,b)=>dist(p,a)-dist(p,b))[0];
      if(target){
        const d=dist(p,target),heading=head(p,target);
        if(d>20) g.steer(heading,1);
        else g.steer(heading+Math.PI/2-Math.max(-.5,Math.min(.5,(d-16)/12)),.65);
        return;
      }
    }
    const power=p.levels[0]+p.levels[1];
    const ok=e=>!e.dead&&Math.hypot(e.x,e.z)<zoneMax-2&&(e.type==='merchant'||(e.type==='sloop'&&power>=7)||((e.type==='galleon')&&power>=18)||(e.type==='boss'&&power>=24));
    const list=s.enemies.filter(ok).sort((a,b)=>Number(b.type===key)-Number(a.type===key)||(b.crippled-a.crippled)||dist(p,a)-dist(p,b));
    const e=list[0];
    if(!e){ g.steer(head(p,{x:0,z:0})+1.2,.6); return; }
    const d=dist(p,e);
    if(e.crippled){ g.steer(head(p,e),d<2.5?0:1); mode='board'; return; }
    // broadside: approach to 16m then circle
    if(d>18) g.steer(head(p,e),1); else g.steer(head(p,e)+Math.PI/2,.7);
  },100);
  setTimeout(()=>{clearInterval(tick);g.steer(null);note(`END deaths=${deaths}, monster kills=${report.monsterKills}`);report.done=true;},minutes*60000/speed);
  return report;
}
