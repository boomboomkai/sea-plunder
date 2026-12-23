import * as THREE from 'three';
import { trophyStyle } from './events.js';
import { unlockedFlag } from './weekly.js';
import { WEEKLY, FLEET, FLEET_ORDERS, escortSlots, PAINT, PLAYER, SHIP, fleetTypes } from './config.js';
import { paintStyle, shipUnlocked } from './economy.js';
import { playerStats,levelList } from './progression.js';
import { shipHandling } from './ship.js';
import { buildShip, disposeShip, update } from './shipModel.js';

export function createShipyard(data,actions,fleet,onSelection){
  const get=id=>document.getElementById(id);
  const canvas=get('yard-preview'),details=get('yard-details'),ships=get('yard-ships');
  const fleetPanel=get("yard-fleet");
  const tabs=[...get('yard-tabs').querySelectorAll('button')];
  const owned=get('yard-owned'),rename=get('yard-name'),repairPanel=get('yard-repair');
  // A default name already starts with the ship type.
  const title=record=>record.name.startsWith(FLEET[record.type].name)?record.name:record.name+'・'+FLEET[record.type].name;
  const rank=record=>'・Lv '+levelList(record.levels).join('/');
  const escape=value=>value.replace(/[&<>]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[char]));
  let selected=data.activeInstanceId,catalog=null;
  const selection=()=>data.fleet[selected];
  const type=()=>catalog??selection().type;
  function refreshSelection(){
    owned.replaceChildren(...Object.values(data.fleet).map(record=>{
      const option=document.createElement('option');
      option.value=record.instanceId;
      option.textContent=title(record);
      return option;
    }));
    if(catalog){
      const option=new Option('切換到已擁有的船艦','');
      option.disabled=true;
      owned.prepend(option);
    }
    owned.value=catalog?'':selected;
    rename.hidden=rename.previousElementSibling.hidden=!!catalog;
    rename.disabled=!!catalog;
    rename.value=catalog?'':selection().name;
  }

  const starter=PLAYER.baseCosts.map(()=>1);
  const maxed=starter.map(()=>PLAYER.maxLevel);
  const money=new Intl.NumberFormat('zh-TW');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const previewScene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(39,1,.1,100);
  const key=new THREE.DirectionalLight(0xffe3bc,2.3);
  key.position.set(5,8,4);
  previewScene.add(key,new THREE.HemisphereLight(0xfffaf0,0x608596,2));
  let tab='equipment',renderer,model,modelKey,lastStamp,width=0,height=0,rotation=.55,failed=false;

  function refresh(){
    const id=type(),spec=FLEET[id],record=catalog?null:selection();
    ships.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.ship===id)));
    if(tab==='paint'){
      details.innerHTML=record?Object.entries(PAINT).map(([zone,{name,colors}])=>
        `<fieldset class="paint-zone"><legend>${name}</legend><div>${colors.map(([label,color],index)=>
          `<button type="button" class="paint-swatch" data-zone="${zone}" data-swatch="${index}" 
            style="--swatch:#${color.toString(16).padStart(6,'0')}" title="${label}" aria-label="${label}"
            aria-pressed="${record.paint[zone]===index}"></button>`).join('')}</div></fieldset>`).join(''):
        '<p>購買這艘船後即可塗裝。</p>';
      if(record) details.insertAdjacentHTML('beforeend',`<fieldset class="paint-zone weekly-flags">
        <legend>旗艦週旗・累計通關 ${data.weekly.weeks} 週</legend><div>
        ${[{id:'',name:'預設'},...WEEKLY.flags].map(({id,name,weeks})=>{
          const locked=id&&!unlockedFlag(data.weekly,id);
          return `<button type="button" data-flag="${id}" aria-pressed="${(data.weekly.flag??'')===id}"
            ${locked?'disabled':''}>${name}${locked?'（累計 '+weeks+' 週）':''}</button>`;
        }).join('')}</div></fieldset>`);
      return;
    }
    const min=playerStats(starter,id), max=playerStats(maxed,id);
    const stats=record?playerStats(record.levels,id):min;
    const radius=shipHandling({stats,length:SHIP.tiers[spec.tier][0]}).radius;
    const values=[['耐久','hp'],['單發傷害','damage'],['貨艙','cargo'],['航速','speed']];
    const unlocked=shipUnlocked(data,spec), atYard=actions.atYard(), active=!!record&&data.activeInstanceId===selected;
    const fits=data.cargo.length+actions.pendingCargoCount<=stats.cargo;
    const gold=actions.shipPrice(id);
    const affordable=data.gold>=gold&&data.gems>=spec.gems;
    const price=gold?`${money.format(gold)} 金幣${spec.gems?` ＋ ${spec.gems} 寶石`:''}`:'初始船艦';
    const zone=spec.zone===2?'王冠深海':'骷髏海峽';
    const requirement=id==='ram'?'解鎖王冠深海，通關末日漩渦風暴、幽靈艦隊圍城、深淵海神覺醒':`解鎖${zone}・完成主線第 ${spec.quest} 項任務`;
    const description=active?'':!unlocked&&!record?requirement:
      !atYard?'請停靠造船廠':record&&!fits?'請先卸貨，再更換船艦':!record&&!affordable?'金幣或寶石不足':'';
    details.innerHTML=`<div class="yard-title"><strong>${spec.name}</strong><small>Lv.1–Lv.${PLAYER.maxLevel} 數值範圍</small></div>
      <div class="yard-stats">${values.map(([label,key])=>
        `<div><span>${label}</span><b>${min[key]}–${max[key]}</b></div>`).join('')}
        <div><span>單側火砲</span><b>${stats.guns}</b></div>
        <div><span>轉彎半徑</span><b>${radius.toFixed(1)}</b></div>
      </div>
      <small>${record?'已擁有':price}${description?'・'+description:''}</small>
      <button class="primary-button" type="button" data-yard-action="${record?'switch':'buy'}"
        ${active||!atYard||(record?!fits:!unlocked||!affordable)?'disabled':''}>${active?'使用中':record?'出航':'購買'}</button>`;
  }

  function refreshFleet(){
    const slots=escortSlots(data);
    if(!slots){
      fleetPanel.innerHTML='<p>擁有兩艘船後開放第一個護衛艦席位。</p>';
      return;
    }
    const atYard=actions.atYard();
    const available=Object.keys(data.fleet).filter(id=>id!==data.activeInstanceId);
    const price=FLEET_ORDERS.prices[data.fleetTech];
    fleetPanel.innerHTML='<div class="fleet-formation" role="group" aria-label="隊形">'+
      Object.entries({v:'雁形',line:'縱隊'}).map(([value,name])=>
        '<button type="button" class="primary-button" data-formation="'+value+'" aria-pressed="'+(value===data.fleetFormation)+'">'+name+'</button>').join('')+
      '</div><div class="fleet-slots">'+Array.from({length:slots},(_,slot)=>{
        const assigned=data.escorts[slot],record=data.fleet[assigned];
        const full=record&&record.cargo.length>=playerStats(record.levels,record.type).cargo;
        const badge=full?' <small class="fleet-full">滿載</small>':'';
        return '<label><span>護衛艦 '+(slot+1)+badge+'</span><select data-slot="'+slot+'" '+(atYard?'':'disabled')+'>'+
          '<option value="">未編入</option>'+available.filter(id=>id===assigned||!data.escorts.includes(id)).map(id=>
            '<option value="'+id+'" '+(id===assigned?'selected':'')+'>'+escape(data.fleet[id].name+rank(data.fleet[id]))+'</option>').join('')+
          '</select></label>';
      }).join('')+'</div><div class="fleet-tech"><strong>艦隊科技 Lv.'+data.fleetTech+'</strong>'+
      (price?'<button type="button" class="primary-button" data-fleet-upgrade '+(!atYard||data.gold<price[0]||data.gems<price[1]?'disabled':'')+
        '>升級・'+money.format(price[0])+' 金幣＋'+price[1]+' 寶石</button>':'<small>已達最高等級</small>')+
      (atYard?'':'<small>停靠造船廠後可編入護衛艦及升級。</small>')+'</div>';
  }

  fleetPanel.addEventListener('change',event=>{
    const control=event.target.closest('select[data-slot]');
    if(!control) return;
    fleet.assign(Number(control.dataset.slot),control.value);
    refreshFleet();
    fleetPanel.querySelector('[data-slot="'+control.dataset.slot+'"]')?.focus();
  });
  fleetPanel.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    if(button.dataset.formation) fleet.formation(button.dataset.formation);
    else if(button.hasAttribute('data-fleet-upgrade')) fleet.upgrade();
    refreshFleet();
  });

  function refreshRepair(){
    const atYard=actions.atYard(),total=actions.totalRepairCost();
    const costText=cost=>money.format(cost)+' 金幣';
    repairPanel.replaceChildren();
    const summary=document.createElement('div');
    summary.className='yard-repair-row';
    const wallet=document.createElement('strong');
    wallet.textContent='金幣 '+money.format(data.gold);
    const all=document.createElement('button');
    all.type='button';
    all.className='primary-button';
    all.textContent='全部修理・'+costText(total);
    all.classList.toggle('repair-short',total>data.gold);
    all.disabled=!atYard||!Object.keys(data.fleet).some(id=>{
      const cost=actions.repairCost(id);
      return cost>0&&cost<=data.gold;
    });
    all.addEventListener('click',()=>{if(actions.repair()) refreshRepair();});
    summary.append(wallet,all);
    repairPanel.append(summary);
    if(!atYard){
      const hint=document.createElement('small');
      hint.textContent='請停靠港口修理船艦';
      repairPanel.append(hint);
    }
    for(const record of Object.values(data.fleet)){
      const row=document.createElement('div'),name=document.createElement('span'),button=document.createElement('button');
      const id=record.instanceId,cost=actions.repairCost(id),max=playerStats(record.levels,record.type).hp;
      const role=id===data.activeInstanceId?'旗艦・':data.escorts.includes(id)?'護衛艦・':'';
      row.className='yard-repair-row';
      name.textContent=role+title(record)+rank(record)+'・'+Math.ceil(record.hp)+'/'+max;
      button.type='button';
      button.className='primary-button';
      button.textContent=cost?'修理・'+costText(cost):'已滿血';
      button.classList.toggle('repair-short',cost>data.gold);
      button.disabled=!atYard||!cost||cost>data.gold;
      button.addEventListener('click',()=>{if(actions.repair(id)) refreshRepair();});
      row.append(name,button);
      repairPanel.append(row);
    }
  }

  function releasePreview(){
    if(!model) return;
    previewScene.remove(model);
    disposeShip(model);
    renderer?.renderLists.dispose();
    model=modelKey=null;
  }

  function show(next){
    if(next!=='ships'&&next!=='paint') releasePreview();
    tab=next;
    if(tab!=='ships') catalog=null;
    get('yard-selection').hidden=tab==='fleet'||tab==='repair';
    get('yard-equipment').hidden=tab!=='equipment';
    get('yard-workshop').hidden=tab!=='ships'&&tab!=='paint';
    ships.hidden=tab!=='ships';
    fleetPanel.hidden=tab!=='fleet';
    repairPanel.hidden=tab!=='repair';
    for(const button of tabs) button.setAttribute('aria-pressed',String(button.dataset.yardTab===tab));
    refreshSelection();
    if(tab==='fleet') refreshFleet();
    else if(tab==='repair') refreshRepair();
    else if(tab==='equipment') onSelection();
    else refresh();
  }

  const shortNames={sloop:'單桅帆船',schooner:'雙桅縱帆',frigate:'巡防艦',galleon:'戰列艦',brig:'傳說旗艦',ram:'撞角艦'};
  ships.innerHTML=fleetTypes.map(id=>{
    const name=FLEET[id].name;
    return '<button class="primary-button" type="button" data-ship="'+id+'" aria-label="'+name+'" aria-pressed="false">'+
      '<span>'+name+'</span><span class="yard-short">'+shortNames[id]+'</span></button>';
  }).join('');
  for(const button of tabs) button.addEventListener('click',()=>show(button.dataset.yardTab));
  ships.addEventListener('click',event=>{
    const id=event.target.closest('button')?.dataset.ship;
    if(id){catalog=id;refreshSelection();refresh();}
  });
  owned.addEventListener('change',()=>{
    selected=owned.value;
    catalog=null;
    show(tab);
  });
  rename.addEventListener('change',()=>{
    if(actions.rename(selected,rename.value)){
      refreshSelection();
      if(tab==='equipment') onSelection();
    }
  });
  rename.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();rename.blur();}
  });
  details.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    const {yardAction,zone,swatch}=button.dataset;
    if(yardAction==='switch'&&actions.switchShip(selected)) show(tab);
    if(yardAction==='buy'){
      const id=actions.buyShip(catalog);
      if(id){selected=id;catalog=null;show(tab);}
    }
    if(button.hasAttribute('data-flag')&&actions.applyFlag(button.dataset.flag||null)) refresh();
    if(zone&&actions.applyPaint(selected,zone,Number(swatch))){
      button.parentElement.querySelectorAll('button').forEach(sibling=>sibling.setAttribute('aria-pressed',String(sibling===button)));
    }
  });

  return {
    selection,
    close:releasePreview,
    open(){
      selected=data.activeInstanceId;
      catalog=null;
      show(actions.totalRepairCost()?'repair':'equipment');
    },
    render(stamp){
      if((tab!=='ships'&&tab!=='paint')||failed) return;
      const delta=Math.min(.05,(stamp-(lastStamp??stamp))/1000);
      lastStamp=stamp;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h) return;
      if(!renderer){
        try {
          renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
          renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
        } catch {
          failed=true;
          return;
        }
      }
      const spec=FLEET[type()],paint=catalog?{}:selection().paint;
      const flagship=!catalog&&selected===data.activeInstanceId;
      const weeklyFlag=flagship?data.weekly.flag:null;
      const nextKey=(catalog??selected)+JSON.stringify(paint)+flagship+weeklyFlag;
      if(modelKey!==nextKey){
        releasePreview();
        model=buildShip({...(flagship?trophyStyle(data.eventClears):{}),weeklyFlag,tier:spec.tier,plan:spec.plan,guns:spec.guns,paint:paintStyle(paint)});
        model.userData.lantern(0);
        previewScene.add(model);
        modelKey=nextKey;
        width=0;
      }
      if(w!==width||h!==height){
        width=w;height=h;
        camera.aspect=w/h;
        // Frame the whole model from its bounding sphere (hull + masts).
        const box=new THREE.Box3().setFromObject(model);
        const sphere=box.getBoundingSphere(new THREE.Sphere());
        const centre=sphere.center.y;
        const fit=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*Math.min(camera.aspect,1);
        const distance=sphere.radius/fit*.82;
        camera.position.set(sphere.center.x+distance*.62,centre+distance*.32,sphere.center.z+distance*.72);
        camera.lookAt(sphere.center.x,centre,sphere.center.z);
        camera.updateProjectionMatrix();
        renderer.setSize(w,h,false);
      }
      if(!reduceMotion.matches) rotation+=delta*.65;
      model.rotation.y=rotation;
      update(model,reduceMotion.matches?0:stamp/1000);
      renderer.render(previewScene,camera);
    }
  };
}
