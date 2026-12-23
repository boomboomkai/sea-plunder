import { assisted, cssColors } from './colors.js';
import { ENEMIES, TAU, WORLD } from './config.js';

export const WIDTH=1200, HEIGHT=800;
export const FIELD={left:55,top:108,width:1090,height:630};
export const INK='#54331e', RED='#922c20';
export const sx=FIELD.width/(2*WORLD.edge), sy=FIELD.height/(2*WORLD.edge);
export const x=value=>WIDTH/2+value*sx;
export const y=value=>FIELD.top+FIELD.height/2+value*sy;

function seeded(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2**32;
  };
}

export function layer(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  return canvas;
}

export function stroke(ctx,points,closed=false){
  ctx.beginPath();
  for(const [px,py] of points) ctx.lineTo(px,py);
  if(closed) ctx.closePath();
  ctx.stroke();
}

function shape(ctx,commands,fill){
  const path=new Path2D(commands);
  if(fill) ctx.fill(path);
  ctx.stroke(path);
}

export function icon(ctx,name,px,py,size=1){
  ctx.save();
  ctx.translate(px,py);
  ctx.scale(size,size);
  ctx.lineWidth=1.65;
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.fillStyle=ctx.strokeStyle=name==='skull'?(assisted?cssColors.deepOrange:RED):INK;
  switch(name){
    case 'anchor':
      shape(ctx,'M0 -5 a2 2 0 1 0 0 -4 a2 2 0 1 0 0 4 M0 -5 V8 M-4 -2 H4 M-8 2 Q-8 8 0 9 Q8 8 8 2 M-10 4 L-8 2 L-5 4 M5 4 L8 2 L10 4');
      break;
    case 'hammer':
      shape(ctx,'M-7 7 L2 -3 L4 -1 L-5 9 Z M-2 -8 L1 -11 L9 -4 L6 -1 Z',true);
      break;
    case 'skull':
      shape(ctx,'M-5 5 L-10 10 M5 5 L10 10 M-8 10 L-10 7 M8 10 L10 7 M-8 -1 Q-9 -10 0 -10 Q9 -10 8 -1 L5 2 V6 H-5 V2 Z',true);
      ctx.fillStyle='#f2c990';
      ctx.fill(new Path2D('M-6 -3 a2.4 2 0 1 0 4.8 0 a2.4 2 0 1 0 -4.8 0 M1 -3 a2.4 2 0 1 0 4.8 0 a2.4 2 0 1 0 -4.8 0 M0 0 L-1 2 H1 Z M-3 4 H3 V5 H-3 Z'));
      break;
    case 'lock':
      shape(ctx,'M-4 -2 V-5 A4 4 0 0 1 4 -5 V-2 M-6 -2 H6 V7 H-6 Z',true);
      ctx.fillStyle='#e7bb7c';
      ctx.fillRect(-.85,1,1.7,3);
      break;
    case 'player':
      shape(ctx,'M0 10 Q-8 3 -6 -8 L6 -8 Q8 3 0 10 Z',true);
      ctx.strokeStyle=ctx.fillStyle='#f8dca3';
      shape(ctx,'M0 -6 V6 M-4 0 Q0 4 4 0');
      ctx.strokeStyle=ctx.fillStyle=INK;
      shape(ctx,'M0 21 L-4 14 L0 16 L4 14 Z',true);
      break;
  }
  ctx.restore();
}

const paperEdge=(()=>{
  const random=seeded(4819),path=new Path2D();
  for(const [ax,ay,bx,by,nx,ny] of [
    [10,10,1190,10,0,1],[1190,10,1190,790,-1,0],
    [1190,790,10,790,0,-1],[10,790,10,10,1,0]
  ]){
    const length=Math.hypot(bx-ax,by-ay);
    for(let d=0;d<length;d+=3+random()*7){
      const t=d/length;
      const fray=4*Math.sin(t*37)+3*Math.sin(t*112)+8*random()**3;
      const tear=22*Math.max(0,1-Math.abs(t-.23)*90);
      path.lineTo(ax+(bx-ax)*t+nx*(fray+tear),ay+(by-ay)*t+ny*(fray+tear));
    }
  }
  path.closePath();
  return path;
})();

