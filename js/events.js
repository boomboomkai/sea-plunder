import * as THREE from 'three';
import { SAIL, HANDLING, EVENTS as E, EVENT_KEYS, ENEMIES, GATES, WORLD, FX, TAU } from './config.js';
import { totalRank } from './progression.js';
import { createFormationPilot,moveEscort } from './formation.js';
import { Ship } from './ship.js';
import { waveHeight } from './ocean.js';
import { labelFor } from './enemies.js';
import { screenPosition } from './vfx.js';
import { createSovereign } from './sovereignVisual.js';
import { distance } from './math.js';

const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const polar=(p,a,r)=>({x:p.x+Math.sin(a)*r,z:p.z+Math.cos(a)*r});
const {clamp,lerp}=THREE.MathUtils;

export function validateEventSites(circles){
  const zone=ENEMIES.zones.at(-1);
  const gates=GATES.angles.flatMap((angles,i)=>angles.map(a=>polar({x:0,z:0},a,ENEMIES.zones[i].max)));
  for(const key of EVENT_KEYS){
    const site=E[key],r=Math.hypot(site.x,site.z);
    if(r<E.siteRange[0]||r>E.siteRange[1]||r-E.formation<zone.min||r+E.formation>zone.max||
      circles.some(c=>distance(c,site)<c.r+E.clearance)||
      gates.some(g=>distance(g,site)<E.clearance+GATES.gap)||
      distance(GATES.boss,site)<E.clearance||
      EVENT_KEYS.some(other=>other!==key&&distance(E[other],site)<2*E.leave)){
      throw new Error('Invalid event site: '+key);
    }
  }
}

export function trophyStyle(clears){
  const style={};
  if(Object.hasOwn(clears,'maelstrom')) Object.assign(style,{trim:E.maelstrom.trim,hullColor:E.maelstrom.hullColor});
  if(Object.hasOwn(clears,'armada')) style.flag=E.armada.flag;
  if(Object.hasOwn(clears,'sovereign')) style.sailColor=E.sovereign.sailColor;
  return style;
}

