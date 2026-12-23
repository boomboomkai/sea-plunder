import { LABEL_LAYOUT as C } from './config.js';

export const labelRank=C.priority;
function before(a,b){
  if(!!a.focused!==!!b.focused) return !!a.focused;
  return a.priority===b.priority ? a.distance<b.distance : a.priority>b.priority;
}

// Bottom-centre anchors, in the game's unrotated CSS pixels. Find the first
// free interval by jumping directly to the top edge of each obstruction.
function rise(a,bar,space,solids,n,pad,start,extraX=0){
  const hw=(bar?a.barWidth??a.width:a.width)/2,h=bar?a.barHeight:a.height;
  const l=a.x-hw-pad-extraX,r=a.x+hw+pad+extraX;
  let y=a.y-start;
  while(y>=h&&a.y-y<=C.maxRise){
    let next=y;
    for(let j=0;j<solids.length+n;j++){
      const b=j<solids.length?solids[j]:space.out[space.order[j-solids.length]];
      if(!b.hidden&&r>b.l&&l<b.r&&y>b.t-pad&&y-h<b.b+pad) next=Math.min(next,b.t-pad);
    }
    if(next===y) return a.y-y;
    y=next;
  }
  return Infinity;
}

function solve(items,solids,dt,space){
  const {order,out}=space;
  for(let i=0;i<items.length;i++){
    let k=i;
    while(k&&before(items[i],items[order[k-1]])){
      order[k]=order[k-1];
      k--;
    }
    order[k]=i;
    out[i]??={};
  }
  const decay=Math.exp(-C.ease*dt);
  for(let k=0;k<items.length;k++){
    const i=order[k],a=items[i],b=out[i];
    let bar=false;
    const pad=C.gap+(!a.focused&&(a.prevCollapsed||a.prevHidden)?C.hysteresis:0);
    let d=rise(a,false,space,solids,k,pad,0);
    if(d===Infinity&&!a.focused&&a.barHeight>0){
      bar=true;
      d=rise(a,true,space,solids,k,C.gap+(a.prevHidden?C.hysteresis:0),0);
    }
    b.hidden=d===Infinity&&!a.focused;
    b.collapsed=bar&&!b.hidden;
    // Keep a locked target readable even if all possible slots are blocked.
    if(d===Infinity) d=0;
    else if(!a.prevHidden&&a.prevDy!==undefined){
      // Start lifting before horizontal contact. Expand the release
      // threshold once raised, so edge jitter cannot toggle the lift.
      const extra=C.anticipate+(a.prevDy<0?C.hysteresis:0);
      const near=rise(a,bar,space,solids,k,C.gap,0,extra);
      const goal=near===Infinity?d:Math.max(d,near);
      const eased=goal+(-a.prevDy-goal)*decay;
      const held=rise(a,bar,space,solids,k,C.gap,Math.max(d,eased));
      if(held!==Infinity) d=Math.abs(held-goal)<C.snap?goal:held;
    }
    b.dy=d===0?0:-d;
    const half=(bar?a.barWidth??a.width:a.width)/2;
    b.l=a.x-half;b.r=a.x+half;b.b=a.y-d;b.t=b.b-(bar?a.barHeight:a.height);
  }
  return out;
}

// Pure public API. The live renderer uses the same solver with recycled buffers.
export function layoutLabels(items,obstacles=[],dt=C.frame){
  return solve(items,obstacles,dt,{order:[],out:[]});
}

const pending=[],buffers={order:[],out:[]},bossRect={};
let boss=null,revision=1,lastScale,lastWidth,lastHeight;
if(typeof document!=='undefined') document.fonts?.addEventListener?.('loadingdone',()=>revision++);

export function hideLabel(a){
  if(!a.el.hidden) a.el.hidden=true;
  a.prevHidden=false;
  a.prevDy=undefined;
}

export function queueLabel(a,p,actor,priority,distance){
  if(!p){hideLabel(a);return;}
  a.x=priority?Math.round(p[0]):p[0];
  a.y=priority?Math.round(p[1]):p[1];
  a.actor=actor;a.priority=priority;a.distance=distance;
  if(priority===0) boss=a;
  else pending.push(a);
  const filled=Math.ceil(actor.hp/actor.stats.hp*a.segments.length);
  if(a.filled!==filled){
    for(let i=0;i<a.segments.length;i++) a.segments[i].classList.toggle('active',i<filled);
    a.filled=filled;
  }
}

function measure(a){
  if(a.revision===revision) return;
  if(a.el.hidden) a.el.hidden=false;
  a.width=a.el.offsetWidth;a.height=a.el.offsetHeight;
  a.barWidth=a.health.offsetWidth;a.barHeight=a.health.offsetHeight;
  a.revision=revision;
}

// Mirror the CSS clamp using a non-rendering child in the same coordinate
// space. Its bounds change only at resize or when the event HUD opens/closes.
function fixedBoss(a){
  const changed=a.revision!==revision;
  measure(a);
  const event=!a.banner.hidden||!a.gauge.hidden;
  if(changed||a.event!==event){
    a.event=event;
    a.left=a.bounds.offsetLeft;a.top=a.bounds.offsetTop;
    a.right=a.left+a.bounds.offsetWidth;a.bottom=a.bounds.offsetHeight;
  }
  if(a.el.hidden) a.el.hidden=false;
  if(a.lastX!==a.x) a.el.style.setProperty('--boss-x',a.x+'px');
  if(a.lastY!==a.y) a.el.style.setProperty('--boss-y',a.y+'px');
  a.lastX=a.x;a.lastY=a.y;
  bossRect.l=Math.max(a.left,Math.min(a.x-a.width/2,a.right-a.width));
  bossRect.t=Math.max(a.top,Math.min(a.y-a.height,a.bottom-a.height));
  bossRect.r=bossRect.l+a.width;bossRect.b=bossRect.t+a.height;
}

export function isAimed(player,actor){
  const sides=player.broadsides;
  if(!sides) return false;
  for(let i=0;i<sides.length;i++){
    if(actor===sides[i].aim||actor===sides[i].queue?.target) return true;
  }
  return false;
}

export function renderLabels(dt,player,boarding,hud,viewport,scale){
  if(lastScale!==scale||lastWidth!==viewport.width||lastHeight!==viewport.height){
    lastScale=scale;lastWidth=viewport.width;lastHeight=viewport.height;
    revision++;
  }
  if(boss){fixedBoss(boss);hud.push(bossRect);}
  for(let i=0;i<pending.length;i++){
    const a=pending[i];
    measure(a);
    a.focused=a.actor===boarding||isAimed(player,a.actor);
  }
  const out=solve(pending,hud,dt,buffers);
  if(boss){hud.pop();boss=null;}
  for(let i=0;i<pending.length;i++){
    const a=pending[i],b=out[i];
    if(a.el.hidden!==b.hidden) a.el.hidden=b.hidden;
    a.prevHidden=b.hidden;
    if(b.hidden) continue;
    if(!!a.prevCollapsed!==b.collapsed) a.el.classList.toggle('bar-only',b.collapsed);
    a.prevCollapsed=b.collapsed;a.prevDy=b.dy;
    const y=Math.floor(a.y+b.dy);
    if(a.lastX===a.x&&a.lastY===y) continue;
    a.lastX=a.x;a.lastY=y;
    a.el.style.transform='translate('+a.x+'px,'+y+'px) translate(-50%,-100%)';
  }
  pending.length=0;
}