export function cloudTexture(){
  const size=256,canvas=layer(size,size),ctx=canvas.getContext('2d');
  const image=ctx.createImageData(size,size),random=seeded(4721);
  const grids=[4,8,16,32].map(n=>({n,values:Float32Array.from({length:n*n},random)}));
  const smooth=t=>t*t*(3-2*t);
  for(let py=0;py<size;py++) for(let px=0;px<size;px++){
    let value=0,weight=.55;
    for(const {n,values} of grids){
      const u=px*n/size,v=py*n/size,a=Math.floor(u),b=Math.floor(v);
      const fx=smooth(u-a),fy=smooth(v-b),next=(a+1)%n;
      const row=b*n,below=((b+1)%n)*n;
      const top=values[row+a]*(1-fx)+values[row+next]*fx;
      const bottom=values[below+a]*(1-fx)+values[below+next]*fx;
      value+=weight*(top*(1-fy)+bottom*fy);
      weight*=.55;
    }
    const shade=105+150*value,i=(py*size+px)*4;
    image.data.set([shade+34,shade+23,shade+7,185+65*value],i);
  }
  ctx.putImageData(image,0,0);
  return canvas;
}

function paper(ctx,random){
  const base=ctx.createRadialGradient(560,360,70,600,400,690);
  base.addColorStop(0,'#f5dfaa');
  base.addColorStop(.64,'#e9ca8d');
  base.addColorStop(.9,'#d3a368');
  base.addColorStop(1,'#b8824a');
  ctx.fillStyle=base;
  ctx.fillRect(0,0,WIDTH,HEIGHT);
  for(let i=0;i<65;i++){
    const px=random()*WIDTH,py=random()*HEIGHT,r=18+random()*160;
    const stain=ctx.createRadialGradient(px,py,0,px,py,r);
    stain.addColorStop(0,i%3?'#89441725':'#fff3bd60');
    stain.addColorStop(.68,i%3?'#98652a15':'#fff3bd28');
    stain.addColorStop(1,'#a0632c00');
    ctx.fillStyle=stain;
    ctx.fillRect(px-r,py-r,r*2,r*2);
  }
  for(let i=0;i<36000;i++){
    ctx.fillStyle=i%3?'#63381919':'#fff4c640';
    ctx.fillRect(random()*WIDTH,random()*HEIGHT,.5+random()*2,1);
  }
  for(const [width,color] of [[34,'#85501924'],[22,'#733a1740'],[12,'#5c2b1860'],[5,'#402218']]){
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke(paperEdge);
  }
}

function border(ctx){
  ctx.strokeStyle=INK;
  ctx.fillStyle=INK;
  ctx.lineWidth=1.8;
  ctx.strokeRect(32,32,1136,736);
  ctx.lineWidth=.8;
  ctx.strokeRect(37,37,1126,726);
  ctx.font='12px Georgia,serif';
  ctx.textAlign='center';
  for(let n=-450;n<=450;n+=50){
    const px=x(n),py=y(n),major=(n+450)%100===0;
    const tick=major?9:4;
    for(const edge of [37,763]){
      const sign=edge===37?1:-1;
      stroke(ctx,[[px,edge],[px,edge+sign*tick]]);
      if(major) ctx.fillText(n,px,edge+sign*13+(sign>0?9:0));
    }
    for(const edge of [37,1163]){
      const sign=edge===37?1:-1;
      stroke(ctx,[[edge,py],[edge+sign*tick,py]]);
      if(!major) continue;
      ctx.save();
      ctx.translate(edge+sign*15,py);
      ctx.rotate(sign*-Math.PI/2);
      ctx.fillText(n,0,4);
      ctx.restore();
    }
  }
}

