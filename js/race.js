import { RACE as R, SKILLS } from './config.js';
import { across,courses,outline,gateAt,crossing,hazardAt,field,distance,award } from './raceCourses.js';
import { Ship,resolveCollisions } from './ship.js';
import { createRaceVisual } from './raceVisual.js';
import { clock,challengeLink,versus } from './raceShare.js';
import { findCourse,weekId,weekFrom,weekOf,weekEnd,weeklyCourse } from './raceWeekly.js';
import { encodeTrack,decodeTrack } from './raceTrack.js';
import { cleanNick,onlineReady,submitTime,submitTrack,loadTrack,loadBoard,ownPlace } from './raceOnline.js';

const get=id=>document.getElementById(id);
const medals=['未獲獎牌','銅牌','銀牌','金牌'];
// The weekly race keeps one slot that the next week reuses.
const slot=id=>weekFrom(id)===null?id:'week';
const ghostKey=id=>'seaPlunder.ghost.'+slot(id);
const turn=SKILLS.list.turn;
function readGhost(id,best){
  try{
    const {ms,frames}=JSON.parse(localStorage.getItem(ghostKey(id)));
    if(best&&ms===best.ms&&Array.isArray(frames)&&frames.length<=R.maxSamples&&Math.abs(frames.length-ms/R.sample)<=1&&
      frames.every(row=>Array.isArray(row)&&row.length===3&&row.every(v=>Number.isFinite(v)&&Math.abs(v)<1e5))) return frames;
  }catch{}
  return [];
}

export function obstacles(run,p,dt,burst){
  const {course,t,contacts}=run,circles=[];
  for(const g of course.lap??course.gates){
    const center=gateAt(g,t);
    for(const side of [-1,1]) circles.push({...across(center,side*g.width/2),r:R.pole});
  }
  for(const base of course.hazards){
    const h=hazardAt(base,t,contacts.get(base));
    if(h.hidden||h.flying) continue;
    if(['reef','floe','atoll','lighthouse','iceberg'].includes(h.type)){circles.push(h);continue;}
    if(h.type==='pool'||h.type==='current'){field(p,h,dt);continue;}
    const dx=p.x-h.x,dz=p.z-h.z,d=Math.hypot(dx,dz);
    if(d>=p.radius+h.r) continue;
    const mine=h.type==='mine',nx=d?dx/d:1,nz=d?dz/d:0;
    contacts.set(base,{time:t,nx:-nx,nz:-nz});
    run.hits++;
    p.vx*=mine?R.mineSpeed:R.barrelSpeed;
    p.vz*=mine?R.mineSpeed:R.barrelSpeed;
    if(mine){p.x+=nx*R.push;p.z+=nz*R.push;burst(h,true);}
  }
  resolveCollisions([p],circles,null,false);
  if(p.impact&&t>=(run.bump??0)){
    run.bump=t+R.contactDelay;
    run.hits++;p.vx*=R.barrelSpeed;p.vz*=R.barrelSpeed;
  }
}

