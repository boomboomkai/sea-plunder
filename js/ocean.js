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
    shader.vertexShader = `uniform float seaTime; varying vec2 seaPoint; varying float seaHeight;
      float swell(vec2 p) { return ${wave}; }
` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      seaPoint = (modelMatrix * vec4(position, 1.0)).xz;
      seaHeight = swell(seaPoint);
      transformed.y += seaHeight;
    `);
    shader.fragmentShader = `uniform float seaTime; uniform vec3 coastlines[${circles.length}];
      uniform vec3 deep, blue, shallow, foamColor; uniform vec4 coastTuning;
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
    `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return {
    quality(segments){
      if(mesh.geometry.parameters.widthSegments===segments) return;
      mesh.geometry.dispose();
      mesh.geometry=new THREE.PlaneGeometry(W.size,W.size,segments,segments);
      mesh.geometry.rotateX(-Math.PI/2);
    },
    update(x,z,t) {
      mesh.position.set(Math.round(x/W.snap)*W.snap,0,Math.round(z/W.snap)*W.snap);
      uniforms.seaTime.value = t;
    }
  };
}
