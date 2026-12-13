import { ENEMIES, FLOW, PLAYER, PORT, UI, TUTORIAL } from './config.js';
import { playerStats, totalLevel, upgradeCost } from './economy.js';
import { screenPosition, spriteIcon } from './vfx.js';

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
const titles={pause:'航行暫停',upgrade:'船艦升級',help:'操作說明',restart:'重新開始',victory:'黑潮女王號已被擊沉！'};
const zoneNames=['港灣','翡翠淺海','骷髏海峽','王冠深海'];
const upgradeIcons=['hull','cannon','crate','sail'];
const upgrades=['船體','火砲','貨艙','航速'];
const tutorial=[
  '按住海面拖曳，讓船艦出港',
  '以側舷朝向商船，自動開火直到商船癱瘓',
  '駛進金色圓圈，停留到登船完成',
  '貨艙有貨時，回到卸貨圈並減速',
  '點下方「升級」，強化船艦'
];

function projected(el,camera,x,y,z){
  const p=screenPosition(camera,x,y,z);
  el.hidden=!p;
  if(p) el.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
}
function statChips(stats,next,index){
  const change=(label,current,upgraded)=>`<span><em>${label}</em><b>${current}</b>${current===upgraded?'':`<i>▸</i><b class="up">${upgraded}</b>`}</span>`;
  switch(index){
    case 0:return change('耐久',stats.hp,next.hp);
    case 1:return change('傷害',stats.damage,next.damage)+
      change('單側',`${stats.guns} 砲`,`${next.guns} 砲`);
    case 2:return change('貨艙',`${stats.cargo} 箱`,`${next.cargo} 箱`);
    default:return change('航速',stats.speed.toFixed(1),next.speed.toFixed(1))+
      change('轉向',stats.turn.toFixed(2),next.turn.toFixed(2));
  }
}

