import * as THREE from 'three';
import { WEATHER, SHIP as S } from './config.js';

const materials=new Map();
function material(color,double=false) {
  const key=`${color}/${double}`;
  if(!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({
    color,flatShading:true,side:double?THREE.DoubleSide:THREE.FrontSide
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
  if(emblem){
    ctx.strokeStyle=ctx.fillStyle=hex(S.flagshipAccent);
    ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(44,61);ctx.lineTo(84,73);ctx.moveTo(84,61);ctx.lineTo(44,73);ctx.stroke();
    ctx.beginPath();ctx.ellipse(64,43,19,16,0,0,Math.PI*2);ctx.fill();
    ctx.fillRect(53,49,22,12);
    ctx.fillStyle=hex(color);
    for(const x of [57,71]){ctx.beginPath();ctx.arc(x,43,4,0,Math.PI*2);ctx.fill();}
    ctx.fillRect(62,49,4,5);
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
  group.userData.cloth.push({mesh,flag,phase,base:geometry.attributes.position.array.slice()});
}

function staticBatches(group,parts) {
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
    part(group,geo,mat,0,0,0,1,1,1);
  }
}

export function gunPosition(length,width,guns,index,side) {
  const z=length*(.23-.49*(index+.5)/guns);
  return [side*width*.65,z];
}

export function buildShip({tier=0,sailColor,sailAccent=S.black,hullColor=S.hull,trim,guns,flag=false}) {
  const [length,width,masts,ports]=S.tiers[tier];
  guns??=ports;
  trim??=tier>=S.tiers.length-2?S.gold:S.trim;
  const flagship=tier===S.tiers.length-1;
  const sail=sailColor??(flagship?S.flagshipSail:tier>=S.tiers.length-2?S.red:S.canvas);
  const accent=flagship?S.flagshipAccent:sailAccent;
  const group=new THREE.Group(), parts=new THREE.Group();
  group.userData.cloth=[];
  const outline=hullOutline(length,width);
  hullBand(parts,outline,hullColor,-.66,.12,.68,.94);
  hullBand(parts,outline,S.upper,.12,.55,.94,1);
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
      part(parts,barrel,material(S.iron),x*.82,.78,z,1,width*.36,1).rotation.z=-side*Math.PI/2;
      part(parts,rim,material(S.iron),x,.78,z,1,.10,1).rotation.z=Math.PI/2;
    }
  }
  box(parts,S.upper,0,.74,-length*.31,width*.64,.31,length*.24);
  box(parts,trim,0,.93,-length*.32,width*.69,.09,length*.27);
  box(parts,S.deck,0,.66,length*.18,width*.34,.13,length*.18);
  box(parts,trim,0,.8,length*.57,.15,.15,length*.32).rotation.x=-.19;
  let peak=0;
  for(let i=0;i<masts;i++){
    const z=masts===1?length*.03:length*(.31-i*.31);
    const h=width*(i===0?1.65:1.46);
    part(parts,mastGeo,material(trim),0,h*.53+.53,z,1,h,1);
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
  const flagZ=masts===1?length*.03:length*.31;
  part(parts,mastGeo,material(trim),0,peak+.23,flagZ,.45,.63,.45);
  cloth(group,new THREE.PlaneGeometry(1,1,...S.flagGrid),flag?heraldry(0x132b25,false,true):pennantMaterial(),.47,peak+.38,flagZ,.94,.53,true,0);
  staticBatches(group,parts);
  const lamp=new THREE.MeshStandardMaterial({color:S.gold,emissive:WEATHER.lanternColor,emissiveIntensity:0});
  const lantern=part(group,cube,lamp,0,.89,-length*.42,.22,.28,.22);
  group.userData.lanternMesh=lantern;
  group.userData.lantern=night=>{
    lantern.visible=night>0;
    lamp.emissiveIntensity=night*WEATHER.lanternPower;
  };
  group.userData.height=peak+.6;
  return group;
}

export function update(group,t) {
  for(const {mesh,flag,phase,base} of group.userData.cloth){
    const attr=mesh.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
      const x=base[i*3], y=base[i*3+1];
      const bend=flag?(x+.5)*S.flagMotion*Math.sin(t*7-x*9):
        (1-4*x*x)*(S.sailBend+S.sailMotion*Math.sin(t*3.4+phase+y*3));
      attr.setZ(i,bend);
    }
    attr.needsUpdate=true;
  }
}

export function disposeShip(group) {
  for(const mesh of group.children) if(mesh!==group.userData.lanternMesh) mesh.geometry.dispose();
  group.userData.lanternMesh?.material.dispose();
}
