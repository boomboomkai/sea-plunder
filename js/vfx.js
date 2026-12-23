import * as THREE from 'three';
import { viewport } from './viewport.js';
import { FX as F, FEEL, TAU } from './config.js';
import { waveHeight } from './ocean.js';

const temp=new THREE.Object3D();
const noColor=new THREE.Color();
const point=new THREE.Vector3();
const screen=[0,0],offset=[0,0,0];

export function spriteIcon(name,className=''){
  return '<svg class="icon '+className+'" aria-hidden="true"><use href="#sp-'+name+'"/></svg>';
}

export function screenPosition(camera,x,y,z) {
  point.set(x,y,z).project(camera);
  if(point.z>1||point.z< -1||Math.abs(point.x)>1.15||Math.abs(point.y)>1.15) return null;
  screen[0]=(point.x+1)*viewport.width/2;
  screen[1]=(1-point.y)*viewport.height/2;
  return screen;
}

// Rectangles of visible HUD pieces in game coordinates; navigation.js keeps them current.
export const hudObstacles=[];
const LABEL={halfWidth:44,height:36,pad:4,reach:90};

// Moves a name plate out from behind the HUD when a free spot is close by.
export function labelPosition(p){
  const {halfWidth:w,height:h,pad,reach}=LABEL,[x0,y0]=p;
  let x=x0,y=y0;
  const covered=()=>hudObstacles.find(o=>x+w>o.l&&x-w<o.r&&y>o.t&&y-h<o.b);
  for(let pass=0;pass<3;pass++){
    const o=covered();
    if(!o) break;
    let best=Infinity,bx=x,by=y;
    for(const [nx,ny] of [[x,o.b+pad+h],[x,o.t-pad],[o.l-pad-w,y],[o.r+pad+w,y]]){
      const d=Math.hypot(nx-x0,ny-y0);
      if(d>=best||nx<w||nx>viewport.width-w||ny<h||ny>viewport.height) continue;
      best=d;bx=nx;by=ny;
    }
    if(best>reach) return p;
    x=bx;y=by;
  }
  if(!covered()){p[0]=x;p[1]=y;}
  return p;
}

