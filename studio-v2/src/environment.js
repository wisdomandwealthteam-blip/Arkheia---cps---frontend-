import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSET_SLOTS, loadOptionalGLTF, loadOptionalHDR } from './assets.js';

/**
 * environment.js — atmospheric lighting, sky, weather moods, valley mist,
 * golden-hour sunbeams, mossy cliff ridges, shimmering water, swaying yellow
 * wildflowers, and optional environment/wildlife GLB swaps.
 *
 * All animation is requestAnimationFrame elapsed time (no timers) and scales
 * to zero with prefers-reduced-motion. Missing GLBs keep procedural fallbacks.
 */

export const DEFAULT_MOOD = 'golden-hour';

export const MOOD_PALETTES = Object.freeze({
  'golden-hour': Object.freeze({
    skyTop: 0x4f79b6, skyHorizon: 0xffc88f, sunGlow: 0xffb36b, sunColor: 0xffb36b,
    sunIntensity: 3.45, sunPosition: [-13, 15, 16], skySunDirection: [-0.68, 0.22, -0.44],
    hemiSky: 0xffdfc2, hemiGround: 0x5a4637, hemiIntensity: 1.0,
    fillColor: 0xffc796, fillIntensity: 0.42, fogColor: 0xf0cfae, fogDensity: 0.0058,
    exposure: 1.04, waterDeep: 0x2f5e70, waterShallow: 0xd9b383,
    bloom: 0.36, envIntensity: 0.5, cloudColor: 0xffd7b0, cloudOpacity: 0.72,
    sunbeamColor: 0xffd08a, sunbeamOpacity: 0.2, mistColor: 0xffe3c4, mistOpacity: 0.22,
    glowScale: 1.22,
  }),
  'soft-overcast': Object.freeze({
    skyTop: 0x7f97a8, skyHorizon: 0xd9e2df, sunGlow: 0xfff2dd, sunColor: 0xfff1dd,
    sunIntensity: 1.65, sunPosition: [10, 24, 18], skySunDirection: [-0.2, 0.6, -0.6],
    hemiSky: 0xe8eff0, hemiGround: 0x5e6d57, hemiIntensity: 1.35,
    fillColor: 0xd7e3e6, fillIntensity: 0.65, fogColor: 0xd9e4e2, fogDensity: 0.0095,
    exposure: 1.0, waterDeep: 0x2d6670, waterShallow: 0x8fbdb8,
    bloom: 0.22, envIntensity: 0.62, cloudColor: 0xf1f4f1, cloudOpacity: 0.9,
    sunbeamColor: 0xf7f4e8, sunbeamOpacity: 0.025, mistColor: 0xe8f1ef, mistOpacity: 0.34,
    glowScale: 0.95,
  }),
  'cozy-dusk': Object.freeze({
    skyTop: 0x172b4d, skyHorizon: 0xe99d7d, sunGlow: 0xffb48d, sunColor: 0xff9b78,
    sunIntensity: 1.2, sunPosition: [-16, 10, 14], skySunDirection: [-0.72, 0.07, -0.48],
    hemiSky: 0x7f9cd1, hemiGround: 0x273445, hemiIntensity: 0.8,
    fillColor: 0x8ea8df, fillIntensity: 0.4, fogColor: 0x566887, fogDensity: 0.009,
    exposure: 1.08, waterDeep: 0x16304d, waterShallow: 0x7f8fb5,
    bloom: 0.48, envIntensity: 0.45, cloudColor: 0x8b8fa8, cloudOpacity: 0.62,
    sunbeamColor: 0xffb98d, sunbeamOpacity: 0.06, mistColor: 0x9da9c4, mistOpacity: 0.26,
    glowScale: 1.58,
  }),
});

const MOOD_ALIASES = Object.freeze({
  sunlit: 'golden-hour',
  golden: 'golden-hour',
  dusk: 'cozy-dusk',
});

export function normalizeMoodId(moodId) {
  const id = MOOD_ALIASES[moodId] || moodId;
  return MOOD_PALETTES[id] ? id : DEFAULT_MOOD;
}

