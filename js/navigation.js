import * as THREE from 'three';
import { PORT, NAV, ENEMIES } from './config.js';
import { spriteIcon } from './vfx.js';

export function createNavigation(layer,bounds,player,brains,quests,gates,economy,data) {
  const markers=Array.from({length:NAV.hostiles+4},()=>{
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
    return {node,arrow,label,x:0,z:0};
  });
  const home={x:PORT.unload[0],z:PORT.unload[1]};
  const point=new THREE.Vector3();
  const nearest=Array(NAV.hostiles).fill(null),distances=Array(NAV.hostiles).fill(Infinity);
  let tick=-Infinity,left,right,top,bottom;

  function visible(camera,x,z){
    point.set(x,NAV.labelHeight,z).project(camera);
    return point.z>=-1&&point.z<=1&&Math.abs(point.x)<1&&Math.abs(point.y)<1;
  }
  const distance=target=>Math.hypot(target.x-player.x,target.z-player.z);
  function display(marker,target,color,camera,label,showLabel=false){
    marker.node.hidden=!target||visible(camera,target.x,target.z);
    if(marker.node.hidden) return;
    point.set(target.x,NAV.labelHeight,target.z).applyMatrix4(camera.matrixWorldInverse);
    const denom=Math.max(Math.abs(point.z),camera.near);
    const dx=point.x*camera.projectionMatrix.elements[0]/denom*innerWidth/2;
    const dy=-point.y*camera.projectionMatrix.elements[5]/denom*innerHeight/2;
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
      marker.label.firstElementChild.firstElementChild.setAttribute('href','#sp-'+{green:'anchor',red:'skull',gold:'coin'}[color]);
    }
    marker.label.lastElementChild.textContent=`${showLabel?label+'・':''}${Math.round(distance(target))} 公尺`;
    const labelInset=Math.max(0,marker.node.offsetWidth/2-NAV.offset);
    marker.x=THREE.MathUtils.clamp(x,left+labelInset,right-labelInset);
    marker.y=THREE.MathUtils.clamp(y,top,bottom);
    marker.node.dataset.color=color;
    marker.node.style.transform=`translate(${marker.x}px,${marker.y}px) translate(-50%,-50%)`;
    marker.arrow.style.rotate=`${Math.atan2(dy,dx)}rad`;
    marker.node.title=label;
  }

  return {
    hide(){layer.hidden=true;},
    update(t,camera){
      layer.hidden=false;
      if(t<tick) return;
      tick=t+NAV.tick;
      const area=bounds.getBoundingClientRect();
      left=area.left+NAV.offset;
      right=area.right-NAV.offset;
      top=area.top+NAV.offset;
      bottom=area.bottom-NAV.offset;
      const {key,target}=quests.snapshot();
      let boss=null,questTarget=null,questRange=Infinity,crippled=null,crippledRange=Infinity;
      const goHome=data.cargo.length>=player.stats.cargo*PORT.caution||key==='unload'||key==='batch';
      if(goHome) questTarget=home;
      else if(key==='gate') questTarget=gates.nearest(target);
      else if(key==='barrel'||key==='chest'){
        for(const site of economy.chestSites){
          if(site.ready>t||(key==='chest')!==(site.type==='chest')) continue;
          const {position}=site.group,d=distance(position);
          if(d<questRange){questRange=d;questTarget=position;}
        }
      }
      nearest.fill(null);
      distances.fill(Infinity);
      for(const ai of brains){
        const {ship,type}=ai;
        if(ship.deadAt!==null) continue;
        const d=distance(ship),accessible=data.unlocked[1]||ai.zone.max<=(data.unlocked[0]?ENEMIES.zones[1].max:ENEMIES.zones[0].max);
        if(type==='boss'){boss=ship;continue;}
        if(!goHome&&accessible&&type===key&&d<questRange){questRange=d;questTarget=ship;}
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
      const recovery=economy.recoveryCrates.reduce((closest,crate)=>
        !closest||distance(crate)<distance(closest)?crate:closest,null);
      display(markers[0],boss,'red',camera,'黑潮女王號',true);
      display(markers[1],recovery,'gold',camera,'散落貨物',true);
      display(markers[2],questTarget,'green',camera,goHome?'返回卸貨':'任務目標');
      display(markers[3],crippled===questTarget?null:crippled,'gold',camera,'登船目標');
      for(let i=0;i<nearest.length;i++) display(markers[i+4],nearest[i]===questTarget?null:nearest[i],'red',camera,'敵船');
    }
  };
}