export function createRace(scene,player,data,actions){
  let run,p,visual,page,target=null,expired=false,serial=0;
  const hud=get('race-hud'),panel=get('race-content'),button=get('race-turn');
  const best=id=>weekFrom(id)===null?data.race.best[id]:data.race.week?.id===weekFrom(id)?data.race.week:undefined;
  function keep(c,ms,splits){
    if(c.weekly) data.race.week={id:c.week,ms,splits};
    else data.race.best[c.id]={ms,splits};
  }
  // A new week: remember the finished one until its prize is settled.
  function turnWeek(){
    const {week}=data.race;
    if(week&&week.id<weekOf()){data.race.prior=week.id;data.race.week=null;actions.save();}
  }
  function finishWeek(c){
    const first=(data.race.paid??0)<c.week,gold=first?R.weekly.gold:0;
    if(first){data.race.paid=c.week;data.gold+=gold;}
    return {medal:0,gold,gems:0};
  }
  async function settle(){
    const week=data.race.prior;
    if(week===null||actions.ranked===false||!onlineReady()||Date.now()<weekEnd(week)+R.weekly.grace) return null;
    const place=await ownPlace(weekId(week));
    if(data.race.prior!==week) return null;
    const gems=place?R.weekly.prizes.find(([rank])=>place.rank<=rank)?.[1]??0:0;
    data.race.prior=null;data.gems+=gems;actions.save();
    return place&&{rank:place.rank,gems};
  }
  function start(id){
    turnWeek();
    const course=findCourse(id);
    if(!course||!actions.allowed()) return false;
    if(!p){
      actions.enter();
      p=new Ship(scene,{...R.start,stats:R.ship,tier:R.ship.tier,isPlayer:true,style:{plan:'sloop',paint:player.style.paint}});
    }
    visual?.dispose();
    p.radius=R.ship.width/2;
    p.sail=0;
    p.reset(R.start.x,R.start.z,Math.PI);
    run={course,phase:'countdown',wait:R.countdown,gate:0,t:0,ms:0,hits:0,splits:[],
      contacts:new Map(),frames:[],outside:0,ready:0,boost:0,deltaUntil:0};
    visual=createRaceVisual(scene,run,p,actions.motion?.());
    haunt(run,visual);
    const look=R.looks[course.look??'day'];
    p.model.userData.lantern?.(look[6]);
    actions.sea?.(course.hazards.find(h=>h.type==='atoll'),look[7]);
    note(target?.id===id?'目標 '+clock(target.ms):'');
    document.body.classList.add('racing');
    hud.hidden=false;
    page=null;serial++;
    actions.control(p);
    actions.close();
    actions.focus(p);
    return true;
  }
  function note(text){
    get('race-target').hidden=!text;
    get('race-target').textContent=text;
  }
  // Chosen ghost: own best, or the fastest player on the board who left a route.
  const rivals=new Map();
  async function fastest(id){
    const known=rivals.get(id);
    if(known&&Date.now()-known.time<R.ghostCache) return known;
    const {top}=await loadBoard(id);
    for(const [i,{uid,nick,ms}] of top.slice(0,R.ghostTries).entries()){
      const frames=decodeTrack(await loadTrack(id,uid,ms),ms);
      if(!frames) continue;
      const rival={frames,nick,ms,rank:i+1,time:Date.now()};
      rivals.set(id,rival);
      return rival;
    }
    return null;
  }
  function haunt(r,view){
    const mode=data.settings.raceGhost,{id,online}=r.course;
    if(mode==='off') return;
    const own=()=>view.setGhost(readGhost(id,best(id)),R.sample,false);
    if(mode==='own'||!online||!onlineReady()) return own();
    const goal=target?.id===id?'目標 '+clock(target.ms)+'・':'';
    fastest(id).then(rival=>{
      if(run!==r) return;
      if(!rival){own();note(goal+'還沒有第一名的航跡');return;}
      view.setGhost(rival.frames,R.sample*R.track.every,true);
      note(goal+'第 '+rival.rank+' 名 '+rival.nick+' '+clock(rival.ms));
    }).catch(()=>{if(run===r){own();note(goal+'讀不到第一名，改用自己的幽靈船');}});
  }
  function leave(){
    if(!run) return;
    serial++;page=null;
    visual.dispose();p.dispose();actions.sea?.();
    run=p=visual=null;
    hud.hidden=true;
    document.body.classList.remove('racing');
    actions.control(player);
    actions.exit();
    actions.close();
  }
  function use(id){
    if(id!=='turn'||!actions.active()||run?.phase!=='running'||run.ready>run.t) return false;
    run.ready=run.t+turn.cooldown;
    run.boost=run.t+turn.duration;
    actions.sound('click');
    return true;
  }
  function sample(a,t,dt){
    const frames=run.frames;
    while(frames.length<R.maxSamples&&frames.length*R.sample<=run.t*1000){
      const f=(frames.length*R.sample/1000-t)/dt;
      frames.push(['x','z','heading'].map(key=>Math.round((a[key]+(p[key]-a[key])*f)*1000)/1000));
    }
  }
  function step(dt,input){
    const r=run,{course:c,t}=r;
    if(r.phase==='finished') return;
    if(r.phase==='countdown'){
      r.wait-=dt;
      if(r.wait>0) return;
      r.phase='running';dt=-r.wait;
      if(dt<=0) return;
    }
    const a={x:p.x,z:p.z,heading:p.heading},on=t<r.boost;
    p.turnFactor=on?turn.turn:1;p.boostFactor=on?turn.speed:1;p.thrustFactor=on?turn.thrust:1;
    p.move(input,dt,c.grip);
    r.t+=dt;
    obstacles(r,p,dt,visual.burst);
    const f=crossing(a,p,c.gates[r.gate],t,dt);
    const finish=f!==null&&r.gate===c.gates.length-1;
    if(finish) r.t=t+dt*f;
    r.ms=Math.round(r.t*1000);
    sample(a,t,dt);
    if(f!==null){
      const ms=Math.round((t+dt*f)*1000),old=best(c.id);
      if(old){r.delta=ms-old.splits[r.gate];r.deltaUntil=r.t+R.delta;}
      r.splits.push(ms);r.gate++;
      visual.burst(p,false);actions.sound('quest');
      if(finish){
        r.phase='finished';
        r.reward=c.weekly?finishWeek(c):award(data,c,ms);
        r.record=!old||ms<old.ms;
        // Debug tools can slow time or steer, so those runs never become records or reach the board.
        if(r.record&&actions.ranked!==false){
          keep(c,ms,r.splits);
          actions.save();
          if(r.frames.length<R.maxSamples) try{localStorage.setItem(ghostKey(c.id),JSON.stringify({ms,frames:r.frames}));}catch{}
        }else actions.save();
        result();
        return;
      }
    }
    const away=c.gates.every((g,i)=>distance(p,c.gates[i-1]??R.start,g)>R.warning);
    r.outside=away?r.outside+dt:0;
    if(r.outside>=R.rescue){
      const g=r.gate?gateAt(c.gates[r.gate-1],r.t):R.start;
      Object.assign(p,{x:g.x,z:g.z,vx:0,vz:0,heading:Math.PI-(g.angle??0)});
      r.outside=0;actions.focus(p);
    }
  }
  function state(){
    if(!run) return null;
    const {phase,gate,ms,t,course,hits,splits}=run,g=course.gates[gate];
    const next=g?gateAt(g,t):null;
    return {phase,gate,ms,hits,splits:[...splits],x:next?.x,z:next?.z,next,ship:{x:p.x,z:p.z}};
  }
  function render(camera,dt){
    const {t,ms,wait,course,gate,ready,boost,outside,delta,deltaUntil}=run;
    p.render(t,dt,true);
    visual.update(camera);
    get('race-time').textContent=clock(ms);
    const lap=course.lap?.length;
    get('race-count').textContent=lap?'第 '+Math.min(course.laps,Math.floor(gate/lap)+1)+' / '+course.laps+' 圈・旗門 '+(gate===lap*course.laps?lap:gate%lap)+' / '+lap:
      '旗門 '+gate+' / '+course.gates.length;
    get('race-progress').style.width=100*gate/course.gates.length+'%';
    const note=get('race-note'),late=delta>=0,showDelta=t>=1&&t<deltaUntil&&!outside;
    const text=wait>0?String(Math.ceil(wait)):outside?'偏離賽道，'+Math.ceil(R.rescue-outside)+' 秒後送回':
      t<1?'出發！':showDelta?(late?'慢 ':'快 ')+Math.abs(delta/1000).toFixed(2)+' 秒':'';
    if(note.textContent!==text) note.textContent=text;
    note.className=wait>0||t<1?'race-big':showDelta?(late?'race-late':'race-early'):'';
    const left=Math.max(0,ready-t),count=left?String(Math.ceil(left)):'';
    button.style.setProperty('--cooldown',Math.round(360*left/turn.cooldown)+'deg');
    const number=button.querySelector('em');
    if(number.textContent!==count) number.textContent=count;
    button.toggleAttribute('data-active',t<boost);
    button.setAttribute('aria-disabled',String(wait>0||left>0));
  }

  function add(parent,tag,text,click){
    const el=document.createElement(tag);
    el.textContent=text;
    if(click){el.type='button';el.className='primary-button';el.onclick=click;}
    parent.append(el);
    return el;
  }
  function show(name,title){
    serial++;page=name;
    panel.replaceChildren();
    actions.open();
    get('menu-title').textContent=title;
    panel.scrollTop=0;
    get('close-menu').focus({preventScroll:true});
  }
  function box(parent,name,tag='div'){
    const el=document.createElement(tag);
    el.className=name;
    parent.append(el);
    return el;
  }
  const stage=level=>['','bronze','silver','gold'][level]??'';
  function medalIcon(parent,level){
    const el=box(parent,'race-medal '+stage(level),'i');
    el.textContent=level?String(4-level):'–';
    el.title=medals[level];
    return el;
  }
  // The course drawn as a small chart, sailing from left to right.
  function chart(parent,c){
    const points=outline(c,104,30).map(([x,y])=>[x+8,y+(c.lap?10:12)]),n=points.length-1;
    const line=points.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join('L');
    const island=c.lap?'<circle cx="60" cy="25" r="8" fill="#f3dca0"/><circle cx="60" cy="25" r="5.4" fill="#54d9cf"/>':'';
    const marks=points.slice(1,-1).map(([x,y])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.7" fill="#e2432f" stroke="#fff3cf" stroke-width=".7"/>`).join('');
    const [x,y]=points[n];
    box(parent,'race-chart '+(c.look??'day')).innerHTML=`<svg viewBox="0 0 120 50" aria-hidden="true">${island}<path d="M${line}" fill="none" stroke="#0b566f" stroke-width="3.4" stroke-linejoin="round" opacity=".45"/><path d="M${line}" fill="none" stroke="#fff3cf" stroke-width="1.3" stroke-dasharray="2.6 2" stroke-linejoin="round"/>${marks}<circle cx="${points[0][0].toFixed(1)}" cy="${points[0][1].toFixed(1)}" r="2.6" fill="#5fd38a" stroke="#fff" stroke-width=".9"/><path d="M${x.toFixed(1)} ${y.toFixed(1)}v-10h7l-2 2.5 2 2.5h-7" fill="#f2c14e" stroke="#4a2c17" stroke-width=".9" stroke-linejoin="round"/></svg>`;
  }
  function menu(){
    turnWeek();
    show('courses','賽道模式');
    if(expired) add(box(panel,'race-invite'),'strong','這場每週賽已經結束，來挑戰本週的新賽道吧！');
    if(target&&findCourse(target.id)){
      const card=box(panel,'race-invite');
      add(card,'strong','朋友邀你挑戰：'+findCourse(target.id).name+' '+clock(target.ms));
      add(card,'button','接受挑戰',()=>start(target.id));
    }
    weekCard();
    const list=box(panel,'race-cards');
    for(const c of courses){
      const row=box(list,'race-card','article'),medal=data.race.medals[c.id]??0;
      chart(row,c);
      medalIcon(row,medal);
      add(row,'h3',c.name);
      add(row,'small',c.level+'・'+(c.lap?c.lap.length+' 道旗門 × '+c.laps+' 圈':c.gates.length+' 道旗門'));
      add(row,'small',c.danger).className='race-danger';
      const goals=box(row,'race-goals');
      for(const level of [3,2,1]){
        const goal=add(goals,'span',clock(c.times[level-1]).slice(0,-2));
        goal.prepend(medalIcon(goal,level));
      }
      add(row,'strong','最佳 '+clock(best(c.id)?.ms));
      const buttons=box(row,'race-buttons');
      add(buttons,'button','開始',()=>start(c.id));
      add(buttons,'button','排行榜',()=>board(c));
    }
    ghostChoice();
  }
  function ghostChoice(){
    const row=box(panel,'race-ghost');
    row.setAttribute('role','group');row.setAttribute('aria-label','幽靈船');
    add(row,'b','幽靈船');
    const tabs=box(row,'race-tabs'),buttons=Object.entries(R.ghosts).map(([key,text])=>[key,add(tabs,'button',text,()=>{
      data.settings.raceGhost=key;actions.save();mark();
    })]);
    const mark=()=>{for(const [key,button] of buttons) button.setAttribute('aria-pressed',String(key===data.settings.raceGhost));};
    mark();
    add(row,'small','和自己的最佳紀錄，或排行榜第一名的航跡一起跑');
  }
  // This week's course stands above the permanent ones.
  function weekCard(){
    const c=weeklyCourse(),left=weekEnd(c.week)-Date.now(),days=Math.floor(left/86400000);
    const card=box(panel,'race-week','article'),art=box(card,'race-week-art'),info=box(card,'race-week-info');
    chart(art,c);
    add(info,'small','每週賽・'+(days?'剩 '+days+' 天 ':'剩 ')+Math.max(1,Math.floor(left/3600000)%24)+' 小時').className='race-week-tag';
    add(info,'h3',c.name);
    add(info,'small',c.danger);
    add(info,'strong','本週最佳 '+clock(best(c.id)?.ms));
    const paid=(data.race.paid??0)>=c.week;
    add(info,'small',(paid?'✓ 已領完賽獎勵':'首次完賽 '+R.weekly.gold+' 金幣')+'・結算前十名得 '+R.weekly.prizes.at(-1)[1]+'～'+R.weekly.prizes[0][1]+' 寶石');
    const buttons=box(card,'race-buttons');
    add(buttons,'button','開始',()=>start(c.id));
    add(buttons,'button','排行榜',()=>board(c));
    const token=serial;
    settle().then(prize=>{
      if(!prize||token!==serial) return;
      const line=box(panel,'race-invite');
      panel.prepend(line);
      add(line,'strong','上週每週賽第 '+prize.rank+' 名'+(prize.gems?'，獲得 '+prize.gems+' 寶石！':'，差一點就進前十名！'));
    }).catch(()=>{});
  }
  // A missing receipt means the local best still needs uploading, including after reload.
  const uploads=new Map();
  function upload(id){
    const nick=data.race.nick,ms=best(id)?.ms,key='seaPlunder.sent2.'+slot(id),receipt=JSON.stringify([id,ms,nick]);
    // A weekly run that ends just after midnight still belongs to its own week; the rules have the last word.
    if((weekFrom(id)===null&&!findCourse(id)?.online)||actions.ranked===false||!ms||!nick||!onlineReady()) return Promise.resolve();
    try{if(localStorage.getItem(key)===receipt) return Promise.resolve();}catch{}
    if(uploads.has(id)) return uploads.get(id).then(()=>upload(id));
    const task=submitTime(id,ms,nick).then(async value=>{
      // The leaders' routes become ghosts for everybody. Without one the time still counts.
      const track=value.ms===ms&&value.rank<=R.ghostRank&&encodeTrack(readGhost(id,best(id)));
      if(track&&best(id)?.ms===ms) try{await submitTrack(id,ms,track);rivals.delete(id);}catch{return value;}
      try{localStorage.setItem(key,receipt);}catch{}
      return value;
    }).finally(()=>uploads.delete(id));
    uploads.set(id,task);
    return task;
  }
  function nickname(c,refresh){
    const form=box(panel,'race-nick');
    const label=add(form,'label','排行榜暱稱（最多 12 個字，請勿使用真名）');
    const input=add(label,'input','');
    input.placeholder='輸入暱稱';
    input.value=data.race.nick;input.autocomplete='off';
    const error=add(form,'span','');
    add(form,'button','儲存暱稱',()=>{
      const nick=cleanNick(input.value);
      if(!nick||nick!==input.value.trim()){error.textContent='請輸入有效暱稱';input.focus();return;}
      data.race.nick=nick;actions.save();refresh(c);
    });
  }
  async function standings(c,resultOnly){
    const token=serial,id=c.id;
    if(!c.online){
      if(!resultOnly) add(panel,'p','個人最佳 '+clock(best(id)?.ms));
      add(panel,'small','此賽道的線上排行榜即將開放');
      return;
    }
    if(!onlineReady()){
      add(panel,'p','線上排行榜尚未開放');
      if(!resultOnly) add(panel,'p','個人最佳 '+clock(best(id)?.ms));
      return;
    }
    if(!resultOnly||!data.race.nick) nickname(c,resultOnly?result:board);
    const status=add(panel,'p','載入中…');
    status.role='status';status.className='race-status';
    const retry=()=>add(panel,'button','重試',()=>resultOnly?result():board(c));
    let pending=!!best(id)&&!data.race.nick;
    for(const other of [weeklyCourse(),...courses]) if(other.id!==c.id) upload(other.id).catch(()=>{});
    try{await upload(id);}catch{pending=true;}
    if(token!==serial) return;
    const note=pending?'個人最佳 '+clock(best(id)?.ms)+' 待上傳 ・ ':'';
    try{
      const {top,mine,uid}=await loadBoard(id);
      if(token!==serial) return;
      status.textContent=note+(mine?'個人排名 第 '+mine.rank+' 名 ・ '+clock(mine.ms):top.length?'尚未上榜':'尚無排名');
      if(!top.length||pending) retry();
      if(!resultOnly&&top.length){
        const table=box(panel,'race-table','ol');
        for(const [i,row] of top.slice(0,50).entries()){
          const line=box(table,'race-row'+(row.uid===uid?' race-mine':''),'li');
          if(i<3) medalIcon(line,3-i);
          else add(line,'b',String(i+1));
          add(line,'span',row.nick);
          add(line,'strong',clock(row.ms));
        }
      }
    }catch{
      if(token!==serial) return;
      status.textContent=note+'目前離線或排行榜無法使用';retry();
    }
  }
  function board(c){
    show('board','排行榜');
    const tabs=box(panel,'race-tabs');
    tabs.classList.add('race-boards');
    for(const item of [weeklyCourse(),...courses]) add(tabs,'button',item.weekly?'本週賽':item.name,()=>board(item)).setAttribute('aria-pressed',String(item.id===c.id));
    standings(c,false);
  }
  function result(){
    const {course:c,reward,ms,hits}=run;
    show('result',c.name+' ・ 完賽');
    const sheet=box(panel,'race-result'),left=box(sheet,'race-score'),right=box(sheet,'race-next');
    if(!c.weekly) medalIcon(left,reward.medal);
    add(left,'strong',clock(ms));
    add(left,'span',run.record?'新紀錄！':'個人最佳 '+clock(best(c.id)?.ms)).className=run.record?'race-record':'';
    const goal=c.times[reward.medal];
    if(c.weekly) add(left,'small',data.race.nick?'每週一凌晨結算，前十名得寶石':'設定暱稱就能登上本週排行榜');
    else add(left,'small',goal?'離'+medals[reward.medal+1]+'還差 '+((ms-goal)/1000).toFixed(2)+' 秒':'已拿下最高的金牌！');
    if(target?.id===c.id) add(left,'b',versus(ms,target.ms));
    if(reward.gold) add(left,'small','獲得 '+reward.gold.toLocaleString('zh-TW')+' 金幣'+(reward.gems?'、'+reward.gems+' 寶石':''));
    add(right,'button','再跑一次',restart);
    add(right,'button','分享成績',()=>share(c,ms,reward.medal,hits));
    add(right,'button','排行榜',()=>board(c));
    add(right,'button','返回港灣',leave);
    standings(c,true);
  }
  function share(c,ms,medal,hits){
    actions.share({name:c.name,level:c.level,time:clock(ms),medal,hits,gates:c.gates.length,look:c.look??'day',
      line:outline(c,430,170),loop:!!c.lap,link:challengeLink(c.id,ms),
      message:'我在怒海掠奪者「'+c.name+'」跑出 '+clock(ms)+'，來挑戰我！'},result);
  }
  // A challenge from a link stays for this visit only.
  function invite(challenge){
    if(challenge.expired) expired=true;else target=challenge;
    menu();
    expired=false;
  }
  // Unit direction the camera looks ahead in: north on open courses, towards the next gate on a loop.
  function lead(v){
    const next=run.course.lap&&run.course.gates[run.gate];
    if(!next) return run.course.lap?v.set(0,0):v.set(0,-1);
    const g=gateAt(next,run.t),d=Math.hypot(g.x-p.x,g.z-p.z)||1;
    v.set((g.x-p.x)/d,(g.z-p.z)/d);
  }
  function pause(){
    show('pause','賽道暫停');
    const right=box(panel,'race-next');
    add(right,'button','繼續比賽',back);
    add(right,'button','重跑',restart);
    add(right,'button','離開賽道',leave).className='primary-button danger-button';
  }
  function back(){
    if(page==='board') return run?result():menu();
    if(page==='result') return leave();
    page=null;serial++;actions.close();
    get(run?'race-pause':'drawer-tab').focus({preventScroll:true});
  }
  // The weekly course may have ended meanwhile.
  function restart(){if(run&&!start(run.course.id)){leave();menu();}}
  get('title-race').onclick=menu;
  get('race-open').onclick=()=>actions.available()?menu():actions.locked();
  get('race-restart').onclick=restart;
  get('race-leave').onclick=leave;
  get('race-pause').onclick=pause;
  // Mobile browsers do not send click while another finger holds the wheel.
  button.addEventListener('pointerdown',event=>{event.preventDefault();if(event.pointerType!=='mouse'||event.button===0) use('turn');});
  button.addEventListener('click',event=>{if(event.detail===0) use('turn');});
  return {start,step,render,state,leave,use,restart,back,pause,invite,lead,get look(){return run?.course.look;},get ship(){return p;},get time(){return run?.t;}};
}