const COLOR_KEYS = [
  'skyTop', 'skyHorizon', 'sunGlow', 'sunColor', 'hemiSky', 'hemiGround', 'fillColor',
  'fogColor', 'waterDeep', 'waterShallow', 'cloudColor', 'sunbeamColor', 'mistColor',
];
const SCALAR_KEYS = [
  'sunIntensity', 'hemiIntensity', 'fillIntensity', 'fogDensity', 'exposure',
  'envIntensity', 'bloom', 'cloudOpacity', 'sunbeamOpacity', 'mistOpacity', 'glowScale',
];
const VECTOR_KEYS = ['sunPosition', 'skySunDirection'];
const MOOD_TRANSITION_SECONDS = 1.8;

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createMoodState(palette) {
  const colors = {};
  const scalars = {};
  const vectors = {};
  for (const key of COLOR_KEYS) colors[key] = new THREE.Color(palette[key]);
  for (const key of SCALAR_KEYS) scalars[key] = palette[key];
  for (const key of VECTOR_KEYS) vectors[key] = new THREE.Vector3().fromArray(palette[key]);
  return { colors, scalars, vectors };
}

function cloneMoodState(state) {
  const colors = {};
  const scalars = {};
  const vectors = {};
  for (const key of COLOR_KEYS) colors[key] = state.colors[key].clone();
  for (const key of SCALAR_KEYS) scalars[key] = state.scalars[key];
  for (const key of VECTOR_KEYS) vectors[key] = state.vectors[key].clone();
  return { colors, scalars, vectors };
}

function copyMoodState(target, source) {
  for (const key of COLOR_KEYS) target.colors[key].copy(source.colors[key]);
  for (const key of SCALAR_KEYS) target.scalars[key] = source.scalars[key];
  for (const key of VECTOR_KEYS) target.vectors[key].copy(source.vectors[key]);
}

function blendMoodState(from, to, t, out) {
  for (const key of COLOR_KEYS) out.colors[key].copy(from.colors[key]).lerp(to.colors[key], t);
  for (const key of SCALAR_KEYS) out.scalars[key] = lerp(from.scalars[key], to.scalars[key], t);
  for (const key of VECTOR_KEYS) out.vectors[key].copy(from.vectors[key]).lerp(to.vectors[key], t);
}

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  varying vec3 vDirection;
  void main() {
    vec3 dir = normalize(vDirection);
    float up = clamp(dir.y, 0.0, 1.0);
    vec3 color = mix(uHorizon, uTop, pow(up, 0.44));
    float sunDot = max(dot(dir, normalize(uSunDirection)), 0.0);
    color += uSunColor * (pow(sunDot, 320.0) * 1.5 + pow(sunDot, 14.0) * 0.22);
    color = mix(color, uHorizon, smoothstep(0.06, -0.14, dir.y));
    gl_FragColor = vec4(color, 1.0);
  }
