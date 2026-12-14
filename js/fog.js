// Grey drifting fog over sea zones the player has not unlocked yet.
// One ring of fog starts at the edge of the last unlocked zone; when a gate
// opens, its inner edge rolls outward to the next zone boundary.
import * as THREE from 'three';
import { ENEMIES, WORLD, unlockedZoneIndex } from './config.js';

const FOG = { height: [2.2, 6.5], soft: 26, speed: .35, ease: .9, color: 0xd4d8da, dark: 0x7d868b, opacity: [.9, .6] };

const vertex = `
varying vec2 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const fragment = `
uniform float uInner, uSoft, uTime, uOpacity, uSeed, uFade;
uniform vec3 uColor, uDark;
varying vec2 vWorld;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = .5; for(int i = 0; i < FOG_OCTAVES; i++){ v += a * noise(p); p *= 2.03; a *= .5; } return v; }
void main(){
  float r = length(vWorld);
  vec2 p = vWorld * .028 + vec2(uTime * .6 + uSeed, -uTime * .35);
  float n = fbm(p) * .65 + fbm(p * 2.4 - uTime * .4) * .35;
  float edge = smoothstep(uInner - uSoft * .25, uInner + uSoft, r + (n - .5) * uSoft * 1.3);
  float a = edge * clamp(.7 + n * .5, 0.0, 1.0) * uOpacity * uFade;
  if(a < .01) discard;
  gl_FragColor = vec4(mix(uDark, uColor, smoothstep(.25, .8, n)), a);
  #include <colorspace_fragment>
}`;

export function createFog(scene, data) {
  const target = () => {
    const open = unlockedZoneIndex(data.unlocked);
    return open < ENEMIES.gates.length ? ENEMIES.zones[open].max : WORLD.edge + 120;
  };
  let inner = target();
  const layers = FOG.height.map((y, i) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
      defines: { FOG_OCTAVES: 4 },
      uniforms: {
        uInner: { value: inner }, uSoft: { value: FOG.soft }, uTime: { value: 0 }, uSeed: { value: i * 17.3 },
        uOpacity: { value: FOG.opacity[i] }, uFade: { value: 1 },
        uColor: { value: new THREE.Color(FOG.color) }, uDark: { value: new THREE.Color(FOG.dark) }
      }
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(ENEMIES.zones[0].max - FOG.soft, WORLD.edge + 260, 160, 1), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.renderOrder = 40 + i;
    scene.add(mesh);
    return mesh;
  });
  let fade = 1;
  let lowQuality = false;
  const [lower, upper] = layers;
  return {
    setLowQuality(value) {
      if (value === lowQuality) return;
      lowQuality = value;
      lower.material.defines.FOG_OCTAVES = value ? 2 : 4;
      lower.material.needsUpdate = true;
      upper.visible = !value && lower.visible;
    },
    step(now, dt, hidden = false) {
      const goal = target();
      inner += (goal - inner) * Math.min(1, dt * FOG.ease);
      fade += ((hidden ? 0 : 1) - fade) * Math.min(1, dt * 3);
      for (const mesh of layers) {
        const u = mesh.material.uniforms;
        u.uInner.value = inner;
        u.uTime.value = now * FOG.speed * .05;
        u.uFade.value = fade;
        mesh.visible = (mesh !== upper || !lowQuality) && fade > .01 && inner < WORLD.edge + 100;
      }
    }
  };
}