export function createVfx(scene,overlay,feel=()=>true) {
  const particles=Array.from({length:F.pool},()=>({life:0}));
  const geometries={cloud:new THREE.IcosahedronGeometry(1,0),spark:new THREE.OctahedronGeometry(),wood:new THREE.BoxGeometry(.48,1.48,.37),coin:new THREE.CylinderGeometry(.68,.68,.22,10)};
  const batches={};
  for(const [name,geometry] of Object.entries(geometries)){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial(),F.pool);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.setColorAt(0,noColor);
    scene.add(mesh);
    batches[name]=mesh;
  }
  const mistGeometry=geometries.cloud.clone();
  const opacity=new THREE.InstancedBufferAttribute(new Float32Array(F.pool),1).setUsage(THREE.DynamicDrawUsage);
  mistGeometry.setAttribute('particleOpacity',opacity);
  const mistMaterial=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false});
  mistMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float particleOpacity; varying float vParticleOpacity;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvParticleOpacity = particleOpacity;');
    shader.fragmentShader='varying float vParticleOpacity;\n'+
      shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a *= vParticleOpacity;');
  };
  const mist=new THREE.InstancedMesh(mistGeometry,mistMaterial,F.pool);
  mist.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mist.frustumCulled=false;
  mist.setColorAt(0,noColor);
  scene.add(mist);
  const meshes=[...Object.values(batches),mist];
  const colors=Object.fromEntries(Object.entries(F.groups).map(([key,style])=>[key,new THREE.Color(style.color)]));
  const numbers=Array.from({length:F.damagePool},()=>{
    const el=document.createElement('div');
    el.className='damage';
    el.hidden=true;
    el.innerHTML=spriteIcon('coin','damage-coin')+'<span></span>';
    overlay.append(el);
    return {el,text:el.lastElementChild,life:0};
  });
  let cursor=0, numberCursor=0, trauma=0, density=1;
  const flashes=new Map();
  const kick=new THREE.Vector2();
  let kickTime=0;
  const damagePuffs=new WeakMap();
  return {
    recoil(side,heading){
      if(!feel()) return;
      kick.set(-side*Math.cos(heading),side*Math.sin(heading));
      kickTime=FEEL.recoilTime;
    },
    flash(ship){
      if(feel()&&ship.tintMaterials) flashes.set(ship,performance.now()/1000);
    },
    setDensity(value){density=value;},
    shipDamage(ship,t){
      if(ship.hp>=ship.stats.hp*.5||t<(damagePuffs.get(ship)??-Infinity)) return;
      const y=ship.root.position.y+ship.width*.65;
      damagePuffs.set(ship,t+(ship.critical ? .16 : .36));
      this.emit(ship.critical?'hullSmoke':'smoke',ship.x,y,ship.z,1,ship.critical?1:.45,ship);
      if(ship.critical) this.emit('fire',ship.x,y,ship.z,1,.3,ship);
    },
    emit(key,x,y,z,guns=1,burst=1,ship=null){
      const spec=F.groups[key];
      for(let i=0;i<Math.max(1,Math.round(spec.count*density*burst/guns));i++){
        const p=particles[cursor++%particles.length];
        const a=Math.random()*TAU;
        const speed=spec.speed*(.35+Math.random()*.65);
        const life=spec.life*(.68+Math.random()*.32);
        Object.assign(p,{
          spec,color:colors[key],life,total:life,ship,instance:ship?.instance,heavy:ship?.critical,
          x:x+Math.cos(a)*spec.spread*Math.random(),y,z:z+Math.sin(a)*spec.spread*Math.random(),
          vx:Math.cos(a)*speed,vz:Math.sin(a)*speed,vy:spec.rise*(.48+Math.random()*.52),
          size:spec.size*(.6+Math.random()*.65),angle:a
        });
      }
    },
    damage(ship,value,kind){
      const n=numbers[numberCursor++%numbers.length];
      Object.assign(n,{x:ship.x,y:ship.root.position.y+(ship.width??0)+.9,z:ship.z,life:F.damageLife,kind});
      const amount=kind==='armored'?Number(value.toFixed(1)):Math.ceil(value);
      n.text.textContent=`${kind==='loot'?'+':'−'}${amount}`;
      n.el.classList.toggle('loot',kind==='loot');
      n.el.classList.toggle('critical',kind==='critical');
      n.el.classList.toggle('armored',kind==='armored');
      n.el.style.setProperty('--hit-scale',kind==='loot'?1:Math.min(1.45,1+Math.max(0,value-20)/100));
      n.el.classList.toggle('hurt',!!ship.isPlayer);
    },
    shake(amount){if(feel()) trauma=Math.max(trauma,amount);},
    cameraOffset(t,dt){
      if(!feel()) trauma=kickTime=0;
      const amplitude=trauma;
      const recoil=FEEL.recoil*(kickTime/FEEL.recoilTime)**2;
      kickTime=Math.max(0,kickTime-dt);
      trauma=Math.max(0,trauma-dt*F.shakeHurt/F.shakeTime);
      offset[0]=Math.sin(t*F.shakeHz)*amplitude+kick.x*recoil;
      offset[1]=Math.cos(t*F.shakeHz*.81)*amplitude;
      offset[2]=kick.y*recoil;
      return offset;
    },
    update(dt,camera,real=dt){
      const time=performance.now()/1000;
      for(const [ship,start] of flashes){
        const amount=feel()?Math.max(0,1-(time-start)/FEEL.hullFlashTime):0;
        for(const material of ship.tintMaterials){
          material.emissive.set(amount>0?0xffffff:ship.style.ghost?.color??0x000000);
          material.emissiveIntensity=amount>0?FEEL.hullFlashPower*amount:ship.style.ghost?.glow??0;
        }
        if(amount===0) flashes.delete(ship);
      }
      for(const mesh of meshes) mesh.count=0;
      for(const p of particles){
        if(p.life<=0) continue;
        if(p.ship&&(p.ship.instance!==p.instance||p.ship.hp>=p.ship.stats.hp*.5||(p.heavy&&!p.ship.critical))){
          p.life=0;
          continue;
        }
        p.life-=dt;
        if(p.life<=0) continue;
        p.x+=p.vx*dt;
        p.z+=p.vz*dt;
        p.y+=p.vy*dt;
        if(p.spec.fall) p.vy-=F.gravity*dt;
        p.angle+=dt*3.4;
        const age=1-p.life/p.total;
        const scale=p.size*(1+age*p.spec.grow)*Math.min(1,p.life/p.total*3);
        temp.position.set(p.x,p.y,p.z);
        temp.rotation.set(p.angle,p.angle*.7,p.angle*.44);
        temp.scale.setScalar(scale);
        temp.updateMatrix();
        const mesh=p.spec.opacity?mist:batches[p.spec.shape??'cloud'];
        if(mesh===mist) opacity.setX(mesh.count,p.spec.opacity*(1-age));
        mesh.setMatrixAt(mesh.count,temp.matrix);
        mesh.setColorAt(mesh.count++,p.color);
      }
      for(const mesh of meshes){
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.needsUpdate=true;
      }
      opacity.needsUpdate=true;
      for(const n of numbers){
        n.life-=real;
        const p=n.life>0&&screenPosition(camera,n.x,n.y+(1-n.life/F.damageLife)*F.damageRise,n.z);
        n.el.hidden=!p;
        if(p){
          const q=Math.max(0,1-(F.damageLife-n.life)/FEEL.damagePopTime);
          const pop=feel()?1+q*q*(FEEL.damagePopOvershoot*(1-q)-(1-FEEL.damagePopStart)*q):1;
          const scale=pop*(feel()&&n.kind==='critical'?FEEL.critScale:1);
          n.el.style.transform=`translate(${p[0]}px,${p[1]}px) translate(-50%,-50%) scale(${scale})`;
          n.el.style.opacity=Math.min(1,n.life/F.damageLife*2).toFixed(2);
        }
      }
    }
  };
}

