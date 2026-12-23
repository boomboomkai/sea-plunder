import * as THREE from 'three';
import { TAU, WORLD as W, WEATHER as A, VIEW } from './config.js';
import { waveHeight } from './ocean.js';
import { mergeStatic } from './mergeStatic.js';

const C = W.colors;
const materials = new Map();
export const collisionCircles = [W.home,...W.islands,...W.rocks].map(([x,z,r]) => ({x,z,r:r*W.shoreRatio}));
const cube = new THREE.BoxGeometry();
const facets = new THREE.IcosahedronGeometry(1,0);

function mat(color) {
  if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,flatShading:true}));
  return materials.get(color);
}

function part(parent,geometry,color,x,y,z,sx,sy,sz) {
  const mesh = new THREE.Mesh(geometry,mat(color));
  mesh.position.set(x,y,z);
  mesh.scale.set(sx,sy,sz);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (p,c,x,y,z,sx,sy,sz) => part(p,cube,c,x,y,z,sx,sy,sz);
const cylinder = (p,c,x,y,z,top,bottom,h,sides) =>
  part(p,new THREE.CylinderGeometry(top,bottom,h,sides),c,x,y,z,1,1,1);

function terrain(parent,radius,seed) {
  const rings = [[1.09,-.55,C.wet],[.91,.14,C.wet],[.75,.69,C.sand],[.51,1.12,C.grass],[.25,1.55,C.grass]];
  const positions=[], colors=[];
  const vertices = rings.map(([scale,y],ring) => Array.from({length:W.rings},(_,i) => {
    const a = i/W.rings*TAU;
    const r = radius*scale*(1+.09*Math.sin(i*2.7+seed)+.055*Math.cos(i*1.12+ring));
    return [Math.cos(a)*r,y+Math.sin(i*3.1+seed)*.14,Math.sin(a)*r];
  }));
  function face(a,b,c,color,index) {
    const tint=new THREE.Color(color).multiplyScalar(.91+.10*Math.sin(index*2.34)**2);
    positions.push(...a,...b,...c);
    colors.push(tint.r,tint.g,tint.b,tint.r,tint.g,tint.b,tint.r,tint.g,tint.b);
  }
  for(let ring=0;ring<rings.length;ring++) {
    for(let i=0;i<W.rings;i++) {
      const next=(i+1)%W.rings, outer=vertices[ring], inner=vertices[ring+1];
      const color=rings[ring][2];
      if(inner){
        face(outer[i],inner[i],outer[next],color,i+ring);
        face(inner[i],inner[next],outer[next],color,i+seed);
      } else face(outer[i],[0,1.9,0],outer[next],color,i);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true}));
  mesh.receiveShadow=true;
  parent.add(mesh);
}

function palm(parent,x,y,z,scale,angle) {
  const tree=new THREE.Group();
  parent.add(tree);
  tree.position.set(x,y,z);
  tree.rotation.y=angle;
  tree.scale.setScalar(scale);
  cylinder(tree,C.bark,0,1.05,0,.14,.24,2.25,6).rotation.z=-.13;
  cylinder(tree,C.bark,.33,2.42,0,.12,.17,1.1,6).rotation.z=-.32;
  const leafGeo=new THREE.BufferGeometry();
  leafGeo.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,0,.67,.20,-.37,1,.35,0, .67,.20,-.37,1.85,-.43,0,1,.35,0,
    0,0,0,1,.35,0,.67,.20,.37, .67,.20,.37,1,.35,0,1.85,-.43,0
  ],3));
  leafGeo.computeVertexNormals();
  for(let i=0;i<W.palmLeaves;i++) {
    const leaf=part(tree,leafGeo,i%2?C.leaf:C.lightLeaf,.49,2.96,0,1,1,1);
    leaf.material.side=THREE.DoubleSide;
    leaf.rotation.y=i/W.palmLeaves*TAU;
    leaf.rotation.z=Math.sin(i*2.3)*.27;
  }
}

