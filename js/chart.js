import { assisted, cssColors } from './colors.js';
import { ENEMIES, PORT, WORLD, unlockedZoneIndex } from './config.js';
import { toGamePoint } from './viewport.js';
import { WIDTH, HEIGHT, FIELD, INK, RED, sx, sy, x, y, layer, stroke, icon, cloudTexture, parchment } from './chart-art.js';
import { clamp } from './math.js';


function chartView(canvas){
  const pointers=new Map();
  const view={zoom:1,x:0,y:0,dirty:true};
  let tap;
  const constrain=()=>{
    const maxX=canvas.clientWidth*(view.zoom-1)/2;
    const maxY=canvas.clientHeight*(view.zoom-1)/2;
    view.x=clamp(view.x,-maxX,maxX);
    view.y=clamp(view.y,-maxY,maxY);
    view.dirty=true;
  };
  const position=event=>{
    const rect=canvas.getBoundingClientRect();
    const center=toGamePoint(rect.left+rect.width/2,rect.top+rect.height/2);
    const point=toGamePoint(event.clientX,event.clientY);
    return {x:point.x-center.x,y:point.y-center.y};
  };
  const zoom=(factor,from,to=from)=>{
    const next=clamp(view.zoom*factor,1,4);
    const ratio=next/view.zoom;
    view.x=to.x-(from.x-view.x)*ratio;
    view.y=to.y-(from.y-view.y)*ratio;
    view.zoom=next;
    constrain();
  };
  const gesture=()=>{
    const [a,b]=pointers.values();
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)}:a;
  };
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1);
    zoom(Math.exp(-delta*.0017),position(event));
  },{passive:false});
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||pointers.size>=2) return;
    const point=position(event);
    pointers.set(event.pointerId,{...point,start:point,moved:false});
    canvas.setPointerCapture(event.pointerId);
    if(pointers.size===2){
      tap=null;
      for(const pointer of pointers.values()) pointer.moved=true;
    }
  });
  canvas.addEventListener('pointermove',event=>{
    const pointer=pointers.get(event.pointerId);
    if(!pointer) return;
    const before=gesture();
    const point=position(event);
    pointers.set(event.pointerId,{...pointer,...point,
      moved:pointer.moved||Math.hypot(point.x-pointer.start.x,point.y-pointer.start.y)>8});
    const after=gesture();
    zoom(before.distance?after.distance/before.distance:1,before,after);
  });
  const release=event=>{
    const pointer=pointers.get(event.pointerId);
    if(!pointer) return;
    pointers.delete(event.pointerId);
    if(event.type!=='pointerup'||pointer.moved) return;
    const time=performance.now();
    if(tap&&time-tap.time<330&&Math.hypot(tap.x-pointer.x,tap.y-pointer.y)<26){
      Object.assign(view,{x:0,y:0,zoom:1,dirty:true});
      tap=null;
    }else tap={...pointer,time};
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,release);
  new ResizeObserver(constrain).observe(canvas);
  return view;
}

function chartFog(exploration){
  const width=384,height=224;
  const mask=layer(width,height),mist=layer(width,height);
  const maskCtx=mask.getContext('2d'),mistCtx=mist.getContext('2d');
  const texture=cloudTexture();
  let revision=-1;
  return (ctx,phase)=>{
    if(revision!==exploration.revision){
      revision=exploration.revision;
      maskCtx.clearRect(0,0,width,height);
      maskCtx.imageSmoothingQuality='high';
      maskCtx.filter='blur(3px)';
      maskCtx.drawImage(exploration.fog,0,0,width,height);
      maskCtx.filter='none';
    }
    mistCtx.globalCompositeOperation='source-over';
    mistCtx.clearRect(0,0,width,height);
    mistCtx.drawImage(texture,-phase*width,0,width,height);
    mistCtx.drawImage(texture,(1-phase)*width,0,width,height);
    mistCtx.globalCompositeOperation='destination-in';
    mistCtx.drawImage(mask,0,0);
    ctx.globalAlpha=.68;
    ctx.drawImage(mist,FIELD.left,FIELD.top,FIELD.width,FIELD.height);
    ctx.globalAlpha=1;
  };
}

function lockedWash(ctx,max){
  if(max>=WORLD.edge) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(FIELD.left,FIELD.top,FIELD.width,FIELD.height);
  ctx.clip();
  ctx.beginPath();
  ctx.translate(x(0),y(0));
  ctx.scale(sx,sy);
  const wash=ctx.createRadialGradient(0,0,max-3,0,0,max+14);
  wash.addColorStop(0,'#69432300');
  wash.addColorStop(1,'#52351d54');
  ctx.fillStyle=wash;
  ctx.fillRect(-WORLD.edge,-WORLD.edge,2*WORLD.edge,2*WORLD.edge);
  ctx.restore();
}