export function createWake(scene,ship) {
  const strips=[];
  for(const side of [-1,1]) {
    const vertices=new Float32Array((F.wakePoints-1)*18);
    const opacity=new Float32Array((F.wakePoints-1)*6);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('opacityWeight',new THREE.BufferAttribute(opacity,1).setUsage(THREE.DynamicDrawUsage));
    const material=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`attribute float opacityWeight; varying float alpha;
      void main(){alpha=opacityWeight;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`varying float alpha; void main(){gl_FragColor=vec4(0.87,1.0,0.97,alpha);}`
    });
    const mesh=new THREE.Mesh(geo,material);
    mesh.frustumCulled=false;
    mesh.visible=false;
    scene.add(mesh);
    const rows=Array.from({length:F.wakePoints},()=>({x:0,z:0,nx:0,nz:0,t:0}));
    strips.push({side,geo,mesh,vertices,opacity,rows,head:0,count:0});
  }
  const triangles=[0,1,2,1,3,2];
  const corners=new Float32Array(16);
  function edge(p,sign,side,t,index){
    const age=(t-p.t)/F.wakeTime;
    const width=F.wakeWidth*(.18+age);
    const x=p.x+p.nx*(sign*width+side*age*.9),z=p.z+p.nz*(sign*width+side*age*.9);
    corners[index]=x;
    corners[index+1]=waveHeight(x,z,t)+F.wakeY;
    corners[index+2]=z;
    corners[index+3]=.55*(1-age)**2;
  }
  let next=0;
  return {
    dispose(){for(const {mesh,geo} of strips){scene.remove(mesh);geo.dispose();mesh.material.dispose();}},
    clear(){for(const s of strips){s.count=0;s.mesh.visible=false;}next=0;},
    update(t,near){
      const moving=Math.hypot(ship.vx,ship.vz)>F.wakeMinSpeed&&ship.deadAt===null&&!ship.disabled;
      const emit=near&&moving&&t>=next;
      if(emit) next=t+F.wakeStep;
      for(const strip of strips) {
        const {side,rows,geo,mesh,vertices,opacity}=strip;
        const size=rows.length;
        while(strip.count&&t-rows[(strip.head+strip.count-1)%size].t>F.wakeTime) strip.count--;
        if(emit){
          const sin=Math.sin(ship.heading),cos=Math.cos(ship.heading);
          strip.head=(strip.head+size-1)%size;
          const p=rows[strip.head];
          p.x=ship.x-sin*ship.length*.45+side*cos*ship.width*.36;
          p.z=ship.z-cos*ship.length*.45-side*sin*ship.width*.36;
          p.nx=cos;
          p.nz=-sin;
          p.t=t;
          strip.count=Math.min(size,strip.count+1);
        }
        mesh.visible=near&&strip.count>1;
        if(!mesh.visible) continue;
        let n=0;
        const first=rows[strip.head];
        edge(first,-1,side,t,0);
        edge(first,1,side,t,4);
        for(let i=1;i<strip.count;i++){
          const point=rows[(strip.head+i)%size];
          edge(point,-1,side,t,8);
          edge(point,1,side,t,12);
          for(const corner of triangles){
            const index=corner*4,k=n*3;
            vertices[k]=corners[index];
            vertices[k+1]=corners[index+1];
            vertices[k+2]=corners[index+2];
            opacity[n++]=corners[index+3];
          }
          corners.copyWithin(0,8);
        }
        geo.setDrawRange(0,n);
        geo.attributes.position.needsUpdate=geo.attributes.opacityWeight.needsUpdate=true;
      }
    }
  };
}
