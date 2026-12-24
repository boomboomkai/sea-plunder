import { RACE as R } from './config.js';

export const courses=R.courses.map((c,level)=>{
  const hazards=[],gates=c.path.map((offset,i)=>{
    const x=R.start.x+offset,z=R.start.z-c.step*(i+1);
    const dx=offset-(c.path[i-1]??0),d=Math.hypot(dx,c.step),ux=dx/d,uz=-c.step/d;
    const side=i%2?1:-1;
    function add(type,r,f,lateral){
      hazards.push({type,r,x:x-dx*f-uz*lateral,z:z+c.step*f+ux*lateral,ux,uz,phase:i});
    }
    add('reef',3,.68,side*7);
    add('barrel',1,.36,-side*6);
    if(level){
      add('mine',1.1,.51,side*5);
      if(i%2) add('current',10,.65,-7);
    }
    if(level===2&&i%2===0) add('pool',11,.48,-10);
    return {x,z,width:c.width,slide:level===2&&i%3===1?R.slide:0,phase:i};
  });
  return {...c,gates,hazards};
});
export const gateAt=(g,t)=>({...g,x:g.x+g.slide*Math.sin(t*R.slideRate+g.phase)});
export function hazardAt(h,t,hit){
  const age=t-(hit?.time??-Infinity),barrel=h.type==='barrel';
  const drift=barrel?R.drift*Math.sin(t*R.driftRate+h.phase):0;
  const flying=barrel&&age<R.burst;
  const kick=flying?age*R.push:0;
  return {...h,x:h.x+drift+kick*(hit?.nx??0),z:h.z+kick*(hit?.nz??0),
    flying,hidden:barrel?!flying&&age<R.barrelReset:age<R.mineReset};
}
// All gates span east-west, with north (-z) as the forward half-plane.
export function crossing(a,b,g,t,dt){
  if(!g||a.z<=g.z||b.z>g.z) return null;
  const f=(a.z-g.z)/(a.z-b.z);
  return Math.abs(a.x+(b.x-a.x)*f-gateAt(g,t+dt*f).x)<=g.width/2?f:null;
}
export function distance(p,a,b){
  const x=b.x-a.x,z=b.z-a.z;
  const f=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z)));
  return Math.hypot(p.x-a.x-x*f,p.z-a.z-z*f);
}
export function award(data,c,ms){
  const medal=c.times.filter(limit=>ms<=limit).length;
  let gold=0,gems=0;
  const old=data.race.medals[c.id]??0;
  for(let i=old;i<medal;i++){
    gold+=R.rewards[i][0]*c.scale;
    gems+=Math.round(R.rewards[i][1]*c.scale);
  }
  data.gold+=gold;
  data.gems+=gems;
  data.race.medals[c.id]=Math.max(old,medal);
  return {medal,gold,gems};
}

export function field(p,h,dt){
  const x=h.x-p.x,z=h.z-p.z,d=Math.hypot(x,z);
  if(d>=h.r) return;
  if(h.type==='current'){
    p.x+=h.ux*R.current*dt;
    p.z+=h.uz*R.current*dt;
  }else if(h.type==='pool'&&d){
    p.x+=(x*R.pull-z*R.spin)*dt/d;
    p.z+=(z*R.pull+x*R.spin)*dt/d;
  }
}