function port(group) {
  const dock=new THREE.Group();
  group.add(dock);
  dock.position.set(5,.59,9.2);
  dock.rotation.y=.55;
  for(let z=-W.portDeckLength/2; z<W.portDeckLength/2; z+=W.plankSpacing) {
    box(dock,C.dock,0,0,z,2.4,.19,W.plankSpacing*.92);
    if(Math.round(z/W.plankSpacing)%3===0)
      for(const x of [-1.02,1.02]) cylinder(dock,C.bark,x,-.22,z,.14,.18,1.55,6);
  }
  box(group,C.wall,-3,1.85,3,3.5,2.22,3.1);
  box(group,C.bark,-3,1.49,4.59,.82,1.49,.12);
  const roof=cylinder(group,C.roof,-3,3.13,3,0,2.82,1.15,4);
  roof.rotation.y=Math.PI/4;
  roof.scale.z=.9;
  const lamps=new THREE.MeshStandardMaterial({color:C.gold,emissive:A.lanternColor,emissiveIntensity:0});
  for(const x of [-4.11,-1.89]) {
    box(group,C.bark,x,2.22,4.58,.56,.55,.12);
    box(group,C.gold,x,2.22,4.65,.35,.33,.055).material=lamps;
  }
  const tower=new THREE.Group();
  tower.position.set(2,1.32,-1.5);
  group.add(tower);
  for(let i=0;i<5;i++) cylinder(tower,i%2?C.roof:C.white,0,.48+i*.95,0,1.12-i*.095,1.22-i*.095,.97,9);
  cylinder(tower,C.bark,0,4.79,0,1.07,1.03,.22,9);
  cylinder(tower,C.gold,0,5.25,0,.61,.61,.74,9).material=lamps;
  cylinder(tower,C.roof,0,5.92,0,0,.99,.69,9);
  const lantern=new THREE.Group();
  tower.add(lantern);
  lantern.position.y=5.23;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(.95,12,9,true),new THREE.MeshBasicMaterial({
    color:C.gold,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
  }));
  beam.rotation.z=Math.PI/2;
  beam.position.x=6.27;
  lantern.add(beam);
  return {lantern,lamps,beam};
}

function floating(scene,[x,z,type]) {
  const group=new THREE.Group();
  scene.add(group);
  group.position.set(x,0,z);
  if(type==='barrel') {
    cylinder(group,C.dock,0,.2,0,.49,.45,.85,9);
    for(const y of [-.05,.46]) cylinder(group,0x485052,0,y,0,.5,.5,.09,9);
  } else if(type==='drift') {
    cylinder(group,C.bark,0,0,0,.27,.34,1.88,6).rotation.z=Math.PI/2;
    cylinder(group,C.dock,.95,0,0,.24,.24,.03,6).rotation.z=Math.PI/2;
  } else {
    box(group,C.bark,0,.2,0,1.15,.59,.79);
    box(group,C.roof,0,.57,0,1.18,.24,.85);
    for(const band of [-.38,.38]) box(group,C.gold,band,.39,0,.13,.68,.87);
    box(group,0xffed9d,0,.39,.45,.2,.22,.10);
    box(group,C.gold,0,.62,.46,.09,.09,.06);
  }
  return mergeStatic(group);
}

export function createWorld(scene) {
  const islands=[W.home,...W.islands].map(([x,z,r],i) => {
    const group=new THREE.Group();
    group.position.set(x,0,z);
    scene.add(group);
    terrain(group,r,i);
    const count=i===0?5:3;
    for(let j=0;j<count;j++){
      const a=(j+.3)*TAU/count+i;
      const distance=r*(i===0?.56:.40);
      palm(group,Math.cos(a)*distance,1.01,Math.sin(a)*distance,.85+.19*Math.cos(j+i),a);
    }
    if(i>0) part(group,facets,C.rock,-r*.18,1.2,-r*.19,r*.29,1.9,r*.27).rotation.y=i;
    return group;
  });
  const {lantern,lamps,beam}=port(islands[0]);
  for(const island of islands) mergeStatic(island,[lamps]);
  for(const [x,z,r] of W.rocks) {
    const group=new THREE.Group();
    group.position.set(x,0,z);
    scene.add(group);
    part(group,facets,C.rock,-r*.18,.1,0,r*.83,r*.83,r*.83).rotation.set(.22,x,.35);
    part(group,facets,0x9bb2aa,r*.46,-.1,r*.24,r*.62,r*.52,r*.63).rotation.y=z;
    mergeStatic(group);
  }
  const floats=W.flotsam.map(spec=>({group:floating(scene,spec),type:spec[2],ready:0}));
  return {
    floats,
    update(t,night) {
      lamps.emissiveIntensity=night*A.lanternPower;
      beam.material.opacity=.14*(.25+.75*night);
      lantern.rotation.y=t*W.lighthouseSpeed;
      floats.forEach(({group},i) => {
        if(!group.visible) return;
        const p=group.position;
        p.y=waveHeight(p.x,p.z,t)+W.bob*Math.sin(t+i);
        group.rotation.set(W.bob*Math.cos(t+i),i+t*.17,W.bob*Math.sin(t+i));
      });
    }
  };
}

