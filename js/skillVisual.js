import * as THREE from 'three';
import { waveHeight } from './ocean.js';
import { SKILL_FX as F } from './config.js';

const TAU=Math.PI*2,pose=new THREE.Object3D(),tint=new THREE.Color();
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);

// All three skills share one pool of low-poly puffs and one pool of rings on the water.
export function createSkillVisual(scene){
  const puffGeometry=new THREE.IcosahedronGeometry(1,1),starGeometry=new THREE.OctahedronGeometry(1);
  const puffMaterial=new THREE.MeshStandardMaterial({flatShading:true,roughness:1,transparent:true,opacity:F.puffOpacity,emissive:0x59646a,emissiveIntensity:.55});
  const starMaterial=new THREE.MeshBasicMaterial();
  function batch(geometry,material,size){
    const mesh=new THREE.InstancedMesh(geometry,material,size);
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.setColorAt(0,tint);
    scene.add(mesh);
    return {mesh,items:Array.from({length:size},()=>({until:-Infinity})),cursor:0};
  }
  const puffs=batch(puffGeometry,puffMaterial,F.puffs),stars=batch(starGeometry,starMaterial,F.stars);
  const ringGeometry=new THREE.RingGeometry(.86,1,48).rotateX(-Math.PI/2);
  const arcGeometry=new THREE.RingGeometry(.78,1,30,1,0,TAU*.3).rotateX(-Math.PI/2);
  const rings=Array.from({length:F.rings},()=>{
    const mesh=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}));
    mesh.visible=false;
    scene.add(mesh);
    return {mesh,until:-Infinity};
  });
  let ringCursor=0,nextFoam=0,nextSmoke=0,nextEmber=0,ship=null;
  function add(pool,item){
    pool.items[pool.cursor++%pool.items.length]=item;
  }
  // Positions are kept in the world, so foam and smoke stay behind when the ship sails on.
  function puff(x,y,z,color,size,life,t,{vx=0,vy=0,vz=0,grow=1}={}){
    add(puffs,{x,y,z,color,size,start:t,until:t+life,vx,vy,vz,grow,spin:Math.random()*TAU});
  }
  function star(x,y,z,color,size,life,t,vx=0,vy=0,vz=0){
    add(stars,{x,y,z,color,size,start:t,until:t+life,vx,vy,vz,grow:0,spin:Math.random()*TAU});
  }
  function ring(color,from,to,life,t,options={}){
    Object.assign(rings[ringCursor++%rings.length],{color,from,to,start:t,until:t+life,follow:true,spin:0,arc:false,offset:0,opacity:.85,...options});
  }
  function draw(pool,t){
    let count=0;
    for(const p of pool.items){
      if(t>=p.until||t<p.start) continue;
      const age=t-p.start,q=age/(p.until-p.start);
      const size=p.size*smooth(0,.16,q)*(1+p.grow*q)*(1-smooth(.55,1,q));
      if(size<.01) continue;
      pose.position.set(p.x+p.vx*age,Math.max(.08,p.y+p.vy*age),p.z+p.vz*age);
      pose.rotation.set(p.spin,p.spin*1.7+age*.6,0);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      pool.mesh.setMatrixAt(count,pose.matrix);
      pool.mesh.setColorAt(count++,tint.setHex(p.color));
    }
    if(!count&&!pool.mesh.count) return;
    pool.mesh.count=count;
    pool.mesh.instanceMatrix.needsUpdate=true;
    pool.mesh.instanceColor.needsUpdate=true;
  }
  return {
    play(id,t){
      if(!ship) return;
      const size=ship.length;
      if(id==='turn') for(let i=0;i<2;i++) ring(F.foam,size*.55,size*1.15,F.turnArc,t,{arc:true,spin:5.4,offset:i*Math.PI,opacity:.9});
      if(id==='volley'){
        ring(F.gold,size*.3,size*1.15,F.pulse,t);
        ring(F.ember,size*.2,size*.8,F.pulse,t+.1);
      }
      if(id==='smoke') ring(F.smoke,size*.3,size*1.4,F.pulse,t,{opacity:.6});
    },
    shot(from,t){
      if(!ship) return;
      const dx=from.x-ship.x,dz=from.z-ship.z,d=Math.hypot(dx,dz)||1,x=dx/d,z=dz/d;
      star(from.x+x*.4,from.y,from.z+z*.4,F.gold,1.15,.2,t);
      star(from.x+x*1.1,from.y,from.z+z*1.1,F.ember,.8,.26,t,x*5,0,z*5);
      for(let i=0;i<3;i++) puff(from.x+x*(.6+i*.75),from.y+.12*i,from.z+z*(.6+i*.75),i?F.smokeDark:F.ember,.42+i*.1,.7+i*.14,t,{vx:x*2.2,vy:.7,vz:z*2.2,grow:.8});
    },
    update(t,actor,effects,low=false,motion=true){
      ship=actor;
      const {x,z,heading,length,width}=ship,rate=(low?2:1)*(motion?1:1.6);
      const sin=Math.sin(heading),cos=Math.cos(heading);
      if(t<effects.turn&&t>=nextFoam){
        nextFoam=t+F.foamStep*rate;
        for(const side of [-1,1,-1,1]){
          const along=length*(.2+Math.random()*.3);
          const px=x-sin*along+cos*side*width*.5,pz=z-cos*along-sin*side*width*.5,spread=1+Math.random()*3;
          puff(px,waveHeight(px,pz,t)+.12,pz,Math.random()<.35?F.spray:F.foam,length*(.03+Math.random()*.05),.65+Math.random()*.4,t,
            {vx:cos*side*spread,vy:motion?1.1:.3,vz:-sin*side*spread,grow:.6});
        }
      }
      if(t<effects.volley&&t>=nextEmber){
        nextEmber=t+F.emberStep*rate;
        const side=Math.random()<.5?-1:1,along=(Math.random()-.5)*length*.65;
        star(x+sin*along+cos*side*width*.62,1.15,z+cos*along-sin*side*width*.62,Math.random()<.5?F.gold:F.ember,.1+Math.random()*.1,.5,t,0,1.5,0);
      }
      if(t<effects.smoke&&t>=nextSmoke){
        nextSmoke=t+F.smokeStep*rate;
        // The bank sits around the hull; the deck stays readable in the middle.
        for(let i=0;i<2;i++){
          const a=Math.random()*TAU,out=.85+Math.random()*.4,along=Math.cos(a)*length*.66*out,across=Math.sin(a)*(width*.5+length*.3)*out;
          const px=x+sin*along+cos*across,pz=z+cos*along-sin*across;
          // The bank travels with the hull at first and is left behind as it thins out.
          puff(px,.3+Math.random()*.7,pz,Math.random()<.35?F.smokeDark:F.smoke,length*(.065+Math.random()*.085),1.3+Math.random()*.7,t,
            {vx:ship.vx*.7,vy:motion?.42:.12,vz:ship.vz*.7,grow:.45});
        }
      }
      draw(puffs,t);
      draw(stars,t);
      for(const r of rings){
        r.mesh.visible=t>=r.start&&t<r.until;
        if(!r.mesh.visible) continue;
        const q=(t-r.start)/(r.until-r.start),size=motion?THREE.MathUtils.lerp(r.from,r.to,1-(1-q)**3):r.to;
        r.mesh.geometry=r.arc?arcGeometry:ringGeometry;
        r.mesh.position.set(x,waveHeight(x,z,t)+.22,z);
        r.mesh.rotation.y=heading+r.offset+(motion?r.spin*q:0);
        r.mesh.scale.setScalar(size);
        r.mesh.material.color.setHex(r.color);
        r.mesh.material.opacity=r.opacity*(1-q)**1.4;
      }
    },
    dispose(){
      for(const {mesh} of [puffs,stars]){scene.remove(mesh);mesh.dispose();}
      for(const {mesh} of rings){scene.remove(mesh);mesh.material.dispose();}
      for(const item of [puffGeometry,starGeometry,puffMaterial,starMaterial,ringGeometry,arcGeometry]) item.dispose();
    }
  };
}
