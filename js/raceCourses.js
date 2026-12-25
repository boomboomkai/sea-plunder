import { RACE as R } from './config.js';

// A closed course: gates around an island, sailed clockwise. The last gate is the start line.
function loop(c){
  const n=c.radii.length,x=R.start.x+c.radii[n-1],z=R.start.z;
  const points=c.radii.map((r,i)=>{
    const a=(i+1)%n*Math.PI*2/n;
    return {x:x-r*Math.cos(a),z:z-r*Math.sin(a)};
  });
  const hazards=[{type:'atoll',x,z,r:c.island,phase:0}];
  const lap=points.map((p,i)=>{
    const from=points[(i+n-1)%n],to=points[(i+1)%n];
    const dx=p.x-from.x,dz=p.z-from.z,d=Math.hypot(dx,dz),ux=dx/d,uz=dz/d,side=i%2?1:-1;
    const add=(type,r,f,lateral)=>hazards.push({type,r,x:p.x-dx*f-uz*lateral,z:p.z-dz*f+ux*lateral,ux,uz,phase:i});
    add('reef',3,.68,side*7);
    if(i%2) add('barrel',1,.36,-side*6);
    else add('mine',1.1,.45,-side*5);
    return {...p,angle:Math.atan2(to.x-from.x,from.z-to.z),width:c.width,slide:0,phase:i};
  });
  return {...c,lap,gates:Array(c.laps).fill(lap).flat(),hazards};
}
export function buildCourse(c){
  if(c.laps) return loop(c);
  const hazards=[],gates=c.path.map((offset,i)=>{
    const x=R.start.x+offset,z=R.start.z-c.step*(i+1);
    const dx=offset-(c.path[i-1]??0),d=Math.hypot(dx,c.step),ux=dx/d,uz=-c.step/d;
    const side=i%2?1:-1;
    function add(type,r,f,lateral){
      hazards.push({type,r,x:x-dx*f-uz*lateral,z:z+c.step*f+ux*lateral,ux,uz,phase:i});
    }
    if(c.grip){
      add('floe',1.6+1.4*(i%4)/3,.46,side*9);
      add('floe',2.9-1.2*(i%3)/2,.27,-side*10);
      add('floe',2.2,.84,-side*11);
      if(i%3===0) add('reef',3,.72,-side*8);
    }else{
      add('reef',3,.68,side*7);
      add('barrel',1,.36,-side*6);
    }
    if(c.armed){
      add('mine',1.1,.51,side*5);
      if(i%(c.currentEvery??2)===1) add('current',10,.65,-7);
    }
    if(c.storm&&i%2===0) add('pool',11,.48,-10);
    // Solid landmarks stand well outside the bends.
    if(c.landmark&&i%3===1){
      const bend=offset-((c.path[i-1]??0)+(c.path[i+1]??offset))/2,out=(Math.sign(bend)||1)*R.landmark;
      hazards.push({type:c.landmark,r:5.5,x:x+out,z,ux:0,uz:-1,phase:i});
    }
    return {x,z,width:c.width,slide:c.storm&&i%3===1?R.slide:0,phase:i};
  });
  return {...c,gates,hazards};
}
export const courses=R.courses.map(buildCourse);
// Every solid hazard leaves room beside the straight line between gates and stands clear of the gates.
export function fair(c){
  let from=R.start;
  return c.gates.every(g=>{
    const ok=c.hazards.every(h=>{
      if(h.type==='current'||h.type==='pool') return true;
      const drift=h.type==='barrel'?R.drift:h.type==='floe'?R.floeDrift:0;
      return distance(h,from,g)-h.r-drift>=1.1*R.ship.width&&Math.hypot(h.x-g.x,h.z-g.z)>h.r+g.width/2+g.slide+R.floeDrift;
    });
    from=g;
    return ok;
  });
}
// Points for drawing a course as a chart, sailing from left to right, scaled to a w by h box.
export function outline(c,w,h){
  const raw=c.lap?[c.lap.at(-1),...c.lap].map(p=>[p.x,p.z]):[R.start,...c.gates].map(p=>[-p.z,p.x]);
  const [x,y]=[0,1].map(k=>raw.map(p=>p[k])),left=Math.min(...x),top=Math.min(...y);
  const wide=Math.max(...x)-left,tall=Math.max(...y)-top,sx=Math.min(w/wide,c.lap?h/tall:Infinity),sy=c.lap?sx:Math.min(h/tall,sx*1.6);
  return raw.map(p=>[(w-wide*sx)/2+(p[0]-left)*sx,(h-tall*sy)/2+(p[1]-top)*sy]);
}
export const gateAt=(g,t)=>({...g,x:g.x+g.slide*Math.sin(t*R.slideRate+g.phase)});
export function hazardAt(h,t,hit){
  if(h.type==='floe'){
    const offset=R.floeDrift*Math.sin(t*R.floeRate+h.phase);
    return {...h,x:h.x-h.uz*offset,z:h.z+h.ux*offset};
  }
  const age=t-(hit?.time??-Infinity),barrel=h.type==='barrel';
  const drift=barrel?R.drift*Math.sin(t*R.driftRate+h.phase):0;
  const flying=barrel&&age<R.burst;
  const kick=flying?age*R.push:0;
  return {...h,x:h.x+drift+kick*(hit?.nx??0),z:h.z+kick*(hit?.nz??0),
    flying,hidden:barrel?!flying&&age<R.barrelReset:age<R.mineReset};
}
// Positive angles turn clockwise from north. Keep the original axis-aligned arithmetic.
export function across(g,offset){
  return {x:g.x+offset*Math.cos(g.angle??0),z:g.z+offset*Math.sin(g.angle??0)};
}
export function crossing(a,b,g,t,dt){
  if(g?.angle){
    const sin=Math.sin(g.angle),cos=Math.cos(g.angle);
    const side=p=>(p.x-g.x)*sin-(p.z-g.z)*cos;
    const u=side(a),v=side(b);
    if(u>=0||v<0) return null;
    const f=u/(u-v);
    return Math.abs((a.x-g.x+(b.x-a.x)*f)*cos+(a.z-g.z+(b.z-a.z)*f)*sin)<=g.width/2?f:null;
  }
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
