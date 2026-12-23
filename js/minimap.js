import { assisted, cssColors as colors } from './colors.js';
import { ASSIST_EFFECTS as A } from './config.js';
import { ENDLESS_SEA, ENEMIES, PORT, TAU, WORLD, unlockedZoneIndex } from './config.js';

const islands=[WORLD.home,...WORLD.islands];

export function createMinimap(button,{player,data,ships,escorts,monsters,events,endless,gates,economy,navigation,exploration}){
  const canvas=button.querySelector('canvas'),ctx=canvas.getContext('2d');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let expanded=false,lastDraw=-Infinity,size=0;
  // Reading clientWidth while drawing would force a layout; the observer runs after layout.
  new ResizeObserver(()=>{size=canvas.clientWidth;}).observe(canvas);
  button.addEventListener('click',()=>{
    expanded=!expanded;
    button.setAttribute('aria-pressed',String(expanded));
  });

  function circle(x,y,r){
    ctx.beginPath();
    ctx.arc(x,y,r,0,TAU);
  }

  function contact(x,y,kind){
    const r=A.iconRadius;
    if(kind==='ally') circle(x,y,r-1);
    else {
      ctx.beginPath();
      ctx.moveTo(x,y-r);
      if(kind==='enemy'){
        ctx.lineTo(x+r,y);
        ctx.lineTo(x,y+r);
        ctx.lineTo(x-r,y);
      }else{
        ctx.lineTo(x+r,y+r*.8);
        ctx.lineTo(x-r,y+r*.8);
      }
      ctx.closePath();
    }
    ctx.fillStyle=colors[kind];
    ctx.fill();
    ctx.strokeStyle=colors.ink;
    ctx.lineWidth=A.iconStroke;
    ctx.stroke();
  }

  return {
    update(stamp,t){
      if(stamp-lastDraw<100) return;
      lastDraw=stamp;
      if(!size) return;
      const pixels=Math.round(size*Math.min(devicePixelRatio||1,2));
      if(canvas.width!==pixels||canvas.height!==pixels){
        canvas.width=pixels;
        canvas.height=pixels;
      }
      const half=size/2,scale=(half-7)/(expanded?WORLD.edge:140);
      const centerX=expanded?0:player.x,centerZ=expanded?0:player.z;
      const x=worldX=>half+(worldX-centerX)*scale;
      const y=worldZ=>half+(worldZ-centerZ)*scale;
      const dot=(point,r,color,kind)=>{
        if(assisted&&kind) return contact(x(point.x),y(point.z),kind);
        circle(x(point.x),y(point.z),r);
        ctx.fillStyle=color;
        ctx.fill();
      };
      const ring=(worldX,worldZ,r,color)=>{
        circle(x(worldX),y(worldZ),r*scale);
        ctx.strokeStyle=color;
        ctx.stroke();
      };

      ctx.setTransform(pixels/size,0,0,pixels/size,0,0);
      const sea=ctx.createRadialGradient(half,half*.65,0,half,half,half);
      sea.addColorStop(0,'#226477');
      sea.addColorStop(1,'#123548');
      ctx.fillStyle=sea;
      ctx.fillRect(0,0,size,size);
      ctx.lineWidth=1;

      for(const [worldX,worldZ,r] of islands){
        circle(x(worldX),y(worldZ),r*scale);
        ctx.fillStyle='#72986c';
        ctx.fill();
        ctx.strokeStyle='#d7b479';
        ctx.stroke();
      }

      if(endless.active){
        ring(...ENDLESS_SEA.center,ENDLESS_SEA.radius,'#ffdb77');
        for(const actor of endless.ships) if(actor.deadAt===null) dot(actor,2,'#ff6f67','enemy');
        for(const actor of endless.monsters) if(actor.deadAt===null) dot(actor,2.5,'#df94ff','monster');
      }else{
        const radius=ENEMIES.zones[unlockedZoneIndex(data.unlocked)].max;
        if(radius<WORLD.edge){
          ctx.beginPath();
          ctx.rect(0,0,size,size);
          ctx.arc(x(0),y(0),radius*scale,0,TAU);
          ctx.fillStyle='#8b9096a0';
          ctx.fill('evenodd');
        }
        ring(0,0,radius,'#c7d3d0');

        const [portX,portZ]=PORT.unload,[yardX,yardZ]=PORT.yard;
        ctx.fillStyle='#f4e2b7';
        ctx.fillRect(x(portX)-2.5,y(portZ)-2,5,4);
        dot({x:yardX,z:yardZ},1.7,'#f6bc79');
        for(const gate of gates.positions){
          if(assisted){
            const px=x(gate.x),py=y(gate.z);
            if(data.unlocked[gate.index]){
              ctx.strokeStyle=colors.unlocked;
              ctx.strokeRect(px-3,py-3,6,6);
            }else{
              ctx.fillStyle=colors.locked;
              ctx.fillRect(px-3,py-3,6,6);
              ctx.fillStyle=colors.ink;
              ctx.fillRect(px-2,py-1,4,2);
            }
            continue;
          }
          ctx.strokeStyle=data.unlocked[gate.index]?'#9ce4be':'#ffad83';
          ctx.strokeRect(x(gate.x)-2,y(gate.z)-2,4,4);
        }
        for(const actor of ships) if(actor!==player&&actor.deadAt===null) dot(actor,2,'#ff6f67','enemy');
        for(const actor of events.ships) if(actor.deadAt===null) dot(actor,2,'#ff6f67','enemy');
        for(const actor of monsters.actors){
          if(actor.deadAt===null&&(actor.event||actor.debug||data.unlocked[actor.zoneIndex-1])) dot(actor,2.5,'#df94ff','monster');
        }
        const boss=events.activeBoss(),site=boss??events.site();
        if(assisted&&boss&&!events.ships.includes(boss)) contact(x(boss.x),y(boss.z),'monster');
        if(site){
          const pulse=reducedMotion.matches?1:(1+Math.sin(stamp/220))/2;
          circle(x(site.x),y(site.z),4+3*pulse);
          ctx.strokeStyle=assisted?colors.warning:'#ff6a62';
          ctx.lineWidth=1.5;
          ctx.stroke();
        }
      }

      for(const site of economy.chestSites) if(site.group.visible&&t>=site.ready) dot(site.group.position,1.2,'#f6c65c');
      for(const crate of economy.floatingCrates) if(t>=crate.ready&&t<crate.expires) dot(crate,1.2,'#f6c65c');
      if(!endless.active){
        ctx.globalAlpha=.44;
        ctx.drawImage(exploration.fog,x(-WORLD.edge),y(-WORLD.edge),2*WORLD.edge*scale,2*WORLD.edge*scale);
        ctx.globalAlpha=1;
      }
      const target=navigation.questTarget;
      if(target&&!endless.active){
        const dx=x(target.x)-half,dy=y(target.z)-half;
        const clamp=Math.min(1,(half-7)/Math.max(1,Math.hypot(dx,dy)));
        ctx.save();
        ctx.translate(half+dx*clamp,half+dy*clamp);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle=assisted?colors.outline:'#fff36c';
        ctx.fillRect(-2.5,-2.5,5,5);
        ctx.restore();
      }

      for(const actor of escorts){
        if(actor.deadAt!==null) continue;
        dot(actor,2.5,'#47d8bd','ally');
        if(actor.instance.cargo.length<actor.stats.cargo) continue;
        const px=x(actor.x),py=y(actor.z);
        ctx.font='bold 9px sans-serif';
        ctx.textAlign='center';
        ctx.lineWidth=3;
        ctx.strokeStyle='#4b2d1b';
        ctx.strokeText('滿載',px,py-5);
        ctx.fillStyle='#ffdf9f';
        ctx.fillText('滿載',px,py-5);
        ctx.lineWidth=1;
      }
      ctx.save();
      ctx.translate(x(player.x),y(player.z));
      ctx.rotate(-player.heading);
      ctx.beginPath();
      ctx.moveTo(0,6);
      ctx.lineTo(-4,-4);
      ctx.lineTo(0,-2);
      ctx.lineTo(4,-4);
      ctx.closePath();
      ctx.fillStyle='#ffd071';
      ctx.fill();
      ctx.strokeStyle='#42241b';
      ctx.lineWidth=1;
      ctx.stroke();
      ctx.restore();
    }
  };
}
