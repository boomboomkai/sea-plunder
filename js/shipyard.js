import * as THREE from 'three';
import { FLEET, PAINT, PLAYER, SHIP } from './config.js';
import { paintStyle, playerStats, shipUnlocked } from './economy.js';
import { shipHandling } from './ship.js';
import { buildShip, disposeShip, update } from './shipModel.js';

export function createShipyard(data,actions,close){
  const get=id=>document.getElementById(id);
  const canvas=get('yard-preview'),details=get('yard-details'),ships=get('yard-ships');
  const tabs=[...get('yard-tabs').querySelectorAll('button')];
  const ids=Object.keys(FLEET);
  const types=Object.values(FLEET);
  const maxBase=stat=>Math.max(...types.map(type=>type[stat]));
  const maxRadius=Math.max(...types.map(type=>shipHandling({stats:type,length:SHIP.tiers[type.tier][0]}).radius));
  const money=new Intl.NumberFormat('zh-TW');
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const previewScene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(39,1,.1,100);
  const key=new THREE.DirectionalLight(0xffe3bc,2.3);
  key.position.set(5,8,4);
  previewScene.add(key,new THREE.HemisphereLight(0xfffaf0,0x608596,2));
  let selected=data.activeShip,tab='equipment',renderer,model,modelKey,lastStamp,width=0,height=0,rotation=.55,failed=false;

  function refresh(){
    const spec=FLEET[selected],record=data.fleet[selected];
    ships.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.ship===selected)));
    if(tab==='paint'){
      details.innerHTML=record?Object.entries(PAINT).map(([zone,{name,colors}])=>
        `<fieldset class="paint-zone"><legend>${name}</legend><div>${colors.map(([label,color],index)=>
          `<button type="button" class="paint-swatch" data-zone="${zone}" data-swatch="${index}" 
            style="--swatch:#${color.toString(16).padStart(6,'0')}" title="${label}" aria-label="${label}"
            aria-pressed="${record.paint[zone]===index}"></button>`).join('')}</div></fieldset>`).join(''):
        '<p>購買這艘船後即可塗裝。</p>';
      return;
    }
    const stats=playerStats(record?.levels??PLAYER.baseCosts.map(()=>1),selected);
    const radius=shipHandling({stats,length:SHIP.tiers[spec.tier][0]}).radius;
    const values=[['耐久',stats.hp,maxBase('hp')],['貨艙',stats.cargo,maxBase('cargo')],
      ['航速',Number(stats.speed.toFixed(1)),maxBase('speed')],['單側火砲',stats.guns,maxBase('guns')],
      ['轉彎半徑',Number(radius.toFixed(1)),maxRadius]];
    const unlocked=shipUnlocked(data,spec), atYard=actions.atYard(), active=data.activeShip===selected;
    const fits=data.cargo.length+actions.pendingCargo.length<=stats.cargo;
    const affordable=data.gold>=spec.gold&&data.gems>=spec.gems;
    const price=spec.gold?`${money.format(spec.gold)} 金幣${spec.gems?` ＋ ${spec.gems} 寶石`:''}`:'初始船艦';
    const zone=spec.zone===2?'王冠深海':'骷髏海峽';
    const description=active?'':!unlocked&&!record?`解鎖${zone}・完成主線第 ${spec.quest} 項任務`:
      !atYard?'請停靠造船廠':record&&!fits?'請先卸貨，再更換船艦':!record&&!affordable?'金幣或寶石不足':'';
    details.innerHTML=`<strong>${spec.name}</strong><div class="yard-stats">${values.map(([label,value,max])=>
      `<div><span>${label}</span><span class="yard-meter"><i style="width:${Math.min(1,value/max)*100}%"></i></span><b>${value}</b></div>`).join('')}</div>
      <small>${record?'已擁有':price}${description?'・'+description:''}</small>
      <button class="primary-button" type="button" data-yard-action="${record?'switch':'buy'}"
        ${active||!atYard||(record?!fits:!unlocked||!affordable)?'disabled':''}>${active?'使用中':record?'出航':'購買'}</button>`;
  }

  function show(next){
    tab=next;
    get('yard-equipment').hidden=tab!=='equipment';
    get('yard-workshop').hidden=tab==='equipment';
    for(const button of tabs) button.setAttribute('aria-pressed',String(button.dataset.yardTab===tab));
    if(tab!=='equipment') refresh();
  }

  ships.innerHTML=ids.map(id=>`<button class="primary-button" type="button" data-ship="${id}" aria-pressed="false">${FLEET[id].name}</button>`).join('');
  for(const button of tabs) button.addEventListener('click',()=>show(button.dataset.yardTab));
  ships.addEventListener('click',event=>{
    const id=event.target.closest('button')?.dataset.ship;
    if(id){selected=id;refresh();}
  });
  details.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    const {yardAction,zone,swatch}=button.dataset;
    if(yardAction==='switch'&&actions.switchShip(selected)) close();
    if(yardAction==='buy'&&actions.buyShip(selected)){
      refresh();
      details.querySelector('[data-yard-action]').focus();
    }
    if(zone&&actions.applyPaint(selected,zone,Number(swatch))){
      button.parentElement.querySelectorAll('button').forEach(sibling=>sibling.setAttribute('aria-pressed',String(sibling===button)));
    }
  });

  return {
    activeName:()=>FLEET[data.activeShip].name,
    open(){selected=data.activeShip;show('equipment');},
    render(stamp){
      if(tab==='equipment'||failed) return;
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
      const spec=FLEET[selected],paint=data.fleet[selected]?.paint??{};
      const nextKey=selected+JSON.stringify(paint);
      if(modelKey!==nextKey){
        if(model){previewScene.remove(model);disposeShip(model);}
        model=buildShip({tier:spec.tier,plan:spec.plan,guns:spec.guns,paint:paintStyle(paint)});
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
