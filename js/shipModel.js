import { createRamShip } from './ramShipModel.js';
import * as THREE from 'three';
import { RAM, WEEKLY, WEATHER, SAIL, SHIP as S } from './config.js';

const materials=new Map();
function material(color,double=false,metalness=0) {
  const key=`${color}/${double}/${metalness}`;
  if(!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({
    color,metalness,flatShading:true,side:double?THREE.DoubleSide:THREE.FrontSide
  }));
  return materials.get(key);
}
const cube=new THREE.BoxGeometry();
const mastGeo=new THREE.CylinderGeometry(.075,.13,1,7);
const barrel=new THREE.CylinderGeometry(.115,.15,1,8);
const rim=new THREE.CylinderGeometry(.169,.169,1,8);
let flagMaterial;

function part(parent,geo,mat,x,y,z,sx,sy,sz) {
  const mesh=new THREE.Mesh(geo,mat);
  mesh.position.set(x,y,z);
  mesh.scale.set(sx,sy,sz);
  mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
const box=(p,c,x,y,z,sx,sy,sz)=>part(p,cube,material(c),x,y,z,sx,sy,sz);

function hullOutline(length,width) {
  return [[0,.57],[-.31,.40],[-.49,.15],[-.48,-.32],[-.33,-.50],[.33,-.50],[.48,-.32],[.49,.15],[.31,.40]]
    .map(([x,z])=>[x*width,z*length]);
}

function hullBand(parent,outline,color,bottom,top,lowerScale,upperScale,cap=false) {
  const verts=[];
  const at=(i,y,s)=>[outline[i][0]*s,y,outline[i][1]*s];
  outline.forEach((_,i)=>{
    const j=(i+1)%outline.length;
    const a=at(i,bottom,lowerScale),b=at(j,bottom,lowerScale);
    const c=at(i,top,upperScale),d=at(j,top,upperScale);
    verts.push(...a,...c,...b,...b,...c,...d);
    if(cap) verts.push(...c,0,top,0,...d);
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geometry.computeVertexNormals();
  part(parent,geometry,material(color,true),0,0,0,1,1,1);
}

function pennantMaterial() {
  if(flagMaterial) return flagMaterial;
  const canvas=document.createElement('canvas');
  canvas.width=128;
  canvas.height=80;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#332735';
  ctx.fillRect(0,0,128,80);
  ctx.strokeStyle='#fff1d5';
  ctx.lineWidth=5;
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(35,49);ctx.lineTo(79,66);ctx.moveTo(79,49);ctx.lineTo(35,66);
  ctx.stroke();
  ctx.fillStyle='#fff1d5';
  ctx.beginPath();
  ctx.ellipse(57,30,20,16,0,0,Math.PI*2);
  ctx.fill();
  ctx.fillRect(46,36,22,13);
  ctx.fillStyle='#332735';
  for(const x of [50,64]){
    ctx.beginPath();ctx.arc(x,30,4,0,Math.PI*2);ctx.fill();
  }
  ctx.fillRect(55,38,4,6);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  flagMaterial=new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,flatShading:true});
  return flagMaterial;
}

const trophyCloth=new Map();
function heraldry(color,emblem,flag){
  const key=[color,emblem,flag].join(':');
  if(trophyCloth.has(key)) return trophyCloth.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=128;canvas.height=96;
  const ctx=canvas.getContext('2d');
  const hex=value=>'#'+value.toString(16).padStart(6,'0');
  ctx.fillStyle=hex(color);
  ctx.fillRect(0,0,128,96);
  ctx.strokeStyle=hex(S.flagshipAccent);
  ctx.lineWidth=4;
  ctx.strokeRect(4,4,120,88);
  if(emblem===true||emblem==='skull'){
    ctx.strokeStyle=ctx.fillStyle=hex(S.flagshipAccent);
    ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(44,61);ctx.lineTo(84,73);ctx.moveTo(84,61);ctx.lineTo(44,73);ctx.stroke();
    ctx.beginPath();ctx.ellipse(64,43,19,16,0,0,Math.PI*2);ctx.fill();
    ctx.fillRect(53,49,22,12);
    ctx.fillStyle=hex(color);
    for(const x of [57,71]){ctx.beginPath();ctx.arc(x,43,4,0,Math.PI*2);ctx.fill();}
    ctx.fillRect(62,49,4,5);
  }
  if(emblem==='anchor'||emblem==='trident'||emblem==='crown'){
    ctx.lineWidth=7;
    ctx.lineJoin=ctx.lineCap='round';
    if(emblem==='anchor'){
      ctx.strokeStyle='#fff1cf';
      ctx.stroke(new Path2D('M73 24 A9 9 0 1 1 55 24 A9 9 0 1 1 73 24 M64 33 V79 M46 41 H82 M29 51 Q32 73 64 79 Q96 73 99 51 M25 62 L29 50 L40 57 M88 57 L99 50 L103 62'));
    }else if(emblem==='trident'){
      ctx.strokeStyle='#90efff';
      ctx.stroke(new Path2D('M64 80 V16 M56 26 L64 16 L72 26 M34 25 Q34 58 64 58 Q94 58 94 25 M27 35 L34 24 L42 35 M86 35 L94 24 L101 35'));
    }else{
      ctx.fillStyle='#ffcf53';
      ctx.fill(new Path2D('M24 27 L46 44 L64 16 L82 44 L104 27 L94 65 H34 Z M34 70 H94 V78 H34 Z'));
    }
  }
  if(flag){
    ctx.fillStyle='#56ff9d';
    ctx.beginPath();ctx.moveTo(28,70);ctx.quadraticCurveTo(17,54,48,40);
    ctx.quadraticCurveTo(62,29,61,13);ctx.quadraticCurveTo(84,27,76,46);
    ctx.quadraticCurveTo(92,43,95,32);ctx.quadraticCurveTo(117,73,70,81);
    ctx.quadraticCurveTo(39,86,28,70);ctx.fill();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.85});
  trophyCloth.set(key,mat);
  return mat;
}

