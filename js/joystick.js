import { UI } from './config.js';
import { toGamePoint } from './viewport.js';

export function createJoystick(canvas,stick,onSail,sensitivity=()=>1) {
  const wheel=stick.querySelector('.stick-wheel');
  const grip=stick.lastElementChild;
  const keys=new Set();
  const input={heading:0,throttle:0};
  const directions={
    KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0],
    KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1]
  };
  for(const type of ['contextmenu','selectstart','dragstart','gesturestart','gesturechange','gestureend']){
    canvas.addEventListener(type,event=>event.preventDefault(),{passive:false});
  }
  let pointer=null, ox=0, oy=0, dx=0, dy=0, enabled=true;
  stick.style.width=stick.style.height=`${UI.stick*2}px`;
  function clear(){
    const old=pointer;
    pointer=null;
    dx=dy=0;
    stick.hidden=true;
    if(old!==null&&canvas.hasPointerCapture(old)) canvas.releasePointerCapture(old);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!enabled||pointer!==null||event.button!==0) return;
    pointer=event.pointerId;
    canvas.setPointerCapture(pointer);
    const point=toGamePoint(event.clientX,event.clientY);
    ox=point.x;
    oy=point.y;
    stick.style.left=`${ox}px`;
    stick.style.top=`${oy}px`;
    grip.style.transform='';
    wheel.style.rotate='';
    stick.hidden=false;
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointer) return;
    const point=toGamePoint(event.clientX,event.clientY);
    const x=point.x-ox,y=point.y-oy;
    const norm=Math.max(UI.stick/sensitivity(),Math.hypot(x,y));
    dx=x/norm;
    dy=y/norm;
    if(Math.hypot(dx,dy)>UI.deadzone) onSail();
    if(x||y) wheel.style.rotate=`${Math.atan2(y,x)}rad`;
    grip.style.transform=`translate(${dx*UI.stick}px,${dy*UI.stick}px)`;
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    if(event.pointerId===pointer) clear();
  });
  window.addEventListener('keydown',event=>{
    if(!enabled||!directions[event.code]||event.target.matches?.('select,input,button')) return;
    event.preventDefault();
    keys.add(event.code);
    onSail();
  });
  window.addEventListener('keyup',event=>keys.delete(event.code));
  window.addEventListener('blur',()=>{ keys.clear();clear(); });
  return {
    setEnabled(value){enabled=value;keys.clear();clear();},
    read(){
      let x=dx,y=dy;
      if(pointer===null) {
        x=y=0;
        for(const code of keys){x+=directions[code][0];y+=directions[code][1];}
      }
      const magnitude=Math.hypot(x,y);
      input.heading=Math.atan2(x,y);
      input.throttle=Math.max(0,(Math.min(1,magnitude)-UI.deadzone)/(1-UI.deadzone));
      return input;
    }
  };
}