function compass(ctx,px,py){
  ctx.save();
  ctx.translate(px,py);
  ctx.lineWidth=1.2;
  ctx.strokeStyle=INK;
  for(const radius of [26,33,37]){
    ctx.beginPath();
    ctx.arc(0,0,radius,0,TAU);
    ctx.stroke();
  }
  for(let i=0;i<8;i++){
    const r=i%2?28:46;
    ctx.fillStyle='#85502e';
    shape(ctx,`M0 ${-r} L7 -7 L0 0 Z`,true);
    ctx.fillStyle='#efd097';
    shape(ctx,`M0 ${-r} L-7 -7 L0 0 Z`,true);
    ctx.rotate(TAU/8);
  }
  ctx.fillStyle=INK;
  shape(ctx,'M0 -43 C-1 -50 -9 -47 -9 -53 C-9 -59 -3 -58 -2 -53 C-4 -61 -2 -65 0 -68 C2 -65 4 -61 2 -53 C3 -58 9 -59 9 -53 C9 -47 1 -50 0 -43 Z M-5 -50 H5',true);
  ctx.font='bold 13px Georgia,serif';
  ctx.textAlign='center';
  ctx.fillText('E',54,4);
  ctx.fillText('W',-54,4);
  ctx.fillText('S',0,60);
  ctx.restore();
}