function cloth(group,geometry,mat,x,y,z,width,height,flag,phase) {
  const mesh=part(group,geometry,mat,x,y,z,width,height,1);
  mesh.frustumCulled=false;
  group.userData.cloth.push({mesh,flag,phase,y,height,base:geometry.attributes.position.array.slice()});
  return mesh;
}

const staticCache=new Map();
function staticBatches(group,parts,key) {
  const cached=staticCache.get(key);
  if(cached){
    cached.users++;
    group.userData.staticBatch=cached;
    for(const [geometry,mat] of cached.meshes) part(group,geometry,mat,0,0,0,1,1,1);
    for(const {geometry} of parts.children){
      if(geometry!==cube&&geometry!==mastGeo&&geometry!==barrel&&geometry!==rim) geometry.dispose();
    }
    return;
  }
  const batch={key,users:1,meshes:[]};
  staticCache.set(key,batch);
  group.userData.staticBatch=batch;
  const batches=new Map();
  for(const mesh of parts.children) {
    mesh.updateMatrix();
    const indexed=mesh.geometry.index;
    const geo=indexed?mesh.geometry.toNonIndexed():mesh.geometry;
    const transformed=geo.clone().applyMatrix4(mesh.matrix);
    const list=batches.get(mesh.material)??[];
    batches.set(mesh.material,list);
    for(const value of transformed.attributes.position.array) list.push(value);
    transformed.dispose();
    if(indexed) geo.dispose();
    else if(geo!==cube && geo!==mastGeo && geo!==barrel && geo!==rim) geo.dispose();
  }
  for(const [mat,list] of batches) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(list,3));
    geo.computeVertexNormals();
    batch.meshes.push([geo,mat]);
    part(group,geo,mat,0,0,0,1,1,1);
  }
}

