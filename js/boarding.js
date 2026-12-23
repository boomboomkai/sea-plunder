import * as THREE from 'three';
import { BOARD as B, SHIP, TAU, VIEW, NAV } from './config.js';
import { waveHeight } from './ocean.js';
import { lootUnits } from './economy.js';
import { screenPosition } from './vfx.js';

export function createBoarding(scene,overlay,player,brains,economy,vfx,fx) {
  const gold=new THREE.MeshStandardMaterial({color:SHIP.gold,emissive:0x885000,emissiveIntensity:.52,flatShading:true});
  const purple=new THREE.MeshStandardMaterial({color:0xc176ff,emissive:0x6a1eca,emissiveIntensity:.48,flatShading:true});
  const coin=new THREE.CylinderGeometry(.24,.24,.082,10);
  const gem=new THREE.OctahedronGeometry(.27);
  const particles=[],free=[];
  const pirates=[];
  const body=new THREE.CapsuleGeometry(.105,.22,2,5);
  const head=new THREE.IcosahedronGeometry(.117,0);
  const band=new THREE.CylinderGeometry(.114,.116,.065,6);
  const coat=new THREE.MeshStandardMaterial({color:0x284356});
  const skin=new THREE.MeshStandardMaterial({color:0xf3b883});
  const red=new THREE.MeshStandardMaterial({color:0xdb3636});
  const ropes=[];
  const ropeMat=new THREE.LineBasicMaterial({color:0xaf773f});
  let active=null;

  for(let i=0;i<B.pirates;i++){
    const pirate=new THREE.Group();
    const torso=new THREE.Mesh(body,coat),face=new THREE.Mesh(head,skin),bandana=new THREE.Mesh(band,red);
    torso.position.y=.23;
    face.position.y=.49;
    bandana.position.y=.525;
    pirate.add(torso,face,bandana);
    pirate.visible=false;
    scene.add(pirate);
    pirates.push(pirate);
  }
  for(let i=0;i<B.ropes;i++){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array((B.ropeSegments+1)*3),3).setUsage(THREE.DynamicDrawUsage));
    const rope=new THREE.Line(geometry,ropeMat);
    rope.frustumCulled=false;
    rope.visible=false;
    scene.add(rope);
    ropes.push(rope);
  }

  function attach(ai) {
    if(ai.board) return;
    const geometry=new THREE.BufferGeometry();
    const positions=new THREE.BufferAttribute(new Float32Array((B.segments+1)*6),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',positions);
    const indices=[];
    for(let i=0;i<B.segments;i++){
      const j=i*2;
      indices.push(j,j+2,j+1,j+1,j+2,j+3);
    }
    geometry.setIndex(indices);
    const line=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xffffb0,side:THREE.DoubleSide}));
    line.frustumCulled=false;
    line.visible=false;
    scene.add(line);
    const meter=document.createElement('i');
    meter.className='board-meter';
    meter.hidden=true;
    overlay.append(meter);
    ai.board={line,positions,meter,progress:0,nextBubble:0};
  }

  function shower(ai,t) {
    const {ship,loot}=ai;
    for(let i=0;i<B.coinCount+loot.gems;i++){
      let p=free.pop();
      if(!p){
        const mesh=new THREE.Mesh(coin,gold);
        scene.add(mesh);
        p={mesh};
      }
      const crystal=i>=B.coinCount;
      p.mesh.geometry=crystal?gem:coin;
      p.mesh.material=crystal?purple:gold;
      const angle=i*TAU/B.coinCount;
      Object.assign(p,{x:ship.x,z:ship.z,y:waveHeight(ship.x,ship.z,t)+.65,dx:Math.cos(angle)*2.6,dz:Math.sin(angle)*2.6,
        start:t+i*.018,span:B.coinFlight+Math.random()*.23,crystal});
      p.mesh.visible=false;
      particles.push(p);
    }
  }

  function finish(ai,t,boarded) {
    const {ship,loot}=ai;
    ship.deadAt=t;
    ship.vx=ship.vz=0;
    ship.boardStart=null;
    ai.board.progress=0;
    ai.board.nextBubble=t;
    vfx.emit('splash',ship.x,waveHeight(ship.x,ship.z,t)+.4,ship.z);
    fx.sound('sink',Math.hypot(player.x-ship.x,player.z-ship.z));
    const values=lootUnits(loot.gold,loot.cargo);
    if(boarded){
      shower(ai,t);
      economy.load(values,ship.x,ship.z,t);
      economy.credit(0,loot.gems);
      fx.sound('cheer');
      fx.boarded(ai.type,ai.level);
    } else {
      fx.enemySunk(ai.type);
      const count=Math.max(1,Math.round(loot.cargo*B.salvage));
      economy.drop(lootUnits(Math.round(loot.gold*B.salvage),count),ship.x,ship.z,t);
    }
  }

  return {
    get target(){return active?.ship;},
    inside(){
      if(player.deadAt!==null) return false;
      for(const {ship} of brains){
        if(ship.disabled&&ship.deadAt===null&&Math.hypot(player.x-ship.x,player.z-ship.z)<ship.radius+B.margin) return true;
      }
      return false;
    },
    step(t,dt){
      let target=null,best=Infinity;
      for(const ai of brains){
        const {ship}=ai;
        if(!ship.disabled||ship.deadAt!==null||player.deadAt!==null) continue;
        const d=Math.hypot(player.x-ship.x,player.z-ship.z);
        if(d<ship.radius+B.margin&&d<best){target=ai;best=d;}
      }
      if(target&&target!==active) fx.sound('rope');
      active=target;
      for(const ai of brains){
        attach(ai);
        const {ship,board}=ai;
        if(ship.deadAt!==null){
          if(t-ship.deadAt<SHIP.sink&&t>=board.nextBubble&&Math.hypot(ship.x-player.x,ship.z-player.z)<VIEW.visibleDistance){
            board.nextBubble=t+B.sinkBeat;
            vfx.emit('bubble',ship.x,waveHeight(ship.x,ship.z,t)+.12,ship.z);
          }
          continue;
        }
        if(!ship.disabled){board.progress=0;continue;}
        ship.boardStart??=t;
        board.progress=Math.max(0,board.progress+dt*(active===ai?1:-B.drain)/B.time);
        if(board.progress>=1||t-ship.boardStart>=B.timeout){
          finish(ai,t,board.progress>=1);
          if(active===ai) active=null;
        }
      }
    },
    render(camera,t){
      for(const {ship,board} of brains){
        if(!board) continue;
        const show=ship.deadAt===null&&ship.disabled&&Math.hypot(player.x-ship.x,player.z-ship.z)<VIEW.visibleDistance;
        const progress=board.progress;
        board.line.visible=show&&progress>0;
        if(board.line.visible){
          const count=Math.min(B.segments,Math.ceil(progress*B.segments));
          for(let i=0;i<=count;i++){
            const a=TAU*Math.min(progress,i/B.segments);
            const sin=Math.sin(a),cos=Math.cos(a);
            const radius=ship.radius+B.margin;
            for(let j=0;j<2;j++){
              const r=radius+(j-.5)*B.ribbon;
              const x=ship.x+sin*r,z=ship.z-cos*r;
              board.positions.setXYZ(i*2+j,x,waveHeight(x,z,t)+B.height+.025,z);
            }
          }
          board.positions.needsUpdate=true;
          board.line.geometry.setDrawRange(0,count*6);
        }
        const p=show&&progress>0&&screenPosition(camera,ship.x,ship.root.position.y+ship.model.userData.height+NAV.labelHeight,ship.z);
        board.meter.hidden=!p;
        if(p){
          board.meter.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-135%)`;
          board.meter.style.setProperty('--progress',`${progress*360}deg`);
        }
      }
      const enemy=active?.ship;
      const dx=enemy?enemy.x-player.x:0,dz=enemy?enemy.z-player.z:0;
      const length=Math.hypot(dx,dz)||1,nx=dz/length,nz=-dx/length;
      for(let i=0;i<ropes.length;i++){
        const rope=ropes[i];
        rope.visible=!!enemy;
        if(!enemy) continue;
        const p=rope.geometry.attributes.position;
        const side=(i-(ropes.length-1)/2)*.51;
        const travel=Math.min(1,active.board.progress*B.time*5);
        for(let j=0;j<=B.ropeSegments;j++){
          const q=j/B.ropeSegments*travel,x=player.x+dx*q+nx*side,z=player.z+dz*q+nz*side;
          const y=THREE.MathUtils.lerp(player.root.position.y,enemy.root.position.y,q)+.97+Math.sin(Math.PI*q)*(-B.sag+.16*Math.sin(q*8-t*13+i));
          p.setXYZ(j,x,y,z);
        }
        p.needsUpdate=true;
      }
      for(let i=0;i<pirates.length;i++){
        const pirate=pirates[i],elapsed=(active?.board.progress??0)*B.time-i*B.jump/B.pirates;
        pirate.visible=!!enemy&&elapsed>=0;
        if(!pirate.visible) continue;
        const q=(elapsed/B.jump)%1,side=(i%3-1)*.42;
        pirate.position.set(player.x+q*dx+nx*side,THREE.MathUtils.lerp(player.root.position.y,enemy.root.position.y,q)+.65+4*B.apex*q*(1-q),player.z+q*dz+nz*side);
        pirate.rotation.set((q-.5)*1.1,Math.atan2(dx,dz),side*.45);
      }
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i],q=(t-p.start)/p.span;
        if(q<0) continue;
        if(q>=1){
          p.mesh.visible=false;
          free.push(p);
          particles.splice(i,1);
          if(i===0) fx.sound('coin');
          continue;
        }
        p.mesh.visible=true;
        const spread=Math.sin(Math.PI*q);
        p.mesh.position.set(p.x+(player.x-p.x)*q+p.dx*spread,p.y+(player.root.position.y+1-p.y)*q+B.coinArc*spread,p.z+(player.z-p.z)*q+p.dz*spread);
        p.mesh.rotation.set(q*TAU,p.start+q*TAU*2,q*TAU*.7);
      }
    }
  };
}