export function createWeather(scene,sun,hemisphere){
  const randomBetween=([min,max])=>THREE.MathUtils.lerp(min,max,Math.random());
  const {lerp,smoothstep}=THREE.MathUtils;
  const cycle=A.cycle.map(([phase,sky,fog,light,power,ambient,water,night])=>({
    phase,sky:new THREE.Color(sky),fog:new THREE.Color(fog),light:new THREE.Color(light),
    power,ambient,water:new THREE.Color(water),night
  }));
  cycle.push({...cycle[0],phase:1});
  const states=Object.entries(A.states).map(([name,[weight,tint,fog,rain,wind,swell]])=>({
    name,weight,tint:new THREE.Color(tint),fog,rain,wind,swell
  }));
  const clear=states[0],cloud=new THREE.Color().copy(clear.tint),water=new THREE.Color();
  const positions=new THREE.BufferAttribute(new Float32Array(A.rainCount*6),3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const geometry=new THREE.BufferGeometry().setAttribute('position',positions);
  const material=new THREE.LineBasicMaterial({color:A.rainColor,transparent:true,depthWrite:false});
  const streaks=new THREE.LineSegments(geometry,material);
  streaks.frustumCulled=false;
  streaks.visible=false;
  scene.add(streaks);
  const drops=Array.from({length:A.rainCount},()=>({
    x:Math.random()*2-1,y:Math.random(),z:Math.random()*2-1
  }));
  let clock=0,next=randomBetween(A.duration),strike=Infinity,flash=0;
  let target=clear,fogScale=1,rain=0,wind=0,swell=0,night=0;
  function pick(){
    let roll=Math.random();
    return states.find(state=>(roll-=state.weight)<0)??clear;
  }
  return {
    water,
    get fogScale(){return fogScale;},
    get swell(){return swell;},
    get night(){return night;},
    get wet(){return target.rain>0||rain>.15;},
    debugSet(seconds,name){ if(Number.isFinite(seconds)) clock=seconds; const st=states.find(x=>x.name===name); if(st){target=st;next=clock+999;} },
    update(dt,player,special,lowQuality,flashes,disableRain){
      clock+=dt;
      if(clock>=next){
        target=pick();
        next=clock+randomBetween(A.duration);
        strike=Infinity;
      }
      const phase=(clock/A.daySeconds+.19)%1;
      const index=cycle.findIndex(entry=>entry.phase>phase);
      const a=cycle[index-1],b=cycle[index];
      const q=smoothstep(phase,a.phase,b.phase);
      const state=special?clear:target;
      const blend=special?1:1-Math.exp(-dt/A.transition);
      fogScale=lerp(fogScale,state.fog,blend);
      rain=lerp(rain,state.rain,blend);
      wind=lerp(wind,state.wind,blend);
      swell=lerp(swell,state.swell,blend);
      night=lerp(a.night,b.night,q);
      cloud.lerp(state.tint,blend);
      scene.background.copy(a.sky).lerp(b.sky,q).multiply(cloud);
      scene.fog.color.copy(a.fog).lerp(b.fog,q).multiply(cloud);
      sun.color.copy(a.light).lerp(b.light,q);
      sun.intensity=VIEW.sunPower*lerp(a.power,b.power,q)*cloud.g;
      hemisphere.intensity=VIEW.ambient*lerp(a.ambient,b.ambient,q);
      water.copy(a.water).lerp(b.water,q).multiply(cloud);
      if(state.name==='storm'&&flashes&&!lowQuality){
        if(strike===Infinity) strike=clock+randomBetween(A.lightningInterval);
        if(clock>=strike){
          flash=A.lightningTime;
          strike=clock+randomBetween(A.lightningInterval);
        }
        sun.intensity+=A.lightningPower*(flash/A.lightningTime)**2;
        flash=Math.max(0,flash-dt);
      } else {
        flash=0;
        strike=Infinity;
      }
      const count=disableRain?0:Math.floor((lowQuality?A.rainLowCount:A.rainCount)*rain);
      streaks.visible=count>0;
      if(!count) return;
      const step=Math.min(dt,VIEW.maxDelta);
      const drift=wind/A.rainSpeed*A.rainLength;
      for(let i=0;i<count;i++){
        const p=drops[i];
        p.y-=A.rainSpeed*step/A.rainHeight;
        if(p.y<0){
          p.y+=1;
          p.x=Math.random()*2-1;
          p.z=Math.random()*2-1;
        }
        p.x+=wind*step/A.rainRadius;
        if(p.x>1) p.x-=2;
        const x=p.x*A.rainRadius,y=p.y*A.rainHeight,z=p.z*A.rainRadius;
        positions.setXYZ(i*2,x,y,z);
        positions.setXYZ(i*2+1,x-drift,y+A.rainLength,z);
      }
      streaks.position.set(player.x,0,player.z);
      material.opacity=A.rainOpacity*rain;
      geometry.setDrawRange(0,count*2);
      positions.needsUpdate=true;
    }
  };
}