export function gunPosition(length,width,guns,index,side) {
  const z=length*(.23-.49*(index+.5)/guns);
  return [side*width*.65,z];
}

export function buildShip({tier=0,sailColor,sailAccent=S.black,hullColor,trim,guns,flag=false,whaleBone=false,weeklyFlag,plan,paint={}}) {
  const [length,width,masts,ports]=S.tiers[tier];
  // The ram keeps its own palette: every owner has the trophies that would recolour it. Only paint changes it.
  const ram=plan==='ram'?createRamShip({sailColor:paint.sail,hullColor:paint.hull,trim:paint.trim,cannons:paint.cannons}):null;
  guns??=ports;
  trim??=tier>=S.tiers.length-2?S.gold:S.trim;
  const flagship=tier===S.tiers.length-1;
  const sail=paint.sail??sailColor??(flagship?S.flagshipSail:tier>=S.tiers.length-2?S.red:S.canvas);
  const variant=(color,factor)=>color===undefined?undefined:new THREE.Color(color).multiplyScalar(factor).getHex();
  const accent=variant(paint.sail,.66)??(flagship?S.flagshipAccent:sailAccent);
  const upper=variant(paint.hull,1.35)??S.upper;
  hullColor=paint.hull??hullColor??S.hull;
  trim=paint.trim??trim;
  const cannonMaterial=material(paint.cannons??S.iron,false,paint.cannons===undefined?0:.45);
  const group=new THREE.Group(), parts=new THREE.Group();
  group.userData.cloth=[];
  if(!ram){
    const outline=hullOutline(length,width);
    hullBand(parts,outline,hullColor,-.66,.12,.68,.94);
    hullBand(parts,outline,upper,.12,.55,.94,1);
    hullBand(parts,outline,trim,.04,.13,.95,.97);
    hullBand(parts,outline,S.deck,.49,.58,.96,.98,true);
    hullBand(parts,outline,trim,.52,.64,1,1.015);
    for(const side of [-1,1]) {
      for(let i=0;i<outline.length;i++) {
        const [x,z]=outline[i], [nx,nz]=outline[(i+1)%outline.length];
        if(Math.sign(x)!==side) continue;
        const dx=nx-x,dz=nz-z;
        const rail=box(parts,trim,(x+nx)*.49,.82,(z+nz)*.49,.085,.10,Math.hypot(dx,dz));
        rail.rotation.y=Math.atan2(dx,dz);
        box(parts,trim,x*.98,.73,z*.98,.085,.26,.085);
      }
      for(let i=0;i<guns;i++){
        const [x,z]=gunPosition(length,width,guns,i,side);
        box(parts,trim,x*.67,.46,z,.17,.36,.35);
        part(parts,barrel,cannonMaterial,x*.82,.78,z,1,width*.36,1).rotation.z=-side*Math.PI/2;
        part(parts,rim,cannonMaterial,x,.78,z,1,.10,1).rotation.z=Math.PI/2;
      }
    }
    box(parts,upper,0,.74,-length*.31,width*.64,.31,length*.24);
    box(parts,trim,0,.93,-length*.32,width*.69,.09,length*.27);
    box(parts,S.deck,0,.66,length*.18,width*.34,.13,length*.18);
    box(parts,trim,0,.8,length*.57,.15,.15,length*.32).rotation.x=-.19;
  }
  if(whaleBone){
    // A vaulted skull, eye sockets, paired jawbones and three ribs per side.
    const bone=0xffe3b3,z=ram?1.53:length*.53,k=width*.32;
    part(parts,new THREE.IcosahedronGeometry(),material(bone),0,.85,z,k*.55,k*.5,k*.84);
    for(const side of [-1,1]){
      box(parts,S.black,side*k*.45,.9,z,k*.12,k*.19,k*.22);
      box(parts,bone,side*k*.29,.66,z+k*.38,k*.12,k*.13,k*1.32).rotation.y=-side*.29;
      for(let i=0;i<3;i++){
        box(parts,bone,side*k*(.42-i*.09),.81,z-k*(.38+i*.23),k*.105,k*(.78-i*.1),k*.12).rotation.z=-side*.54;
      }
    }
  }
  let peak=ram?3.48:0;
  for(let i=0;!ram&&i<masts;i++){
    const z=masts===1?length*.03:length*(.31-i*.31);
    const h=width*(i===0?1.65:1.46);
    part(parts,mastGeo,material(trim),0,h*.53+.53,z,1,h,1);
    if(plan==='sloop'||plan==='schooner'||(plan==='frigate'&&i===2)){
      const span=Math.min(length*.39,width*1.25), centre=z-span*.42;
      box(parts,trim,0,h*.43+.53,centre,.085,.085,span);
      box(parts,trim,0,h*.89+.53,z-span*.22,.085,.085,span*.59).rotation.x=-.27;
      const sailMesh=cloth(group,new THREE.PlaneGeometry(1,1,...S.sailGrid),material(i===1?accent:sail,true),
        0,h*.65+.53,centre,span,h*.47,false,i);
      sailMesh.rotation.y=Math.PI/2;
      const pos=sailMesh.geometry.attributes.position;
      for(let v=0;v<pos.count;v++){
        const x=pos.getX(v)*(1-.38*(pos.getY(v)+.5))-.12*(pos.getY(v)+.5);
        pos.setX(v,x);
        group.userData.cloth.at(-1).base[v*3]=x;
      }
      if(i===0) peak=h+.62;
      continue;
    }
    box(parts,trim,0,h*.91+.52,z,width*.96,.095,.095);
    const primary=!flagship&&tier>=S.tiers.length-2&&i===1?accent:sail;
    cloth(group,new THREE.PlaneGeometry(1,1,...S.sailGrid),flagship?heraldry(sail,i===1,false):material(primary,true),0,h*.66+.54,z+.08,width*.87,h*.49,false,i);
    if(masts>1) {
      const top=primary===accent?sail:accent;
      box(parts,trim,0,h*1.08+.57,z,width*.62,.075,.08);
      cloth(group,new THREE.PlaneGeometry(1,1,...S.sailGrid),flagship?heraldry(sail,false,false):material(top,true),0,h*.99+.57,z+.09,width*.56,h*.21,false,i+.5);
    }
    if(i===0) peak=h*(masts>1?1.08:1)+.62;
  }
  const weekly=WEEKLY.flags.find(item=>item.id===weeklyFlag);
  const flagZ=ram?-2.22:masts===1?length*.03:length*.31;
  if(!ram||weekly||flag){
    part(parts,mastGeo,material(trim),0,peak+.23,flagZ,.45,.63,.45);
    cloth(group,new THREE.PlaneGeometry(1,1,...S.flagGrid),weekly?heraldry(weekly.color,weekly.id,false):flag?heraldry(paint.trim??0x132b25,false,true):paint.trim===undefined?pennantMaterial():heraldry(paint.trim,true,false),.47,peak+.38,flagZ,.94,.53,true,0);
  }
  staticBatches(group,parts,JSON.stringify([tier,plan,guns,hullColor,upper,trim,paint.cannons,flag,whaleBone,!!ram&&!!weekly]));
  const lamp=new THREE.MeshStandardMaterial({color:S.gold,emissive:WEATHER.lanternColor,emissiveIntensity:0});
  const lantern=part(group,cube,lamp,0,.89,-length*.42,.22,.28,.22);
  group.userData.lanternMesh=lantern;
  group.userData.lantern=night=>{
    lantern.visible=night>0;
    lamp.emissiveIntensity=night*WEATHER.lanternPower;
  };
  group.userData.height=peak+.6;
  if(ram){
    const fittings=new THREE.Group();
    fittings.add(...group.children);
    ram.body.add(fittings);
    group.add(ram.root);
    group.userData.ram=ram;
    ram.fittings=fittings;
  }
  return group;
}