export function createEvents(scene,overlay,player,circles,monsters,combat,vfx,data,quests,fx){
  validateEventSites(circles);
  const ships=[],targets=[],hazards=[];
  const waterStorm={x:0,z:0,radius:0,mode:0};
  const root=new THREE.Group(), world=new THREE.Group();
  scene.add(root,world);
  const sphere=new THREE.IcosahedronGeometry(1,2), hex=new THREE.CylinderGeometry(.55,1,1,6);
  const ring=new THREE.RingGeometry(.83,1,72).rotateX(-Math.PI/2);
  const disk=new THREE.CircleGeometry(1,72).rotateX(-Math.PI/2);
  const cloudPuff=new THREE.IcosahedronGeometry(1,1);
  const strip=new THREE.PlaneGeometry().rotateX(-Math.PI/2);
  const translucent=(color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide});
  const purple=translucent(0xb882ff,.76), warning=translucent(0xff313c,.64), path=translucent(0xff2631,.39);
  const foam=translucent(0xa9edff,.85);
  const cloud=new THREE.MeshBasicMaterial({color:0x172b40});
  const cloudDark=cloud.color.clone(),cloudLit=new THREE.Color(0xa6d2ff);
  const lavaMaterial=new THREE.MeshBasicMaterial({color:0xff6425});
  const lightningMaterial=new THREE.MeshBasicMaterial({color:0xe9eaff});
  const storm=new THREE.Color(0x38536c),enrageSky=new THREE.Color(0x464055);
  const shield=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{time:{value:0}},
    vertexShader:`
      varying vec3 viewNormal, viewDir;
      varying float height;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        viewNormal=normalMatrix*normal;
        viewDir=-p.xyz;
        height=position.y;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float time;
      varying vec3 viewNormal, viewDir;
      varying float height;
      void main(){
        float rim=pow(1.-clamp(dot(normalize(viewNormal),normalize(viewDir)),0.,1.),2.4);
        float sweep=pow(.5+.5*cos(height*22.-time*3.),10.);
        gl_FragColor=vec4(mix(vec3(.025,.65,.32),vec3(.65,1.,.81),rim),
          .09+rim*.83+sweep*.12);
        #include <colorspace_fragment>
      }
    `
  });
  const mist=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{time:{value:0}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 p;
      uniform float time;
      void main(){
        float r=length(p);
        vec2 q=p+vec2(time*.07,-time*.035);
        float billow=sin(q.x*13.+sin(q.y*8.))+cos(q.y*16.-q.x*5.)*.65
          +sin(q.x*24.+q.y*23.)*.23;
        float density=smoothstep(-1.15,1.15,billow);
        float edge=1.-smoothstep(.56,1.,r);
        gl_FragColor=vec4(mix(vec3(.02,.28,.12),vec3(.18,.82,.37),density),
          edge*(.06+.34*density));
        #include <colorspace_fragment>
      }
    `
  });
  let key=null, fight=null, cursor=0, rotateAt=0, notice=null, flashEnd=-Infinity;

  function mesh(parent,geometry,material,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){
    const m=new THREE.Mesh(geometry,material);
    m.position.set(x,y,z);
    m.scale.set(sx,sy,sz);
    parent.add(m);
    return m;
  }
  mesh(root,ring,purple,0,E.warningY+.04,0,E.marker,1,E.marker);
  const marker=mesh(root,disk,translucent(0x9b57cd,.26),0,E.warningY,0,E.marker,1,E.marker);
  const puff=new THREE.Object3D();
  const puffShade=new THREE.Color();
  function makeStorm(){
    const clouds=new THREE.InstancedMesh(cloudPuff,cloud,32);
    for(let i=0;i<clouds.count;i++){
      const cluster=Math.floor(i/4),offset=i%4;
      puff.position.set((cluster-3.5)*12+(offset-1.5)*4,17+(i%5)*1.8,-20+Math.sin(i*2.3)*8+offset*2);
      puff.rotation.set(0,i*1.7,0);
      puff.scale.set(10+(i%4)*2,3+(i%3)*.7,9+(i%5));
      clouds.setColorAt(i,puffShade.setScalar(.48+(i%5)*.13));
      puff.updateMatrix();
      clouds.setMatrixAt(i,puff.matrix);
    }
    clouds.instanceMatrix.needsUpdate=true;
    world.add(clouds);
    return clouds;
  }
  root.visible=false;

  let siteId=0;
  function form(next,t){
    if(key!==next) siteId++;
    key=next;
    rotateAt=t+E.rotation;
    root.visible=!!next;
    if(next) root.position.set(E[next].x,0,E[next].z);
  }
  const elapsed=t=>data.stats.time??t;
  const remaining=(name,t)=>Object.hasOwn(data.eventClears,name)?Math.max(0,data.eventClears[name]+E.cooldown-elapsed(t)):0;

  function target(part,hp,armor,radius,model){
    return Object.assign(part,{
      stats:{hp},hp,armor,root:model,length:radius*2,width:radius*2,
      vx:0,vz:0,heading:0,style:{},debug:true,disabled:false,deadAt:null,
      hit(damage,t){
        if(this.deadAt!==null||this.disabled||damage<=0) return false;
        this.hp=Math.max(0,this.hp-damage);
        if(this.hp===0) this.deadAt=t;
        return true;
      }
    });
  }

  function shipAt(p,stats,ghost,size,name){
    const style=ghost?{ghost:E.ghost,scale:size,sailColor:0x7ee7b4,sailAccent:0x9bffba,hullColor:0x316c59,trim:0x73ffc1,flag:true}:{};
    const ship=new Ship(scene,{...p,tier:size>1?4:2,stats:{...E.escort,...stats},style});
    Object.assign(ship,{...p,zoneIndex:2,debug:true,eventShip:true,home:p,nextFlame:0,name,armor:stats.armor,lastDamageAt:fight.started});
    ship.root.position.set(p.x,0,p.z);
    ships.push(ship);
    return ship;
  }
  function start(name,t){
    if(fight||!EVENT_KEYS.includes(name)||remaining(name,t)>0) return false;
    form(name,t);
    root.visible=false;
    const s=E[name];
    fight={started:t,hitsTaken:player.hitsTaken,phase:1,boss:null,adds:[],kraken:[],arms:[],models:[],
      attack:t+(s.lightning?.recast??s.wave?.recast??0),chargeAt:Infinity,charge:null,wave:null,slow:false};
    world.position.set(s.x,0,s.z);
    notice={text:s.name,until:t+E.notice,kind:'start'};
    fx.sound('enrage');
    if(name==='armada'){
      const boss=shipAt({x:s.x,z:s.z},s,true,s.size,s.boss);
      boss.boss=true;
      fight.boss=boss;
      for(let i=0;i<s.escorts.count;i++) fight.adds.push(shipAt(polar(s,i*TAU/s.escorts.count+.4,E.formation),s.escorts,true,1,'護衛幽靈艦'));
      for(const escort of fight.adds){
        escort.formationEscort=true;
        escort.formationPilot=createFormationPilot();
      }
      Object.defineProperty(boss,'damageMultiplier',{get:()=>fight?.adds.some(alive)?s.shield:1});
      fight.bubble=mesh(boss.root,sphere,shield,0,1.5,0,boss.width*.95,6.1,boss.length*.67);
      fight.bubble.renderOrder=2;
      fight.curse=new THREE.Group();
      world.add(fight.curse);
      for(let i=0;i<3;i++){
        const radius=s.curseRadius*(1-i*.07);
        const layer=mesh(fight.curse,disk,mist,0,.58+i*.56,0,radius,1,radius);
        layer.rotation.y=i*1.8;
      }
      return true;
    }
    const model=new THREE.Group();
    scene.add(model);
    const boss=target({x:s.x,z:s.z,name:s.boss},s.hp,s.armor,s.size,model);
    model.position.set(s.x,0,s.z);
    fight.boss=boss;
    targets.push(boss);
    if(name==='maelstrom'){
      fight.clouds=makeStorm();
      for(let i=0;i<s.pirates.count;i++){
        const pirate=shipAt(polar(s,TAU*i/s.pirates.count,E.formation),s.pirates,false,1,'菁英海盜');
        pirate.level=s.pirates.level;
        fight.adds.push(pirate);
      }
      for(let i=0;i<s.kraken.count;i++){
        fight.kraken.push(monsters.spawnEvent('kraken',s.kraken.level,polar(s,TAU*(i+.5)/s.kraken.count,E.formation),t));
      }
    } else {
      for(let i=0;i<s.arms.count;i++){
        const a=TAU*i/s.arms.count,p=polar(s,a,s.arms.reach),group=new THREE.Group();
        scene.add(group);
        const arm=target({...p,name:'觸手'},s.arms.hp,s.arms.armor,1.7,group);
        group.position.set(p.x,0,p.z);
        arm.next=t+i*s.arms.recast/s.arms.count;
        arm.angle=a;
        arm.label=labelFor(overlay,0,{},false);
        arm.label.el.classList.add('tentacle-hp');
        arm.label.el.querySelector('.enemy-meta').remove();
        targets.push(arm);
        fight.arms.push(arm);
      }
      fight.visual=createSovereign(model,world,fight.arms);
    }
    return true;
  }
  function alive(part){return part.deadAt===null;}
  function clear(t,won){
    if(!fight) return false;
    const name=key,s=E[key];
    const {boss,arms,kraken,clouds,visual,hitsTaken}=fight;
    combat.removeShips(ships);
    for(const ship of ships) ship.dispose();
    for(const actor of kraken) monsters.removeEvent(actor);
    for(const part of targets) scene.remove(part.root);
    for(const arm of arms) arm.label.el.remove();
    ships.length=targets.length=hazards.length=0;
    world.clear();
    clouds?.dispose();
    visual?.dispose();
    for(const {model} of fight.models) model.dispose();
    flashEnd=-Infinity;
    player.speedFactor=1;
    fight=null;
    if(!won){
      notice=null;
      root.visible=true;
      fx.toast('挑戰失敗');
      return true;
    }
    const first=!Object.hasOwn(data.eventClears,name),factor=first?1:E.repeat;
    const gold=Math.floor(s.gold*factor),gems=Math.floor(s.gems*factor);
    data.eventClears[name]=elapsed(t);
    form(null,t);
    notice={text:'挑戰勝利！'+(first?'　獲得'+s.trophy:'　'+s.name),until:t+E.notice,kind:'win'};
    vfx.emit('coins',boss.x,1,boss.z);
    fx.sound('quest');
    fx.reward(name,{gold,gems},player.hitsTaken===hitsTaken);
    return true;
  }
  function hurt(damage,t){
    const hp=player.hp;
    if(!player.hit(damage,t)) return;
    vfx.damage(player,hp-player.hp);
    fx.hurt(hp-player.hp,true);
    if(!alive(player)) fx.sunk(player);
  }
  function circle(type,p,spec,t,from=null,owner=null){
    const mark=mesh(world,ring,warning,p.x-world.position.x,E.warningY,p.z-world.position.z,spec.radius,1,spec.radius);
    const projectile=from&&mesh(world,sphere,lavaMaterial,0,0,0,.63);
    hazards.push({type,...p,radius:spec.radius,damage:spec.damage,start:t,end:t+spec.warning,mark,projectile,from,owner});
  }
  function advanceHazards(t){
    for(let i=hazards.length-1;i>=0;i--){
      const h=hazards[i],{x,z}=h;
      if(t<h.end&&(!h.owner||(alive(h.owner)&&!h.owner.disabled))){
        if(h.projectile){
          const q=(t-h.start)/(h.end-h.start),s=E.sovereign.lava;
          h.projectile.position.set(lerp(h.from.x,x,q)-world.position.x,3*(1-q)+4*s.apex*q*(1-q),lerp(h.from.z,z,q)-world.position.z);
        }
        continue;
      }
      world.remove(h.mark);
      if(h.projectile) world.remove(h.projectile);
      hazards.splice(i,1);
      if(h.owner&&(!alive(h.owner)||h.owner.disabled)) continue;
      if(h.type==='lightning') fx.sound('lightning');
      if(h.type==='lightning'&&(fx.flashes?.()??true)){
        const {height,flash}=E.maelstrom.lightning;
        const bolt=new THREE.InstancedMesh(hex,lightningMaterial,8);
        bolt.position.set(x-world.position.x,0,z-world.position.z);
        for(let j=0;j<bolt.count;j++){
          puff.position.set(Math.sin(j*2.1)*.85,(j+.5)*height/8,0);
          puff.rotation.set(0,0,Math.sin(j*2.1+1)*.46);
          puff.scale.set(.16,height/7,.16);
          puff.updateMatrix();
          bolt.setMatrixAt(j,puff.matrix);
        }
        bolt.instanceMatrix.needsUpdate=true;
        world.add(bolt);
        fight.models.push({model:bolt,end:t+flash,lightning:true});
        flashEnd=t+flash;
        vfx.shake(FX.shakeHurt);
      } else if(h.type==='lava') {
        vfx.emit('fire',x,waveHeight(x,z,t),z);
      }
      vfx.emit('splash',x,waveHeight(x,z,t),z);
      if(distance(player,h)<=h.radius) hurt(h.damage,t);
    }
  }
  function fleet(s,t,dt){
    const {keep,band,turnBand,correction,leash,edgeGap,throttle}=E.escort;
    for(const ship of ships){
      if(!alive(ship)) continue;
      const toward=bearing(ship,player),d=distance(ship,player);
      const side=Math.sin(toward-ship.heading)<0?-1:1;
      const heading=d>keep+band?toward:toward-side*(Math.PI/2-clamp((d-keep)/turnBand,-correction,correction));
      const away=distance(ship,s)>leash||Math.hypot(ship.x,ship.z)>WORLD.edge-ship.radius-edgeGap;
      if(key==='armada'&&ship.formationEscort&&fight.boss.deadAt===null&&d>keep+band&&!away){
        moveEscort(ship,fight.boss,fight.adds.indexOf(ship),'v',null,false,ship.formationPilot,t,dt,circles,ships,()=>true);
      } else ship.move({heading:away?bearing(ship,s):heading,throttle:away||d>keep+band?1:throttle,align:true},dt);
      if(key==='armada'&&t>=ship.nextFlame){
        ship.nextFlame=t+E.ghost.fireStep;
        vfx.emit('ghost',ship.x,1.3,ship.z);
      }
    }
    if(key!=='armada') return;
    const b=fight.boss;
    if(t-b.lastDamageAt>=s.regenDelay) b.hp=Math.min(s.hp,b.hp+s.hp*s.regen*dt);
    fight.slow=distance(b,player)<=s.curseRadius;
    player.speedFactor=fight.slow?s.speedFactor:1;
    fight.bubble.visible=b.damageMultiplier<1;
  }
  function maelstrom(s,t,dt){
    const d=distance(player,s);
    if(d<s.pullRadius&&d>0){
      const pull=lerp(s.pull[1],s.pull[0],d/s.pullRadius)*dt/d;
      const current=player.sail===SAIL.anchor?pull*HANDLING.anchoredCurrent:pull;
      player.vx+=(s.x-player.x)*current;
      player.vz+=(s.z-player.z)*current;
    }
    if(t>=fight.attack){
      fight.attack=t+s.lightning.recast;
      circle('lightning',polar(player,Math.random()*TAU,Math.random()*s.lightning.spread),s.lightning,t);
    }
  }
  function sovereign(s,t,dt){
    const b=fight.boss;
    if(fight.phase===1&&b.hp<s.hp*s.phase){
      Object.assign(fight,{phase:2,phaseAt:t,attack:t+s.lava.recast,chargeAt:t+s.charge.recast});
      for(const arm of fight.arms) arm.disabled=true;
      fx.sound('enrage');
      vfx.shake(FX.shakeHurt);
    }
    if(fight.phase===1){
      for(const arm of fight.arms){
        if(!alive(arm)||t<arm.next||distance(arm,player)>s.arms.reach) continue;
        arm.next=t+s.arms.recast;
        circle('slam',polar(arm,bearing(arm,player),Math.min(distance(arm,player),s.arms.reach)),s.arms,t,null,arm);
      }
      if(t>=fight.attack){
        fight.attack=t+s.wave.recast;
        fight.wave={start:t,prev:0,hit:false,model:mesh(world,ring,foam,0,E.warningY,0,0)};
      }
    } else {
      if(t>=fight.attack){
        fight.attack=t+s.lava.recast;
        const reach=clamp(distance(b,player),s.lava.minReach,s.lava.reach),angle=bearing(b,player);
        for(let i=0;i<s.lava.count;i++) circle('lava',polar(b,angle+TAU*i/s.lava.count,reach),s.lava,t,{x:b.x,z:b.z});
      }
      const spec=s.charge;
      if(!fight.charge&&t>=fight.chargeAt){
        fight.chargeAt=t+spec.recast;
        const a=bearing(b,player),end=polar(b,a,spec.length);
        const limit=WORLD.edge-b.width/2;
        const len=Math.hypot(end.x,end.z)>limit?Math.min(spec.length,Math.max(0,limit-Math.hypot(b.x,b.z))):spec.length;
        const mid=polar(b,a,len/2);
        const mark=mesh(world,strip,path,mid.x-s.x,E.warningY,mid.z-s.z,spec.width,1,len);
        mark.rotation.y=a;
        fight.charge={a,end:t+spec.warning,left:len,mark,hit:false};
      }
      const c=fight.charge;
      if(c&&t>=c.end){
        world.remove(c.mark);
        const d=Math.min(dt*spec.speed,c.left);
        const along=clamp((player.x-b.x)*Math.sin(c.a)+(player.z-b.z)*Math.cos(c.a),0,d);
        if(!c.hit&&distance(player,polar(b,c.a,along))<=spec.width/2+player.radius){
          c.hit=true;
          hurt(spec.damage,t);
        }
        Object.assign(b,polar(b,c.a,d));
        c.left-=d;
        if(c.left<=0) fight.charge=null;
      } else if(!c&&distance(b,s)>.01) {
        Object.assign(b,polar(b,bearing(b,s),Math.min(distance(b,s),s.returnSpeed*dt)));
      }
    }
    const wave=fight.wave;
    if(wave){
      const r=Math.min(s.wave.radius,(t-wave.start)*s.wave.speed),d=distance(s,player);
      if(!wave.hit&&d>=wave.prev-s.wave.width&&d<=r+s.wave.width&&d<=s.wave.radius){
        wave.hit=true;
        hurt(s.wave.damage,t);
      }
      wave.model.scale.set(r,1,r);
      wave.prev=r;
      if(r===s.wave.radius){world.remove(wave.model);fight.wave=null;}
    }
  }
  function step(t,dt){
    player.noRegen=!!fight; // no passive regen while an event fight is on
    if(fight){
      const s=E[key];
      if(!alive(player)||distance(player,s)>E.leave){clear(t,false);return;}
      if(!alive(fight.boss)){clear(t,true);return;}
      if(ships.length) fleet(s,t,dt);
      if(key==='maelstrom') maelstrom(s,t,dt);
      if(key==='sovereign') sovereign(s,t,dt);
      advanceHazards(t);
      if(!alive(player)) clear(t,false);
      return;
    }
    if(data.quest.index<E.unlockQuest&&totalRank(data.activeShip,data.levels)<E.unlockRank) return;
    const quest=quests.snapshot().key;
    const forced=EVENT_KEYS.find(name=>quest==='event:'+name);
    if(forced){
      const next=remaining(forced,t)===0?forced:null;
      if(key!==next) form(next,t);
    } else if(t>=rotateAt){
      const order=EVENT_KEYS.map((_,i)=>EVENT_KEYS[(cursor+i)%EVENT_KEYS.length]);
      const eligible=order.filter(name=>remaining(name,t)===0);
      const next=eligible.find(name=>!Object.hasOwn(data.eventClears,name))??eligible[0]??null;
      form(next,t);
      if(next) cursor=(EVENT_KEYS.indexOf(next)+1)%EVENT_KEYS.length;
      else rotateAt=t+Math.min(...EVENT_KEYS.map(name=>remaining(name,t)));
    }
    if(key&&alive(player)&&distance(player,E[key])<=E.start) start(key,t);
  }
  function render(t,dt,camera,night=0){
    marker.material.opacity=.22+.13*Math.sin(t*2.6);
    const tint=fight&&key==='maelstrom' ? .5 : fight?.phase===2 ? .43 : 0;
    const stormColor=key==='maelstrom'?storm:enrageSky;
    if(tint){
      scene.background?.lerp(stormColor,tint);
      scene.fog?.color.lerp(stormColor,tint);
    }
    if(!fight) return;
    const {boss,arms}=fight;
    if(key==='maelstrom'){
      const flash=(fx.flashes?.()??true)?clamp((flashEnd-t)/E.maelstrom.lightning.flash,0,1):0;
      cloud.color.copy(cloudDark).lerp(cloudLit,flash);
      fight.clouds.position.x=Math.sin(t*.25)*4;
    } else if(key==='armada'){
      shield.uniforms.time.value=t;
      mist.uniforms.time.value=t;
      fight.curse.position.set(boss.x-world.position.x,0,boss.z-world.position.z);
    } else {
      boss.root.position.set(boss.x,waveHeight(boss.x,boss.z,t),boss.z);
      boss.root.rotation.y=bearing(boss,player);
      fight.visual.update(t,t-fight.started,fight.phase,t-(fight.phaseAt??t),hazards);
      for(const arm of arms){
        const p=arm.root.visible&&!arm.disabled&&arm.hp<arm.stats.hp&&distance(arm,player)<ENEMIES.labelRange&&screenPosition(camera,arm.x,8,arm.z);
        arm.label.el.hidden=!p;
        if(!p) continue;
        arm.label.el.style.transform='translate('+p[0]+'px,'+p[1]+'px) translate(-50%,-100%)';
        const filled=Math.ceil(arm.hp/arm.stats.hp*arm.label.segments.length);
        arm.label.segments.forEach((part,i)=>part.classList.toggle('active',i<filled));
      }
    }
    for(let i=fight.models.length-1;i>=0;i--){
      const {model,end,lightning}=fight.models[i];
      if(lightning) model.visible=fx.flashes?.()??true;
      if(t>=end){
        world.remove(model);
        model.dispose();
        fight.models.splice(i,1);
      }
    }
    for(const ship of ships){
      ship.render(t,dt,distance(ship,player)<WORLD.edge);
      if(ship.root.visible) ship.model.userData.lantern(night);
    }
  }
  const describe=part=>({x:part.x,z:part.z,hp:part.hp,maxHp:part.stats.hp,name:part.name??part.spec?.name,level:part.level,dead:!alive(part)});
  function hud(t){
    return {
      key,boss:fight?.boss??null,phase:fight?.phase??0,
      notice:notice&&t<notice.until?notice:key&&!fight?{text:'⚠ '+E[key].forming,kind:'forming'}:null,
      shielded:key==='armada'&&!!fight&&fight.boss.damageMultiplier<1,
      slowed:!!fight?.slow,flash:t<flashEnd
    };
  }
  return {
    ships,targets,step,render,start,hud,finish:t=>clear(t,true),
    activeBoss:()=>fight?.boss??null,
    waterStorm(){
      if(fight&&key==='maelstrom'){
        const {x,z,pullRadius}=E.maelstrom;
        Object.assign(waterStorm,{x,z,radius:pullRadius,mode:1});
      } else if(fight?.phase===2){
        const {x,z}=fight.boss;
        Object.assign(waterStorm,{x,z,radius:64,mode:2});
      } else return null;
      return waterStorm;
    },
    site:()=>key?E[key]:null,
    siteIdentity:()=>key?{id:siteId,x:E[key].x,z:E[key].z}:null,
    state(t){
      return {
        ...hud(t),status:fight?'active':key?'forming':'idle',site:key?{x:E[key].x,z:E[key].z,name:E[key].name}:null,
        boss:fight?describe(fight.boss):null,
        adds:fight?[...fight.adds,...fight.kraken,...fight.arms.filter(arm=>!arm.disabled)].map(describe):[],
        warnings:hazards.map(({x,z,radius})=>({x,z,radius})),
        charge:fight?.charge?{x:fight.boss.x,z:fight.boss.z,a:fight.charge.a,length:fight.charge.left,width:E.sovereign.charge.width}:null,
        cooldowns:Object.fromEntries(EVENT_KEYS.map(name=>[name,remaining(name,t)])),
        trophies:EVENT_KEYS.filter(name=>Object.hasOwn(data.eventClears,name)).map(name=>E[name].trophy)
      };
    }
  };
}