export function createUI(data,player,quests,gates,actions,hadSave) {
  const menu=get('menu'),title=get('title-screen'),hud=get('game-hud'),start=get('start');
  const overlay=get('full-callout'),message=get('message'),hint=get('hint');
  const upgradeButton=get('upgrade-open'),goldWallet=get('gold-wallet');
  const gemWallet=get('gem-wallet');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const stick=get('stick'),hub=stick.firstElementChild,wheel=stick.lastElementChild;
  // Follow the hub displacement written by the input controller.
  new MutationObserver(()=>{
    const transform=hub.style.transform;
    const {m41:x,m42:y}=transform?new DOMMatrixReadOnly(transform):new DOMMatrixReadOnly();
    wheel.style.rotate=x||y?Math.atan2(y,x)+'rad':'0rad';
  }).observe(hub,{attributes:true,attributeFilter:['style']});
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
      if(actions.upgrade(index)){
        refreshUpgrade();
      }
    });
    get('upgrade-list').append(card);
    return {name,title,levels,stats,button};
  });
  let shownGold=data.gold,shownGems=-1,shownHp=-1,shownCargo=-1,shownHpMax=-1,shownCargoMax=-1;
  let mode='title',noticeUntil=0,evolveUntil=0,yardUntil=0,hudTime=0,lastQuest=-1,shownProgress=-1,lastGate=-1,shownSunk=-1;
  let tutorialStage=-1,focusBefore=null;
  start.textContent=hadSave?'繼續航行':'開始航行';
  const newAdventure=get('new-adventure');
  newAdventure.hidden=!hadSave;
  function refreshUpgrade(){
    get('upgrade-total').textContent=`船艦總等級 ${totalLevel(data.levels)}　・　金幣 ${coins.format(data.gold)}`;
    cards.forEach(({name,title,levels,stats,button},i)=>{
      const level=data.levels[i],max=level>=PLAYER.maxLevel;
      const nextLevels=data.levels.slice();
      nextLevels[i]++;
      title.textContent=`${name} ${level} 級`;
      levels.forEach((pip,j)=>pip.classList.toggle('active',j<level));
      const current=player.stats;
      stats.innerHTML=statChips(current,max?current:playerStats(nextLevels),i);
      const cost=upgradeCost(i,level);
      button.classList.toggle('maxed',max);
      button.lastElementChild.textContent=max?'MAX':priceText(cost);
      button.disabled=max||data.gold<cost;
      button.setAttribute('aria-label',max?`${name}已滿級`:`花費 ${priceText(cost)} 金幣升級${name}`);
    });
  }
  function settings(){
    const s=data.settings;
    for(const [id,on,label] of [['toggle-sfx',s.sfxOn,'音效'],['toggle-music',s.musicOn,'音樂'],['toggle-mute',s.muted,'全域靜音']]){
      const el=get(id);
      el.textContent=`${label} ${on?'開啟':'關閉'}`;
      el.setAttribute('aria-pressed',String(on));
    }
    get('master-volume').value=s.master;
    get('sfx-volume').value=s.sfx;
    get('music-volume').value=s.music;
  }
  function open(next){
    if(!menu.open) focusBefore=document.activeElement;
    mode=next;
    get('menu-title').textContent=titles[next];
    for(const key of Object.keys(titles)) get(`${key}-content`).hidden=key!==next;
    get('close-menu').hidden=next==='victory';
    hint.hidden=true;
    if(next==='upgrade'){
      if(!data.upgradeHintSeen){
        data.upgradeHintSeen=true;
        if(data.tutorial===TUTORIAL.upgrade) data.tutorial=TUTORIAL.done;
        actions.save();
      }
      refreshUpgrade();
    }
    if(next==='pause') settings();
    if(!menu.open) menu.showModal();
    actions.enabled(false);
  }
  function close(){
    if(mode==='title'||mode==='play') return;
    mode='play';
    menu.close();
    focusBefore?.blur();
    document.activeElement?.blur();
    actions.enabled(true);
  }
  function back(){
    if(!title.hidden){
      mode='title';
      menu.close();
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
  }
  function victory(){
    const {time,boarded,earned,sunk}=data.stats,minutes=Math.floor(time/60),seconds=Math.floor(time%60);
    get('victory-stats').innerHTML=`<dt>航行時間</dt><dd>${minutes} 分 ${seconds} 秒</dd><dt>登船艘數</dt><dd>${coins.format(boarded)}</dd><dt>沉沒敵船</dt><dd>${coins.format(sunk)}</dd><dt>累計獲得金幣</dt><dd>${coins.format(earned)}</dd>`;
    open('victory');
  }
  function reward({gold:rewardGold,gems:rewardGems}){
    if(reduceMotion.matches) return;
    chestBounce?.cancel();
    chest.classList.remove('chest-burst');
    void chest.offsetWidth;
    chest.classList.add('chest-burst');
    chestBounce=chest.animate([{scale:1},{scale:1.45,rotate:'-12deg'},{scale:1}],{duration:FLOW.rewardFlight*1000});
    const from=chest.getBoundingClientRect();
    if(!from.width) return;
    for(const [amount,id,asset] of [[rewardGold,'gold-wallet','icon_coins'],[rewardGems,'gem-wallet','icon_gem']]){
      if(!amount) continue;
      const to=get(id).getBoundingClientRect();
      const token=document.createElement('img');
      token.className='reward-token';
      token.src=`./assets/ui/${asset}.webp`;
      token.alt='';
      token.style.left=`${from.left+from.width/2}px`;
      token.style.top=`${from.top+from.height/2}px`;
      document.body.append(token);
      const x=to.left+to.width/2-from.left-from.width/2,y=to.top+to.height/2-from.top-from.height/2;
      token.animate([
        {transform:'translate(-50%,-50%) scale(1.25)'},
        {transform:`translate(${x*.35}px,${y*.35-28}px) scale(1.35)`},
        {transform:`translate(${x}px,${y}px) scale(.45)`,opacity:.25}
      ],{duration:FLOW.rewardFlight*1000,easing:'ease-in-out'}).finished.then(()=>token.remove(),()=>token.remove());
    }
  }
  function toast(text,t){
    message.lastElementChild.textContent=text;
    if(!message.hidden&&!reduceMotion.matches){
      message.getAnimations().forEach(animation=>animation.cancel());
      message.animate([{transform:'translateY(-14px)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:220});
    }
    noticeUntil=t+FLOW.toast;
    message.hidden=false;
  }
  function soundSettings(key,value){
    data.settings[key]=value;
    actions.settings();
    settings();
  }
  start.addEventListener('click',skipTitle);
  newAdventure.addEventListener('click',()=>open('restart'));
  get('pause').addEventListener('click',()=>open('pause'));
  for(const id of ['upgrade-open','yard-upgrade']) get(id).addEventListener('click',()=>{
    yardUntil=0;
    open('upgrade');
  });
  get('gate-unlock').addEventListener('click',()=>gates.unlock());
  for(const id of ['resume','close-menu','victory-continue']) get(id).addEventListener('click',()=>{
    if(mode==='victory'){data.victorySeen=true;actions.save();}
    if(mode==='help'||mode==='restart') back();
    else close();
  });
  get('help-open').addEventListener('click',()=>open('help'));
  get('restart-open').addEventListener('click',()=>open('restart'));
  for(const id of ['restart-back','help-back']) get(id).addEventListener('click',back);
  get('restart-confirm').addEventListener('click',actions.restart);
  for(const [id,key] of [['toggle-sfx','sfxOn'],['toggle-music','musicOn'],['toggle-mute','muted']]){
    get(id).addEventListener('click',()=>soundSettings(key,!data.settings[key]));
  }
  for(const key of ['master','sfx','music']){
    get(`${key}-volume`).addEventListener('input',event=>soundSettings(key,Number(event.target.value)));
  }
  function escape(){
    if(mode==='victory'||mode==='title') return;
    if(mode==='play') open('pause');
    else if(mode==='help'||mode==='restart') back();
    else close();
  }
  menu.addEventListener('cancel',event=>{event.preventDefault();escape();});
  window.addEventListener('keydown',event=>{
    if(event.code==='Escape'&&!menu.open&&!event.repeat) escape();
  });
  document.addEventListener('click',event=>{if(event.target.closest?.('button')) actions.click();});

  return {
    skipTitle,victory,reward,toast,
    goldGained(){
      if(reduceMotion.matches||coinBounce?.playState==='running') return;
      coinBounce=goldWallet.animate([{scale:1},{scale:UI.coinScale},{scale:1}],
        {duration:UI.coinBounce*1000,easing:'ease-out'});
    },
    get mode(){return mode;},
    evolution(t){
      evolveUntil=t+PORT.evolution;
      get('evolution').hidden=false;
      if(!reduceMotion.matches) get('evolve-flash').animate([{opacity:.9},{opacity:0}],{duration:PORT.evolution*1000});
    },
    hurt(){if(!reduceMotion.matches) get('hurt').animate([{opacity:.78},{opacity:0}],{duration:FLOW.hurt*1000});},
    yard(t){yardUntil=t+FLOW.introHint;},
    update(t,dt,camera,fps){
      if(mode!=='play') return;
      message.hidden=t>=noticeUntil;
      if(data.tutorial!==tutorialStage) hint.hidden=true;
      get('evolution').hidden=t>=evolveUntil;
      overlay.hidden=data.cargo.length<player.stats.cargo||player.deadAt!==null;
      if(!overlay.hidden) projected(overlay,camera,player.x,player.root.position.y+player.model.userData.height+.6,player.z);
      if(t<hudTime) return;
      hudTime=t+FLOW.hudStep;
      const maxHp=player.stats.hp,maxCargo=player.stats.cargo;
      get('hp-regen').hidden=!player.regenerating;
      upgradeButton.classList.toggle('affordable',data.levels.some((level,index)=>
        level<PLAYER.maxLevel&&data.gold>=upgradeCost(index,level)));
      get('hp-fill').style.width=`${player.hp/maxHp*100}%`;
      if(shownHp!==Math.ceil(player.hp)||shownHpMax!==maxHp){
        shownHp=Math.ceil(player.hp);
        shownHpMax=maxHp;
        hp.textContent=`${shownHp} / ${maxHp}`;
        const fill=get('hp-fill');
        fill.parentElement.setAttribute('aria-valuenow',shownHp);
        fill.parentElement.setAttribute('aria-valuemax',maxHp);
      }
      if(shownCargo!==data.cargo.length||shownCargoMax!==maxCargo){
        shownCargo=data.cargo.length;
        shownCargoMax=maxCargo;
        cargo.textContent=`${shownCargo}/${maxCargo}`;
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
      if(quest.index!==lastQuest||quest.progress!==shownProgress){
        if(quest.index!==lastQuest){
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
      hint.hidden=data.tutorial>=tutorial.length||menu.open||player.deadAt!==null||!gateCard.hidden||!yardCard.hidden;
      if(data.tutorial!==tutorialStage){
        tutorialStage=data.tutorial;
        hint.lastElementChild.textContent=tutorial[tutorialStage]??'';
      }
      if(!get('fps').hidden) get('fps').textContent=`${Math.round(fps)} 影格／秒`;
    }
  };
}

