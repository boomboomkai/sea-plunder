import { assisted, palette } from './colors.js';
import * as THREE from 'three';

const TAU=2*Math.PI;
const RINGS=16, SIDES=9, SUCKERS=8;
const up=new THREE.Vector3(0,1,0);

const coolSkin=new THREE.Color(0x17536c),belly=new THREE.Color(0x64a8a3);

export function armGeometry(){
  const geometry=new THREE.BufferGeometry();
  const positions=new THREE.BufferAttribute(new Float32Array(RINGS*SIDES*3),3).setUsage(THREE.DynamicDrawUsage);
  const normals=new THREE.BufferAttribute(new Float32Array(RINGS*SIDES*3),3).setUsage(THREE.DynamicDrawUsage);
  const colors=new Float32Array(RINGS*SIDES*3), indices=[];
  for(let ring=0;ring<RINGS;ring++){
    for(let j=0;j<SIDES;j++){
      const i=ring*SIDES+j,next=ring*SIDES+(j+1)%SIDES;
      coolSkin.clone().lerp(belly,Math.max(0,Math.cos(j*TAU/SIDES))**2).toArray(colors,i*3);
      if(ring<RINGS-1) indices.push(i,i+SIDES,next,next,i+SIDES,next+SIDES);
    }
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return {geometry,positions,normals};
}

export function createSovereign(model,world,arms,prepared=[],parent=world){
  const mantle=new THREE.Group();
  model.add(mantle);
  const smooth=new THREE.IcosahedronGeometry(1,3);
  const low=new THREE.IcosahedronGeometry(1,1);
  const branch=new THREE.CylinderGeometry(.35,1,1,6);
  const cup=new THREE.TorusGeometry(1,.28,5,9).rotateX(-Math.PI/2);
  const skin=new THREE.MeshStandardMaterial({color:0x104c60,roughness:.66});
  const underside=new THREE.MeshStandardMaterial({color:0x559f9d,roughness:.72});
  const limb=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68});
  const gold=new THREE.MeshStandardMaterial({color:0xf1ad3a,metalness:.27,roughness:.4});
  const glow=new THREE.MeshBasicMaterial({color:0x64fff3});
  const blaze=new THREE.MeshBasicMaterial({color:0xff6327});
  const socket=new THREE.MeshBasicMaterial({color:0x082335});
  const dummy=new THREE.Object3D();
  const direction=new THREE.Vector3(),center=new THREE.Vector3(),tangent=new THREE.Vector3();
  const side=new THREE.Vector3(),normal=new THREE.Vector3(),point=new THREE.Vector3();
  const origin=new THREE.Vector3(),tip=new THREE.Vector3();

  function ellipsoid(geometry,material,x,y,z,sx,sy,sz){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    mantle.add(mesh);
    return mesh;
  }
  function instances(parent,geometry,material,count){
    const batch=new THREE.InstancedMesh(geometry,material,count);
    parent.add(batch);
    return batch;
  }
  function between(batch,i,from,to,radius){
    direction.subVectors(to,from);
    dummy.position.copy(from).lerp(to,.5);
    dummy.quaternion.setFromUnitVectors(up,point.copy(direction).normalize());
    dummy.scale.set(radius,direction.length(),radius);
    dummy.updateMatrix();
    batch.setMatrixAt(i,dummy.matrix);
  }

  ellipsoid(smooth,skin,0,5.2,0,6.8,7.7,5.6);
  ellipsoid(smooth,underside,0,3.15,3.15,4.8,4.1,3.2);
  for(const sign of [-1,1]){
    const brow=ellipsoid(low,skin,sign*2.5,6.95,4.25,2.6,1.3,1.65);
    brow.rotation.z=sign*.24;
    ellipsoid(low,socket,sign*2.5,6.1,4.87,1.42,.87,.92).rotation.z=sign*.22;
    ellipsoid(low,glow,sign*2.5,6.14,5.52,1.05,.43,.35).rotation.z=sign*.22;
  }

  const crown=instances(mantle,branch,gold,36);
  let index=0;
  for(let i=0;i<9;i++){
    const angle=i*TAU/9,x=Math.sin(angle),z=Math.cos(angle);
    const height=2.4+(1+z)*1.35+(i%2)*.5;
    origin.set(3.25*x,10.8,2.6*z);
    tip.set(4.45*x,10.8+height*.57,3.52*z);
    between(crown,index++,origin,tip,.72);
    origin.copy(tip).add(new THREE.Vector3(x*.35,height*.48,z*.35));
    between(crown,index++,tip,origin,.49);
    for(const fork of [-1,1]){
      origin.set(tip.x+x*.5+z*fork*.84,tip.y+height*.32,tip.z+z*.5-x*fork*.84);
      between(crown,index++,tip,origin,.34);
    }
  }
  crown.instanceMatrix.needsUpdate=true;

  function surface(out,latitude,angle,lift){
    const width=Math.cos(latitude);
    return out.set(Math.sin(angle)*width*(6.8+lift),5.2+Math.sin(latitude)*(7.7+lift),
      Math.cos(angle)*width*(5.6+lift));
  }
  const spots=instances(mantle,low,glow,44);
  for(let i=0;i<44;i++){
    const angle=i*2.4,latitude=-.21+(i%7)*.166;
    surface(dummy.position,latitude,angle,.1);
    dummy.quaternion.identity();
    dummy.scale.setScalar(.13+.13*(.5+.5*Math.sin(i*6.3)));
    dummy.updateMatrix();
    spots.setMatrixAt(i,dummy.matrix);
  }
  spots.instanceMatrix.needsUpdate=true;

  const veins=instances(mantle,branch,blaze,96);
  index=0;
  for(let i=0;i<12;i++){
    for(let j=0;j<8;j++){
      const angle=k=>i*TAU/12+Math.sin(k*1.6+i)*.09+k*.045;
      surface(origin,-.24+j*.128,angle(j),.12);
      surface(tip,-.24+(j+1)*.128,angle(j+1),.12);
      between(veins,index++,origin,tip,.085);
    }
  }
  veins.instanceMatrix.needsUpdate=true;
  veins.visible=false;
  let alternate=false;

  const suckers=instances(parent,cup,underside,arms.length*SUCKERS*2);
  suckers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  suckers.frustumCulled=false;
  const geometries=arms.map(arm=>{
    const {geometry,positions,normals}=prepared.shift()??armGeometry();
    const mesh=new THREE.Mesh(geometry,limb);
    mesh.frustumCulled=false;
    arm.root.add(mesh);
    return {geometry,positions,normals};
  });

  function update(t,age,phase,phaseAge,hazards){
    mantle.position.y=-9*Math.exp(-age*3)+Math.sin(t*1.7)*.32;
    mantle.rotation.z=Math.sin(t*1.3)*.035;
    const enraged=phase===2;
    if(enraged!==veins.visible||alternate!==assisted){
      alternate=assisted;
      veins.visible=enraged;
      skin.color.setHex(enraged?0x142f47:0x104c60);
      glow.color.setHex(assisted?(enraged?palette.warning:palette.shield):(enraged?0xffb655:0x64fff3));
    }
    if(assisted) blaze.color.setHex(palette.warning).multiplyScalar(.85+.15*Math.sin(t*8));
    else blaze.color.setRGB(1,.13+.13*(.5+.5*Math.sin(t*8)),.025);
    suckers.count=0;
    for(let i=0;i<arms.length;i++){
      const arm=arms[i],{positions,normals}=geometries[i];
      const sink=enraged?Math.min(1,phaseAge*1.7):0;
      arm.root.visible=arm.deadAt===null&&sink<1;
      if(!arm.root.visible) continue;
      const slam=hazards.find(h=>h.owner===arm);
      const windup=slam?THREE.MathUtils.clamp((t-slam.start)/(slam.end-slam.start),0,1):0;
      const strike=THREE.MathUtils.smoothstep(windup,.48,1);
      const lift=Math.sin(Math.min(1,windup/.8)*Math.PI);
      const sway=Math.sin(t*1.8+arm.angle);
      const bendX=-Math.sin(arm.angle)*3+Math.cos(arm.angle)*sway*2;
      const bendZ=-Math.cos(arm.angle)*3-Math.sin(arm.angle)*sway*2;
      const reachX=slam?(slam.x-arm.x)*strike:0,reachZ=slam?(slam.z-arm.z)*strike:0;
      const arch=12+5*lift;
      const tipHeight=(9+sway)*(1-strike)-1.2*strike;

      for(let ring=0;ring<RINGS;ring++){
        const f=ring/(RINGS-1);
        const radius=2.05*(1-f)**.74+.045;
        const bend=f*f, reach=bend*f;
        center.set(bendX*bend*(1-strike)+reachX*reach,
          -.85+arch*f*(1-f)*(1+.95*strike)+tipHeight*f-14*sink-8*Math.exp(-age*3),
          bendZ*bend*(1-strike)+reachZ*reach);
        tangent.set(2*f*bendX*(1-strike)+3*bend*reachX,
          arch*(1-2*f)*(1+.95*strike)+tipHeight,
          2*f*bendZ*(1-strike)+3*bend*reachZ).normalize();
        side.set(-Math.cos(arm.angle),0,Math.sin(arm.angle));
        normal.crossVectors(tangent,side).normalize();
        side.crossVectors(normal,tangent).normalize();
        for(let j=0;j<SIDES;j++){
          const angle=j*TAU/SIDES,k=ring*SIDES+j;
          direction.copy(normal).multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle));
          point.copy(center).addScaledVector(direction,radius);
          positions.setXYZ(k,point.x,point.y,point.z);
          normals.setXYZ(k,direction.x,direction.y,direction.z);
        }
        if(ring>2&&ring<=SUCKERS+2){
          for(const offset of [-.48,.48]){
            direction.copy(normal).multiplyScalar(Math.cos(offset)).addScaledVector(side,Math.sin(offset));
            dummy.position.copy(center).addScaledVector(direction,radius*.98);
            dummy.position.x+=arm.x-world.position.x;
            dummy.position.z+=arm.z-world.position.z;
            dummy.quaternion.setFromUnitVectors(up,direction);
            dummy.scale.set(radius*.32,radius*.25,radius*.38);
            dummy.updateMatrix();
            suckers.setMatrixAt(suckers.count++,dummy.matrix);
          }
        }
      }
      positions.needsUpdate=normals.needsUpdate=true;
    }
    suckers.instanceMatrix.needsUpdate=true;
  }
  return {
    update,
    dispose(){
      for(const batch of [crown,spots,veins,suckers]) batch.dispose();
      for(const {geometry} of geometries) geometry.dispose();
      for(const geometry of [smooth,low,branch,cup]) geometry.dispose();
      for(const material of [skin,underside,limb,gold,glow,blaze,socket]) material.dispose();
    }
  };
}
