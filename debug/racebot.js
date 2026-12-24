import { RACE } from '../js/config.js';
export async function run(course,{speed=1}={}){
  const game=window.__game;
  if(!game?.startRace(course)) throw new Error('無法開始賽道');
  game.timeScale(speed);
  const deadline=performance.now()+RACE.maxSamples*RACE.sample/Math.max(1,speed);
  try{
    while(performance.now()<deadline){
      const r=game.raceState();
      if(!r) break;
      const {ms,hits,splits,x,z,ship}=r;
      if(r.phase==='finished') return {ms,hits,splits};
      game.steer(Math.atan2(x-ship.x,z-ship.z));
      await new Promise(requestAnimationFrame);
    }
    return {timeout:true};
  }finally{game.steer(null);game.timeScale(1);}
}
