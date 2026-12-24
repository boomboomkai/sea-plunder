import { challenge,claimed } from './weekly.js';
import { createShareCard } from './shareCard.js';
import { CHAPTERS, QUESTS, ENEMIES, FLOW, PLAYER, PORT, UI, TUTORIAL, TUTORIAL_GUIDE, ACHIEVEMENTS, TROPHIES, DAILY, SETTINGS } from './config.js';
import { canAffordUpgrade } from './economy.js';
import { isFinalBand, playerStats, totalRank, upgradeCost, levelList } from './progression.js';
import { screenPosition, spriteIcon } from './vfx.js';
import { achievementProgress } from './retention.js';
import { toGamePoint } from './viewport.js';
import { FLEET_TACTICS } from './config.js';
import { createShipyard } from './shipyard.js';
import { decodeBackup } from './backup.js';
import { hasImportBackup } from './save.js';
import { createLogbook } from './logbook.js';
import { canAffordCrew, crewBonus } from './crew.js';
import { codexWaiting } from './codex.js';
import { bindAccessibility } from './accessibility.js';
import { hapticsSupported } from './haptics.js';

const get=id=>document.getElementById(id);
const coins=new Intl.NumberFormat('zh-TW');
const compact=new Intl.NumberFormat('en-US',{maximumFractionDigits:UI.formatDigits,useGrouping:false});
const money=value=>{
  const units=UI.moneyUnits;
  let index=units.findIndex(([scale])=>value>=scale);
  if(index<0) return coins.format(value);
  let [scale,suffix]=units[index];
  if(index>0&&Number(compact.format(value/scale))*scale>=units[index-1][0]){
    [scale,suffix]=units[index-1];
  }
  return `${compact.format(value/scale)}${suffix}`;
};
const priceText=value=>value<UI.fullPriceLimit?coins.format(value):money(value);

const titles={chart:'航海圖','quest-log':'任務',pause:'航行暫停',achievements:'成就',upgrade:'造船廠',help:'操作說明',restart:'重新開始',backup:'備份存檔',install:'全螢幕遊玩',victory:'傳說海盜王'};
Object.assign(titles,{race:'賽道模式',share:'分享戰績',crew:'船員',codex:'圖鑑'});
const subPages=['help','restart','achievements','install','backup','share'];
const zoneNames=['港灣','翡翠淺海','骷髏海峽','王冠深海'];
const upgradeIcons=['hull','cannon','crate','sail'];
const upgrades=['船體','火砲','貨艙','航速'];
const tutorial=TUTORIAL_GUIDE.lines;
const paintedIcon=(set,id)=>id==='whale'?
  '<svg class="retention-icon" viewBox="0 0 48 48" aria-hidden="true"><path fill="#ffe3b3" stroke="#573923" stroke-width="2" d="M24 3Q5 4 8 20L13 28 21 44 18 22 24 27 30 22 27 44 35 28 40 20Q43 4 24 3Z"/><path fill="#342b28" d="M11 13L20 17 16 21 12 19ZM37 13L28 17 32 21 36 19Z"/></svg>':
  `<img class="retention-icon" src="./assets/${set}/icon_${id}.webp" alt="">`;
const rewards=({gold,gems})=>[
  gold?`${paintedIcon('ui','coins')}${coins.format(gold)} 金幣`:'',
  gems?`${paintedIcon('ui','gem')}${coins.format(gems)} 寶石`:''
].join(' ');
const meter=(value,goal)=>`<progress value="${value}" max="${goal}" aria-label="進度"></progress><small>${coins.format(value)}／${coins.format(goal)}</small>`;
const card=(item,unlocked,details)=>`<article class="retention-card ${unlocked?'':'locked'}">${paintedIcon('icons',item.icon)}
  <strong>${item.title}</strong>${details}</article>`;

function projected(el,camera,x,y,z){
  const p=screenPosition(camera,x,y,z);
  el.hidden=!p;
  if(p) el.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
}
function statChips(stats,next,index){
  const change=(label,current,upgraded)=>`<span><em>${label}</em><b>${current}</b>${current===upgraded?'':`<i>→</i><b class="up">${upgraded}</b>`}</span>`;
  switch(index){
    case 0:return change('耐久',stats.hp,next.hp);
    case 1:return change('傷害',stats.damage,next.damage)+
      change('單側',`${stats.guns} 砲`,`${next.guns} 砲`);
    case 2:return change('貨艙',`${stats.cargo} 箱`,`${next.cargo} 箱`);
    default:return change('航速',stats.speed.toFixed(2),next.speed.toFixed(2));
  }
}