export function update(group,t,furl=1,ship) {
  const ram=group.userData.ram;
  if(ram){
    const p=(t-(ship?.ramAt??-Infinity))/RAM.animation;
    const charging=ship&&Math.hypot(ship.vx,ship.vz)>=ship.stats.speed*RAM.threshold;
    ram.update(p<1?'ram':charging?'charge':'sail',t,p<1?p:.5,furl,ship?.ramFlash,ship?.ramFeel);
    ram.ready(!!ship?.isPlayer&&!ship.critical&&t>=(ship.ramAt??-Infinity)+RAM.cooldown);
  }
  for(const {mesh,flag,phase,y:centre,height,base} of group.userData.cloth){
    if(!flag){
      mesh.scale.y=height*furl;
      mesh.position.y=centre+height*(1-furl)/2;
    }
    const attr=mesh.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      const x=base[i*3], y=base[i*3+1];
      const bend=flag?(x+.5)*S.flagMotion*Math.sin(t*7-x*9):
        (SAIL.furledBillow+(1-SAIL.furledBillow)*furl)*(1-4*x*x)*(S.sailBend+S.sailMotion*Math.sin(t*3.4+phase+y*3));
      attr.setZ(i,bend);
    }
    attr.needsUpdate=true;
  }
}

export function disposeShip(group) {
  for(const {mesh} of group.userData.cloth) mesh.geometry.dispose();
  const ram=group.userData.ram;
  if(ram){
    ram.fittings.removeFromParent();
    ram.dispose();
  }
  const batch=group.userData.staticBatch;
  if(--batch.users===0){
    staticCache.delete(batch.key);
    for(const [geometry] of batch.meshes) geometry.dispose();
  }
  group.userData.lanternMesh?.material.dispose();
}