`;

function makeBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const vertical = ctx.createLinearGradient(0, 0, 0, 256);
  vertical.addColorStop(0, 'rgba(255,255,255,0)');
  vertical.addColorStop(0.18, 'rgba(255,255,255,0.9)');
  vertical.addColorStop(0.62, 'rgba(255,255,255,0.4)');
  vertical.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'destination-in';
  const horizontal = ctx.createLinearGradient(0, 0, 128, 0);
  horizontal.addColorStop(0, 'rgba(255,255,255,0)');
  horizontal.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  horizontal.addColorStop(0.5, 'rgba(255,255,255,1)');
  horizontal.addColorStop(0.72, 'rgba(255,255,255,0.85)');
  horizontal.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = horizontal;
  ctx.fillRect(0, 0, 128, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 64, 4, 128, 64, 122);
  gradient.addColorStop(0, 'rgba(255,255,255,0.7)');
  gradient.addColorStop(0.52, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildMossyCliffGeometry(radius, height, seed) {
  const geometry = new THREE.ConeGeometry(radius, height, 10, 5);
  geometry.translate(0, height * 0.5, 0);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const rock = new THREE.Color(0x67706a);
  const rockDark = new THREE.Color(0x4f5a56);
  const moss = new THREE.Color(0x557a52);
  const mossLight = new THREE.Color(0x78935d);
  const tint = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const yNorm = clamp(y / height, 0, 1);
    const angle = Math.atan2(z, x);
    const n = 0.5 + 0.5 * Math.sin(angle * 3 + seed * 1.7 + yNorm * 5.2) * Math.cos(angle * 2 - seed * 0.9 + yNorm * 2.4);
    const radial = 0.84 + 0.24 * n;
    if (Math.hypot(x, z) > radius * 0.05) {
      position.setX(i, x * radial);
      position.setZ(i, z * radial);
    }
    const mossAmount = clamp((yNorm - 0.25) * 1.45 * (0.55 + 0.65 * n), 0, 1);
    tint.copy(yNorm < 0.35 ? rockDark : rock).lerp(n > 0.55 ? mossLight : moss, mossAmount);
    tint.offsetHSL(0, 0, (n - 0.5) * 0.035);
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function buildFlowerHeadGeometry() {
  const petal = new THREE.SphereGeometry(0.07, 6, 4);
  petal.scale(1, 0.35, 1);
  const parts = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const part = petal.clone();
    part.translate(Math.cos(angle) * 0.085, 0.66, Math.sin(angle) * 0.085);
    parts.push(part);
  }
  const center = new THREE.SphereGeometry(0.05, 6, 4);
  center.scale(1, 0.6, 1);
  center.translate(0, 0.69, 0);
  parts.push(center);
  const merged = mergeGeometries(parts, false);
  petal.dispose();
  center.dispose();
  for (const part of parts) part.dispose();
  return merged;
}

function fitToHeight(root, height) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const scale = height / Math.max(size.y, 0.001);
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(root);
  const center = fitted.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= fitted.min.y;
}

function buildProceduralDuck() {
  const root = new THREE.Group();
  root.name = 'DuckProcedural';
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4f, roughness: 0.86 });
  const chestMat = new THREE.MeshStandardMaterial({ color: 0xd8c6a6, roughness: 0.86 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x2f6b58, roughness: 0.8 });
  const billMat = new THREE.MeshStandardMaterial({ color: 0xe7a53f, roughness: 0.66 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.42 });
  const add = (geometry, material, p, s) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.scale.set(s[0], s[1], s[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(new THREE.SphereGeometry(1, 12, 8), bodyMat, [0, 0.17, 0], [0.27, 0.17, 0.37]);
  add(new THREE.SphereGeometry(1, 10, 7), chestMat, [0, 0.18, 0.18], [0.2, 0.14, 0.24]);
  add(new THREE.SphereGeometry(1, 10, 8), headMat, [0, 0.38, 0.24], [0.14, 0.15, 0.15]);
  add(new THREE.ConeGeometry(1, 1, 6), billMat, [0, 0.35, 0.4], [0.06, 0.12, 0.07]).rotation.x = Math.PI / 2;
  add(new THREE.ConeGeometry(1, 1, 6), bodyMat, [0, 0.22, -0.37], [0.12, 0.2, 0.09]).rotation.x = -0.9;
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(1, 6, 5), eyeMat, [side * 0.06, 0.42, 0.35], [0.018, 0.018, 0.018]);
  }
  return root;
}

function buildProceduralFrog() {
  const root = new THREE.Group();
  root.name = 'FrogProcedural';
  const green = new THREE.MeshStandardMaterial({ color: 0x5f8f4f, roughness: 0.86 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xa9bf76, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2419, roughness: 0.5 });
  const add = (geometry, material, p, s) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(p[0], p[1], p[2]);
    mesh.scale.set(s[0], s[1], s[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(new THREE.SphereGeometry(1, 10, 7), green, [0, 0.13, 0], [0.17, 0.11, 0.21]);
  add(new THREE.SphereGeometry(1, 10, 7), belly, [0, 0.09, 0.1], [0.12, 0.075, 0.14]);
  add(new THREE.SphereGeometry(1, 10, 7), green, [0, 0.17, 0.14], [0.13, 0.1, 0.13]);
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(1, 7, 5), green, [side * 0.09, 0.24, 0.19], [0.055, 0.06, 0.055]);
    add(new THREE.SphereGeometry(1, 6, 4), dark, [side * 0.095, 0.25, 0.23], [0.024, 0.028, 0.02]);
    add(new THREE.SphereGeometry(1, 7, 5), green, [side * 0.17, 0.08, -0.06], [0.085, 0.055, 0.13]).rotation.y = side * 0.45;
  }
  return root;
}

export function createEnvironment({
  scene, camera, renderer, world, anchors, heightAt, streamX, inWater,
  env, cabin, initialMood = DEFAULT_MOOD,
}) {
  const initialId = normalizeMoodId(initialMood);
  const initialPalette = MOOD_PALETTES[initialId];
  const initial = createMoodState(initialPalette);

  // --- Sky dome (procedural fallback for pnw-sky.hdr) ---
  const skyUniforms = {
    uTop: { value: initial.colors.skyTop.clone() },
    uHorizon: { value: initial.colors.skyHorizon.clone() },
    uSunColor: { value: initial.colors.sunGlow.clone() },
    uSunDirection: { value: initial.vectors.skySunDirection.clone().normalize() },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(190, 40, 24),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  sky.name = 'SkyDome';
  scene.add(sky);

  // --- Golden-hour sunbeams ---
  const beamTexture = makeBeamTexture();
  const beamMaterial = new THREE.MeshBasicMaterial({
    map: beamTexture,
    color: initial.colors.sunbeamColor,
    transparent: true,
    opacity: initial.scalars.sunbeamOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const sunbeams = new THREE.Group();
  sunbeams.name = 'GoldenHourSunbeams';
  const beamSpecs = [
    { x: -19, y: 21, z: -26, w: 7.5, h: 52, ry: 0.18, rz: -0.58 },
    { x: -13, y: 20, z: -24, w: 5.5, h: 46, ry: 0.16, rz: -0.52 },
    { x: -7.5, y: 18.5, z: -27, w: 6.5, h: 44, ry: 0.22, rz: -0.46 },
    { x: -1.5, y: 17, z: -30, w: 5.0, h: 40, ry: 0.2, rz: -0.38 },
    { x: 6, y: 17, z: -32, w: 4.5, h: 38, ry: 0.15, rz: -0.32 },
  ];
  for (const spec of beamSpecs) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.h), beamMaterial);
    beam.position.set(spec.x, spec.y, spec.z);
    beam.rotation.set(0.12, spec.ry, spec.rz);
    sunbeams.add(beam);
  }
  scene.add(sunbeams);

  // --- Soft valley mist / low depth fog ---
  const mistTexture = makeMistTexture();
  const mistMaterial = new THREE.SpriteMaterial({
    map: mistTexture,
    color: initial.colors.mistColor,
    transparent: true,
    opacity: initial.scalars.mistOpacity,
    depthWrite: false,
    fog: false,
  });
  const valleyMist = new THREE.Group();
  valleyMist.name = 'ValleyMist';
  const mistSpecs = [
    { x: -8, y: 2.4, z: -18, sx: 30, sy: 8, phase: 0.2 },
    { x: 8, y: 3.0, z: -24, sx: 36, sy: 9, phase: 1.4 },
    { x: -18, y: 4.2, z: -28, sx: 28, sy: 8, phase: 2.3 },
    { x: 18, y: 2.6, z: -16, sx: 26, sy: 7, phase: 3.1 },
    { x: -10, y: 1.8, z: -6, sx: 22, sy: 5.5, phase: 4.0 },
  ];
  const mistSprites = [];
  for (const spec of mistSpecs) {
    const sprite = new THREE.Sprite(mistMaterial);
    sprite.position.set(spec.x, spec.y, spec.z);
    sprite.scale.set(spec.sx, spec.sy, 1);
    sprite.userData.base = { x: spec.x, y: spec.y, z: spec.z, phase: spec.phase };
    valleyMist.add(sprite);
    mistSprites.push(sprite);
  }
  scene.add(valleyMist);

  // --- Layered mossy cliff ridges (procedural fallback for valley_cliffs.glb) ---
  const cliffMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, flatShading: true,
  });
  const cliffRidges = new THREE.Group();
  cliffRidges.name = 'MossyCliffRidges';
  const ridgeSpecs = [
    { x: -38, z: -46, r: 22, h: 16, squash: 0.78, seed: 1, rot: 0.4 },
    { x: -10, z: -52, r: 24, h: 17, squash: 0.82, seed: 2, rot: -0.25 },
    { x: 20, z: -48, r: 22, h: 15, squash: 0.8, seed: 3, rot: 0.55 },
    { x: 44, z: -40, r: 18, h: 13, squash: 0.75, seed: 4, rot: -0.4 },
    { x: -28, z: -34, r: 15, h: 11, squash: 0.75, seed: 5, rot: 0.7 },
    { x: 14, z: -36, r: 16, h: 11, squash: 0.8, seed: 6, rot: -0.55 },
  ];
  for (const spec of ridgeSpecs) {
    const ridge = new THREE.Mesh(buildMossyCliffGeometry(spec.r, spec.h, spec.seed), cliffMaterial);
    ridge.position.set(spec.x, -1.2, spec.z);
    ridge.scale.z = spec.squash;
    ridge.rotation.y = spec.rot;
    cliffRidges.add(ridge);
  }
  scene.add(cliffRidges);

  // --- Swaying yellow wildflowers across the path ---
  const flowerRandom = mulberry32(20261228);
  const flowerPath = [
    [5.6, 15.2], [5.0, 13.8], [4.5, 12.3], [3.9, 11.2],
    [2.7, 10.8], [1.9, 9.3], [1.4, 7.7], [1.0, 6.2], [0.9, 4.7], [0.55, 2.6], [0.15, 1.4],
    [3.2, 10.5], [4.2, 8.8], [5.2, 7.2], [6.2, 5.6], [7.2, 3.9], [8.2, 2.0],
    [-6.0, 3.1], [-6.6, 4.8], [-7.3, 6.3],
    [8.2, 1.2], [8.6, -0.3], [9.0, -1.8], [9.4, -3.2], [9.8, -4.5], [10.3, -5.3],
  ];
  const flowerData = [];
  for (const [px, pz] of flowerPath) {
    for (let k = 0; k < 3; k += 1) {
      const angle = flowerRandom() * Math.PI * 2;
      const distance = 0.9 + flowerRandom() * 1.7;
      const x = px + Math.cos(angle) * distance;
      const z = pz + Math.sin(angle) * distance;
      const y = heightAt(x, z);
      if (y < 0.22 || inWater(x, z)) continue;
      if (Math.hypot(x - 10.4, z + 8.3) < 4.4) continue;
      if (Math.abs(z - anchors.bridge.z) < 1.8 && Math.abs(x - anchors.bridge.centerX) < 4.2) continue;
      if (flowerData.some((flower) => Math.hypot(flower.x - x, flower.z - z) < 0.55)) continue;
      flowerData.push({
        x, y: y + 0.02, z,
        yaw: flowerRandom() * Math.PI * 2,
        scale: 0.8 + flowerRandom() * 0.55,
        phase: flowerRandom() * Math.PI * 2,
        lean: (flowerRandom() - 0.5) * 0.25,
      });
    }
  }
  const flowerCount = Math.min(flowerData.length, 96);
  const stemGeometry = new THREE.CylinderGeometry(0.018, 0.03, 0.66, 5);
  stemGeometry.translate(0, 0.33, 0);
  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x4f7d42, roughness: 0.95 });
  const headGeometry = buildFlowerHeadGeometry();
  const headMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.72, metalness: 0, emissive: 0xffc23a, emissiveIntensity: 0.16,
  });
  const flowerStems = new THREE.InstancedMesh(stemGeometry, stemMaterial, flowerCount);
  const flowerHeads = new THREE.InstancedMesh(headGeometry, headMaterial, flowerCount);
  flowerStems.name = 'WildflowerStems';
  flowerHeads.name = 'WildflowerHeads';
  flowerStems.frustumCulled = false;
  flowerHeads.frustumCulled = false;
  const flowerDummy = new THREE.Object3D();
  const flowerTint = new THREE.Color();
  for (let i = 0; i < flowerCount; i += 1) {
    const flower = flowerData[i];
    flowerDummy.position.set(flower.x, flower.y, flower.z);
    flowerDummy.rotation.set(0, flower.yaw, flower.lean);
    flowerDummy.scale.setScalar(flower.scale);
    flowerDummy.updateMatrix();
    flowerStems.setMatrixAt(i, flowerDummy.matrix);
    flowerHeads.setMatrixAt(i, flowerDummy.matrix);
    flowerTint.setHSL(0.13 + (i % 5) * 0.004, 0.78, 0.62 + (i % 3) * 0.035);
    flowerHeads.setColorAt(i, flowerTint);
  }
  flowerStems.instanceMatrix.needsUpdate = true;
  flowerHeads.instanceMatrix.needsUpdate = true;
  if (flowerHeads.instanceColor) flowerHeads.instanceColor.needsUpdate = true;
  scene.add(flowerStems, flowerHeads);
  let flowersStatic = false;

  // --- Shimmering creek / waterfall sparkles ---
  const shimmerRandom = mulberry32(71421);
  const shimmerCount = 72;
  const shimmerPositions = new Float32Array(shimmerCount * 3);
  const shimmerSeeds = new Float32Array(shimmerCount);
  for (let i = 0; i < shimmerCount; i += 1) {
    let x;
    let y;
    let z;
    if (i < 56) {
      z = -11 + shimmerRandom() * 31;
      x = streamX(z) + (shimmerRandom() * 2 - 1) * 2.2;
      y = -0.31 + shimmerRandom() * 0.04;
    } else {
      const angle = shimmerRandom() * Math.PI * 2;
      const radius = shimmerRandom() * 3.6;
      x = -9.2 + Math.cos(angle) * radius * 0.7;
      z = -11.7 + Math.sin(angle) * radius;
      y = -0.25 + shimmerRandom() * 0.3;
    }
    shimmerPositions[i * 3] = x;
    shimmerPositions[i * 3 + 1] = y;
    shimmerPositions[i * 3 + 2] = z;
    shimmerSeeds[i] = shimmerRandom();
  }
  const shimmerGeometry = new THREE.BufferGeometry();
  shimmerGeometry.setAttribute('position', new THREE.BufferAttribute(shimmerPositions, 3));
  shimmerGeometry.setAttribute('aSeed', new THREE.BufferAttribute(shimmerSeeds, 1));
  const shimmerUniforms = {
    uTime: { value: 0 },
    uColor: { value: initial.colors.sunGlow.clone() },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };
  const shimmerMaterial = new THREE.ShaderMaterial({
    uniforms: shimmerUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.8 + aSeed * 20.0) * 0.025;
        p.x += sin(uTime * 0.45 + aSeed * 12.0) * 0.05;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.4 + aSeed * 3.2) * uPixelRatio * (18.0 / max(8.0, -mv.z));
        vAlpha = 0.2 + 0.3 * (0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 31.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });
  const shimmer = new THREE.Points(shimmerGeometry, shimmerMaterial);
  shimmer.name = 'WaterShimmer';
  shimmer.frustumCulled = false;
  shimmer.renderOrder = 4;
  scene.add(shimmer);

  // --- Ambient creek duck + frog (procedural fallbacks for duck.glb / frog.glb) ---
  const wildlifeGroup = new THREE.Group();
  wildlifeGroup.name = 'AmbientWildlife';
  scene.add(wildlifeGroup);
  let duckNode = buildProceduralDuck();
  let frogNode = buildProceduralFrog();
  const duckX = streamX(7.6) + 0.7;
  duckNode.position.set(duckX, -0.3, 7.6);
  duckNode.rotation.y = 0.9;
  duckNode.userData.basePosition = duckNode.position.clone();
  duckNode.userData.baseRotation = duckNode.rotation.clone();
  const frogX = streamX(10.6) + 3.35;
  const frogZ = 10.6;
  frogNode.position.set(frogX, heightAt(frogX, frogZ) + 0.04, frogZ);
  frogNode.rotation.y = -0.8;
  frogNode.userData.baseScale = 1;
  wildlifeGroup.add(duckNode, frogNode);

  const tasks = [];
  const swapWildlife = (slot, current, height, id) => {
    if (!slot) return;
    tasks.push(loadOptionalGLTF(slot).then((gltf) => {
      if (!gltf?.scene) return;
      const model = gltf.scene;
      fitToHeight(model, height);
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
      });
      const holder = new THREE.Group();
      holder.name = `${id}GLBHolder`;
      holder.add(model);
      holder.position.copy(current.position);
      holder.rotation.copy(current.rotation);
      holder.userData.basePosition = holder.position.clone();
      holder.userData.baseRotation = holder.rotation.clone();
      holder.userData.baseScale = 1;
      current.visible = false;
      wildlifeGroup.add(holder);
      if (id === 'duck') duckNode = holder;
      else if (id === 'frog') frogNode = holder;
      world.assetsLoaded[id] = true;
      world.onAsset?.(id);
    }).catch(() => {}));
  };
  swapWildlife(ASSET_SLOTS.characters.duck, duckNode, 0.52, 'duck');
  swapWildlife(ASSET_SLOTS.characters.frog, frogNode, 0.32, 'frog');

  let currentState = createMoodState(initialPalette);
  let activeMood = initialId;
  let targetMood = initialId;
  let transition = null;
  let reducedMotion = Boolean(world.reducedMotion);
  let glowScale = currentState.scalars.glowScale;

  const applyState = (state) => {
    const { colors, scalars, vectors } = state;
    skyUniforms.uTop.value.copy(colors.skyTop);
    skyUniforms.uHorizon.value.copy(colors.skyHorizon);
    skyUniforms.uSunColor.value.copy(colors.sunGlow);
    skyUniforms.uSunDirection.value.copy(vectors.skySunDirection).normalize();
    scene.fog.color.copy(colors.fogColor);
    scene.fog.density = scalars.fogDensity;
    renderer.toneMappingExposure = scalars.exposure;
    env.sun.color.copy(colors.sunColor);
    env.sun.intensity = scalars.sunIntensity;
    env.sun.position.copy(vectors.sunPosition);
    env.sun.target.updateMatrixWorld();
    env.hemi.color.copy(colors.hemiSky);
    env.hemi.groundColor.copy(colors.hemiGround);
    env.hemi.intensity = scalars.hemiIntensity;
    env.fill.color.copy(colors.fillColor);
    env.fill.intensity = scalars.fillIntensity;
    scene.environmentIntensity = scalars.envIntensity;
    if (world.bloomPass) world.bloomPass.strength = scalars.bloom;

    if (env.water) {
      env.water.waterMaterial.color.copy(colors.waterShallow);
      env.water.poolMaterial.color.copy(colors.waterShallow);
      env.water.moteUniforms.uColor.value.copy(colors.sunGlow);
    }
    if (env.backdrop?.clouds) {
      const seen = new Set();
      env.backdrop.clouds.children.forEach((bank) => {
        bank.children.forEach((puff) => {
          const materials = Array.isArray(puff.material) ? puff.material : [puff.material];
          for (const material of materials) {
            if (!material || seen.has(material)) continue;
            seen.add(material);
            material.color.copy(colors.cloudColor);
            material.opacity = scalars.cloudOpacity;
          }
        });
      });
    }
    beamMaterial.color.copy(colors.sunbeamColor);
    beamMaterial.opacity = scalars.sunbeamOpacity;
    sunbeams.visible = scalars.sunbeamOpacity > 0.008;
    mistMaterial.color.copy(colors.mistColor);
    mistMaterial.opacity = scalars.mistOpacity;
    valleyMist.visible = scalars.mistOpacity > 0.005;
    shimmerUniforms.uColor.value.copy(colors.sunGlow);
    cabin?.setGlowScale?.(scalars.glowScale);
    glowScale = scalars.glowScale;
  };

  const applyMood = (moodId, { immediate = false } = {}) => {
    const id = normalizeMoodId(moodId);
    if (!MOOD_PALETTES[id]) return;
    activeMood = id;
    targetMood = id;
    world.mood = id;
    const target = createMoodState(MOOD_PALETTES[id]);
    if (immediate || reducedMotion || !currentState) {
      copyMoodState(currentState, target);
      transition = null;
      applyState(currentState);
      return;
    }
    transition = {
      from: cloneMoodState(currentState),
      to: target,
      elapsed: 0,
      duration: MOOD_TRANSITION_SECONDS,
    };
  };

  const setReducedMotion = (on) => {
    reducedMotion = Boolean(on);
    if (reducedMotion && transition) {
      copyMoodState(currentState, transition.to);
      transition = null;
      applyState(currentState);
    }
  };

  const update = (dt, time, motion) => {
    if (transition) {
      transition.elapsed += clamp(dt, 0, 0.75);
      const progress = clamp(transition.elapsed / transition.duration, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      blendMoodState(transition.from, transition.to, eased, currentState);
      applyState(currentState);
      if (progress >= 1) {
        copyMoodState(currentState, transition.to);
        transition = null;
        applyState(currentState);
      }
    }

    // Water shimmer + existing creek / waterfall gentle motion.
    const step = Math.min(dt, 0.05);
    const water = env.water;
    if (water) {
      if (motion > 0) {
        water.waterTexture.offset.y -= step * 0.032 * motion;
        water.waterTexture.offset.x = Math.sin(time * 0.11) * 0.018 * motion;
      }
      water.fallUniforms.uTime.value = time * motion;
      water.mistUniforms.uTime.value = time * motion;
      water.moteUniforms.uTime.value = time * motion;
      water.motes.visible = motion > 0;
    }
    shimmerUniforms.uTime.value = time * motion;
    shimmer.visible = motion > 0;

    // Soft mist drift, kept very slow and steady.
    for (const sprite of mistSprites) {
      const base = sprite.userData.base;
      sprite.position.x = base.x + Math.sin(time * 0.035 + base.phase) * 1.2 * motion;
      sprite.position.y = base.y + Math.sin(time * 0.05 + base.phase * 1.7) * 0.18 * motion;
      sprite.position.z = base.z + Math.cos(time * 0.03 + base.phase * 0.8) * 0.7 * motion;
    }

    // Swaying yellow wildflowers. Reduced motion leaves them still.
    if (flowerCount > 0) {
      if (motion > 0 || !flowersStatic) {
        for (let i = 0; i < flowerCount; i += 1) {
          const flower = flowerData[i];
          const sway = motion > 0 ? Math.sin(time * 0.9 + flower.phase) * 0.11 * motion : 0;
          const swaySide = motion > 0 ? Math.cos(time * 0.7 + flower.phase * 1.3) * 0.05 * motion : 0;
          flowerDummy.position.set(flower.x, flower.y, flower.z);
          flowerDummy.rotation.set(swaySide, flower.yaw, flower.lean + sway);
          flowerDummy.scale.setScalar(flower.scale);
          flowerDummy.updateMatrix();
          flowerStems.setMatrixAt(i, flowerDummy.matrix);
          flowerHeads.setMatrixAt(i, flowerDummy.matrix);
        }
        flowerStems.instanceMatrix.needsUpdate = true;
        flowerHeads.instanceMatrix.needsUpdate = true;
        flowersStatic = motion <= 0;
      }
    }

    // Gentle ambient wildlife bob; still with reduced motion.
    if (duckNode) {
      const base = duckNode.userData.basePosition;
      duckNode.position.y = base.y + Math.sin(time * 1.1) * 0.025 * motion;
      duckNode.rotation.z = Math.sin(time * 0.9) * 0.035 * motion;
    }
    if (frogNode) {
      const breathe = 1 + Math.sin(time * 1.4) * 0.02 * motion;
      frogNode.scale.setScalar((frogNode.userData.baseScale || 1) * breathe);
    }
  };

  const environment = {
    moodIds: Object.keys(MOOD_PALETTES),
    applyMood,
    setReducedMotion,
    update,
    get mood() { return activeMood; },
    get targetMood() { return targetMood; },
    get transitioning() { return Boolean(transition); },
    get glowScale() { return glowScale; },
    get sunbeams() { return sunbeams; },
    get valleyMist() { return valleyMist; },
    get cliffRidges() { return cliffRidges; },
    get wildflowers() { return { stems: flowerStems, heads: flowerHeads, count: flowerCount }; },
    get waterShimmer() { return shimmer; },
    get wildlife() { return { duck: duckNode, frog: frogNode }; },
  };

  // --- Optional real-asset drop-ins; each missing slot keeps procedural fallback ---
  if (ASSET_SLOTS.environment.skyHdri) {
    tasks.push(loadOptionalHDR(ASSET_SLOTS.environment.skyHdri).then((texture) => {
      if (!texture) return;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = texture;
      scene.environmentIntensity = currentState.scalars.envIntensity;
      world.assetsLoaded.skyHdri = true;
      world.onAsset?.('skyHdri');
    }).catch(() => {}));
  }
  if (ASSET_SLOTS.environment.valleyCliffs) {
    tasks.push(loadOptionalGLTF(ASSET_SLOTS.environment.valleyCliffs).then((gltf) => {
      if (!gltf?.scene) return;
      const model = gltf.scene;
      model.name = 'ValleyCliffsGLB';
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
      });
      scene.add(model);
      if (env.backdrop?.group) env.backdrop.group.visible = false;
      cliffRidges.visible = false;
      world.assetsLoaded.valleyCliffs = true;
      world.assetsLoaded.ridgeBackdrop = true;
      world.onAsset?.('valley_cliffs');
    }).catch(() => {}));
  }
  if (ASSET_SLOTS.environment.ridgeCabin) {
    tasks.push(loadOptionalGLTF(ASSET_SLOTS.environment.ridgeCabin).then((gltf) => {
      if (!gltf?.scene || !cabin) return;
      const model = gltf.scene;
      model.name = 'RidgeCabinGLB';
      const newGlow = [];
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (!material || !material.emissive) continue;
          const namedGlow = /glow|window|lantern|lamp/i.test(material.name || node.name || '');
          const emissiveEnergy = material.emissive.r + material.emissive.g + material.emissive.b;
          if (namedGlow || emissiveEnergy > 0.08) {
            if (!newGlow.includes(material)) newGlow.push(material);
          }
        }
      });
      // Keep the real light rig active; move it out before hiding procedural visuals.
      cabin.glowLights.forEach(({ light }) => cabin.group.attach(light));
      cabin.procedural.visible = false;
      cabin.group.add(model);
      for (const material of newGlow) {
        const base = Number.isFinite(material.emissiveIntensity) ? material.emissiveIntensity : 1;
        if (!cabin.glowMaterials.some((item) => item.material === material)) {
          cabin.glowMaterials.push({ material, base });
        }
      }
      cabin.setLights(Boolean(world.cabinLightsOn));
      world.assetsLoaded.ridgeCabin = true;
      world.assetsLoaded.cabin = true;
      world.onAsset?.('ridge_cabin');
    }).catch(() => {}));
  }

  applyMood(initialId, { immediate: true });
  environment.ready = Promise.all(tasks).then(() => undefined);
  return environment;
}

export default createEnvironment;