function island(ctx,px,py,r,index){
  for(let ring=3;ring>=0;ring--){
    const points=[];
    for(let i=0;i<52;i++){
      const a=i*TAU/52;
      const radius=r*(1+.15*Math.sin(3*a+index)+.1*Math.cos(5*a-index)+.04*Math.sin(11*a))+ring*3.5;
      points.push([px+Math.cos(a)*radius*sx+ring*.8,py+Math.sin(a)*radius*sy+ring*.4]);
    }
    ctx.strokeStyle=ring?'#75452677':INK;
    ctx.lineWidth=ring?.8:1.45;
    stroke(ctx,points,true);
    if(!ring){
      ctx.fillStyle='#bf945c';
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(px,py);
  ctx.strokeStyle=INK;
  ctx.lineWidth=.95;
  if(index===0){
    for(const [dx,dy] of [[-7,0],[1,-4],[5,1]]){
      ctx.save();
      ctx.translate(dx,dy);
      shape(ctx,'M-3 4 V0 L0 -3 L3 0 V4 Z M-4 1 L0 -3 L4 1 M0 4 V2');
      ctx.restore();
    }
  }else if(index%2){
    shape(ctx,'M-9 4 Q-5 4 -2 -5 Q2 -6 4 0 Q8 -1 11 5 M-4 0 L-6 4 M-1 0 L-3 5 M2 0 L0 4 M5 2 L3 5');
  }else{
    shape(ctx,'M-2 6 Q2 2 1 -4 Q-5 -7 -7 -3 M1 -4 Q-5 -4 -5 0 M1 -4 Q1 -10 5 -8 M1 -4 Q7 -8 9 -3 M1 -4 Q7 -4 7 1 M-5 6 H4');
  }
  ctx.restore();
}

function seaDoodles(ctx){
  ctx.save();
  ctx.translate(297,285);
  ctx.rotate(-.08);
  ctx.strokeStyle=INK;
  ctx.fillStyle='#aa7446';
  ctx.lineWidth=1.45;
  shape(ctx,'M-55 22 Q-23 27 24 21 L54 11 Q49 31 22 40 H-33 Z',true);
  shape(ctx,'M-49 27 Q-8 35 39 23 M-45 32 Q-4 38 28 31 M-17 24 V-45 M12 23 V-59 M35 18 V-28 M12 -58 Q24 -60 31 -54 L12 -50 M-17 -44 Q-28 -47 -37 -41 L-17 -37');
  ctx.fillStyle='#e8c38a';
  shape(ctx,'M-33 -33 L-5 -33 Q-9 -14 -3 -6 Q-20 -1 -36 -6 Q-29 -19 -33 -33 Z M-7 -43 H28 Q23 -31 28 -18 Q7 -10 -9 -15 Q-2 -25 -7 -43 Z M0 -14 H27 Q28 -2 33 7 Q13 13 -3 7 Z M35 -26 L51 7 L35 10 Z',true);
  shape(ctx,'M-53 40 q15 -5 31 0 t33 0 t33 -1 M-40 47 q17 -4 34 0 t34 -1');
  ctx.restore();
  ctx.save();
  ctx.translate(895,590);
  ctx.lineWidth=1.5;
  ctx.strokeStyle=INK;
  ctx.fillStyle='#b98855';
  shape(ctx,'M-65 13 Q-45 -49 -25 -3 Q-9 35 8 2 Q25 -35 43 -1 Q47 6 54 2 Q61 -5 51 -17 L53 -26 L59 -23 L65 -30 L67 -23 Q83 -24 86 -15 L76 -9 L66 -11 Q81 16 59 21 Q44 26 33 9 Q25 -7 17 13 Q-5 49 -32 5 Q-44 -22 -65 13 Z',true);
  shape(ctx,'M-43 -14 L-46 -22 L-36 -19 L-34 -27 L-25 -19 L-19 -20 L-16 -12 M13 -8 L13 -16 L21 -15 L28 -23 L31 -15 L37 -16 L40 -8 M-70 16 Q-50 10 -36 17 M-28 27 Q-7 34 24 25 M42 27 Q61 32 82 23 M66 -18 H68 M73 -14 L83 -16 M-36 -4 l5 -3 M-31 5 l6 -4 M14 11 l-6 -4 M40 6 l5 -4');
  ctx.restore();
}

export function parchment(emblem,textScale=1){
  const canvas=layer(WIDTH,HEIGHT),ctx=canvas.getContext('2d'),random=seeded(61099);
  ctx.save();
  ctx.clip(paperEdge);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  paper(ctx,random);
  border(ctx);
  ctx.save();
  ctx.beginPath();
  ctx.rect(FIELD.left,FIELD.top,FIELD.width,FIELD.height);
  ctx.clip();
  ctx.strokeStyle='#754c3829';
  ctx.lineWidth=.85;
  for(const [px,py] of [[1000,235],[234,570],[600,423]]){
    for(let i=0;i<16;i++){
      const a=i*TAU/16;
      stroke(ctx,[[px,py],[px+Math.cos(a)*1500,py+Math.sin(a)*1500]]);
    }
  }
  ctx.strokeStyle='#72442374';
  ctx.setLineDash([2,6]);
  for(const zone of ENEMIES.zones){
    ctx.beginPath();
    ctx.ellipse(x(0),y(0),zone.max*sx,zone.max*sy,0,0,TAU);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for(const [i,[px,pz,r]] of [WORLD.home,...WORLD.islands].entries()) island(ctx,x(px),y(pz),r,i);
  ctx.restore();
  for(let i=0;i<95;i++){
    const px=70+random()*1060,py=114+random()*605;
    if([WORLD.home,...WORLD.islands].some(([wx,wz,r])=>Math.hypot(px-x(wx),py-y(wz))<r+20)) continue;
    ctx.strokeStyle='#85543655';
    ctx.lineWidth=.8;
    shape(ctx,`M${px} ${py} q5 -4 10 0 t10 0`);
  }
  seaDoodles(ctx);
  compass(ctx,1000,235);
  ctx.fillStyle=INK;
  ctx.textAlign='center';
  ctx.font=23*textScale+'px "Kaiti TC", KaiTi, "SP Title", serif';
  ENEMIES.zones.forEach((zone,i)=>{
    const radius=(zone.min+zone.max)/2;
    const angle=[.87,1.93,2.22][i]??2.22;
    ctx.fillText(zone.name||['近海','深海','王冠深海'][i],x(Math.cos(angle)*radius),y(Math.sin(angle)*radius));
  });
  ctx.strokeStyle=INK;
  ctx.fillStyle='#b47d4d';
  ctx.lineWidth=1.7;
  shape(ctx,'M485 62 L427 70 L445 83 L431 103 L497 92 Z M715 62 L773 70 L755 83 L769 103 L703 92 Z',true);
  ctx.fillStyle='#e8bc80';
  shape(ctx,'M467 62 Q600 42 733 62 L725 99 Q600 79 475 99 Z',true);
  ctx.lineWidth=.7;
  shape(ctx,'M479 66 Q600 50 721 66 M483 92 Q600 75 717 92');
  if(emblem?.naturalWidth){
    const height=35,width=height*emblem.naturalWidth/emblem.naturalHeight;
    ctx.globalAlpha=.83;
    ctx.filter='grayscale(1) sepia(1) brightness(.72)';
    ctx.drawImage(emblem,548-width/2,56,width,height);
    ctx.filter='none';
    ctx.globalAlpha=1;
  }else icon(ctx,'skull',547,72,1.15);
  ctx.fillStyle=INK;
  ctx.font=32*textScale+'px "SP Title",serif';
  ctx.fillText('航海圖',615,83);
  ctx.restore();
  return canvas;
}