export function buildAnchor(model,length) {
  const rig=new THREE.Group(), hook=new THREE.Group();
  rig.position.set(0,.69,length*.59);
  model.add(rig);
  rig.add(hook);
  const iron=new THREE.MeshStandardMaterial({color:S.iron,metalness:.6,roughness:.5,transparent:true,opacity:SAIL.anchorOpacity,depthTest:false,depthWrite:false});
  const bar=new THREE.BoxGeometry(1,1,1);
  function piece(x,y,w,h,angle=0){
    const mesh=new THREE.Mesh(bar,iron);
    mesh.position.set(x,y,0);
    mesh.scale.set(w,h,.07);
    mesh.rotation.z=angle;
    hook.add(mesh);
  }
  piece(0,-.23,.075,.42);
  piece(0,-.13,.30,.065);
  piece(0,-.42,.30,.065);
  piece(-.16,-.36,.075,.18,-.55);
  piece(.16,-.36,.075,.18,.55);
  const ringGeometry=new THREE.TorusGeometry(.068,.023,5,10);
  hook.add(new THREE.Mesh(ringGeometry,iron));
  const chainGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
  const chainMaterial=new THREE.LineBasicMaterial({color:S.iron,transparent:true,opacity:SAIL.anchorOpacity,depthTest:false,depthWrite:false});
  rig.add(new THREE.Line(chainGeometry,chainMaterial));
  rig.visible=false;
  return {
    update(amount){
      rig.visible=amount>SAIL.anchorStow;
      hook.position.set(0,-amount*SAIL.anchorDrop,0);
      const points=chainGeometry.attributes.position;
      points.setY(1,hook.position.y);
      points.needsUpdate=true;
      chainGeometry.computeBoundingSphere();
    },
    dispose(){
      model.remove(rig);
      for(const resource of [bar,iron,ringGeometry,chainGeometry,chainMaterial]) resource.dispose();
    }
  };
}
