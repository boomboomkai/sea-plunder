import { RACE as R } from './config.js';
import { courses,buildCourse,fair } from './raceCourses.js';

const DAY=86400000,WEEK=7*DAY,SHIFT=3*DAY+8*3600000; // Monday 00:00 in Taiwan, whatever the player's time zone.
export const weekOf=(now=Date.now())=>Math.floor((now+SHIFT)/WEEK);
export const weekEnd=week=>(week+1)*WEEK-SHIFT;
export const weekId=week=>'week-'+week;
export const weekFrom=id=>/^week-[1-9]\d{3}$/.test(id)?Number(id.slice(5)):null;

// Same numbers for the same week on every device.
function random(seed){
  return ()=>{
    seed=seed+0x6d2b79f5|0;
    let t=Math.imul(seed^seed>>>15,1|seed);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function draft(week,attempt){
  const W=R.weekly,next=random(week*1009+attempt*7919),theme=W.themes[week%W.themes.length];
  const course={...theme,id:weekId(week),week,online:true,weekly:true,level:'每週賽',width:W.width,scale:1,times:[]};
  if(theme.laps) return buildCourse({...course,radii:Array.from({length:8},()=>W.radius[0]+Math.floor(next()*W.radius[1]))});
  const path=[0];
  let side=next()<.5?-1:1;
  while(path.length<W.gates){
    if(next()<W.turn) side=-side;
    const move=W.bend[0]+Math.floor(next()*W.bend[1]);
    if(Math.abs(path.at(-1)+side*move)>W.reach) side=-side;
    path.push(path.at(-1)+side*move);
  }
  return buildCourse({...course,step:W.step,path});
}
const built=new Map();
export function weeklyCourse(week=weekOf()){
  if(!built.has(week)){
    let course,attempt=0;
    // Redraw until every hazard leaves room to pass, exactly like the permanent courses.
    do course=draft(week,attempt++);while(!fair(course)&&attempt<R.weekly.attempts);
    built.set(week,course);
  }
  return built.get(week);
}
// Permanent courses plus the one being raced this week; anything else is unknown.
export function findCourse(id,now){
  const week=weekFrom(id);
  return week===null?courses.find(c=>c.id===id):week===weekOf(now)?weeklyCourse(week):undefined;
}
