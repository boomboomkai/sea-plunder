import { UI, SAIL, HANDLING as H } from './config.js';
import { toGamePoint, viewport } from './viewport.js';
import { clamp } from './math.js';

export function createJoystick(canvas,stick,player,settings,onSail,sound,onSteer,onManualSail) {
  const wheel=stick.querySelector('.stick-wheel');
  const grip=stick.lastElementChild;
  const keys=new Set();
  const sailControl=document.getElementById('sail-control');
  const sails=[...sailControl.querySelectorAll('button')];
  const buttons=['rudder-left','rudder-right'].map(id=>document.getElementById(id));
  const held=new Map();
  const input={throttle:0};
  const left=['KeyA','ArrowLeft'], right=['KeyD','ArrowRight'];
  const sailKeys={KeyW:-1,ArrowUp:-1,KeyS:1,ArrowDown:1};
  const helm=()=>settings.controlMode==='helm';
  let pointer=null, ox=0, oy=0, dx=0, dy=0, enabled=true, rudder=0, creaking=false;
  let lastSail=SAIL.initial;
  stick.style.width=stick.style.height=`${UI.stick*2}px`;

  function updateSails(){
    for(const [index,button] of sails.entries()) button.setAttribute('aria-pressed',String(index===player.sail));
  }
  function setSail(index){
    if(!enabled) return;
    if(index!==SAIL.anchor) lastSail=index;
    player.setSail(index);
    updateSails();
    onManualSail();
    onSail();
  }
  for(const [index,button] of sails.entries()){
    // Fire on pointerdown so a second finger can change sail while the first one steers;
    // mobile browsers do not synthesize click events during multi-touch.
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      if(event.pointerType==='mouse'&&event.button!==0) return;
      setSail(index);
    });
    button.addEventListener('click',event=>{if(event.detail===0) setSail(index);});
  }
  function positionWheel(x,y){
    stick.style.left=`${x}px`;
    stick.style.top=`${y}px`;
  }
  function clear(){
    const old=pointer;
    pointer=null;
    dx=dy=0;
    stick.hidden=true;
    if(old!==null&&canvas.hasPointerCapture(old)) canvas.releasePointerCapture(old);
  }
  function reset(){
    keys.clear();
    held.clear();
    for(const button of buttons) button.setAttribute('aria-pressed','false');
    rudder=0;
    creaking=false;
    clear();
  }
  for(const type of ['contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend']){
    canvas.addEventListener(type,event=>event.preventDefault(),{passive:false});
  }
  // Long-press anywhere (HUD buttons, rudders, sail control) must not select text or open a callout.
  const editable=target=>target instanceof Element&&target.closest('input,textarea,[contenteditable=true]');
  for(const type of ['contextmenu','selectstart','dragstart']){
    document.addEventListener(type,event=>{if(!editable(event.target)) event.preventDefault();},{passive:false});
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!enabled||pointer!==null||event.button!==0) return;
    pointer=event.pointerId;
    canvas.setPointerCapture(pointer);
    const point=toGamePoint(event.clientX,event.clientY);
    ox=point.x;
    oy=point.y;
    positionWheel(ox,oy);
    grip.style.transform='';
    wheel.style.rotate='';
    stick.hidden=helm();
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointer) return;
    const point=toGamePoint(event.clientX,event.clientY);
    const x=point.x-ox,y=point.y-oy;
    const norm=Math.max(UI.stick/settings.sensitivity,Math.hypot(x,y));
    dx=helm()?clamp(x*settings.sensitivity/H.dragPixels,-1,1):x/norm;
    dy=y/norm;
    if(Math.hypot(dx,helm()?0:dy)>UI.deadzone){onSteer();onSail();}
    if(!helm()){
      if(x||y) wheel.style.rotate=`${Math.atan2(y,x)}rad`;
      grip.style.transform=`translate(${dx*UI.stick}px,${dy*UI.stick}px)`;
    }
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    if(event.pointerId===pointer) clear();
  });
  for(const [index,button] of buttons.entries()){
    button.addEventListener('pointerdown',event=>{
      if(!enabled||!helm()||event.button!==0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      held.set(event.pointerId,index);
      button.setAttribute('aria-pressed','true');
      onSteer();
      onSail();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>{
      held.delete(event.pointerId);
      button.setAttribute('aria-pressed',String([...held.values()].includes(index)));
    });
  }
  window.addEventListener('keydown',event=>{
    const {code}=event;
    if(!enabled||event.altKey||event.ctrlKey||event.metaKey||event.target.matches?.('select,input,textarea,[contenteditable]')) return;
    if(left.includes(code)||right.includes(code)){
      event.preventDefault();
      keys.add(code);
      onSteer();
      onSail();
    } else if(code in sailKeys||/^Digit[1-4]$/.test(code)||code==='Space'){
      event.preventDefault();
      if(event.repeat) return;
      if(code==='Space') setSail(player.sail===SAIL.anchor?lastSail:SAIL.anchor);
      else if(code in sailKeys) setSail(clamp(player.sail+sailKeys[code],0,SAIL.anchor));
      else setSail(Number(code.at(-1))-1);
    }
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',reset);
  return {
    updateSails,
    isSteering:()=>keys.size>0||held.size>0||Math.hypot(dx,helm()?0:dy)>UI.deadzone,
    setEnabled(value){
      enabled=value;
      reset();
      sailControl.hidden=!value;
      for(const button of buttons) button.hidden=!value||!helm();
      stick.toggleAttribute('data-helm',helm());
      updateSails();
    },
    read(dt){
      let steerLeft=keys.has('KeyA')||keys.has('ArrowLeft');
      let steerRight=keys.has('KeyD')||keys.has('ArrowRight');
      for(const side of held.values()){
        if(side===0) steerLeft=true;
        else steerRight=true;
      }
      const steer=Number(steerLeft)-Number(steerRight);
      rudder+=(clamp(steer-(helm()?dx:0),-1,1)-rudder)*(1-Math.exp(-H.rudderEase*dt));
      input.anchored=player.sail===SAIL.anchor;
      input.throttle=SAIL.speeds[player.sail];
      input.heading=undefined;
      input.rudder=rudder;
      if(helm()){
        stick.hidden=Math.abs(rudder)<H.wheelDead;
        if(pointer===null) positionWheel(viewport.width/2,viewport.height*.72);
        wheel.style.rotate=`${-rudder*H.wheelAngle}deg`;
        if(Math.abs(rudder)>=H.creakAngle&&!creaking){sound('rudder_creak');creaking=true;}
        else if(Math.abs(rudder)<H.wheelDead) creaking=false;
      } else if(steer===0&&Math.hypot(dx,dy)>UI.deadzone){
        input.heading=Math.atan2(dx,dy);
        input.rudder=undefined;
      }
      return input;
    }
  };
}
