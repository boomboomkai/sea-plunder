import * as THREE from 'three';
import { PORT, NAV, ENEMIES, QUESTS } from './config.js';
import { hudObstacles,spriteIcon } from './vfx.js';
import { distance } from './math.js';
import { surface, viewport, toGamePoint } from './viewport.js';

export function createNavigation(layer,bounds,player,brains,quests,gates,economy,data,monsters=[],eventSite=()=>null) {
  const markers=Array.from({length:NAV.hostiles+6},()=>{
    const node=document.createElement('div'),arrow=document.createElement('i'),label=document.createElement('b');
    node.className='nav-marker';
    node.hidden=true;
    const face=document.createElement('div');
    face.className='nav-face';
    arrow.innerHTML=spriteIcon('needle');
    label.innerHTML=spriteIcon('anchor')+'<span></span>';
    face.append(arrow,label);
    node.append(face);
    layer.append(node);
    return {node,arrow,label,x:0,z:0,sized:'',width:0,height:0};
  });
  const home={x:PORT.unload[0],z:PORT.unload[1]},yard={x:PORT.yard[0],z:PORT.yard[1]};
  const point=new THREE.Vector3();
  const nearest=Array(NAV.hostiles).fill(null),distances=Array(NAV.hostiles).fill(Infinity);
  let tick=-Infinity,left,right,top,bottom,questTarget=null;
  // HUD pieces the edge arrows must never cover.
  const blockers='#minimap,#pilot-return,#pilot-controls>*,.quest-dock>*,.location,.wallet,#pause,.hp,.cargo,#hud-drawer,#sail-control,#ship-wheel,#stick,#skills>*,#context-hud>*,#fleet-orders,#event-hud,#achievement-toast,#share-notice,#fps,#message,#tutorial-pop';
  const obstacles=hudObstacles;
  let measureAt=-Infinity;
  const remeasure=()=>{measureAt=-Infinity;};
  window.addEventListener('resize',remeasure);
  document.addEventListener('click',remeasure);
  function measureObstacles(){
    left=bounds.offsetLeft+NAV.offset;
    right=bounds.offsetLeft+bounds.offsetWidth-NAV.offset;
    top=bounds.offsetTop+NAV.offset;
    bottom=bounds.offsetTop+bounds.offsetHeight-NAV.offset;
    const rect=surface.getBoundingClientRect();
    obstacles.length=0;
    for(const element of document.querySelectorAll(blockers)){
      if(element.hidden||!element.getClientRects().length) continue;
      const r=element.getBoundingClientRect();
      if(r.width<1||r.height<1) continue;
      const a=toGamePoint(r.left,r.top,rect),b=toGamePoint(r.right,r.bottom,rect);
      obstacles.push({l:Math.min(a.x,b.x),r:Math.max(a.x,b.x),t:Math.min(a.y,b.y),b:Math.max(a.y,b.y)});
    }
  }
  // The HUD plus the markers already placed this round.
  let solid=obstacles;
  const blocking=(x,y,hw,hh,pad)=>solid.find(o=>x+hw>o.l-pad&&x-hw<o.r+pad&&y+hh>o.t-pad&&y-hh<o.b+pad);
  // Sliding can bounce between two neighbours; then take the closest spot beside any pieces that is free.
  function closestFree(x,y,hw,hh,pad){
    const xs=[x],ys=[y];
    for(const o of solid){
      xs.push(o.l-pad-hw,o.r+pad+hw);
      ys.push(o.t-pad-hh,o.b+pad+hh);
    }
    let best=null,range=Infinity;
    for(const px of xs) for(const py of ys){
      const d=Math.hypot(px-x,py-y);
      if(d>=range||px-hw<left-NAV.offset||px+hw>right+NAV.offset||py<top||py>bottom||blocking(px,py,hw,hh,pad-.5)) continue;
      best={x:px,y:py};range=d;
    }
    return best;
  }
  function avoid(x,y,hw,hh,cx,cy){
    const pad=4,start={x,y};
    for(let pass=0;pass<4;pass++){
      const hit=blocking(x,y,hw,hh,pad);
      if(!hit) return {x,y};
      const vertical=Math.abs(x-cx)/Math.max(right-cx,1)>=Math.abs(y-cy)/Math.max(bottom-cy,1);
      const slide=(axis)=>{
        const options=axis==='y'?[hit.t-pad-hh,hit.b+pad+hh].filter(v=>v>=top&&v<=bottom):[hit.l-pad-hw,hit.r+pad+hw].filter(v=>v>=left&&v<=right);
        const current=axis==='y'?y:x;
        return options.sort((p,q)=>Math.abs(p-current)-Math.abs(q-current))[0];
      };
      let v=slide(vertical?'y':'x');
      if(v!==undefined){ if(vertical) y=v; else x=v; continue; }
      v=slide(vertical?'x':'y');
      if(v===undefined) break;
      if(vertical) x=v; else y=v;
    }
    return closestFree(start.x,start.y,hw,hh,pad)??{x,y};
  }

  function visible(camera,x,z){
    point.set(x,NAV.labelHeight,z).project(camera);
    return point.z>=-1&&point.z<=1&&Math.abs(point.x)<1&&Math.abs(point.y)<1;
  }
  function display(marker,target,color,camera,label,showLabel=false){
    marker.node.hidden=!target||visible(camera,target.x,target.z);
    if(marker.node.hidden) return;
    point.set(target.x,NAV.labelHeight,target.z).applyMatrix4(camera.matrixWorldInverse);
    const denom=Math.max(Math.abs(point.z),camera.near);
    const dx=point.x*camera.projectionMatrix.elements[0]/denom*viewport.width/2;
    const dy=-point.y*camera.projectionMatrix.elements[5]/denom*viewport.height/2;
    const cx=(left+right)/2,cy=(top+bottom)/2;
    const scale=Math.min((right-cx)/Math.max(Math.abs(dx),.001),(bottom-cy)/Math.max(Math.abs(dy),.001));
    let x=cx+dx*scale,y=cy+dy*scale;
    for(const other of markers){
      if(other===marker) break;
      if(other.node.hidden||Math.hypot(other.x-x,other.y-y)>NAV.offset*2.1) continue;
      if(Math.abs(x-cx)>(right-cx)*.9) y+=y>cy?-NAV.offset*2.2:NAV.offset*2.2;
      else x+=x>cx?-NAV.offset*2.2:NAV.offset*2.2;
    }
    if(marker.node.dataset.color!==color){
      marker.label.firstElementChild.firstElementChild.setAttribute('href','#sp-'+{green:'anchor',red:'skull',gold:'coin',purple:'flag'}[color]);
    }
    const text=`${showLabel?label+'・':''}${Math.round(distance(target,player))} 公尺`;
    if(marker.label.lastElementChild.textContent!==text) marker.label.lastElementChild.textContent=text;
    // Measure again only when the label can have changed width.
    const sized=[text.replace(/\d/g,'0'),color,viewport.width,viewport.height,data.settings.textScale].join('|');
    if(marker.sized!==sized||!marker.width){
      marker.sized=sized;
      marker.node.dataset.color=color;
      marker.width=marker.node.offsetWidth;
      marker.height=marker.node.offsetHeight;
    }
    solid=obstacles.slice();
    for(const other of markers){
      if(other===marker) break;
      if(other.node.hidden) continue;
      const w=Math.max(NAV.offset,other.width/2),h=Math.max(NAV.offset,other.height/2);
      solid.push({l:other.x-w,r:other.x+w,t:other.y-h,b:other.y+h});
    }
    const labelInset=Math.max(0,marker.width/2-NAV.offset);
    const placed=avoid(THREE.MathUtils.clamp(x,left+labelInset,right-labelInset),THREE.MathUtils.clamp(y,top,bottom),
      Math.max(NAV.offset,marker.width/2),Math.max(NAV.offset,marker.height/2),cx,cy);
    marker.x=placed.x;
    marker.y=placed.y;
    marker.node.dataset.color=color;
    marker.node.style.transform=`translate(${marker.x}px,${marker.y}px) translate(-50%,-50%)`;
    marker.arrow.style.rotate=`${Math.atan2(dy,dx)}rad`;
    marker.node.title=label;
  }

  return {
    get questTarget(){return questTarget;},
    hide(){layer.hidden=true;},
    // Name plates avoid the HUD too, including in endless mode where the arrows are off.
    measure(t){
      if(t<measureAt) return;
      measureAt=t+NAV.measure;
      measureObstacles();
    },
    update(t,camera){
      layer.hidden=false;
      if(t<tick) return;
      tick=t+NAV.tick;
      const {key,target}=quests.snapshot();
      questTarget=null;
      let boss=null,questRange=Infinity,crippled=null,crippledRange=Infinity;
      const goHome=data.cargo.length>=player.stats.cargo*PORT.caution||key==='unload'||key==='batch';
      if(goHome) questTarget=home;
      else if(key==='upgrade'||key.startsWith('ship:')) questTarget=yard;
      else if(target!==undefined) questTarget=gates.nearest(target);
      else if(key==='pickup'||key==='barrel'||key==='chest'){
        for(const site of economy.chestSites){
          if(site.ready>t||(key!=='pickup'&&(key==='chest')!==(site.type==='chest'))) continue;
          const {position}=site.group,d=distance(position,player);
          if(d<questRange){questRange=d;questTarget=position;}
        }
      }
      nearest.fill(null);
      distances.fill(Infinity);
      for(const ai of brains){
        const {ship,type}=ai;
        if(ship.deadAt!==null) continue;
        const d=distance(ship,player),accessible=data.unlocked[1]||ai.zone.max<=(data.unlocked[0]?ENEMIES.zones[1].max:ENEMIES.zones[0].max);
        if(type==='boss'){boss=ship;continue;}
        if(!goHome&&target===undefined&&accessible&&type===key&&d<questRange){questRange=d;questTarget=ship;}
        if(visible(camera,ship.x,ship.z)) continue;
        if(ship.disabled&&d<crippledRange&&accessible){crippledRange=d;crippled=ship;}
        if(!accessible||type==='merchant'||ship.disabled||d>NAV.range) continue;
        for(let i=0;i<nearest.length;i++){
          if(d>=distances[i]) continue;
          for(let j=nearest.length-1;j>i;j--){nearest[j]=nearest[j-1];distances[j]=distances[j-1];}
          nearest[i]=ship;
          distances[i]=d;
          break;
        }
      }
      let monster=null,monsterRange=Infinity;
      for(const actor of monsters){
        if(actor.event) continue;
        if(actor.deadAt!==null||(!actor.debug&&!data.unlocked[actor.zoneIndex-1])) continue;
        const d=distance(actor,player);
        if(!goHome&&(key==='monster:zone3'?actor.zoneIndex===2:key==='monster'&&(data.quest.index>=QUESTS.length||actor.type!=='behemoth'))&&d<questRange){
          questRange=d;questTarget=actor;
        }
        if(d<NAV.range&&d<monsterRange&&!visible(camera,actor.x,actor.z)){monster=actor;monsterRange=d;}
      }
      let recovery=null;
      for(const crate of economy.floatingCrates){
        if(crate.recovery&&(!recovery||distance(crate,player)<distance(recovery,player))) recovery=crate;
      }
      const site=eventSite();
      display(markers.at(-1),site,'purple',camera,site?.name??'',true);
      display(markers[0],boss,'red',camera,'黑潮女王號',true);
      display(markers[1],recovery,'gold',camera,'散落貨物',true);
      display(markers[2],questTarget,'green',camera,goHome?'返回卸貨':'任務目標');
      display(markers[3],crippled===questTarget?null:crippled,'gold',camera,'登船目標');
      display(markers[nearest.length+4],monster===questTarget?null:monster,'red',camera,monster?.spec.name??'',true);
      for(let i=0;i<nearest.length;i++) display(markers[i+4],nearest[i]===questTarget?null:nearest[i],'red',camera,'敵船');
    }
  };
}

