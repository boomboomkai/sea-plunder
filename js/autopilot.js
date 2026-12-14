import { AUTOPILOT as A, HANDLING, PORT, SAIL, WORLD } from './config.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const home={x:PORT.unload[0],z:PORT.unload[1]};

export function clearSegment(a,b,circles,padding=0,escape=false){
  const x=b.x-a.x,z=b.z-a.z,length=x*x+z*z;
  return circles.every(circle=>{
    const t=length?Math.max(0,Math.min(1,((circle.x-a.x)*x+(circle.z-a.z)*z)/length)):0;
    const required=circle.r+padding;
    const minimum=escape&&t===0?Math.min(required,distance(a,circle)):required;
    return Math.hypot(a.x+x*t-circle.x,a.z+z*t-circle.z)>=minimum-1e-7;
  });
}

export function planRoute(start,goal,circles,padding,edge=WORLD.edge){
  const safe=(a,b,escape=false)=>clearSegment(a,b,circles,padding,escape);
  const inside=point=>circles.some(circle=>distance(point,circle)<circle.r+padding);
  if(safe(start,goal,true)&&!inside(goal)) return [goal];
  const nodes=[start,goal];
  for(const circle of circles){
    const ring=(circle.r+padding)/Math.cos(Math.PI/A.waypointSamples)+.1;
    for(let i=0;i<A.waypointSamples;i++){
      const angle=2*Math.PI*i/A.waypointSamples;
      const point={x:circle.x+Math.cos(angle)*ring,z:circle.z+Math.sin(angle)*ring};
      if(!inside(point)&&Math.hypot(point.x,point.z)<edge) nodes.push(point);
    }
  }
  const blockedGoal=inside(goal);
  const cost=nodes.map(()=>Infinity),previous=nodes.map(()=>-1), visited=new Set();
  cost[0]=0;
  while(visited.size<nodes.length){
    let current=-1,best=Infinity;
    for(let i=0;i<nodes.length;i++){
      const estimate=cost[i]+distance(nodes[i],goal);
      if(!visited.has(i)&&estimate<best){current=i;best=estimate;}
    }
    if(current<0) break;
    if(current===1){
      const route=[];
      for(let i=1;i>0;i=previous[i]) route.unshift(nodes[i]);
      return route;
    }
    visited.add(current);
    for(let i=1;i<nodes.length;i++){
      if(visited.has(i)) continue;
      const next=cost[current]+distance(nodes[current],nodes[i]);
      if(next>=cost[i]) continue;
      if((i===1&&blockedGoal)||!safe(nodes[current],nodes[i],current===0)) continue;
      cost[i]=next;
      previous[i]=current;
    }
  }
  if(blockedGoal){
    // Stop at reachable water if the target itself is inside the clearance margin.
    const closest=[...visited].filter(i=>i>1).sort((a,b)=>distance(nodes[a],goal)-distance(nodes[b],goal))[0];
    if(closest!==undefined){
      const route=[];
      for(let i=closest;i>0;i=previous[i]) route.unshift(nodes[i]);
      return route;
    }
  }
  return [];
}

export function createAutopilot({player,circles,quest,target,event,unloaded,setSail,sound,boundary=()=>WORLD.edge}){
  let trip=null,saved=null,readyUntil=0,manualSail=false;
  function stop(){
    if(!trip) return;
    saved=null;
    readyUntil=0;
    trip=null;
    sound('autopilot_off');
  }
  function start(kind,t){
    trip={kind,route:[],nextPlan:t,progressAt:t,progressPoint:{x:player.x,z:player.z}};
    manualSail=false;
    setSail(0);
    sound(kind==='home'?'autopilot_on':'resume_target');
  }
  function arrive(){
    if(trip.kind==='home'){
      trip.docked=true;
      setSail(SAIL.anchor);
    } else {
      stop();
      setSail(SAIL.initial);
    }
  }
  return {
    isAutopilot:()=>trip!==null,
    mode:()=>trip?.kind,
    canResume:t=>!trip&&readyUntil>t,
    manualSail(){manualSail=true;},
    stop,
    reset(){stop();saved=null;readyUntil=0;},
    returnToPort(t){
      stop();
      const {index,key}=quest();
      const {x,z}=player;
      const position=Number.isFinite(x)&&Number.isFinite(z)?{x,z}:null;
      saved={position,quest:{index,key},target:target(t),event:event()?.id};
      readyUntil=0;
      start('home',t);
    },
    resume(t){
      if(!saved||readyUntil<=t||trip) return false;
      readyUntil=0;
      start('resume',t);
      return true;
    },
    update(t,questTarget){
      const harborDistance=distance(player,home);
      if(!trip){
        if(saved&&readyUntil===0&&harborDistance>PORT.radius) readyUntil=t+A.resumeWindow;
        if(saved&&readyUntil&&t>=readyUntil){saved=null;readyUntil=0;}
        return null;
      }
      if(trip.docked){
        if(unloaded()){
          trip=null;
          sound('autopilot_off');
        }
        return trip?{throttle:0,anchored:true}:null;
      }
      const actor=trip.kind==='resume'&&saved.target?.resolve();
      const site=trip.kind==='resume'&&event();
      const destination=trip.kind==='home'?home:actor??(site&&site.id===saved.event?site:null)??saved.position??questTarget;
      if(!destination){stop();return null;}
      const edge=boundary()-player.radius;
      const radial=Math.hypot(destination.x,destination.z);
      const ratio=Math.min(1,edge/(radial||1));
      const goal=ratio===1?destination:{x:destination.x*ratio,z:destination.z*ratio};
      const speed=Math.hypot(player.vx,player.vz);
      const arrival=trip.kind==='home'?PORT.radius-A.brakeMargin:actor?A.combatArrival:A.arrival;
      if(distance(player,goal)<=arrival){
        arrive();
        if(trip?.docked) return {throttle:0,anchored:true};
        return null;
      }
      if(manualSail&&player.sail===SAIL.anchor){
        trip.progressAt=t;
        return {throttle:0,anchored:true};
      }
      if(distance(player,trip.progressPoint)>A.progressDistance){
        trip.progressPoint={x:player.x,z:player.z};
        trip.progressAt=t;
      }
      if(t-trip.progressAt>A.stallTime){stop();return null;}
      if(t>=trip.nextPlan&&(!trip.goal||!trip.route.length||distance(goal,trip.goal)>A.targetMove)){
        trip.goal={x:goal.x,z:goal.z};
        trip.route=planRoute(player,trip.goal,circles,player.radius+A.clearance,edge);
        trip.nextPlan=t+A.replan;
      }
      if(!trip.route.length) return {throttle:0,anchored:true};
      while(trip.route.length>1&&distance(player,trip.route[0])<=A.waypointReach) trip.route.shift();
      const next=trip.route[0], remaining=distance(player,next);
      if(trip.route.length===1&&next!==trip.goal&&remaining<=A.arrival){
        arrive();
        return null;
      }
      const heading=Math.atan2(next.x-player.x,next.z-player.z);
      const error=Math.abs(Math.atan2(Math.sin(heading-player.heading),Math.cos(heading-player.heading)));
      const tight=error>A.turnSlow||trip.route.length>1&&remaining<A.tightDistance||
        circles.some(circle=>distance(player,circle)<circle.r+player.radius+A.tightDistance)||
        distance(player,goal)<arrival+A.tightDistance+speed/HANDLING.anchorBrake;
      if(!manualSail) setSail(tight?SAIL.initial:0);
      return {heading,throttle:SAIL.speeds[player.sail],align:true,anchored:error>A.turnPivot};
    }
  };
}
