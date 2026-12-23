import { assisted, palette } from './colors.js';
import * as THREE from 'three';
import { ENEMIES, GATES, QUESTS, ENDLESS, CHAPTERS, TAU, VIEW, WORLD } from './config.js';
import { waveHeight } from './ocean.js';
import { levelList,totalRank } from './progression.js';

export function createQuests(data,onReward) {
  const quest=data.quest;
  const definition=()=>QUESTS[quest.index]??ENDLESS[(quest.index-QUESTS.length)%ENDLESS.length];
  const chapterAt=index=>CHAPTERS.find(([end])=>index<end);
  function snapshot(){
    const [title,key,goal,gold,gems]=definition();
    const gateHint=key==='galleon'&&!data.unlocked[1];
    const chapter=chapterAt(quest.index)?.[1]??'無盡委託';
    return {index:quest.index,title,chapter,progress:key==='gate'?Number(quest.progress>=goal):Math.min(quest.progress,goal),
      goal:key==='gate'?1:goal,key,gold,gems,target:gateHint?1:key==='gate'?goal-1:undefined,
      hint:gateHint?'請先解鎖王冠深海':''};
  }
  function event(type,value=0) {
    for(let i=0;i<=QUESTS.length;i++){
      const [title,key,goal,gold,gems]=definition();
      if(key==='galleon'&&!data.unlocked[1]) return;
      const owned=Object.values(data.fleet);
      if(key.startsWith('ship:')) quest.progress=Number(owned.some(ship=>ship.type===key.slice(5)));
      else if(key==='total') quest.progress=Math.max(...owned.map(({type,levels})=>totalRank(type,levels)));
      else if(key==='cannon'||key==='cargo'){
        const level=Math.max(0,...owned.filter(ship=>ship.type==='sloop').map(ship=>ship.levels[key]));
        quest.progress=Math.max(level,quest.legacy?.[quest.index]??0);
      }
      else if(key==='gate') quest.progress=data.unlocked[goal-1]?goal:0;
      else if(key==='twoStats'||key==='threeStats'){
        const type=key==='twoStats'?'galleon':'brig';
        quest.progress=Math.max(0,...owned.filter(ship=>ship.type===type).map(ship=>
          levelList(ship.levels).sort((a,b)=>b-a)[key==='twoStats'?1:2]));
      } else if(type===key) quest.progress=key==='batch'?Math.max(value,quest.progress):quest.progress+value;
      if(quest.progress<goal) return;
      const chapter=chapterAt(quest.index);
      quest.index++;
      quest.progress=quest.legacy?.[quest.index]??0;
      if(quest.legacy) quest.legacy[quest.index-1]=0;
      type=undefined;
      onReward({title,gold,gems,chapter:chapter?.[0]===quest.index?chapter[1]:null,victory:quest.index===QUESTS.length});
    }
  }
  return {event,snapshot};
}

