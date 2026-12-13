
import * as THREE from 'three';
import { PORT, TUTORIAL, TUTORIAL_GUIDE as G } from './config.js';
import { canAffordUpgrade } from './economy.js';
import { waveHeight } from './ocean.js';

export function createTutorial(scene,player,data,enemies,economy){
  const material=new THREE.MeshBasicMaterial({color:0xffdc70,side:THREE.DoubleSide,transparent:true,depthWrite:false});
  const ring=new THREE.Mesh(new THREE.RingGeometry(.87,1,48),material);
  ring.rotation.x=-Math.PI/2;
  const arrow=new THREE.Mesh(new THREE.ConeGeometry(.8,2.25,4),material);
  arrow.rotation.z=Math.PI;
  scene.add(ring,arrow);
  const point=new THREE.Vector3();
  const guide=new THREE.Vector3();
  const unload={x:PORT.unload[0],z:PORT.unload[1]};

  function merchant(board){
    let nearest=null,range=Infinity;
    for(const ai of enemies.brains){
      const {ship,type}=ai;
      if(type!=='merchant'||ship.deadAt!==null||board!==ship.disabled) continue;
      const d=Math.hypot(ship.x-player.x,ship.z-player.z);
      if(d<range){range=d;nearest=ship;}
    }
    return nearest;
  }
  return {
    merchant,
    render(t,camera,visible){
      ring.visible=arrow.visible=false;
      if(!visible||player.deadAt!==null) return;
      const stage=data.tutorial;
      const earning=stage===TUTORIAL.upgrade&&!canAffordUpgrade(data);
      const target=stage===TUTORIAL.sail||(earning&&!data.cargo.length)?economy.nearestPickup(t):
        stage===TUTORIAL.combat?merchant(false):
        stage===TUTORIAL.board?merchant(true):
        stage===TUTORIAL.unload||earning?unload:null;
      if(!target) return;
      const {x,z}=target,y=waveHeight(x,z,t)+.23;
      const pulse=Math.sin(t*G.pulse);
      material.opacity=.73+.24*pulse;
      ring.visible=true;
      ring.position.set(x,y,z);
      ring.scale.setScalar((target===unload?PORT.radius:(target.radius??G.ring))*(1+.13*pulse));
      point.set(x,y+G.height,z).project(camera);
      arrow.visible=true;
      arrow.rotation.set(0,0,Math.PI);
      arrow.position.set(x,y+G.height+pulse*.65,z);
      if(Math.abs(point.x)>G.edgeInset||Math.abs(point.y)>G.edgeInset||point.z>1||point.z< -1){
        guide.set(x-player.x,0,z-player.z).normalize();
        arrow.position.set(player.x+guide.x*7,2.1+pulse*.4,player.z+guide.z*7);
        arrow.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP,guide);
      }
    }
  };
}
