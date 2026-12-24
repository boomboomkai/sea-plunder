import * as THREE from 'three';
import { WATER as W } from './config.js';

export function waveHeight(x, z, t) {
  let y=0;
  for(const [a,kx,kz,speed] of W.waves) y+=a*Math.sin(kx*x+kz*z+t*speed);
  return y;
}

export function createOcean(scene, circles) {
  const geometry = new THREE.PlaneGeometry(W.size, W.size, W.segments, W.segments);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = {
    seaTime: { value: 0 },
    weatherSwell:{value:0},
    weatherTint:{value:new THREE.Color(0xffffff)},
    seaStorm: { value: new THREE.Vector4() },
    coastlines: { value: circles.map(({x,z,r}) => new THREE.Vector3(x,z,r)) },
    deep: { value: new THREE.Color(W.deep) },
    blue: { value: new THREE.Color(W.blue) },
    shallow: { value: new THREE.Color(W.shallowColor) },
    foamColor: { value: new THREE.Color(W.foamColor) },
    coastTuning: { value: new THREE.Vector4(W.shallow, W.foam, W.foamSpeed, W.foamThreshold) }
  };
  const wave = W.waves.map(([a,x,z,s]) => `${a.toFixed(4)} * sin(dot(p, vec2(${x.toFixed(4)}, ${z.toFixed(4)})) + seaTime * ${s.toFixed(4)})`).join(' + ');
  const material = new THREE.MeshStandardMaterial({ flatShading:true, roughness:.79 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float seaTime; uniform float weatherSwell; uniform vec4 seaStorm; varying vec2 seaPoint; varying float seaHeight;
      float swell(vec2 p) { return ${wave}; }
` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      seaPoint = (modelMatrix * vec4(position, 1.0)).xz;
      seaHeight = swell(seaPoint) + weatherSwell * sin(dot(seaPoint,vec2(0.24,0.19))-seaTime*2.1);
      if(seaStorm.w == 1.0) {
        float r = length(seaPoint-seaStorm.xy) / seaStorm.z;
        float throat = 1.0-smoothstep(0.0,0.32,r);
        seaHeight = seaHeight*(1.0-0.76*throat)-9.0*throat;
      }
      transformed.y += seaHeight;
    `);
    shader.fragmentShader = `uniform float seaTime; uniform vec4 seaStorm; uniform vec3 coastlines[${circles.length}];
      uniform vec3 deep, blue, shallow, foamColor, weatherTint; uniform vec4 coastTuning;
      varying vec2 seaPoint; varying float seaHeight;
` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      float shore = coastTuning.x;
      for(int i=0; i<${circles.length}; i++) {
        vec3 coast = coastlines[i];
        shore = min(shore, length(seaPoint-coast.xy)-coast.z);
      }
      float lace = sin(seaPoint.x*${W.foamNoise.toFixed(1)} + seaPoint.y*5.0) * 0.13
                 + cos(seaPoint.y*8.0 - seaPoint.x*3.0) * 0.11;
      float crest = sin(shore*${W.bands.toFixed(2)}-seaTime*coastTuning.z+lace*2.0);
      float foam = smoothstep(coastTuning.w,1.0,crest) * (1.0-smoothstep(0.0,coastTuning.y,abs(shore)));
      float shade = smoothstep(-0.38,0.4,seaHeight);
      vec3 base = mix(deep,blue,0.38+shade*0.47);
      base = mix(base,shallow,1.0-smoothstep(-1.0,coastTuning.x,shore));
      float glint = smoothstep(0.94,1.0,sin(dot(seaPoint,vec2(1.15,0.7))+seaTime)*sin(dot(seaPoint,vec2(0.39,-1.33))));
      diffuseColor.rgb = mix(base,foamColor,max(foam,glint*${W.glint.toFixed(2)}));
      diffuseColor.rgb *= weatherTint;
      if(seaStorm.w > 0.0) {
        vec2 swirl = (seaPoint-seaStorm.xy)/seaStorm.z;
        float r = length(swirl);
        float area = 1.0-smoothstep(0.56,1.12,r);
        if(seaStorm.w == 1.0 && r < 1.12) {
          float a = atan(swirl.y,swirl.x+0.00001);
          float turbulence = sin(19.0*r-4.0*a+seaTime*2.8)*0.52;
          float coil = 5.0*a-18.0*log(r+0.28)-seaTime*2.2+turbulence;
          float strand = smoothstep(0.79,0.995,cos(coil));
          float streak = smoothstep(-0.55,0.32,sin(r*89.0+a*11.0+seaTime*5.0));
          float whitewater = strand*(0.19+0.81*streak)*area*smoothstep(0.055,0.15,r);
          float reflected = pow(0.5+0.5*cos(coil+0.6),3.0);
          vec3 current = mix(vec3(0.003,0.022,0.054),vec3(0.018,0.25,0.33),
            smoothstep(0.055,0.36,r)*(0.5+reflected*0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb,current,area);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.84,0.98,1.0),whitewater);
        } else if(seaStorm.w == 2.0) {
          diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(0.45,0.5,0.68),area*0.68);
        }
      }
    `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  const harbor=uniforms.coastlines.value[0].clone();
  return {
    mesh,
    // A race can borrow one shoreline for its own island and use other sea colours; empty arguments restore both.
    race(circle,colors=[W.deep,W.blue,W.shallowColor]){
      uniforms.coastlines.value[0].copy(circle?harbor.clone().set(circle.x,circle.z,circle.r):harbor);
      ['deep','blue','shallow'].forEach((key,i)=>uniforms[key].value.set(colors[i]));
    },
    quality(segments){
      if(mesh.geometry.parameters.widthSegments===segments) return;
      mesh.geometry.dispose();
      mesh.geometry=new THREE.PlaneGeometry(W.size,W.size,segments,segments);
      mesh.geometry.rotateX(-Math.PI/2);
    },
    update(x,z,t,storm,weather) {
      uniforms.weatherSwell.value=weather.swell;
      uniforms.weatherTint.value.copy(weather.water);
      mesh.position.set(Math.round(x/W.snap)*W.snap,0,Math.round(z/W.snap)*W.snap);
      uniforms.seaTime.value = t;
      if(storm) uniforms.seaStorm.value.set(storm.x,storm.z,storm.radius,storm.mode);
      else uniforms.seaStorm.value.w=0;
    }
  };
}