export function createChart(canvas,label,{data,player,gates,navigation,events,endless,exploration,escorts}){
  const ctx=canvas.getContext('2d'),view=chartView(canvas);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const emblem=new Image();
  emblem.src='./assets/ui/logo_emblem.webp';
  const fonts=document.fonts.load('32px "SP Title"');
  let paper,paperScale,paperAssist,drawFog,ready=false,last=-Infinity;
  Promise.allSettled([fonts,emblem.decode()]).then(()=>{ready=true;});
  return function draw(stamp){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height||!ready||(!view.dirty&&stamp-last<45)) return;
    last=stamp;
    view.dirty=false;
    const dpr=Math.min(devicePixelRatio||1,1.5);
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(!paper||paperScale!==data.settings.textScale||paperAssist!==assisted){
      paperScale=data.settings.textScale;
      paperAssist=assisted;
      paper=parchment(emblem,paperScale);
    }
    drawFog??=chartFog(exploration);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.setTransform(w/WIDTH*view.zoom,0,0,h/HEIGHT*view.zoom,
      ((1-view.zoom)*width/2+view.x)*w/width,((1-view.zoom)*height/2+view.y)*h/height);
    ctx.drawImage(paper,0,0);
    drawFog(ctx,reduced.matches?0:(stamp/140000)%1);
    lockedWash(ctx,ENEMIES.zones[unlockedZoneIndex(data.unlocked)]?.max??WORLD.edge);

    ctx.lineJoin='round';
    ctx.lineCap='round';
    for(const [i,point] of [PORT.unload,PORT.yard].entries()){
      const px=x(point[0]),py=y(point[1]),symbolX=px+(i?-24:24),symbolY=py+27;
      ctx.strokeStyle=INK;
      ctx.lineWidth=1.2;
      stroke(ctx,[[px,py],[symbolX,symbolY-7]]);
      icon(ctx,i?'hammer':'anchor',symbolX,symbolY,1.1);
    }
    for(const gate of gates.positions){
      if(!data.unlocked[gate.index]) icon(ctx,'lock',x(gate.x),y(gate.z));
    }
    const px=x(player.x),py=y(player.z);
    const target=navigation.questTarget;
    if(target&&!endless.active){
      const tx=x(target.x),ty=y(target.z),dx=tx-px,dy=ty-py;
      ctx.strokeStyle=assisted?cssColors.deepOrange:RED;
      ctx.lineWidth=3;
      ctx.setLineDash([9,8]);
      ctx.beginPath();
      ctx.moveTo(px,py);
      ctx.quadraticCurveTo(px+dx*.53-dy*.16,py+dy*.53+dx*.16,tx,ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth=4;
      stroke(ctx,[[tx-7,ty-8],[tx+7,ty+7]]);
      stroke(ctx,[[tx+7,ty-8],[tx-7,ty+7]]);
    }
    const site=events.activeBoss()??events.site();
    if(site&&!endless.active) icon(ctx,'skull',x(site.x),y(site.z),1.35);
    ctx.save();
    for(const ship of escorts){
      if(ship.deadAt!==null) continue;
      ctx.fillStyle=assisted?cssColors.deepBlue:'#147e79';
      ctx.strokeStyle='#f4e9bd';
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.arc(x(ship.x),y(ship.z),5,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.translate(px,py);
    ctx.rotate(Math.atan2(-sx*Math.sin(player.heading),sy*Math.cos(player.heading)));
    icon(ctx,'player',0,0,1.15);
    ctx.restore();

    const progress='已探索 '+exploration.percent+'%';
    if(label.textContent!==progress) label.textContent=progress;
    ctx.setTransform(w/WIDTH,0,0,h/HEIGHT,0,0);
    ctx.fillStyle='#edce94';
    ctx.strokeStyle='#845635';
    ctx.lineWidth=1;
    const fontSize=Math.max(20,12*WIDTH/width)*paperScale;
    const cartoucheWidth=fontSize*8.6;
    const cartoucheHeight=fontSize+11;
    const cartoucheX=1112-cartoucheWidth;
    const cartoucheY=738-cartoucheHeight;
    ctx.fillRect(cartoucheX,cartoucheY,cartoucheWidth,cartoucheHeight);
    ctx.strokeRect(cartoucheX,cartoucheY,cartoucheWidth,cartoucheHeight);
    ctx.fillStyle=INK;
    ctx.textAlign='center';
    ctx.font=fontSize+'px "SP Title",serif';
    ctx.textBaseline='middle';
    ctx.fillText(progress,cartoucheX+cartoucheWidth/2,cartoucheY+cartoucheHeight/2);
    ctx.textBaseline='alphabetic';
  };
}
