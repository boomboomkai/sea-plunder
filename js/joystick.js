import { UI, SAIL, HANDLING as H } from './config.js';
import { toGamePoint } from './viewport.js';
import { angleDifference, clamp } from './math.js';

export function createJoystick(canvas,stick,player,settings,onSail,sound,onSteer,onManualSail) {
  const stickArt=stick.querySelector('.stick-wheel');
  const wheel=document.getElementById('ship-wheel');
  const wheelArt=wheel.firstElementChild;
  const grip=stick.lastElementChild;
  const keys=new Set();
  const sailControl=document.getElementById('sail-control');
  const sails=[...sailControl.querySelectorAll('button')];
  const input={throttle:0};
  const left=['KeyA','ArrowLeft'], right=['KeyD','ArrowRight'];
  const sailKeys={KeyW:-1,ArrowUp:-1,KeyS:1,ArrowDown:1};
  const wheelMode=()=>settings.controlMode==='wheel';
  let wheelPointer=null, lastAngle=null, wheelAngle=0;
  let pointer=null, ox=0, oy=0, dx=0, dy=0, enabled=true, rudder=0, creaking=false;
  let lastSail=SAIL.initial;
  const previousSails=new WeakMap();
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
    releaseWheel();
    wheelAngle=0;
    wheelArt.style.rotate='';
    rudder=0;
    creaking=false;
    clear();
  }
  for(const type of ['contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend']){
    canvas.addEventListener(type,event=>event.preventDefault(),{passive:false});
  }
  // Long-press anywhere (HUD buttons, wheel, sail control) must not select text or open a callout.
  const editable=target=>target instanceof Element&&target.closest('input,textarea,[contenteditable=true]');
  for(const type of ['contextmenu','selectstart','dragstart']){
    document.addEventListener(type,event=>{if(!editable(event.target)) event.preventDefault();},{passive:false});
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!enabled||wheelMode()||pointer!==null||event.button!==0) return;
    pointer=event.pointerId;
    canvas.setPointerCapture(pointer);
    const point=toGamePoint(event.clientX,event.clientY);
    ox=point.x;
    oy=point.y;
    positionWheel(ox,oy);
    grip.style.transform='';
    stickArt.style.rotate='';
    stick.hidden=false;
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointer) return;
    const point=toGamePoint(event.clientX,event.clientY);
    const x=point.x-ox,y=point.y-oy;
    const norm=Math.max(UI.stick/settings.sensitivity,Math.hypot(x,y));
    dx=x/norm;
    dy=y/norm;
    if(Math.hypot(dx,dy)>UI.deadzone){onSteer();onSail();}
    if(x||y) stickArt.style.rotate=`${Math.atan2(y,x)}rad`;
    grip.style.transform=`translate(${dx*UI.stick}px,${dy*UI.stick}px)`;
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    if(event.pointerId===pointer) clear();
  });
  function pointerAngle(event){
    const rect=wheel.getBoundingClientRect();
    const center=toGamePoint(rect.left+rect.width/2,rect.top+rect.height/2);
    const point=toGamePoint(event.clientX,event.clientY);
    const x=point.x-center.x, y=point.y-center.y;
    return Math.hypot(x,y)>rect.width*.08?Math.atan2(y,x):null;
  }
  function releaseWheel(){
    const old=wheelPointer;
    wheelPointer=null;
    lastAngle=null;
    if(old!==null&&wheel.hasPointerCapture(old)) wheel.releasePointerCapture(old);
  }
  wheel.addEventListener('pointerdown',event=>{
    if(!enabled||!wheelMode()||wheelPointer!==null||event.button!==0) return;
    event.preventDefault();
    wheelPointer=event.pointerId;
    wheel.setPointerCapture(wheelPointer);
    lastAngle=pointerAngle(event);
  });
  wheel.addEventListener('pointermove',event=>{
    if(event.pointerId!==wheelPointer) return;
    const angle=pointerAngle(event), previous=lastAngle;
    lastAngle=angle;
    if(angle===null||previous===null||angle===previous) return;
    const degrees=angleDifference(angle,previous)*180/Math.PI;
    wheelAngle=clamp(wheelAngle+degrees,-H.maxWheel,H.maxWheel);
    onSteer();
    onSail();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) wheel.addEventListener(type,event=>{
    if(event.pointerId===wheelPointer) releaseWheel();
  });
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
    control(ship){
      previousSails.set(player,lastSail);
      player=ship;
      lastSail=previousSails.get(ship)??ship.sail;
      updateSails();
    },
    updateSails,
    isSteering:()=>keys.size>0||Math.hypot(dx,dy)>UI.deadzone,
    setEnabled(value){
      enabled=value;
      reset();
      sailControl.hidden=!value;
      wheel.hidden=!value||!wheelMode();
      updateSails();
    },
    read(dt){
      const steerLeft=keys.has('KeyA')||keys.has('ArrowLeft');
      const steerRight=keys.has('KeyD')||keys.has('ArrowRight');
      const steer=Number(steerLeft)-Number(steerRight);
      input.anchored=player.sail===SAIL.anchor;
      input.throttle=SAIL.speeds[player.sail];
      input.heading=undefined;
      if(wheelMode()){
        if(wheelPointer===null){
          const target=-steer*H.maxWheel;
          const rate=steer?H.rudderEase:H.wheelReturn;
          wheelAngle+=(target-wheelAngle)*(1-Math.exp(-rate*dt));
          if(!steer&&Math.abs(wheelAngle)<H.maxWheel*H.wheelDead) wheelAngle=0;
        }
        wheelArt.style.rotate=`${wheelAngle}deg`;
        // Ship headings increase toward port. Clockwise wheel motion commands starboard.
        input.rudder=-wheelAngle/H.maxWheel;
        if(Math.abs(input.rudder)>=H.creakAngle&&!creaking){sound('rudder_creak');creaking=true;}
        else if(Math.abs(input.rudder)<H.wheelDead) creaking=false;
      } else {
        rudder+=(steer-rudder)*(1-Math.exp(-H.rudderEase*dt));
        const useStick=steer===0&&Math.hypot(dx,dy)>UI.deadzone;
        input.heading=useStick?Math.atan2(dx,dy):undefined;
        input.rudder=useStick?undefined:rudder;
      }
      return input;
    }
  };
}
