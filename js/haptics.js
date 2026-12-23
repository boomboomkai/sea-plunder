import { HAPTICS as H } from './config.js';

export const hapticsSupported=()=>typeof navigator.vibrate==='function';

export function createHaptics(settings){
  let busyUntil=0,rank=0;
  return {
    // A stronger event interrupts a weaker one; equal or weaker events wait their turn.
    play(name,now=performance.now()){
      if(!settings.haptics||document.hidden||!hapticsSupported()) return false;
      const {pattern,priority}=H.events[name];
      if(now<busyUntil&&priority<=rank) return false;
      rank=priority;
      busyUntil=now+pattern.reduce((sum,ms)=>sum+ms,0)+H.gap;
      return navigator.vibrate(pattern);
    },
    stop(){
      busyUntil=0;
      if(hapticsSupported()) navigator.vibrate(0);
    }
  };
}