export function createUI(data,player,quests,gates,actions,hadSave) {
  const menu=get('menu'),title=get('title-screen'),hud=get('game-hud'),start=get('start');
  const content=get('game-content'),chartButton=get('chart-open'),questButton=get('quest-open');
  const drawer=get('hud-drawer'),drawerTab=get('drawer-tab'),drawerMenu=get('drawer-menu');
  function drawerLabel(){
    const hasNotification=drawerMenu.querySelector('.notification-dot:not([hidden])');
    const label=data.settings.drawerOpen?'收合選單':hasNotification?'展開選單，有新通知':'展開選單';
    if(drawerTab.getAttribute('aria-label')!==label) drawerTab.setAttribute('aria-label',label);
  }
  function setDrawer(open){
    if(!open&&drawerMenu.contains(document.activeElement)) drawerTab.focus({preventScroll:true});
    drawer.toggleAttribute('data-open',open);
    drawerMenu.inert=!open;
    drawerTab.setAttribute('aria-expanded',String(open));
    drawerTab.firstElementChild.textContent=open?'▶':'◀';
    const changed=data.settings.drawerOpen!==open;
    data.settings.drawerOpen=open;
    drawerLabel();
    if(changed) actions.save();
  }
  setDrawer(data.settings.drawerOpen);
  drawerTab.addEventListener('click',()=>setDrawer(!data.settings.drawerOpen));
  document.addEventListener('pointerdown',event=>{
    if(data.settings.drawerOpen&&!drawer.contains(event.target)) setDrawer(false);
  },true);
  const questLog=get('quest-log-content');
  const guideToggle=get('guide-toggle'),guideDot=get('guide-dot'),questDetails=get('quest-details');
  const returnButton=get('pilot-return');
  const guideLabel=()=>guideToggle.setAttribute('aria-label',data.settings.guideOpen?'收合任務與提示':
    guideDot.hidden?'顯示任務與提示':'顯示任務與提示，有新通知');
  function notifyGuide(){
    if(data.settings.guideOpen||!guideDot.hidden) return;
    guideDot.hidden=false;
    guideLabel();
  }
  function setGuide(open){
    data.settings.guideOpen=open;
    questDetails.hidden=!open;
    if(!open){
      hint.hidden=true;
      get('tutorial-hand').hidden=true;
    }
    if(open) guideDot.hidden=true;
    guideToggle.setAttribute('aria-expanded',String(open));
    guideLabel();
  }
  const overlay=get('full-callout'),message=get('message'),hint=get('hint');
  setGuide(data.settings.guideOpen);
  guideToggle.addEventListener('click',()=>{
    setGuide(!data.settings.guideOpen);
    hudTime=0;
    actions.save();
  });
  const upgradeButton=get('upgrade-open'),goldWallet=get('gold-wallet');
  const gemWallet=get('gem-wallet');
  const {retention,endless}=actions;
  const dailyPanel=get('daily-panel'),dailyButton=get('daily-open'),dailyList=get('daily-list');
  const dailyClose=get('daily-close'),dailyTabs=[get('daily-login-tab'),get('daily-tasks-tab')];
  let dailyTab=0;
  const endlessCard=get('endless-card'),endlessStatus=get('endless-status'),endlessAction=get('endless-action');
  const achievementToast=get('achievement-toast'),pop=get('tutorial-pop');
  const achievements=[];
  let achievementUntil=0,popUntil=0,dragged=false,dailySignature='';
  const sensitivity=get('sensitivity');
  Object.assign(sensitivity,{min:SETTINGS.minSensitivity,max:SETTINGS.maxSensitivity,step:SETTINGS.sensitivityStep});
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let coinBounce,chestBounce;
  const gold=get('gold'),gems=get('gems'),cargo=get('cargo-count'),hp=get('hp-value');
  const gateCard=get('gate-card'),yardCard=get('yard-card'),questBanner=get('quest'),chest=get('quest-chest');
  chest.addEventListener('animationend',event=>{
    if(event.animationName==='open-chest') chest.classList.remove('chest-burst');
  });
  const cards=upgrades.map((name,index)=>{
    const card=document.createElement('article');
    card.className='upgrade-card';
    card.innerHTML=`<span class="medallion">${spriteIcon(upgradeIcons[index])}</span><div class="upgrade-info"><strong></strong><div class="pips"></div><small></small></div><button class="primary-button" type="button"><img class="icon" src="./assets/ui/icon_coins.webp" alt=""><span></span></button>`;
    const title=card.querySelector('strong'),pips=card.querySelector('.pips'),stats=card.querySelector('small'),button=card.querySelector('button');
    const levels=Array.from({length:PLAYER.maxLevel},()=>pips.appendChild(document.createElement('i')));
    button.addEventListener('click',()=>{
      if(actions.upgrade(index,shipyard.selection().instanceId)){
        refreshUpgrade();
      }
    });
    get('upgrade-list').append(card);
    return {name,title,levels,stats,button};
  });
  let shownGold=data.gold,shownGems=-1,shownHp=-1,shownCargo=-1,shownHpMax=-1,shownCargoMax=-1;
  let invited=false,mode='title',noticeUntil=0,yardUntil=0,hudTime=0,lastQuest=-1,shownProgress=-1,lastGate=-1,shownSunk=-1;
  let focusBefore=null,lastQuestHint='',lastCoach='';
  let noticedQuest=quests.snapshot();
  start.textContent=hadSave?'繼續航行':'開始航行';
  const newAdventure=get('new-adventure');
  newAdventure.hidden=!hadSave;
  const shipyard=createShipyard(data,actions.shipyard,actions.fleet,refreshUpgrade);
  const logbook=createLogbook(data,actions.logbook);
  const raceButton=get('race-open'),crewButton=get('crew-open'),codexDot=get('codex-dot');
  const orders=get('fleet-orders');
  const salvageButton=get('fleet-salvage');
  const tacticButtons=orders.querySelectorAll('[data-tactic]');
  let shownTactic;
  function fleetOrder(tactic){
    if(mode==='play'&&!menu.open) actions.fleet.tactic(tactic);
  }
  salvageButton.addEventListener('click',()=>{
    if(mode==='play'&&!menu.open) actions.fleet.toggleSalvage();
  });
  let shownSalvage;
  for(const button of tacticButtons) button.addEventListener('click',()=>fleetOrder(button.dataset.tactic));
  window.addEventListener('keydown',event=>{
    if(actions.racing()||!dailyPanel.hidden||event.code!=='KeyF'||event.repeat||event.ctrlKey||event.metaKey||event.altKey||
      event.target?.matches?.('input,select,textarea,[contenteditable]')) return;
    fleetOrder(FLEET_TACTICS[(FLEET_TACTICS.indexOf(data.fleetTactic)+1)%FLEET_TACTICS.length]);
  });
  function refreshUpgrade(){
    const {name,type,levels:equipment}=shipyard.selection();
    const loadout=levelList(equipment);
    const shipName=document.createElement('b');
    shipName.textContent=name;
    const next=loadout.every(level=>level>=PLAYER.maxLevel)&&!isFinalBand(type)?'・購買下一艘船可繼續變強':'';
    get('upgrade-total').replaceChildren(shipName,`・裝備總階級 ${totalRank(type,equipment)}・金幣 ${coins.format(data.gold)}${data.crew.gunner?`・砲手傷害 +${Number((crewBonus(data,'gunner')*100).toFixed(1))}%`:''}${next}`);
    cards.forEach(({name,title,levels,stats,button},i)=>{
      const level=loadout[i],max=level>=PLAYER.maxLevel;
      const nextLevels=loadout.slice();
      nextLevels[i]++;
      title.textContent=`${name} Lv.${level} / ${PLAYER.maxLevel}`;
      levels.forEach((pip,j)=>pip.classList.toggle('active',j<level));
      const current=playerStats(loadout,type);
      stats.innerHTML=statChips(current,max?current:playerStats(nextLevels,type),i);
      const cost=upgradeCost(i,level,type);
      button.classList.toggle('maxed',max);
      button.lastElementChild.textContent=max?'已滿級':priceText(cost);
      button.disabled=max||data.gold<cost;
      button.setAttribute('aria-label',max?`${name}已滿級`:`花費 ${priceText(cost)} 金幣升級${name}`);
    });
  }

  function showcase(){
    get('endless-best').textContent='無盡海域最高紀錄　'+(data.stats.bestWave?'第 '+coins.format(data.stats.bestWave)+' 波':'尚無紀錄');
    get('achievement-grid').innerHTML=ACHIEVEMENTS.map(item=>{
      const unlocked=!!data.achievements[item.id];
      const value=unlocked?item.goal:Math.min(item.goal,achievementProgress(data,item.stat));
      return card(item,unlocked,(item.goal>1?meter(value,item.goal):'')+
        '<small>'+(unlocked?'已解鎖':'未解鎖')+'</small><small class="retention-reward">'+rewards(item)+'</small>');
    }).join('');
    get('trophy-grid').innerHTML=TROPHIES.map(item=>{
      const collected=item.id==='bounty'?data.bossDefeated:Object.hasOwn(data.eventClears,item.id);
      return card(item,collected,'<small>'+(collected?'已收藏':'尚未收藏')+'</small>');
    }).join('');
  }
  const claimButton=(id,label,enabled)=>`<button class="primary-button" type="button" data-claim="${id}" ${enabled?'':'disabled'}>${label}</button>`;
  function refreshDaily(){
    const {login,bonus,tasks}=retention.marks(),available=login||bonus||tasks;
    get('daily-dot').hidden=!available;
    drawerLabel();
    const label=available?'每日，有獎勵可領取':'每日';
    if(dailyButton.getAttribute('aria-label')!==label) dailyButton.setAttribute('aria-label',label);
    if(dailyPanel.hidden) return;
    const streak=retention.streak();
    const signature=JSON.stringify([dailyTab,data.daily.day,streak,login,bonus,data.daily.bonus,
      data.daily.tasks.map(task=>[task.id,task.claimed,retention.taskProgress(task)])]);
    if(dailySignature===signature) return;
    dailySignature=signature;
    const focusId=document.activeElement?.dataset.claim;
    dailyList.innerHTML=dailyTab===0?`<div class="login-grid">${DAILY.login.map((reward,i)=>{
      const day=i+1,claimed=data.daily.loginDays.includes(day),claimable=day===streak&&login;
      const status=claimed?'✓ 已領取':claimable?'點一下領取':day<streak?'已過期':'未解鎖';
      const details=`<b>第 ${day} 天</b><span>${rewards(reward)}</span><small>${status}</small>`;
      return claimable?
        `<button class="today" type="button" data-claim="login">${details}</button>`:
        `<div class="${claimed?'claimed':'locked'}">${details}</div>`;
    }).join('')}</div>`:`
      ${data.daily.tasks.map(task=>{
        const {title}=DAILY.pool.find(item=>item.id===task.id);
        const value=retention.taskProgress(task);
        return `<div class="daily-row"><div><strong>${title.replace('{n}',coins.format(task.goal))}</strong>
          ${meter(value,task.goal)}<span class="retention-reward">${rewards(task)}</span></div>
          ${claimButton(task.id,task.claimed?'已領取':'領取',!task.claimed&&value>=task.goal)}</div>`;
      }).join('')}
      <div class="daily-row"><div><img class="retention-icon" src="./assets/ui/chest_closed.webp" alt=""><strong>全數完成寶箱</strong>
      <span class="retention-reward">${rewards(DAILY.bonus)}</span></div>
      ${claimButton('bonus',data.daily.bonus?'已領取':'領取',bonus)}</div>`;
    if(focusId){
      const button=Array.from(dailyList.querySelectorAll('button')).find(el=>el.dataset.claim===focusId&&!el.disabled);
      (button??dailyTabs[dailyTab]).focus({preventScroll:true});
    }
  }
  function showDaily(open){
    if(open){
      setDrawer(false);
      retention.rollDay();
    }
    dailyPanel.hidden=!open;
    content.inert=open;
    dailyButton.setAttribute('aria-expanded',String(open));
    if(mode==='play') actions.enabled(!open);
    refreshDaily();
    if(open) dailyClose.focus();
    else if(mode==='play') drawerTab.focus({preventScroll:true});
  }
  function settings(){
    const s=data.settings;
    for(const [id,on,label] of [['toggle-sfx',s.sfxOn,'音效'],['toggle-music',s.musicOn,'音樂'],['toggle-mute',s.muted,'全域靜音'],['toggle-shake',s.shake,'鏡頭震動'],['toggle-haptics',s.haptics,'手機震動'],['toggle-fps',s.showFps,'顯示幀數']]){
      const el=get(id);
      el.textContent=`${label} ${on?'開啟':'關閉'}`;
      el.setAttribute('aria-pressed',String(on));
    }
    get('quality').value=s.quality;
    get('control-mode').value=s.controlMode;
    sensitivity.disabled=s.controlMode!=='joystick';
    sensitivity.value=s.sensitivity;
    get('sensitivity-value').textContent=Math.round(s.sensitivity*100)+'％';
    get('fps').hidden=!s.showFps;
    get('master-volume').value=s.master;
    get('sfx-volume').value=s.sfx;
    get('music-volume').value=s.music;
  }
  function refreshQuestLog(){
    const {index,progress,goal}=quests.snapshot();
    const summary=document.createElement('strong');
    summary.textContent=`已完成 ${Math.min(index,QUESTS.length)} / ${QUESTS.length}`;
    questLog.replaceChildren(summary);
    let first=0;
    for(const [end,title] of CHAPTERS){
      const section=document.createElement('section');
      const heading=document.createElement('h3');
      heading.textContent=title;
      const list=document.createElement('ul');
      for(let i=first;i<end;i++){
        const [name,,,goldReward,gemReward]=QUESTS[i];
        const row=document.createElement('li');
        if(i>index){
          row.className='quest-locked';
          row.textContent='？？？';
        } else {
          const completed=i<index;
          row.className=completed?'quest-complete':'quest-current';
          if(!completed) row.setAttribute('aria-current','step');
          const label=document.createElement('strong');
          label.textContent=completed?`✓ ${name}`:`${name}　${progress}/${goal}`;
          const reward=document.createElement('small');
          reward.textContent=`${coins.format(goldReward)} 金幣${gemReward?` ＋ ${coins.format(gemReward)} 寶石`:''}`;
          row.append(label,reward);
        }
        list.append(row);
      }
      section.append(heading,list);
      questLog.append(section);
      first=end;
    }
    questLog.scrollTop=0;
  }
  function open(next){
    if(mode==='share') share.release();
    setDrawer(false);
    if(!menu.open) focusBefore=document.activeElement;
    if(mode==='upgrade'&&next!=='upgrade') shipyard.close();
    mode=next;
    menu.classList.toggle('chart-panel',next==='chart');
    chartButton.setAttribute('aria-expanded',String(next==='chart'));
    questButton.setAttribute('aria-expanded',String(next==='quest-log'));
    get('menu-title').textContent=titles[next];
    for(const key of Object.keys(titles)) get(`${key}-content`).hidden=key!==next;
    get('close-menu').hidden=next==='victory';
    get('yard-depart').hidden=next!=='upgrade';
    hint.hidden=true;
    if(!dailyPanel.hidden) showDaily(false);
    pop.hidden=true;
    get('tutorial-hand').hidden=true;
    if(next==='upgrade'){
      if(!data.upgradeHintSeen){data.upgradeHintSeen=true;actions.save();}
      shipyard.open();
    }
    if(next==='pause'){
      get('tutorial-skip').hidden=data.tutorial===TUTORIAL.done;
      settings();
    }
    if(next==='achievements') showcase();
    if(next==='backup') resetBackup();
    if(next==='quest-log') refreshQuestLog();
    if(next==='crew'||next==='codex') logbook[next]();
    if(!menu.open){
      content.inert=true;
      menu.show();
    }
    actions.enabled(false);
    if(['chart','quest-log','crew','codex'].includes(next)) get('close-menu').focus({preventScroll:true});
  }
  // The race menu can sit on top of the title screen; closing it goes back there.
  function closeRace(){
    if(mode!=='race'||title.hidden) return close();
    mode='title';
    menu.close();
    content.inert=false;
    get('title-race').focus({preventScroll:true});
  }
  function close(){
    if(mode==='title'||mode==='play') return;
    if(mode==='share') share.release();
    if(mode==='upgrade') shipyard.close();
    if(mode==='codex'&&logbook.back()) return;
    const chart=mode==='chart',questLogOpen=mode==='quest-log',book=mode==='crew'||mode==='codex';
    mode='play';
    menu.close();
    content.inert=false;
    focusBefore?.blur();
    document.activeElement?.blur();
    actions.enabled(true);
    if(chart){
      menu.classList.remove('chart-panel');
      chartButton.setAttribute('aria-expanded','false');
      drawerTab.focus({preventScroll:true});
    }
    if(book) drawerTab.focus({preventScroll:true});
    if(questLogOpen){
      questButton.setAttribute('aria-expanded','false');
      drawerTab.focus({preventScroll:true});
    }
  }
  function back(){
    if(mode==='share') return share.back();
    if(!title.hidden){
      mode='title';
      menu.close();
      content.inert=false;
      newAdventure.focus();
    } else open('pause');
  }
  function skipTitle(){
    if(mode!=='title') return;
    mode='play';
    title.hidden=true;
    hud.hidden=false;
    actions.enabled(true);
    actions.start();
    get('fps').hidden=!data.settings.showFps;
    refreshDaily();
  }
  function victory(){
    const {time,boarded,earned,sunk}=data.stats,minutes=Math.floor(time/60),seconds=Math.floor(time%60);
    get('victory-stats').innerHTML=`<dt>航行時間</dt><dd>${minutes} 分 ${seconds} 秒</dd><dt>登船艘數</dt><dd>${coins.format(boarded)}</dd><dt>沉沒敵船</dt><dd>${coins.format(sunk)}</dd><dt>累計獲得金幣</dt><dd>${coins.format(earned)}</dd>`;
    open('victory');
  }
  function reward({gold:rewardGold,gems:rewardGems},source){
    if(reduceMotion.matches) return;
    const chestRect=chest.getBoundingClientRect();
    if(!source&&chestRect.width){
      chestBounce?.cancel();
      chest.classList.remove('chest-burst');
      void chest.offsetWidth;
      chest.classList.add('chest-burst');
      chestBounce=chest.animate([{scale:1},{scale:1.45,rotate:'-12deg'},{scale:1}],{duration:FLOW.rewardFlight*1000});
    }
    const eventRect=get('event-name').getBoundingClientRect();
    const from=source??(chestRect.width?chestRect:eventRect.width?eventRect:guideToggle.getBoundingClientRect());
    if(!from.width) return;
    const origin=toGamePoint(from.left+from.width/2,from.top+from.height/2);
    for(const [amount,id,asset] of [[rewardGold,'gold-wallet','icon_coins'],[rewardGems,'gem-wallet','icon_gem']]){
      if(!amount) continue;
      const to=get(id).getBoundingClientRect();
      const target=toGamePoint(to.left+to.width/2,to.top+to.height/2);
      const token=document.createElement('img');
      token.className='reward-token';
      token.src=`./assets/ui/${asset}.webp`;
      token.alt='';
      token.style.left=`${origin.x}px`;
      token.style.top=`${origin.y}px`;
      (source?dailyPanel:content).append(token);
      const x=target.x-origin.x,y=target.y-origin.y;
      token.animate([
        {transform:'translate(-50%,-50%) scale(1.25)'},
        {transform:`translate(${x*.35}px,${y*.35-28}px) scale(1.35)`},
        {transform:`translate(${x}px,${y}px) scale(.45)`,opacity:.25}
      ],{duration:FLOW.rewardFlight*1000,easing:'ease-in-out'}).finished.then(()=>token.remove(),()=>token.remove());
    }
  }
  function toast(text,t,chapter=false){
    message.classList.toggle('chapter-complete',chapter);
    message.lastElementChild.textContent=text;
    if(!message.hidden&&!reduceMotion.matches){
      message.getAnimations().forEach(animation=>animation.cancel());
      message.animate([{opacity:0},{opacity:1}],{duration:220});
    }
    noticeUntil=t+(chapter?FLOW.chapterToast:FLOW.toast);
    message.hidden=false;
  }
  function soundSettings(key,value){
    data.settings[key]=value;
    actions.settings(key);
    settings();
  }
  start.addEventListener('click',skipTitle);
  newAdventure.addEventListener('click',()=>open('restart'));
  function toggleChart(){
    if(mode==='play') open('chart');
    else if(mode==='chart') close();
  }
  chartButton.addEventListener('click',toggleChart);
  questButton.addEventListener('click',()=>{if(mode==='play') open('quest-log');});
  get('menu-backdrop').addEventListener('click',()=>{if(mode==='chart'||mode==='quest-log') close();});
  get('pause').addEventListener('click',()=>open('pause'));
  get('yard-depart').addEventListener('click',()=>{actions.click();close();});
  for(const id of ['upgrade-open','yard-upgrade']) get(id).addEventListener('click',()=>{
    yardUntil=0;
    open('upgrade');
  });
  get('gate-unlock').addEventListener('click',()=>gates.unlock());
  for(const id of ['resume','close-menu','victory-continue']) get(id).addEventListener('click',()=>{
    if(mode==='race') return actions.raceBack();
    if(mode==='victory'){data.victorySeen=true;actions.save();}
    if(subPages.includes(mode)) back();
    else close();
  });
  const share=createShareCard(data,player,open,close);
  for(const id of ['crew','codex']) get(id+'-open').addEventListener('click',()=>{if(mode==='play') open(id);});
  get('achievements-open').addEventListener('click',()=>open('achievements'));
  get('achievements-back').addEventListener('click',back);
  get('tutorial-skip').addEventListener('click',()=>{actions.skipTutorial();get('tutorial-skip').hidden=true;});
  dailyButton.addEventListener('click',()=>showDaily(dailyPanel.hidden));
  dailyClose.addEventListener('click',()=>showDaily(false));
  function selectDailyTab(index){
    dailyTab=index;
    dailyTabs.forEach((tab,i)=>{
      tab.setAttribute('aria-selected',String(i===index));
      tab.tabIndex=i===index?0:-1;
    });
    dailyList.setAttribute('aria-labelledby',dailyTabs[index].id);
    dailyList.scrollTop=0;
    refreshDaily();
  }
  dailyTabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>selectDailyTab(index));
    tab.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?1:1-index;
      selectDailyTab(next);
      dailyTabs[next].focus();
    });
  });
  dailyPanel.addEventListener('keydown',event=>{
    if(event.key!=='Tab') return;
    const stops=Array.from(dailyPanel.querySelectorAll('button:not(:disabled):not([tabindex="-1"]), [role="tabpanel"]'));
    const first=stops[0],last=stops.at(-1);
    if(event.shiftKey&&document.activeElement===first){
      event.preventDefault();
      last.focus();
    } else if(!event.shiftKey&&document.activeElement===last){
      event.preventDefault();
      first.focus();
    }
  });
  dailyList.addEventListener('click',event=>{
    const button=event.target.closest('button[data-claim]');
    if(!button) return;
    if(retention.rollDay()){
      refreshDaily();
      return;
    }
    if(retention.claim(button.dataset.claim,button.getBoundingClientRect())){
      refreshDaily();
      if(!button.isConnected&&!dailyPanel.contains(document.activeElement)) dailyTabs[dailyTab].focus();
    }
  });
  const weeklyAction=get('weekly-action'),weeklyInfo=get('weekly-info'),seaTitle=get('endless-title');
  let lastRun,lastWave,lastRest,lastCount,lastSeconds,lastClock;
  weeklyAction.addEventListener('click',actions.startWeekly);
  endlessAction.addEventListener('click',()=>endless.active?actions.leaveEndless():actions.startEndless());
  bindAccessibility(data.settings,soundSettings);
  get('quality').addEventListener('change',event=>soundSettings('quality',event.target.value));
  get('control-mode').addEventListener('change',event=>soundSettings('controlMode',event.target.value));
  sensitivity.addEventListener('input',event=>soundSettings('sensitivity',Number(event.target.value)));
  get('help-open').addEventListener('click',()=>open('help'));
  get('restart-open').addEventListener('click',()=>open('restart'));
  for(const id of ['restart-back','help-back']) get(id).addEventListener('click',back);
  get('restart-confirm').addEventListener('click',actions.restart);

  // Save backup: a text code the player can keep or carry to another device.
  const backupCode=get('backup-code'),backupInput=get('backup-input'),backupStatus=get('backup-status');
  const backupConfirm=get('backup-confirm');
  let incoming=null;
  function backupSay(text,bad=false){
    backupStatus.textContent=text;
    backupStatus.toggleAttribute('data-bad',bad);
  }
  function resetBackup(){
    incoming=null;
    backupCode.value=actions.exportSave();
    backupInput.value='';
    backupConfirm.hidden=true;
    get('backup-undo').hidden=!hasImportBackup();
    refreshLog();
    backupSay('');
  }
  function checkBackup(){
    const {error,data:save,summary}=decodeBackup(backupInput.value);
    incoming=save??null;
    backupConfirm.hidden=!save;
    backupSay(error??'',!!error);
    if(!save) return;
    get('backup-summary').textContent=`金幣 ${coins.format(summary.gold)}・寶石 ${coins.format(summary.gems)}・任務 ${Math.min(summary.quest,QUESTS.length)}／${QUESTS.length}・船艦 ${summary.ships} 艘`;
    backupConfirm.scrollIntoView({block:'nearest'});
  }
  function refreshLog(){
    const count=actions.errorLog?.count()??0;
    get('error-log-status').textContent=count?`這台裝置記到 ${count} 筆異常。複製後可以貼給開發者。`:'目前沒有異常紀錄。';
    get('error-log-copy').hidden=get('error-log-clear').hidden=!count;
  }
  get('error-log-copy').addEventListener('click',async()=>{
    try{
      await navigator.clipboard.writeText(actions.errorLog.text());
      get('error-log-status').textContent='已複製異常紀錄。';
    }catch{get('error-log-status').textContent='無法複製，請改用其他瀏覽器再試一次。';}
  });
  get('error-log-clear').addEventListener('click',()=>{actions.errorLog.clear();refreshLog();});
  get('backup-open').addEventListener('click',()=>open('backup'));
  get('backup-back').addEventListener('click',back);
  get('backup-copy').addEventListener('click',async()=>{
    try {
      await navigator.clipboard.writeText(backupCode.value);
      backupSay('已複製存檔碼，貼到記事本或傳給自己保存。');
    } catch {
      backupCode.focus();
      backupCode.select();
      backupSay('無法自動複製，已幫你全選，請手動複製。');
    }
  });
  get('backup-download').addEventListener('click',()=>{
    const now=new Date(),pad=value=>String(value).padStart(2,'0');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([backupCode.value],{type:'text/plain'}));
    link.download=`sea-plunder-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}.txt`;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
    backupSay('存檔檔案已下載。');
  });
  get('backup-pick').addEventListener('click',()=>get('backup-file').click());
  get('backup-file').addEventListener('change',async event=>{
    const [file]=event.target.files;
    event.target.value='';
    if(!file) return;
    if(file.size>1000000){backupSay('檔案太大，這不是怒海掠奪者的存檔。',true);return;}
    try{backupInput.value=await file.text();}
    catch{backupSay('無法讀取這個檔案。',true);return;}
    checkBackup();
  });
  get('backup-check').addEventListener('click',checkBackup);
  backupInput.addEventListener('input',()=>{incoming=null;backupConfirm.hidden=true;backupSay('');});
  get('backup-apply').addEventListener('click',()=>{
    if(incoming&&!actions.importSave(incoming)) backupSay('無法寫入存檔。請確認瀏覽器允許本機儲存。',true);
  });
  get('backup-undo').addEventListener('click',()=>{
    if(!actions.undoImport()) backupSay('無法還原匯入前的存檔。',true);
  });
  get('toggle-haptics').hidden=!hapticsSupported();

  let applyUpdate=null;
  const updateNotice=get('update-notice');
  get('update-now').addEventListener('click',()=>{updateNotice.hidden=true;applyUpdate?.();});
  get('update-later').addEventListener('click',()=>{updateNotice.hidden=true;});
  // Add-to-home-screen guide (full-screen play on phones)
  const INSTALL_KEY='seaPlunder.installGuide';
  const standalone=()=>matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches||navigator.standalone===true;
  const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let installEvent=null;
  addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;get('install-native').hidden=false;});
  function installTab(ios){
    get('install-ios').hidden=!ios;get('install-android').hidden=ios;
    get('install-tab-ios').setAttribute('aria-selected',String(ios));
    get('install-tab-android').setAttribute('aria-selected',String(!ios));
  }
  function openInstall(){
    installTab(isIOS||!/Android/.test(navigator.userAgent));
    get('install-standalone').hidden=!standalone();
    get('install-native').hidden=!installEvent;
    open('install');
  }
  function finishInstall(state){
    try{localStorage.setItem(INSTALL_KEY,state);}catch{}
    back();
  }
  get('install-tab-ios').addEventListener('click',()=>installTab(true));
  get('install-tab-android').addEventListener('click',()=>installTab(false));
  get('install-open').addEventListener('click',openInstall);
  get('install-open-pause').addEventListener('click',openInstall);
  get('install-done').addEventListener('click',()=>finishInstall('done'));
  get('install-later').addEventListener('click',()=>finishInstall('later'));
  get('install-native').addEventListener('click',async()=>{
    if(!installEvent) return;
    installEvent.prompt();
    const choice=await installEvent.userChoice.catch(()=>null);
    installEvent=null;get('install-native').hidden=true;
    if(choice?.outcome==='accepted') finishInstall('done');
  });
  let seenInstall=null;try{seenInstall=localStorage.getItem(INSTALL_KEY);}catch{}
  // Runs once the studio splash is gone, on the title screen or in the game.
  function whenTitle(run){
    invited=true;
    const wait=setInterval(()=>{
      if(document.getElementById('studio-splash')) return;
      clearInterval(wait);
      if(!menu.open&&!actions.racing()) run();
    },200);
  }
  if(!seenInstall&&!standalone()&&matchMedia('(pointer: coarse)').matches){
    const waitTitle=setInterval(()=>{
      if(document.getElementById('studio-splash')||title.hidden) { if(title.hidden) clearInterval(waitTitle); return; }
      clearInterval(waitTitle);
      if(!invited&&mode==='title'&&!menu.open) setTimeout(()=>{if(mode==='title'&&!menu.open) openInstall();},600);
    },400);
  }
  for(const [id,key] of [['toggle-sfx','sfxOn'],['toggle-music','musicOn'],['toggle-mute','muted'],['toggle-shake','shake'],['toggle-haptics','haptics'],['toggle-fps','showFps']]){
    get(id).addEventListener('click',()=>soundSettings(key,!data.settings[key]));
  }
  for(const key of ['master','sfx','music']){
    get(`${key}-volume`).addEventListener('input',event=>soundSettings(key,Number(event.target.value)));
  }
  function escape(){
    if(mode==='race') return actions.raceBack();
    if(mode==='share') return back();
    if(actions.racing()) return actions.racePause();
    if(mode==='victory'||mode==='title') return;
    if(mode==='play'&&!dailyPanel.hidden) showDaily(false);
    else if(mode==='play') open('pause');
    else if(subPages.includes(mode)) back();
    else close();
  }
  window.addEventListener('keydown',event=>{
    if(event.repeat) return;
    if(event.code==='Escape') escape();
    if(mode==='race'&&actions.racing()&&event.code==='KeyR'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&
      !event.target.matches?.('input,select,textarea,[contenteditable]')){
      event.preventDefault();
      actions.raceRestart();
    }
    if(!actions.racing()&&mode!=='race'&&dailyPanel.hidden&&event.code==='KeyM'&&!event.altKey&&!event.ctrlKey&&!event.metaKey) toggleChart();
  });
  document.addEventListener('click',event=>{if(event.target.closest?.('button')) actions.click();});
  const pilotBadge=get('pilot-badge'),pilotStatus=pilotBadge.firstElementChild;
  const resumeButton=get('pilot-resume');
  returnButton.addEventListener('click',actions.returnToPort);
  get('pilot-cancel').addEventListener('click',actions.stopAutopilot);
  resumeButton.addEventListener('click',actions.resumeTarget);
  window.addEventListener('keydown',event=>{
    if(event.defaultPrevented||mode!=='play'||!dailyPanel.hidden||event.code!=='KeyR'||event.repeat||event.ctrlKey||event.altKey||event.metaKey||
      event.target.matches?.('input,select,textarea,[contenteditable]')) return;
    event.preventDefault();
    if(actions.racing()) actions.raceRestart();
    else actions.returnToPort();
  });

  return {
    whenTitle,shareRace:share.race,
    openRace:()=>open('race'),closeRace,
    startFromTitle(){if(!title.hidden){closeRace();skipTitle();}},
    updateReady(apply){applyUpdate=apply;updateNotice.hidden=false;},
    skipTitle,victory,reward,toast,notifyGuide,
    recordResult:share.record,
    updateDaily(){if(retention.rollDay()) refreshDaily();},
    sailed(){dragged=true;},
    tutorialPop(t){
      popUntil=t+TUTORIAL_GUIDE.completeTime;
      pop.hidden=mode!=='play';
      if(!pop.hidden&&!reduceMotion.matches){
        pop.getAnimations().forEach(animation=>animation.cancel());
        pop.animate([{scale:.7,opacity:0},{scale:1.15,opacity:1},{scale:1,opacity:1},{scale:1,opacity:0}],
          {duration:TUTORIAL_GUIDE.completeTime*1000});
      }
    },
    achievement(item){achievements.push(item);},
    goldGained(){
      if(reduceMotion.matches||coinBounce?.playState==='running') return;
      coinBounce=goldWallet.animate([{scale:1},{scale:UI.coinScale},{scale:1}],
        {duration:UI.coinBounce*1000,easing:'ease-out'});
    },
    get mode(){return mode;},
    openAfterUnload(){
      shownGold=data.gold;
      gold.textContent=money(shownGold);
      open('upgrade');
    },
    renderShipyard:shipyard.render,
    yard(t){yardUntil=t+FLOW.introHint;},
    update(t,dt,camera,fps){
      if(mode!=='play') return;
      share.update(t);
      orders.hidden=!data.escorts.some(Boolean);
      if(shownSalvage!==data.fleetSalvage){
        shownSalvage=data.fleetSalvage;
        salvageButton.setAttribute('aria-pressed',String(shownSalvage));
      }
      if(shownTactic!==data.fleetTactic){
        shownTactic=data.fleetTactic;
        for(const button of tacticButtons) button.setAttribute('aria-pressed',String(button.dataset.tactic===shownTactic));
      }
      message.hidden=t>=noticeUntil;
      pop.hidden=t>=popUntil;
      if(t>=achievementUntil){
        const item=achievements.shift();
        achievementToast.hidden=!item;
        if(item){
          achievementToast.firstElementChild.src='./assets/icons/icon_'+item.icon+'.webp';
          achievementToast.lastElementChild.textContent='成就解鎖・'+item.title+' ＋'+item.gems+' 寶石';
          achievementUntil=t+FLOW.toast;
        }
      }
      const pilotMode=actions.autopilotMode();
      pilotBadge.hidden=!pilotMode;
      const pilotText=pilotMode==='resume'?'正在返回先前目標':'自動返航中';
      if(!pilotBadge.hidden&&pilotStatus.textContent!==pilotText) pilotStatus.textContent=pilotText;
      resumeButton.hidden=!actions.canResume()||endless.active;
      returnButton.disabled=endless.active||player.deadAt!==null;
      overlay.hidden=data.cargo.length<player.stats.cargo||player.deadAt!==null;
      if(!overlay.hidden) projected(overlay,camera,player.x,player.root.position.y+player.model.userData.height+.6,player.z);
      if(t<hudTime) return;
      hudTime=t+FLOW.hudStep;
      retention.rollDay();
      refreshDaily();
      const run=endless.state(t);
      const raceLocked=String(!actions.raceAvailable());
      if(raceButton.getAttribute('aria-disabled')!==raceLocked) raceButton.setAttribute('aria-disabled',raceLocked);
      const hidden=!run&&!endless.available;
      if(endlessCard.hidden!==hidden) endlessCard.hidden=hidden;
      if(!hidden){
        const clock=run?0:Math.floor(Date.now()/1000);
        if(run!==lastRun||clock!==lastClock||run?.wave!==lastWave||run?.rest!==lastRest||
          run?.remaining!==lastCount||run?.seconds!==lastSeconds){
          lastRun=run;lastClock=clock;lastWave=run?.wave;lastRest=run?.rest;
          lastCount=run?.remaining;lastSeconds=run?.seconds;
          const current=run?null:challenge();
          const title=run?(run.rule??'無盡海域'):current.rule.name;
          const status=run?(run.rest?`第 ${run.wave} 波將於 ${run.rest} 秒後開始`:
            `第 ${run.wave} 波・剩 ${run.remaining} 個敵人`):current.rule.description;
          const info=run?(run.seconds===undefined?'':`倒數 ${run.seconds} 秒`):
            `${claimed(data.weekly,current.week)?'首通已領獎':'首通未領獎'}・${current.days} 天後換週`;
          if(seaTitle.textContent!==title) seaTitle.textContent=title;
          if(endlessStatus.textContent!==status) endlessStatus.textContent=status;
          if(weeklyInfo.textContent!==info) weeklyInfo.textContent=info;
          if(weeklyAction.hidden!==!!run) weeklyAction.hidden=!!run;
          const action=run?'返回港灣':'無盡海域';
          if(endlessAction.textContent!==action) endlessAction.textContent=action;
        }
      }
      const maxHp=player.stats.hp,maxCargo=player.stats.cargo;
      get('hp-critical').hidden=!player.critical;
      hp.hidden=player.critical;
      const affordable=canAffordUpgrade(data);
      upgradeButton.classList.toggle('affordable',affordable);
      crewButton.classList.toggle('affordable',canAffordCrew(data));
      const waiting=codexWaiting(data);
      if(codexDot.hidden===waiting){codexDot.hidden=!waiting;drawerLabel();}
      get('hp-fill').style.width=`${player.hp/maxHp*100}%`;
      if(shownHp!==Math.ceil(player.hp)||shownHpMax!==maxHp){
        shownHp=Math.ceil(player.hp);
        shownHpMax=maxHp;
        hp.textContent=`${money(shownHp)} / ${money(maxHp)}`;
        const fill=get('hp-fill');
        fill.parentElement.setAttribute('aria-valuenow',shownHp);
        fill.parentElement.setAttribute('aria-valuemax',maxHp);
      }
      if(shownCargo!==data.cargo.length||shownCargoMax!==maxCargo){
        shownCargo=data.cargo.length;
        shownCargoMax=maxCargo;
        cargo.textContent=`${money(shownCargo)}/${money(maxCargo)}`;
        get('cargo-fill').style.width=`${shownCargo/maxCargo*100}%`;
        cargo.parentElement.classList.toggle('at-capacity',shownCargo>=maxCargo);
      }
      const last=Math.round(shownGold);
      shownGold+=(data.gold-shownGold)*(1-Math.exp(-FLOW.coinEase*Math.max(dt,FLOW.hudStep)));
      if(Math.abs(data.gold-shownGold)<.5) shownGold=data.gold;
      if(last!==Math.round(shownGold)||!gold.textContent) gold.textContent=money(Math.round(shownGold));
      if(shownGems!==data.gems){
        if(shownGems>=0&&data.gems>shownGems&&!reduceMotion.matches){
          gemWallet.animate([{scale:1},{scale:UI.coinScale},{scale:1}],{duration:UI.coinBounce*1000,easing:'ease-out'});
        }
        shownGems=data.gems;
        gems.textContent=money(shownGems);
      }
      const r=Math.hypot(player.x,player.z);
      const zone=ENEMIES.zones.findIndex(b=>r<b.max&&r>=b.min)+1;
      if(shownSunk!==data.stats.sunk){
        shownSunk=data.stats.sunk;
        get('sink-count').textContent=String(shownSunk);
      }
      const location=get('location');
      if(location.textContent!==zoneNames[zone]) location.textContent=zoneNames[zone];
      const quest=quests.snapshot();
      const questHint=get('quest-hint');
      if(quest.index!==noticedQuest.index||quest.progress>noticedQuest.progress||
        (quest.hint&&quest.hint!==lastQuestHint)) notifyGuide();
      noticedQuest=quest;
      lastQuestHint=quest.hint;
      questHint.hidden=!quest.hint;
      if(questHint.textContent!==quest.hint) questHint.textContent=quest.hint;
      if(quest.index!==lastQuest||quest.progress!==shownProgress){
        if(quest.index!==lastQuest){
          get('quest-chapter').textContent=quest.chapter;
          get('quest-title').textContent=quest.title;
          chest.setAttribute('aria-label',`${quest.gold} 金幣、${quest.gems} 寶石`);
          chest.title=chest.getAttribute('aria-label');
          if(lastQuest!==-1&&!reduceMotion.matches) questBanner.animate([{transform:'translateY(-9px)',opacity:.2},{transform:'translateY(0)',opacity:1}],{duration:350});
          lastQuest=quest.index;
        }
        chest.classList.toggle('near-done',quest.progress>0&&quest.progress/quest.goal>=.75);
        shownProgress=quest.progress;
        get('quest-count').textContent=`${quest.progress}/${quest.goal}`;
        get('quest-fill').style.width=`${quest.progress/quest.goal*100}%`;
      }
      const gate=gates.nearby;
      gateCard.hidden=!gate;
      if(gate){
        const [price,jewels]=ENEMIES.gates[gate.index];
        if(gate.index!==lastGate){
          lastGate=gate.index;
          get('gate-name').textContent=zoneNames[gate.index+2];
          get('gate-cost').textContent=`${priceText(price)} 金幣${jewels?` ＋ ${priceText(jewels)} 寶石`:''}`;
        }
        get('gate-unlock').disabled=data.gold<price||data.gems<jewels;
      }
      yardCard.hidden=t>=yardUntil||gate||Math.hypot(player.x-PORT.yard[0],player.z-PORT.yard[1])>PORT.radius;
      hint.hidden=!data.settings.guideOpen||data.tutorial>=tutorial.length||menu.open||player.deadAt!==null||endless.active;
      const hand=get('tutorial-hand');
      hand.hidden=hint.hidden||data.tutorial!==TUTORIAL.sail||dragged;
      hand.toggleAttribute('data-wheel',data.settings.controlMode==='wheel');
      const upgrading=data.tutorial===TUTORIAL.upgrade;
      const showUpgrade=!hint.hidden&&upgrading&&affordable;
      upgradeButton.classList.toggle('tutorial-target',showUpgrade&&data.settings.drawerOpen);
      drawerTab.classList.toggle('tutorial-target',showUpgrade&&!data.settings.drawerOpen);
      const coach=data.tutorial===TUTORIAL.sail?
        `${TUTORIAL_GUIDE.sailHints[data.settings.controlMode]}，${tutorial[TUTORIAL.sail]}`:upgrading&&!affordable?TUTORIAL_GUIDE.earnUpgrade:tutorial[data.tutorial]??'';
      if(coach&&coach!==lastCoach) notifyGuide();
      lastCoach=coach;
      if(hint.lastElementChild.textContent!==coach) hint.lastElementChild.textContent=coach;
      if(!get('fps').hidden) get('fps').textContent=`${Math.round(fps)} 影格／秒`;
    }
  };
}

