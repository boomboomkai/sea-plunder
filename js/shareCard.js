import { FLEET, SHARE_CARD as C } from './config.js';
import { totalRank } from './progression.js';

const pad=n=>String(n).padStart(2,'0');

// Keep only values captured before the reward callback refreshes the ship or returns to port.
export function snapshotResult(data,player,name,seconds,flawless,date=new Date()){
  const ship=data.fleet[data.activeInstanceId];
  return Object.freeze({
    name,seconds,flawless,shipName:ship.name,shipType:FLEET[ship.type].name,
    rank:totalRank(ship.type,ship.levels),weeks:data.weekly.weeks,
    hpPercent:Math.max(0,Math.min(100,Math.round(100*player.hp/player.stats.hp))),
    date:[date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('/')
  });
}

// Wooden frame, game title and red ribbon shared by the battle and race cards.
function frame(canvas,logo,title,body,heading){
  const {width:w,height:h}=C;
  canvas.width=w;
  canvas.height=h;
  const ctx=canvas.getContext('2d');
  const gradient=(y,height,...colors)=>{
    const g=ctx.createLinearGradient(0,y,0,y+height);
    colors.forEach((color,index)=>g.addColorStop(index/(colors.length-1),color));
    return g;
  };
  const rect=(x,y,width,height,color)=>{
    ctx.fillStyle=color;
    ctx.fillRect(x,y,width,height);
  };
  const ink='#3b2114',brass=gradient(0,h,'#fff5a9','#99551d','#f7c364','#8a4517');
  const wood=gradient(0,h,'#8b4620','#441b0c','#703718','#2c1309');
  rect(0,0,w,h,wood);
  for(let i=0;i<h;i+=7) rect(0,i,w,2,'#1a0b0738');
  for(const [inset,color] of [[7,brass],[11,wood],[25,ink],[29,brass],[36,ink],
    [40,gradient(40,h-80,'#dea85d','#ffe9af','#fff1c6','#f6d68e','#d4a055')]]){
    rect(inset,inset,w-inset*2,h-inset*2,color);
  }
  ctx.strokeStyle='#ab6b29';
  ctx.lineWidth=2;
  ctx.strokeRect(52,52,w-104,h-104);
  for(const x of [26,w-26]) for(const y of [26,h-26]){
    ctx.beginPath();
    ctx.arc(x,y,12,0,2*Math.PI);
    ctx.fillStyle=gradient(y-12,24,'#fff3a7','#c88832','#8f491b');
    ctx.fill();
    ctx.stroke();
    rect(x-6,y-1,12,2,ink);
  }
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  function text(value,x,y,size,maxWidth,color=ink,heading=false){
    const font=heading?title:body,weight=heading?400:800;
    ctx.font=weight+' '+size+'px '+font;
    const width=ctx.measureText(value).width;
    if(width>maxWidth) ctx.font=weight+' '+Math.floor(size*maxWidth/width)+'px '+font;
    ctx.fillStyle=color;
    ctx.fillText(value,x,y,maxWidth);
  }
  const scale=124/Math.max(logo.naturalWidth,logo.naturalHeight);
  const lw=logo.naturalWidth*scale,lh=logo.naturalHeight*scale;
  ctx.drawImage(logo,362-lw/2,113-lh/2,lw,lh);
  text('怒海掠奪者',657,117,74,445,ink,true);
  // Folded swallowtail ribbon and brass piping.
  for(const edge of [0,w]){
    ctx.save();
    ctx.translate(edge,0);
    if(edge) ctx.scale(-1,1);
    ctx.fillStyle='#83231b';
    ctx.beginPath();
    ctx.moveTo(66,199);ctx.lineTo(211,199);ctx.lineTo(211,292);
    ctx.lineTo(66,292);ctx.lineTo(100,245);ctx.closePath();ctx.fill();
    ctx.fillStyle='#50110a';
    ctx.beginPath();ctx.moveTo(145,270);ctx.lineTo(211,292);ctx.lineTo(211,270);ctx.fill();
    ctx.restore();
  }
  rect(145,181,910,90,gradient(181,90,'#ec6945','#b73222','#872016'));
  for(const y of [186,263]) rect(145,y,910,2,'#f6bd66');
  text(heading,600,228,54,850,'#fff1ba',true);
  text(C.address,803,540,27,620);
  return {ctx,rect,text};
}
const seas={storm:['#8fb0ba','#2f5b70'],day:['#5fc8d3','#137f9e'],night:['#2d477c','#101d3f'],ice:['#d9f1fa','#6fb2d2'],lagoon:['#8ff0e2','#1fa9b0']};
function paintRace(canvas,result,logo,title,body){
  const {ctx,rect,text}=frame(canvas,logo,title,body,result.name+'・完賽');
  const x=112,y=300,w=490,h=190,sea=ctx.createLinearGradient(0,y,0,y+h);
  seas[result.look].forEach((color,i)=>sea.addColorStop(i,color));
  rect(x-6,y-6,w+12,h+12,'#8a4a1f');
  ctx.fillStyle=sea;ctx.fillRect(x,y,w,h);
  const line=result.line.map(p=>[p[0]+x+30,p[1]+y+10]),trace=(width,color,dash=[])=>{
    ctx.beginPath();line.forEach(p=>ctx.lineTo(...p));
    ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.lineJoin='round';ctx.stroke();ctx.setLineDash([]);
  };
  const dot=([a,b],r,color)=>{ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle='#fff3cf';ctx.stroke();};
  if(result.loop) dot([x+w/2,y+h/2],34,'#f3dca0');
  trace(13,'#0b3f5866');trace(5,'#fff3cf',[10,7]);
  line.slice(1,-1).forEach(p=>dot(p,7,'#e2432f'));
  dot(line[0],10,'#5fd38a');dot(line.at(-1),10,'#f2c14e');
  text(result.time,865,345,94,470,'#692316',true);
  const level=result.medal,colors=['#b9a68b','#d08242','#c3ced6','#f2b92c'];
  if(level) dot([700,430],23,colors[level]);
  if(level) text(String(4-level),700,431,27,40);
  text(['完賽','銅牌','銀牌','金牌'][level]+'・'+result.level+'・碰撞 '+result.hits+' 次',level?890:865,430,30,level?330:460);
  text('來挑戰我！',865,482,38,460,'#b52d1e',true);
  text(result.date,245,540,26,280);
}
function paint(canvas,result,logo,title,body){
  const {rect,text}=frame(canvas,logo,title,body,result.name+'・通關');
  text(result.shipType+'　／　'+result.shipName,600,335,42,985);
  rect(102,373,996,2,'#ac702d');
  const elapsed=Math.floor(result.seconds);
  const stats=[
    ['通關時間',pad(Math.floor(elapsed/60))+':'+pad(elapsed%60)],
    ['總階級',result.rank],['剩餘耐久',result.hpPercent+'%'],
    ['戰況',result.flawless?'無傷':'受損'],['每週挑戰累計',result.weeks+' 週']
  ];
  stats.forEach(([label,value],i)=>{
    const x=200+i*200;
    if(i) rect(x-100,395,2,88,'#be873e');
    text(label,x,410,25,185,'#78411e');
    text(String(value),x,460,43,180,'#692316',true);
  });
  rect(102,505,996,2,'#ac702d');
  text(result.date,245,540,26,280);
}

export function createShareCard(data,player,open,close){
  const get=id=>document.getElementById('share-'+id);
  const notice=get('notice'),reopen=get('reopen'),canvas=get('preview'),status=get('status');
  const send=get('send'),save=get('save'),backButton=get('back');
  const copy=get('copy'),linkBox=get('link');
  let latest=null,racing=null,until=0,fromAchievements=false,revision=0,blob=null,file=null;
  const dismiss=()=>{notice.hidden=true;until=0;};
  const back=()=>racing?racing.back():fromAchievements?open('achievements'):close();
  function release(){
    revision++;
    blob=file=null;
    canvas.hidden=send.hidden=copy.hidden=linkBox.hidden=save.disabled=true;
    canvas.width=canvas.height=0;
    status.textContent='';
  }
  async function show(history,race=null){
    if(!latest&&!race) return;
    dismiss();
    fromAchievements=history;
    open('share');
    racing=race;
    copy.hidden=!race;
    backButton.focus({preventScroll:true});
    const id=++revision,result=race??latest;
    document.getElementById('menu-title').textContent=race?'分享成績':'分享戰績';
    status.textContent='正在繪製'+(race?'成績':'戰績')+'圖…';
    try{
      const style=getComputedStyle(document.documentElement);
      const title=style.getPropertyValue('--title').trim(),body=style.getPropertyValue('--body').trim();
      const logo=document.querySelector('.title-emblem');
      await Promise.all([logo.decode(),document.fonts.load('400 74px '+title,'怒海掠奪者0123456789'),
        document.fonts.load('800 42px '+body,race?result.time+result.level:result.shipType+result.shipName)]);
      await document.fonts.ready;
      if(id!==revision) return;
      (race?paintRace:paint)(canvas,result,logo,title,body);
      canvas.hidden=false;
      const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(id!==revision) return;
      if(!image) throw new Error('PNG');
      blob=image;
      save.disabled=false;
      status.textContent='';
      if(navigator.share&&navigator.canShare&&typeof File==='function'){
        try{
          file=new File([blob],race?C.raceFilename:C.filename,{type:blob.type});
          send.hidden=!navigator.canShare({files:[file]});
        }catch{send.hidden=true;}
      }
    }catch{
      if(id===revision) status.textContent='無法製作圖片，請返回後再試。';
    }
  }
  send.onclick=async()=>{
    const id=revision;
    try{await navigator.share(racing?{files:[file],text:racing.message+' '+racing.link}:{files:[file]});}
    catch(error){
      if(id===revision&&error.name!=='AbortError') status.textContent='無法分享，請改用儲存圖片。';
    }
  };
  save.onclick=()=>{
    if(!blob) return;
    const link=document.createElement('a'),url=URL.createObjectURL(blob);
    link.download=racing?C.raceFilename:C.filename;
    link.href=url;
    try{link.click();}
    finally{setTimeout(()=>URL.revokeObjectURL(url),C.revokeDelay);}
  };
  copy.onclick=async()=>{
    const {link}=racing;
    try{await navigator.clipboard.writeText(link);status.textContent='已複製挑戰連結，貼給朋友就能開始！';}
    catch{
      // Without clipboard access the link is shown, selected and ready to copy by hand.
      linkBox.hidden=false;linkBox.value=link;linkBox.focus();linkBox.select();
      status.textContent='請長按或按 Ctrl＋C 複製連結';
    }
  };
  get('open').onclick=()=>show(false);
  reopen.onclick=()=>show(true);
  get('dismiss').onclick=dismiss;
  backButton.onclick=back;
  return {
    release,back,
    race(result,goBack){
      const now=new Date();
      show(false,{...result,date:[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('/'),back:goBack});
    },
    record(name,seconds,flawless,t){
      latest=snapshotResult(data,player,name,seconds,flawless);
      until=t+C.noticeSeconds;
      notice.hidden=reopen.hidden=false;
    },
    update(t){if(until&&t>=until) dismiss();}
  };
}
