// Autopilot playtest bot. Load with ?debug=1 then: import('./debug/bot.js').then(m=>m.run({speed:4}))
import { SKILLS, PORT, ENEMIES, PLAYER, QUESTS, COMBAT, BOARD, SAIL, HANDLING, FLEET, SHIP, AUTOPILOT, fleetTypes } from '../js/config.js';
import { collisionCircles } from '../js/world.js';
import { planRoute, clearSegment } from '../js/autopilot.js';
import { shipUnlocked } from '../js/economy.js';
import { equivalentLevel,playerStats,shipRank,upgradeCost } from '../js/progression.js';
import { distance as dist } from '../js/math.js';

const G=()=>window.__game;
const UNLOAD={x:PORT.unload[0],z:PORT.unload[1]},YARD={x:PORT.yard[0],z:PORT.yard[1]};
const R=[ENEMIES.zones[0].min,...ENEMIES.zones.map(zone=>zone.max)],COSTS=ENEMIES.gates;

const head=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
export function run({speed=4,minutes=40,optionalEvents=false,skills=false}={}) {
  const g=G(); g.skipTitle?.(); g.timeScale(speed);
  const [full,half,quarter,anchor]=SAIL.speeds;
  function approach(p,target,stop){
    if(target===YARD||target===UNLOAD){
      const padding=SHIP.tiers[p.tier][0]*.39+AUTOPILOT.clearance;
      if(!clearSegment(p,target,collisionCircles,padding,true)){
        const waypoint=planRoute(p,target,collisionCircles,padding).find(point=>dist(p,point)>AUTOPILOT.waypointReach);
        if(waypoint&&waypoint!==target){target=waypoint;stop=0;}
      }
    }
    const d=dist(p,target), heading=head(p,target);
    const closing=Math.max(0,p.vx*Math.sin(heading)+p.vz*Math.cos(heading));
    const brakeDistance=closing/HANDLING.anchorBrake;
    g.steer(heading,d<=stop+brakeDistance?anchor:d<stop+6?quarter:d<stop+13?half:full);
  }
  const log=[]; const t0=g.state().stats.time; let mode='hunt', lastQuest=-1, deaths=0, lastHp=1, stuck=0, lastPos=null;
  const initialKills=g.state().monsterKills;
  // Used the way a player would: volley in range, smoke when hurt, turn to escape a marked area.
  function castSkills(s,p){
    const e=g.eventState?.(),foes=e?.boss?[e.boss,...e.adds.filter(add=>!add.dead)]:[...s.enemies.filter(x=>x.type!=='merchant'),...s.monsters].filter(x=>!x.dead);
    const near=foes.some(foe=>dist(p,foe)<COMBAT.range);
    if(near) g.useSkill('volley');
    if(near&&p.hp<p.maxHp*SKILLS.botHp) g.useSkill('smoke');
    if(e?.boss&&e.warnings.some(h=>dist(p,h)<h.radius+3)) g.useSkill('turn');
  }
  const report=window.__botReport={log,done:false,monsterKills:0};
  const note=m=>{const s=g.state();log.push(`[${((s.stats.time-t0)/60).toFixed(1)}m] q${s.quest.index} ${s.quest.title} ${s.quest.progress}/${s.quest.goal} gold${s.gold} gem${s.gems} lv${s.player.levels} | ${m}`);};
  const tick=setInterval(()=>{
    const s=g.state(), p=s.player;
    const kills=s.monsterKills-initialKills;
    if(kills!==report.monsterKills){report.monsterKills=kills;note(`monster kills=${kills}`);}
    if(s.quest.index!==lastQuest){lastQuest=s.quest.index;note('quest');}
    if(p.hp<=0&&lastHp>0){deaths++;note('DIED');}
    lastHp=p.hp;
    if(skills&&p.hp>0) castSkills(s,p);
    // stuck detection
    if(lastPos&&Math.hypot(p.x-lastPos.x,p.z-lastPos.z)<.05&&mode!=='unload'&&mode!=='board') stuck++; else stuck=0;
    lastPos={x:p.x,z:p.z};
    if(stuck>60){note(`STUCK at ${p.x.toFixed(0)},${p.z.toFixed(0)} mode ${mode}`);stuck=0;}
    const nextId=fleetTypes[fleetTypes.indexOf(s.activeShip)+1],next=FLEET[nextId];
    const maxed=p.levels.every(level=>level===PLAYER.maxLevel);
    const buying=next&&shipUnlocked(s,next)&&s.gold>=next.gold&&s.gems>=next.gems;
    if(maxed&&(buying||s.ownedShips.includes(nextId))&&p.hp>0){
      const canFit=p.cargo<=playerStats([1,1,1,1],nextId).cargo;
      if(!canFit){mode='unload';approach(p,UNLOAD,PORT.radius-1);return;}
      if(dist(p,YARD)>PORT.radius-1||p.speed>=PORT.speed){
        mode='yard';approach(p,YARD,PORT.radius-1);return;
      }
      if(!s.ownedShips.includes(nextId)&&g.buyShip(nextId)) note(`bought ${nextId}`);
      if(g.switchShip(nextId)){
        if(!s.escorts.some(Boolean)&&g.assignEscort(0,s.activeShip)) note('assigned escort');
        note('sailed '+nextId);
        return;
      }
    }
    if(p.hp>0&&dist(p,YARD)<PORT.radius&&p.speed<PORT.speed&&s.ownedShips.length>=2){
      const available=s.ownedShips.filter(id=>id!==s.activeShip&&!s.escorts.includes(id));
      for(let slot=0;slot<=s.fleetTech&&available.length;slot++){
        if(!s.escorts[slot]&&g.assignEscort(slot,available[0])){available.shift();note('assigned escort');}
      }
    }
    const price=(i,lv)=>upgradeCost(i,lv,s.activeShip);
    const canBuy=p.levels.some((lv,i)=>lv<PLAYER.maxLevel&&s.gold>=price(i,lv));
    if(s.quest.key==='upgrade'&&canBuy&&(dist(p,YARD)>PORT.radius-1||p.speed>=PORT.speed)){
      mode='yard';approach(p,YARD,PORT.radius-1);return;
    }
    // buy upgrades: cheapest first, prioritize cannon/hull
    for(let k=0;k<3&&p.hp>0;k++){
      const current=g.state();
      const levels=current.player.levels;
      const bias=[.5,0,1,1.5];const order=[1,0,2,3].sort((a,b)=>levels[a]+bias[a]-levels[b]-bias[b]);
      // keep gold reserve for gates when needed
      const gateIdx=s.unlocked.indexOf(false);
      const progress=levels.reduce((sum,level)=>sum+equivalentLevel(shipRank(s.activeShip,level))-1,0);
      const reserve=(gateIdx===1||gateIdx===0&&s.quest.key==='gate')&&progress>=(gateIdx?11:5)?COSTS[gateIdx][0]:0;
      const upgrade=order.find(i=>levels[i]<PLAYER.maxLevel&&current.gold-reserve>=price(i,levels[i]));
      if(upgrade===undefined||!g.upgrade(upgrade)) break;
      note(`upgrade ${upgrade}`);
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
      mode='unload'; approach(p,UNLOAD,PORT.radius-1); return;
    }
    if(mode==='unload'){mode='hunt';}
    if(p.hp<p.maxHp*.35){ mode='repair'; approach(p,UNLOAD,PORT.radius-1); return; }
    if(mode==='repair'&&p.hp<p.maxHp*.95){ approach(p,UNLOAD,PORT.radius-1); return; }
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
    const [hull,cannon]=p.levels.map(level=>equivalentLevel(shipRank(s.activeShip,level)));
    const spec=FLEET[s.activeShip];
    const guns=spec.guns*PLAYER.cooldown/(spec.cooldown??PLAYER.cooldown);
    const power=hull+cannon+(guns-1)*3;
    const ok=e=>!e.dead&&Math.hypot(e.x,e.z)<zoneMax-2&&(e.type==='merchant'||(e.type==='sloop'&&power>=7)||((e.type==='galleon')&&power>=18)||(e.type==='boss'&&power>=24));
    const list=s.enemies.filter(ok).sort((a,b)=>Number(b.type===key)-Number(a.type===key)||(b.crippled-a.crippled)||dist(p,a)-dist(p,b));
    const e=list[0];
    if(!e){ g.steer(head(p,{x:0,z:0})+1.2,.6); return; }
    const d=dist(p,e);
    // Like a player: grab floating loot that is nearer than the next fight while money is short.
    if(!canBuy&&!e.crippled&&d>COMBAT.range&&p.cargo<p.cargoMax-3){
      const loot=s.pickups.filter(f=>Math.hypot(f.x,f.z)<zoneMax-2&&dist(p,f)<d).sort((a,b)=>dist(p,a)-dist(p,b))[0];
      if(loot){ g.steer(head(p,loot),full); return; }
    }
    if(e.crippled){ approach(p,e,e.radius+BOARD.margin*.7); mode='board'; return; }
    // broadside: approach to 16m then circle
    if(d>COMBAT.range*.78) g.steer(head(p,e),full);
    else {
      const a=head(p,e), side=Math.sin(a-p.heading)>=0?1:-1;
      const correction=Math.max(-.55,Math.min(.55,(d-16)/12));
      g.steer(a-side*(Math.PI/2-correction),half);
    }
  },100);
  setTimeout(()=>{clearInterval(tick);g.steer(null);note(`END deaths=${deaths}, monster kills=${report.monsterKills}`);report.done=true;},minutes*60000/speed);
  return report;
}
