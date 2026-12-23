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
// A tiling noise texture instead of sin() hashing in the shader: some GPUs round the hash
// differently on each side of a cell, which drew hard straight seams through the fog.
export const NOISE_CELLS = 8;
export function fogNoise(size = 256, seed = 20461) {
  const random = () => { // mulberry32
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const values = new Float32Array(size * size);
  let amplitude = .5;
  for (let cells = NOISE_CELLS; cells <= NOISE_CELLS * 8; cells *= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * cells, v = y / size * cells, i = Math.floor(u), j = Math.floor(v);
      const fx = (u - i) ** 2 * (3 - 2 * (u - i)), fy = (v - j) ** 2 * (3 - 2 * (v - j));
      const at = (a, b) => lattice[(b % cells) * cells + a % cells];
      const near = at(i, j) + (at(i + 1, j) - at(i, j)) * fx, far = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
      values[y * size + x] += amplitude * (near + (far - near) * fy);
    }
    amplitude *= .5;
  }
  return Uint8Array.from(values, value => Math.round(value * 255));
}
const fragment = `
uniform float uInner, uSoft, uTime, uOpacity, uSeed, uFade;
uniform vec3 uColor, uDark;
uniform sampler2D uNoise;
varying vec2 vWorld;
void main(){
  float r = length(vWorld);
  vec2 p = vWorld * .028 + vec2(uTime * .6 + uSeed, -uTime * .35);
  float n = texture2D(uNoise, p * NOISE_SCALE).r;
  #ifdef FOG_DETAIL
    // Rotated so the two repeats never line up into a visible pattern.
    vec2 q = mat2(.8, .6, -.6, .8) * p * 2.4 - uTime * .4;
    n = n * .65 + texture2D(uNoise, q * NOISE_SCALE).r * .35;
  #endif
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
  const noise = new THREE.DataTexture(fogNoise(), 256, 256, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  const layers = FOG.height.map((y, i) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
      defines: { FOG_DETAIL: 1, NOISE_SCALE: (1 / NOISE_CELLS).toFixed(4) },
      uniforms: {
        uNoise: { value: noise },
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
      if (value) delete lower.material.defines.FOG_DETAIL;
      else lower.material.defines.FOG_DETAIL = 1;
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
