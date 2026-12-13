// Autopilot playtest bot. Load with ?debug=1 then: import('./debug/bot.js').then(m=>m.run({speed:4}))
const G=()=>window.__game;
const UNLOAD=[-1,8], R=[60,180,320,450];
const COSTS=[[500,0],[3000,10]];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const head=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
export function run({speed=4,minutes=40}={}) {
  const g=G(); g.skipTitle?.(); g.timeScale(speed);
  const log=[]; const t0=performance.now(); let mode='hunt', lastQuest=-1, deaths=0, lastHp=1, stuck=0, lastPos=null;
  const report=window.__botReport={log,done:false};
  const note=m=>{const s=g.state();log.push(`[${((performance.now()-t0)/1000*speed/60).toFixed(1)}m] q${s.quest.index} ${s.quest.title} ${s.quest.progress}/${s.quest.goal} gold${s.gold} gem${s.gems} lv${s.player.levels} | ${m}`);};
  const tick=setInterval(()=>{
    const s=g.state(), p=s.player;
    if(s.quest.index!==lastQuest){lastQuest=s.quest.index;note('quest');}
    if(p.hp<=0&&lastHp>0){deaths++;note('DIED');}
    lastHp=p.hp;
    // stuck detection
    if(lastPos&&Math.hypot(p.x-lastPos.x,p.z-lastPos.z)<.05&&mode!=='unload'&&mode!=='board') stuck++; else stuck=0;
    lastPos={x:p.x,z:p.z};
    if(stuck>60){note(`STUCK at ${p.x.toFixed(0)},${p.z.toFixed(0)} mode ${mode}`);stuck=0;}
    // buy upgrades: cheapest first, prioritize cannon/hull
    for(let k=0;k<3;k++){
      const bias=[.5,0,1,1.5];const order=[1,0,2,3].sort((a,b)=>p.levels[a]+bias[a]-p.levels[b]-bias[b]);
      // keep gold reserve for gates when needed
      const gateIdx=s.unlocked.indexOf(false);
      const reserve=(gateIdx>=0&&p.levels.reduce((a,b)=>a+b,0)-4>=(gateIdx?11:5))?COSTS[gateIdx][0]:0;
      for(const i of order){ const before=g.state().gold; if(before-reserve<=0) break; if(g.upgrade(i)) {note(`upgrade ${i}`);break;} }
    }
    // gate unlocking
    const gi=s.unlocked.indexOf(false);
    if(gi>=0&&s.gold>=COSTS[gi][0]&&s.gems>=COSTS[gi][1]&&(gi===0||s.unlocked[0])){
      const gate={x:R[gi+1],z:0};
      if(dist(p,gate)<12){ if(g.unlockGate()) note(`unlocked gate ${gi}`); }
      else { mode='gate'; g.steer(head(p,{x:gate.x-8,z:0}),1); return; }
    }
    const zoneMax=R[1+s.unlocked.filter(Boolean).length];
    if(p.cargo>=p.cargoMax*.9||(mode==='unload'&&p.cargo>0)){
      mode='unload'; const d=dist(p,{x:UNLOAD[0],z:UNLOAD[1]});
      g.steer(head(p,{x:UNLOAD[0],z:UNLOAD[1]}),d<4?0:Math.min(1,d/12)); return;
    }
    if(mode==='unload'){mode='hunt';}
    if(p.hp<p.maxHp*.35){ mode='repair'; g.steer(head(p,{x:UNLOAD[0],z:UNLOAD[1]}),1); return; }
    if(mode==='repair'&&p.hp<p.maxHp*.95){ const d=dist(p,{x:UNLOAD[0],z:UNLOAD[1]}); g.steer(head(p,{x:UNLOAD[0],z:UNLOAD[1]}),d<6?0:1); return; }
    mode='hunt';
    const qt=s.quest.title;
    const want=qt.includes('木桶')?(f=>f.type!=='chest'):qt.includes('寶箱')?(f=>f.type==='chest'):null;
    if(want&&p.cargo<p.cargoMax-3){
      const f=s.pickups.filter(want).filter(f=>Math.hypot(f.x,f.z)<zoneMax-2).sort((a,b)=>dist(p,a)-dist(p,b))[0];
      if(f){ g.steer(head(p,f),1); return; }
    }
    const power=p.levels[0]+p.levels[1];
    const ok=e=>!e.dead&&Math.hypot(e.x,e.z)<zoneMax-2&&(e.type==='merchant'||(e.type==='sloop'&&power>=7)||((e.type==='galleon')&&power>=18)||(e.type==='boss'&&power>=24));
    const list=s.enemies.filter(ok).sort((a,b)=>(b.crippled-a.crippled)||dist(p,a)-dist(p,b));
    const e=list[0];
    if(!e){ g.steer(head(p,{x:0,z:0})+1.2,.6); return; }
    const d=dist(p,e);
    if(e.crippled){ g.steer(head(p,e),d<2.5?0:1); mode='board'; return; }
    // broadside: approach to 16m then circle
    if(d>18) g.steer(head(p,e),1); else g.steer(head(p,e)+Math.PI/2,.7);
  },100);
  setTimeout(()=>{clearInterval(tick);g.steer(null);note(`END deaths=${deaths}`);report.done=true;},minutes*60000/speed);
  return report;
}