export function createGates(scene,player,data,fx) {
  const borders=[];
  const cube=new THREE.BoxGeometry();
  const cone=new THREE.ConeGeometry(1,1,4);
  const buoyGeometry=new THREE.CylinderGeometry(.36,.5,1,8);
  const white=new THREE.MeshStandardMaterial({color:0xfff0ce,flatShading:true});
  const wood=new THREE.MeshStandardMaterial({color:0x754535,flatShading:true});
  const trim=new THREE.MeshStandardMaterial({color:0xc58c54,flatShading:true});
  function piece(group,geo,mat,x,y,z,sx,sy,sz){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    group.add(mesh);
    return mesh;
  }
  ENEMIES.gates.forEach((cost,index)=>{
    const radius=ENEMIES.zones[index].max;
    const red=new THREE.MeshStandardMaterial({color:0xe95c46,flatShading:true});
    const gates=GATES.angles[index].map(angle=>{
      const root=new THREE.Group();
      root.position.set(Math.cos(angle)*radius,0,Math.sin(angle)*radius);
      root.rotation.y=-angle-Math.PI/2;
      scene.add(root);
      const doors=[];
      for(const side of [-1,1]){
        const x=side*GATES.gap;
        piece(root,cube,wood,x,2,0,1.05,5,1.1);
        piece(root,cube,trim,x,4.6,0,2.5,.45,2.5);
        piece(root,cube,white,x,5.35,0,1.9,1.4,2);
        piece(root,cone,red,x,6.47,0,1.65,.95,1.65);
        const hinge=new THREE.Group();
        hinge.position.x=x;
        root.add(hinge);
        for(let j=0;j<GATES.gap;j++){
          piece(hinge,cube,j%2?wood:trim,-side*(j+.5),1.65,0,.93,3.5+j*.055,.42);
        }
        piece(hinge,cube,wood,-side*GATES.gap/2,1.3,.25,GATES.gap,.37,.17);
        piece(hinge,cube,trim,-side*GATES.gap/2,2.55,.25,GATES.gap,.28,.17);
        doors.push(hinge);
      }
      return {root,doors,x:root.position.x,z:root.position.z,index};
    });
    const count=Math.round(TAU*radius/GATES.buoySpacing);
    const buoys=[];
    for(let i=0;i<count;i++){
      const angle=TAU*i/count,x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
      if(gates.some(g=>Math.hypot(g.x-x,g.z-z)<GATES.gap*1.6)) continue;
      const group=new THREE.Group();
      group.position.set(x,0,z);
      piece(group,buoyGeometry,red,0,.14,0,1.3,.85,1.3);
      piece(group,buoyGeometry,white,0,.61,0,.88,.32,.88);
      piece(group,buoyGeometry,red,0,.83,0,.57,.2,.57);
      scene.add(group);
      buoys.push(group);
    }
    borders.push({radius,gates,buoys,cost,signal:red,signalColor:0xe95c46,opened:data.unlocked[index]?1:0});
  });
  let nearby=null,lastNotice=-Infinity;
  const accessible=index=>index===0||data.unlocked[index-1];
  function nearest(index){
    const border=borders[index];
    let closest=null,distance=Infinity;
    for(const gate of border?.gates??[]){
      const d=Math.hypot(gate.x-player.x,gate.z-player.z);
      if(d<distance){closest=gate;distance=d;}
    }
    return closest;
  }
  return {
    nearest,
    positions:borders.flatMap(border=>border.gates),
    get nearby(){return nearby;},
    unlock(){
      if(!nearby) return false;
      const {index}=nearby,[gold,gems]=borders[index].cost;
      if(data.unlocked[index]||!accessible(index)||Math.hypot(nearby.x-player.x,nearby.z-player.z)>GATES.approach||data.gold<gold||data.gems<gems) return false;
      data.gold-=gold;
      data.gems-=gems;
      data.unlocked[index]=true;
      nearby=null;
      fx.sound('upgrade');
      fx.event('gate',index+1);
      fx.toast(index?'王冠深海已開放':'骷髏海峽已開放');
      return true;
    },
    step(t,dt){
      nearby=null;
      const r=Math.hypot(player.x,player.z);
      for(let i=0;i<borders.length;i++){
        const {radius}=borders[i];
        if(data.unlocked[i]||!accessible(i)||player.deadAt!==null) continue;
        if(Math.abs(r-radius)<=GATES.approach){
          const gate=nearest(i);
          if(Math.hypot(gate.x-player.x,gate.z-player.z)<=GATES.approach) nearby=gate;
        }
        const limit=radius-player.radius;
        if(r<=limit-GATES.braking) break;
        const nx=player.x/r,nz=player.z/r;
        const outward=player.vx*nx+player.vz*nz;
        if(r<=limit){
          const drag=Math.max(0,outward)*Math.min(1,dt*GATES.bounce*(1-(limit-r)/GATES.braking));
          player.vx-=nx*drag;
          player.vz-=nz*drag;
          break;
        }
        player.x=nx*limit;
        player.z=nz*limit;
        if(outward>=0){
          player.vx-=nx*(outward+GATES.bounce);
          player.vz-=nz*(outward+GATES.bounce);
        }
        if(t-lastNotice>GATES.messageRepeat){lastNotice=t;fx.toast('需要解鎖海域');}
        break;
      }
      for(let i=0;i<borders.length;i++){
        const border=borders[i];
        const signal=assisted?(data.unlocked[i]?palette.unlocked:palette.locked):0xe95c46;
        if(border.signalColor!==signal){
          border.signalColor=signal;
          border.signal.color.setHex(signal);
        }
        if(data.unlocked[i]) border.opened=Math.min(1,border.opened+dt/GATES.opening);
        const swing=border.opened*border.opened*(3-2*border.opened)*Math.PI*.49;
        for(const {root,doors,x,z} of border.gates){
          root.visible=Math.hypot(x-player.x,z-player.z)<VIEW.visibleDistance;
          doors[0].rotation.y=swing;
          doors[1].rotation.y=-swing;
        }
        for(const buoy of border.buoys){
          const {x,z}=buoy.position;
          buoy.visible=Math.hypot(x-player.x,z-player.z)<VIEW.visibleDistance;
          if(buoy.visible){
            buoy.position.y=waveHeight(x,z,t)+WORLD.bob*Math.sin(t+x);
            buoy.rotation.z=.12*Math.sin(t+z);
          }
        }
      }
    }
  };
}

