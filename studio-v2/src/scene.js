import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ASSET_SLOTS, loadOptionalGLTF, loadOptionalHDR } from './assets.js';

/* ------------------------------------------------------------------ */
/* World constants + deterministic terrain math                        */
/* ------------------------------------------------------------------ */

export const smoothstep = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const hash2 = (x, z) => {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return value - Math.floor(value);
};

const valueNoise = (x, z) => {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, ux), THREE.MathUtils.lerp(c, d, ux), uz);
};

const fbm = (x, z) => (
  valueNoise(x, z) * 0.58
  + valueNoise(x * 2.07 + 11.3, z * 2.07 - 4.7) * 0.28
  + valueNoise(x * 4.13 - 3.1, z * 4.13 + 8.9) * 0.14
);

/** Creek centerline: starts at the waterfall pool and drifts toward the viewer. */
export function streamX(z) {
  const along = Math.max(0, z + 12.5);
  return -7.5 + along * 0.3 + 0.55 * Math.sin(along * 0.21);
}

/** Analytic heightfield used by terrain, builders, characters, and path props. */
export function heightAt(x, z) {
  let h = 0.42 + 0.5 * fbm(x * 0.11, z * 0.11) + 0.16 * fbm(x * 0.37 + 4, z * 0.37 - 2);

  // Right-hand cabin plateau, tapering down toward the foreground meadow.
  const plateau = smoothstep(3.0, 9.2, x) * 6.1 * (1 - smoothstep(8.5, 21.0, z));
  h += plateau;

  // Left-hand cliff wall and higher back ridge.
  const cliff = smoothstep(-8.6, -12.9, x) * 12.4;
  h += cliff * (0.93 + 0.12 * Math.sin(z * 0.2 + 1.1)) * (1 - 0.24 * smoothstep(5, 24, z));
  h += smoothstep(-14.5, -28, x) * 8.5;
  h += smoothstep(-20, -36, z) * 5.2;

  // Waterfall pool basin.
  const poolDistance = Math.hypot((x + 8.2) / 1.25, z + 11.6);
  h -= 3.0 * (1 - smoothstep(2.1, 5.4, poolDistance));

  // Winding creek channel.
  if (z > -13.6) {
    const distance = Math.abs(x - streamX(z));
    h -= 2.35 * (1 - smoothstep(1.0, 3.25, distance));
  }

  // Level pad for the cabin.
  const padDistance = Math.hypot(x - 10.4, z + 8.3);
  const padBlend = 1 - smoothstep(4.2, 7.2, padDistance);
  h = THREE.MathUtils.lerp(h, 6.45, padBlend * 0.9);

  return h;
}

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function buildAnchors() {
  const cabin = V3(10.4, 6.45, -8.3);

  const stepStart = { x: 3.2, z: 10.5 };
  const stepEnd = { x: 8.2, z: 2.0 };
  const stepYaw = Math.atan2(stepEnd.x - stepStart.x, stepEnd.z - stepStart.z);
  const stepPoints = [];
  let previousY = heightAt(stepStart.x, stepStart.z) + 0.28;
  for (let i = 0; i < 5; i += 1) {
    const t = (i + 0.5) / 5;
    const x = THREE.MathUtils.lerp(stepStart.x, stepEnd.x, t);
    const z = THREE.MathUtils.lerp(stepStart.z, stepEnd.z, t);
    const y = Math.max(heightAt(x, z) + 0.27, previousY + 0.5);
    previousY = y;
    stepPoints.push({ position: V3(x, y, z), yaw: stepYaw });
  }

  const bridgeZ = 1.8;
  const bridgeCenterX = streamX(bridgeZ);
  const bridgePoints = Array.from({ length: 4 }, (_, i) => ({
    position: V3(bridgeCenterX + (i - 1.5) * 1.4, 0.94, bridgeZ),
    yaw: 0,
  }));

  const lanternSites = [
    { x: -6.8, z: 3.7 },
    { x: 0.75, z: 0.35 },
    { x: 2.25, z: 12.0 },
    { x: 8.35, z: -3.6 },
  ];
  const lanternPoints = lanternSites.map(({ x, z }) => ({
    position: V3(x, heightAt(x, z) + 0.02, z),
    yaw: 0,
  }));

  const owlPerch = V3(1.1, heightAt(1.1, 3.75) + 2.15, 3.75);
  const characterHome = {
    wisdom: V3(4.7, heightAt(4.7, 12.5) + 0.02, 12.5),
    forever: V3(5.8, heightAt(5.8, 13.15) + 0.02, 13.15),
    cat: V3(2.35, heightAt(2.35, 11.0) + 0.02, 11.0),
    owl: owlPerch.clone(),
  };

  return {
    cabin,
    steps: { start: stepStart, end: stepEnd, points: stepPoints, base: stepPoints[0].position },
    bridge: { z: bridgeZ, centerX: bridgeCenterX, points: bridgePoints, west: V3(bridgeCenterX - 3.55, 0.6, bridgeZ + 0.1), east: V3(bridgeCenterX + 3.55, 0.6, bridgeZ + 0.1) },
    lanterns: lanternPoints,
    owlPerch,
    characterHome,
    waterfall: V3(-11.55, 0, -11.7),
    poolCenter: V3(-8.2, -0.42, -11.6),
  };
}

export const WORLD = Object.freeze({
  anchors: buildAnchors(),
});

/* ------------------------------------------------------------------ */
/* Mood palettes (lighting mood is controlled by sensory.js)           */
/* ------------------------------------------------------------------ */

const MOOD_PALETTES = {
  sunlit: {
    skyTop: 0x2f82d6, skyHorizon: 0xcfe8f2, sunColor: 0xffe4b8, sunGlow: 0xffd08c,
    sunIntensity: 3.85, sunPosition: [18, 25, 16], hemiSky: 0xd9efff, hemiGround: 0x56683a, hemiIntensity: 0.98,
    fillColor: 0xb9dbff, fillIntensity: 0.5, fogColor: 0xcfe6e6, fogDensity: 0.0035,
    exposure: 1.04, waterDeep: 0x1a7184, waterShallow: 0x6fc9c4, bloom: 0.26, envIntensity: 0.55,
  },
  golden: {
    skyTop: 0x5279b4, skyHorizon: 0xffcf9b, sunColor: 0xffb36b, sunGlow: 0xffb36b,
    sunIntensity: 3.35, sunPosition: [-13, 15, 16], hemiSky: 0xffdfc2, hemiGround: 0x5a4637, hemiIntensity: 0.98,
    fillColor: 0xffc796, fillIntensity: 0.4, fogColor: 0xf0d2b5, fogDensity: 0.0065,
    exposure: 1.03, waterDeep: 0x315e70, waterShallow: 0xd7b585, bloom: 0.34, envIntensity: 0.5,
  },
  dusk: {
    skyTop: 0x172b4d, skyHorizon: 0xe99d7d, sunColor: 0xff9b78, sunGlow: 0xffb48d,
    sunIntensity: 1.35, sunPosition: [-16, 10, 14], hemiSky: 0x7f9cd1, hemiGround: 0x273445, hemiIntensity: 0.78,
    fillColor: 0x8ea8df, fillIntensity: 0.38, fogColor: 0x596b8a, fogDensity: 0.008,
    exposure: 1.08, waterDeep: 0x16304d, waterShallow: 0x7f8fb5, bloom: 0.46, envIntensity: 0.45,
  },
};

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

/* ------------------------------------------------------------------ */
/* Scene construction                                                  */
/* ------------------------------------------------------------------ */

export function createRidgeScene({ canvas, container, onAsset = () => {} }) {
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xcfe6e6, 0.0035);

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 360);
  camera.position.set(12.6, 10.9, 33.4);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(-1.2, 5.1, -3.5);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.7;
  controls.minDistance = 17;
  controls.maxDistance = 54;
  controls.minPolarAngle = 0.92;
  controls.maxPolarAngle = 1.48;
  controls.minAzimuthAngle = -0.4;
  controls.maxAzimuthAngle = 1.05;
  controls.update();

  const world = {
    scene, camera, renderer, controls,
    anchors: WORLD.anchors,
    heightAt, streamX,
    calm: false,
    reducedMotion: false,
    cabinLightsOn: true,
    mood: 'sunlit',
    ready: Promise.resolve(),
    assetsLoaded: {},
  };

  // --- Sky dome ---
  const skyUniforms = {
    uTop: { value: new THREE.Color(MOOD_PALETTES.sunlit.skyTop) },
    uHorizon: { value: new THREE.Color(MOOD_PALETTES.sunlit.skyHorizon) },
    uSunColor: { value: new THREE.Color(MOOD_PALETTES.sunlit.sunGlow) },
    uSunDirection: { value: new THREE.Vector3(-0.52, 0.46, -0.55).normalize() },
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
  scene.add(sky);

  // --- Lights ---
  const hemi = new THREE.HemisphereLight(0xd9efff, 0x5a6c3d, 1.12);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe4b8, 3.55);
  sun.position.set(18, 25, 16);
  sun.target.position.set(0, 2, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 85;
  sun.shadow.camera.left = -25;
  sun.shadow.camera.right = 25;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0xb7d8ff, 0.55);
  fill.position.set(-14, 9, 10);
  scene.add(fill);

  // --- Terrain mesh ---
  const terrainGeometry = new THREE.PlaneGeometry(92, 92, 176, 176);
  terrainGeometry.rotateX(-Math.PI / 2);
  const position = terrainGeometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  const moss = new THREE.Color(0x4b7a3f);
  const grass = new THREE.Color(0x78a451);
  const sunGrass = new THREE.Color(0xa3c368);
  const rock = new THREE.Color(0x7f8179);
  const darkRock = new THREE.Color(0x545b5d);
  const sand = new THREE.Color(0xb6a27c);

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = heightAt(x, z);
    position.setY(i, y);

    const sample = 0.65;
    const slope = Math.hypot(heightAt(x + sample, z) - heightAt(x - sample, z), heightAt(x, z + sample) - heightAt(x, z - sample)) / (sample * 2);
    const noise = fbm(x * 0.3 + 9, z * 0.3 - 3);
    const creekDistance = z > -14 ? Math.abs(x - streamX(z)) : 9;
    const poolDistance = Math.hypot(x + 8.2, z + 11.6);

    color.copy(moss).lerp(grass, THREE.MathUtils.clamp(noise * 1.15 + y * 0.045, 0, 1));
    color.lerp(sunGrass, smoothstep(0.3, 0.75, fbm(x * 0.18 - 2, z * 0.18 + 5)) * 0.35);
    const rocky = THREE.MathUtils.clamp(smoothstep(0.5, 1.25, slope) + smoothstep(7.5, 10.5, y) * 0.45, 0, 1);
    color.lerp(rock, rocky * 0.86);
    if (y > 10.5) color.lerp(darkRock, smoothstep(10.5, 15, y) * 0.45);
    const wet = Math.max(1 - smoothstep(1.5, 3.0, creekDistance), 1 - smoothstep(2.6, 4.2, poolDistance));
    color.lerp(sand, wet * 0.55);
    color.offsetHSL(0, 0, (noise - 0.5) * 0.035);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  terrainGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeometry.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }),
  );
  terrain.receiveShadow = true;
  terrain.name = 'Terrain';
  scene.add(terrain);
  world.terrain = terrain;
  world.terrainGeometry = terrainGeometry;

  const env = { scene, skyUniforms, sun, hemi, fill, terrain, terrainGeometry, anchors: WORLD.anchors };
  env.backdrop = buildBackdrop(env);
  env.water = buildWater(env);
  env.forest = buildForest(env);
  env.trail = buildStoneTrail(env);
  env.owlPerch = buildOwlPerch(env);
  const cabin = buildCabin(env);
  env.cabin = cabin;
  world.cabin = cabin;
  world.env = env;

  // --- Post-processing: subtle glow for windows, lanterns, and golden previews ---
  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.32, 0.62, 0.84);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  } catch (error) {
    console.info('[Ridge Builder] Post-processing unavailable; using direct WebGL render.', error?.message || error);
    composer = null;
  }
  world.composer = composer;
  world.bloomPass = bloomPass;

  // --- Resize ---
  world.resize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      composer.setSize(w, h);
    }
  };

  // --- API methods are attached below ---
  attachSceneApi(world, env, cabin);
  return world;
}

/* ------------------------------------------------------------------ */
/* Environment builders                                                */
/* ------------------------------------------------------------------ */

function buildBackdrop({ scene, sun }) {
  const ridgeMaterialA = new THREE.MeshStandardMaterial({ color: 0x66848a, roughness: 1, flatShading: true });
  const ridgeMaterialB = new THREE.MeshStandardMaterial({ color: 0x7d989a, roughness: 1, flatShading: true });
  const ridgeMaterialC = new THREE.MeshStandardMaterial({ color: 0x91a8a5, roughness: 1, flatShading: true });
  const layers = [
    { x: -42, z: -70, r: 24, h: 19, mat: ridgeMaterialC, squash: 0.8 },
    { x: -12, z: -82, r: 27, h: 23, mat: ridgeMaterialC, squash: 0.85 },
    { x: 26, z: -76, r: 25, h: 21, mat: ridgeMaterialC, squash: 0.8 },
    { x: -28, z: -56, r: 19, h: 15, mat: ridgeMaterialB, squash: 0.72 },
    { x: 8, z: -62, r: 18, h: 14, mat: ridgeMaterialB, squash: 0.8 },
    { x: 40, z: -58, r: 21, h: 16, mat: ridgeMaterialB, squash: 0.75 },
  ];
  const backdrop = new THREE.Group();
  backdrop.name = 'ProceduralBackdrop';
  for (const layer of layers) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(layer.r, layer.h, 7, 3), layer.mat);
    mesh.position.set(layer.x, layer.h * 0.34, layer.z);
    mesh.scale.z = layer.squash;
    mesh.rotation.y = (layer.x * 0.13) % Math.PI;
    backdrop.add(mesh);
  }

  // Soft low-poly cloud banks for the sunlit sky.
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8ec, transparent: true, opacity: 0.72, depthWrite: false, fog: false });
  const clouds = new THREE.Group();
  const cloudBanks = [
    [-34, 21, -72, 9], [-8, 25, -88, 12], [24, 22, -80, 10], [46, 26, -92, 11], [-56, 27, -96, 12],
  ];
  const cloudGeometry = new THREE.SphereGeometry(1, 12, 8);
  for (const [cx, cy, cz, size] of cloudBanks) {
    const bank = new THREE.Group();
    for (let i = 0; i < 5; i += 1) {
      const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
      const s = size * (0.5 + 0.22 * ((i * 37) % 5) / 4);
      puff.position.set((i - 2) * size * 0.55, Math.sin(i * 1.7) * size * 0.09, Math.cos(i * 2.1) * size * 0.18);
      puff.scale.set(s * 1.25, s * 0.42, s * 0.65);
      bank.add(puff);
    }
    bank.position.set(cx, cy, cz);
    clouds.add(bank);
  }
  backdrop.add(clouds);
  scene.add(backdrop);

  // High left-hand sun glow card for warm sunrays behind the waterfall cliff.
  const rayMaterial = new THREE.MeshBasicMaterial({ color: 0xffe3ad, transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  const rays = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(5 + i * 2.2, 42), rayMaterial);
    ray.position.set(-16 + i * 4.8, 19, -26 - i * 2);
    ray.rotation.set(0.12, 0.22, -0.5 + i * 0.06);
    rays.add(ray);
  }
  rays.name = 'SunRays';
  backdrop.add(rays);
  sun.target.updateMatrixWorld();
  return { group: backdrop, clouds, rays };
}

function buildWater({ scene, anchors }) {
  // Creek ribbon following streamX(z) from the pool to the foreground.
  const segments = 72;
  const halfWidth = 3.15;
  const zStart = -14.2;
  const zEnd = 26;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const z = THREE.MathUtils.lerp(zStart, zEnd, t);
    const cx = streamX(z);
    positions.push(cx - halfWidth, -0.38, z, cx + halfWidth, -0.38, z);
    uvs.push(0, t * 9, 1, t * 9);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 256;
  waterCanvas.height = 256;
  const ctx = waterCanvas.getContext('2d');
  ctx.fillStyle = '#7fb7b8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 130; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const w = 18 + (i % 7) * 9;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(235,252,250,0.38)' : 'rgba(40,105,120,0.24)';
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.ellipse(x, y, w, 2 + (i % 2), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const waterTexture = new THREE.CanvasTexture(waterCanvas);
  waterTexture.wrapS = THREE.RepeatWrapping;
  waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.colorSpace = THREE.SRGBColorSpace;

  const waterMaterial = new THREE.MeshStandardMaterial({
    color: 0x62b8ba, map: waterTexture, roughness: 0.2, metalness: 0.12,
    transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(geometry, waterMaterial);
  water.renderOrder = 2;
  water.receiveShadow = true;
  water.name = 'Creek';
  scene.add(water);

  // Calm pool disc at the waterfall base.
  const poolMaterial = waterMaterial.clone();
  poolMaterial.opacity = 0.9;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 48), poolMaterial);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.set(1.0, 1.32, 1);
  pool.position.copy(anchors.poolCenter);
  pool.renderOrder = 2;
  scene.add(pool);

  // Waterfall sheet with animated streaks.
  const fallUniforms = { uTime: { value: 0 } };
  const fallMaterial = new THREE.ShaderMaterial({
    uniforms: fallUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i.x + i.y * 57.0), hash(i.x + 1.0 + i.y * 57.0), f.x),
                   mix(hash(i.x + (i.y + 1.0) * 57.0), hash(i.x + 1.0 + (i.y + 1.0) * 57.0), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        float streak = noise(vec2(uv.x * 18.0, uv.y * 5.0 + uTime * 1.35));
        float fine = noise(vec2(uv.x * 42.0 + 4.0, uv.y * 12.0 + uTime * 2.2));
        float flow = 0.26 + 0.66 * (streak * 0.62 + fine * 0.38);
        float edge = smoothstep(0.0, 0.18, uv.x) * smoothstep(1.0, 0.82, uv.x);
        float bottomFoam = smoothstep(0.16, 0.0, uv.y) * (0.65 + 0.35 * noise(vec2(uv.x * 28.0, uTime * 1.6)));
        float topFade = smoothstep(1.0, 0.89, uv.y);
        vec3 deep = vec3(0.18, 0.52, 0.70);
        vec3 white = vec3(0.94, 0.98, 1.0);
        vec3 col = mix(deep, white, clamp(flow + bottomFoam * 0.5, 0.0, 1.0));
        float alpha = edge * (0.84 + 0.16 * bottomFoam) * topFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 10.9, 1, 16), fallMaterial);
  fall.position.set(-9.9, 4.85, -11.7);
  fall.rotation.y = Math.PI / 2;
  fall.renderOrder = 3;
  fall.name = 'Waterfall';
  scene.add(fall);

  // A second thin veil for body and depth.
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 10.5, 1, 12), fallMaterial.clone());
  veil.material.uniforms = fallUniforms;
  veil.position.set(-10.02, 4.65, -11.7);
  veil.rotation.y = Math.PI / 2;
  veil.renderOrder = 2;
  scene.add(veil);

  // Rock lip, high basin, and a dark buttress behind the falling water.
  const ledgeRockMat = new THREE.MeshStandardMaterial({ color: 0x707876, roughness: 1, flatShading: true });
  const ledgeSpecs = [
    [-11.95, 7.5, -11.7, 1.7, 3.2, 2.2],
    [-11.85, 3.1, -11.7, 1.35, 3.4, 2.2],
    [-11.7, 7.2, -12.6, 1.3, 2.2, 1.4],
    [-10.4, 10.16, -13.55, 1.5, 0.9, 1.2],
    [-10.35, 10.18, -9.85, 1.6, 1.0, 1.3],
    [-11.55, 10.24, -11.7, 1.5, 1.1, 2.7],
    [-9.6, 10.26, -11.7, 0.8, 0.5, 2.15],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of ledgeSpecs) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), ledgeRockMat);
    rock.position.set(rx, ry, rz);
    rock.scale.set(sx, sy, sz);
    rock.rotation.set(0.2, rx * 0.7, 0.1);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }
  const lipWater = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 3.15),
    new THREE.MeshStandardMaterial({ color: 0x67c6c8, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.92 }),
  );
  lipWater.rotation.x = -Math.PI / 2;
  lipWater.position.set(-10.72, 10.44, -11.7);
  scene.add(lipWater);

  // Mist particles at the pool base and along the pool rim.
  const mistCount = 46;
  const mistPositions = new Float32Array(mistCount * 3);
  const mistSeeds = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i += 1) {
    const a = (i * 2.399) % (Math.PI * 2);
    const r = 0.8 + ((i * 13) % 10) * 0.3;
    mistPositions[i * 3] = -9.15 + Math.cos(a) * r * 0.72;
    mistPositions[i * 3 + 1] = -0.15 + ((i * 7) % 11) * 0.22;
    mistPositions[i * 3 + 2] = -11.7 + Math.sin(a) * r * 1.0;
    mistSeeds[i] = i / mistCount;
  }
  const mistGeometry = new THREE.BufferGeometry();
  mistGeometry.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  mistGeometry.setAttribute('aSeed', new THREE.BufferAttribute(mistSeeds, 1));
  const mistUniforms = { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } };
  const mistMaterial = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float phase = aSeed * 6.2831;
        p.y += mod(uTime * (0.16 + aSeed * 0.12) + aSeed * 4.0, 2.6) - 0.4;
        p.x += sin(phase + uTime * 0.35) * 0.45;
        p.z += cos(phase * 0.7 + uTime * 0.28) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (115.0 + aSeed * 85.0) * uPixelRatio / max(1.0, -mv.z);
        vAlpha = 0.24 * (1.0 - smoothstep(1.2, 2.8, p.y));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(0.94, 0.99, 1.0, soft * vAlpha);
      }
    `,
  });
  const mist = new THREE.Points(mistGeometry, mistMaterial);
  mist.frustumCulled = false;
  mist.renderOrder = 4;
  scene.add(mist);

  // Pollen / light motes drifting through the valley.
  const moteCount = 90;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    const x = ((i * 37) % 100) / 100 * 34 - 13;
    const z = ((i * 61) % 100) / 100 * 30 - 14;
    const y = 1.8 + ((i * 29) % 100) / 100 * 9;
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = y;
    motePositions[i * 3 + 2] = z;
    moteSeeds[i] = (i * 0.618) % 1;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeometry.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));
  const moteUniforms = { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }, uColor: { value: new THREE.Color(0xffe9b8) } };
  const motes = new THREE.Points(moteGeometry, new THREE.ShaderMaterial({
    uniforms: moteUniforms,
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
        p.x += sin(uTime * 0.22 + aSeed * 20.0) * 0.9;
        p.y += sin(uTime * 0.3 + aSeed * 31.0) * 0.45;
        p.z += cos(uTime * 0.18 + aSeed * 17.0) * 0.8;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.0 + aSeed * 3.0) * uPixelRatio * (16.0 / max(8.0, -mv.z));
        vAlpha = 0.22 + 0.25 * sin(uTime * 0.5 + aSeed * 24.0) * 0.5 + 0.12;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float a = smoothstep(0.5, 0.05, d) * vAlpha;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  }));
  motes.frustumCulled = false;
  scene.add(motes);

  return { water, waterTexture, waterMaterial, pool, poolMaterial, fall, veil, fallUniforms, mistUniforms, moteUniforms, mist, motes };
}

/* ------------------------------------------------------------------ */
/* Forest, trail details, owl perch                                    */
/* ------------------------------------------------------------------ */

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

function distanceToSegment2D(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz), 0, 1);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

function isBuildClearing(x, z) {
  const anchors = WORLD.anchors;
  if (x > -13.8 && x < -6.2 && z > -15.5 && z < -4.2) return true;
  if (Math.hypot(x - anchors.cabin.x, z - anchors.cabin.z) < 6.0) return true;
  if (distanceToSegment2D(x, z, anchors.steps.start.x, anchors.steps.start.z, anchors.steps.end.x, anchors.steps.end.z) < 2.8) return true;
  if (Math.abs(z - anchors.bridge.z) < 2.7 && Math.abs(x - anchors.bridge.centerX) < 4.2) return true;
  for (const lantern of anchors.lanterns) {
    if (Math.hypot(x - lantern.position.x, z - lantern.position.z) < 1.8) return true;
  }
  if (Math.hypot(x - anchors.owlPerch.x, z - anchors.owlPerch.z) < 1.8) return true;
  if (Math.hypot(x - 4.6, z - 12.6) < 6.4) return true;
  if (z > 3.2 && x > -2.5 && x < 13.5) return true;
  if (x > 9 && z > 16) return true;
  return false;
}

function inWater(x, z) {
  if (z > -15.5 && Math.abs(x - streamX(z)) < 3.6) return true;
  return Math.hypot((x + 8.2) / 1.2, z + 11.6) < 4.9;
}

function buildForest({ scene }) {
  const random = mulberry32(20261228);
  const treePositions = [];
  let attempts = 0;
  while (treePositions.length < 52 && attempts < 1800) {
    attempts += 1;
    const x = -27 + random() * 52;
    const z = -24 + random() * 42;
    const y = heightAt(x, z);
    if (y < 0.55 || y > 13.2) continue;
    if (inWater(x, z) || isBuildClearing(x, z)) continue;
    // Keep the foreground valley open so the bridge, steps, cast, and cabin read clearly.
    if (z > -4.5 && x > -10.5 && x < 19) continue;
    if (z > 8) continue;
    const spacing = treePositions.every((p) => Math.hypot(p.x - x, p.z - z) > 2.5);
    if (!spacing) continue;
    treePositions.push({ x, y, z, height: 5.2 + random() * 4.6, rotation: random() * Math.PI * 2, tint: random() });
  }

  // A few conifers framing the left cliff rim, away from the waterfall sightline.
  const rimTrees = [[-13.4, -1.4, 6.2], [-15.9, 2.0, 7.0], [-12.6, 4.8, 5.4], [-16.4, -6.2, 7.4], [-18.2, 4.6, 7.6]];
  for (const [x, z, height] of rimTrees) {
    const y = heightAt(x, z);
    if (y < 0.5 || y > 12.5 || inWater(x, z) || isBuildClearing(x, z)) continue;
    if (treePositions.some((p) => Math.hypot(p.x - x, p.z - z) < 1.9)) continue;
    treePositions.push({ x, y, z, height, rotation: random() * Math.PI * 2, tint: random() });
  }

  const trunkGeometry = new THREE.CylinderGeometry(0.72, 1, 1, 6);
  const coneGeometry = new THREE.ConeGeometry(1, 1, 7);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x5c4334, roughness: 1, flatShading: true });
  const foliageMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x2f5f47, roughness: 0.95, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x386d4f, roughness: 0.95, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x497f58, roughness: 0.95, flatShading: true }),
  ];
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treePositions.length);
  const layers = foliageMaterials.map((material) => new THREE.InstancedMesh(coneGeometry, material, treePositions.length));
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  treePositions.forEach((tree, i) => {
    const h = tree.height;
    const r = h * 0.2;
    dummy.position.set(tree.x, tree.y + h * 0.14, tree.z);
    dummy.rotation.set(0, tree.rotation, 0);
    dummy.scale.set(r * 0.24, h * 0.3, r * 0.24);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const layerSpecs = [
      { y: 0.43, height: 0.46, radius: 1.0 },
      { y: 0.61, height: 0.38, radius: 0.78 },
      { y: 0.79, height: 0.32, radius: 0.56 },
    ];
    layerSpecs.forEach((spec, layerIndex) => {
      dummy.position.set(tree.x, tree.y + h * spec.y, tree.z);
      dummy.rotation.set(0, tree.rotation + layerIndex * 0.55, 0);
      dummy.scale.set(r * spec.radius, h * spec.height, r * spec.radius);
      dummy.updateMatrix();
      layers[layerIndex].setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.36 + tree.tint * 0.035, 0.28 + tree.tint * 0.1, 0.33 + tree.tint * 0.1 + layerIndex * 0.035);
      layers[layerIndex].setColorAt(i, tint);
    });
  });
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  trunks.instanceMatrix.needsUpdate = true;
  scene.add(trunks);
  layers.forEach((layer) => {
    layer.castShadow = true;
    layer.receiveShadow = true;
    layer.instanceMatrix.needsUpdate = true;
    if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    scene.add(layer);
  });

  // Ferny shrubs and moss mounds.
  const shrubGeometry = new THREE.IcosahedronGeometry(1, 0);
  const shrubMaterial = new THREE.MeshStandardMaterial({ color: 0x5e8f52, roughness: 1, flatShading: true });
  const shrubCount = 64;
  const shrubs = new THREE.InstancedMesh(shrubGeometry, shrubMaterial, shrubCount);
  let placed = 0;
  let guard = 0;
  while (placed < shrubCount && guard < 900) {
    guard += 1;
    const x = -22 + random() * 44;
    const z = -22 + random() * 42;
    const y = heightAt(x, z);
    if (y < 0.35 || y > 10 || inWater(x, z) || isBuildClearing(x, z)) continue;
    const s = 0.55 + random() * 0.85;
    dummy.position.set(x, y + s * 0.22, z);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.scale.set(s * 1.35, s * 0.55, s * 1.1);
    dummy.updateMatrix();
    shrubs.setMatrixAt(placed, dummy.matrix);
    tint.setHSL(0.27 + random() * 0.06, 0.3, 0.34 + random() * 0.12);
    shrubs.setColorAt(placed, tint);
    placed += 1;
  }
  shrubs.count = placed;
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  scene.add(shrubs);

  // River stones and cliff boulders.
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x878780, roughness: 1, flatShading: true });
  const rockCount = 42;
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, rockCount);
  placed = 0;
  guard = 0;
  while (placed < rockCount && guard < 900) {
    guard += 1;
    const x = -20 + random() * 38;
    const z = -20 + random() * 36;
    const y = heightAt(x, z);
    const nearCreek = z > -14 && Math.abs(x - streamX(z)) < 4.4;
    const nearPool = Math.hypot(x + 8.2, z + 11.6) < 6.4;
    const nearCliff = x < -9.5 && y > 2;
    if (!(nearCreek || nearPool || nearCliff) || isBuildClearing(x, z)) continue;
    if (y < -1.1) continue;
    const s = 0.28 + random() * 0.85;
    dummy.position.set(x, y + s * 0.28, z);
    dummy.rotation.set(random() * 0.8, random() * Math.PI, random() * 0.6);
    dummy.scale.set(s * (0.85 + random() * 0.5), s * (0.55 + random() * 0.45), s * (0.8 + random() * 0.5));
    dummy.updateMatrix();
    rocks.setMatrixAt(placed, dummy.matrix);
    tint.setHSL(0.1, 0.03, 0.42 + random() * 0.16);
    rocks.setColorAt(placed, tint);
    placed += 1;
  }
  rocks.count = placed;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);

  // Tiny wildflower dots to catch the sun.
  const flowerGeometry = new THREE.OctahedronGeometry(0.09, 0);
  const flowerMaterial = new THREE.MeshStandardMaterial({ color: 0xffe6a3, roughness: 0.7, emissive: 0xffc86a, emissiveIntensity: 0.12 });
  const flowerCount = 70;
  const flowers = new THREE.InstancedMesh(flowerGeometry, flowerMaterial, flowerCount);
  placed = 0;
  guard = 0;
  while (placed < flowerCount && guard < 700) {
    guard += 1;
    const x = -7 + random() * 17;
    const z = -1 + random() * 19;
    const y = heightAt(x, z);
    if (y < 0.25 || y > 7 || inWater(x, z) || isBuildClearing(x, z)) continue;
    const s = 0.75 + random() * 0.9;
    dummy.position.set(x, y + 0.22 + random() * 0.18, z);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    flowers.setMatrixAt(placed, dummy.matrix);
    tint.setHSL(random() > 0.55 ? 0.13 : 0.02, 0.55, 0.78);
    flowers.setColorAt(placed, tint);
    placed += 1;
  }
  flowers.count = placed;
  scene.add(flowers);

  return { trunks, layers, shrubs, rocks, flowers, treeCount: treePositions.length };
}

function buildStoneTrail({ scene }) {
  const group = new THREE.Group();
  group.name = 'StoneTrail';
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0xa5a294, roughness: 0.98, flatShading: true });
  const geometry = new THREE.CylinderGeometry(0.46, 0.54, 0.14, 7);
  const paths = [
    [[5.6, 15.2], [5.0, 13.8], [4.5, 12.3], [3.9, 11.2]],
    [[2.7, 10.8], [1.9, 9.3], [1.4, 7.7], [1.0, 6.2], [0.9, 4.7], [0.55, 2.6], [0.15, 1.4]],
    [[-6.0, 3.1], [-6.6, 4.8], [-7.3, 6.3]],
    [[8.2, 1.2], [8.6, -0.3], [9.0, -1.8], [9.4, -3.2], [9.8, -4.5], [10.3, -5.3]],
  ];
  let seed = 0;
  for (const path of paths) {
    for (const [x, z] of path) {
      seed += 1;
      const stone = new THREE.Mesh(geometry, stoneMaterial);
      stone.position.set(x + Math.sin(seed * 2.3) * 0.1, heightAt(x, z) + 0.065, z + Math.cos(seed * 1.7) * 0.1);
      stone.rotation.y = seed * 0.9;
      stone.scale.set(1 + Math.sin(seed * 1.3) * 0.18, 1, 0.8 + Math.cos(seed * 2.1) * 0.16);
      stone.receiveShadow = true;
      stone.castShadow = true;
      group.add(stone);
    }
  }
  scene.add(group);
  return group;
}

function buildOwlPerch({ scene, anchors }) {
  const group = new THREE.Group();
  const base = anchors.owlPerch.clone();
  base.y -= 2.15;
  group.position.copy(base);
  group.name = 'OwlPerch';

  const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x6d4b34, roughness: 0.9, flatShading: true });
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x7c7b75, roughness: 1, flatShading: true });
  const baseStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), stoneMaterial);
  baseStone.position.y = 0.15;
  baseStone.scale.set(1.15, 0.62, 1.05);
  baseStone.castShadow = true;
  baseStone.receiveShadow = true;
  group.add(baseStone);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 2.02, 7), woodMaterial);
  post.position.y = 1.08;
  post.castShadow = true;
  group.add(post);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.12, 8), woodMaterial);
  cap.position.y = 2.08;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.72, 6), woodMaterial);
  peg.rotation.z = Math.PI / 2;
  peg.position.set(0.18, 1.72, 0.02);
  peg.castShadow = true;
  group.add(peg);

  const vine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 5), new THREE.MeshStandardMaterial({ color: 0x5d8b4f, roughness: 1, flatShading: true }));
  vine.position.set(0.12, 0.48, 0.12);
  vine.scale.set(1.3, 0.7, 1.1);
  group.add(vine);

  scene.add(group);
  return group;
}

/* ------------------------------------------------------------------ */
/* Cabin — timber gable cabin with Lights On / Lights Off              */
/* ------------------------------------------------------------------ */

function buildCabin({ scene, anchors, water }) {
  const group = new THREE.Group();
  group.position.copy(anchors.cabin);
  group.rotation.y = 0.17;
  group.name = 'Cabin';

  const procedural = new THREE.Group();
  procedural.name = 'CabinProcedural';
  group.add(procedural);

  const stone = new THREE.MeshStandardMaterial({ color: 0x7a7770, roughness: 1, flatShading: true });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x5f5e5b, roughness: 1, flatShading: true });
  const timber = new THREE.MeshStandardMaterial({ color: 0x8f5f3c, roughness: 0.86 });
  const timberLight = new THREE.MeshStandardMaterial({ color: 0xa8734a, roughness: 0.86 });
  const timberDark = new THREE.MeshStandardMaterial({ color: 0x4f392d, roughness: 0.9 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x47362f, roughness: 0.92 });
  const roofTrim = new THREE.MeshStandardMaterial({ color: 0x2f2622, roughness: 0.9 });
  const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x2e5a59, roughness: 0.72 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd6aa54, roughness: 0.35, metalness: 0.7 });
  const glowBaseIntensity = 1.45;
  const glowMaterial = new THREE.MeshStandardMaterial({
    color: 0xffdda0, emissive: 0xffab4d, emissiveIntensity: glowBaseIntensity, roughness: 0.32, metalness: 0,
  });
  const glowMaterialSoft = new THREE.MeshStandardMaterial({
    color: 0xffd086, emissive: 0xff9a3f, emissiveIntensity: 1.05, roughness: 0.45,
  });
  const glowMaterials = [
    { material: glowMaterial, base: glowBaseIntensity },
    { material: glowMaterialSoft, base: 1.05 },
  ];

  const addBox = (parent, w, h, d, x, y, z, material, cast = true, receive = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  };

  // Stone plinth and foundation blocks.
  addBox(procedural, 5.45, 0.62, 4.65, 0, 0.31, 0, stone);
  addBox(procedural, 5.65, 0.18, 4.85, 0, 0.1, 0, stoneDark);
  for (let i = 0; i < 5; i += 1) {
    addBox(procedural, 0.72, 0.34, 0.2, -2.2 + i * 1.1, 0.36 + (i % 2) * 0.07, 2.34, i % 2 ? stoneDark : stone, false);
  }

  // Timber body with plank shadow lines.
  addBox(procedural, 4.65, 2.55, 3.95, 0, 1.9, 0, timber);
  for (let i = 0; i < 6; i += 1) {
    addBox(procedural, 4.7, 0.035, 0.045, 0, 0.85 + i * 0.4, 1.985, timberDark, false, false);
    addBox(procedural, 4.7, 0.035, 0.045, 0, 0.85 + i * 0.4, -1.985, timberDark, false, false);
    addBox(procedural, 0.045, 0.035, 4.0, 2.335, 0.85 + i * 0.4, 0, timberDark, false, false);
    addBox(procedural, 0.045, 0.035, 4.0, -2.335, 0.85 + i * 0.4, 0, timberDark, false, false);
  }
  // Corner posts.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(procedural, 0.2, 2.58, 0.2, sx * 2.26, 1.9, sz * 1.92, timberDark);
    }
  }

  // Gable triangles (front and back).
  const gableGeometry = new THREE.BufferGeometry();
  gableGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -2.33, 3.17, 0, 2.33, 3.17, 0, 0, 5.02, 0,
  ], 3));
  gableGeometry.computeVertexNormals();
  for (const z of [1.965, -1.965]) {
    const gable = new THREE.Mesh(gableGeometry, new THREE.MeshStandardMaterial({ color: 0xa16d45, roughness: 0.88, side: THREE.DoubleSide }));
    gable.position.z = z;
    gable.castShadow = true;
    procedural.add(gable);
  }
  // Gable trim beams.
  for (const side of [-1, 1]) {
    const trim = addBox(procedural, 0.14, 2.75, 0.16, side * 1.2, 4.08, 2.02, timberDark);
    trim.rotation.z = side * 0.64;
  }

  // Roof panels with overhang, ridge cap, and a little moss.
  const slopeAngle = Math.atan2(2.02, 2.72);
  const roofLength = Math.hypot(2.02, 2.72) + 0.42;
  for (const side of [-1, 1]) {
    const panel = addBox(procedural, roofLength, 0.18, 5.15, side * 1.39, 4.16, 0, roof);
    panel.rotation.z = -side * slopeAngle;
    const fascia = addBox(procedural, roofLength, 0.09, 0.12, side * 1.39, 4.0, 2.6, roofTrim);
    fascia.rotation.z = -side * slopeAngle;
  }
  addBox(procedural, 0.2, 0.18, 5.22, 0, 5.16, 0, roofTrim);
  const mossMaterial = new THREE.MeshStandardMaterial({ color: 0x5c7b4d, roughness: 1, flatShading: true });
  for (const [mx, my, mz, ms] of [[-1.45, 3.83, 1.1, 0.55], [-1.05, 4.08, -0.7, 0.42], [1.7, 3.56, 0.5, 0.36]]) {
    const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(ms, 0), mossMaterial);
    moss.position.set(mx, my, mz);
    moss.scale.set(1.5, 0.18, 0.9);
    procedural.add(moss);
  }

  // Chimney and smoke.
  addBox(procedural, 0.78, 2.6, 0.78, -1.72, 4.2, -0.95, stone);
  addBox(procedural, 0.94, 0.2, 0.94, -1.72, 5.55, -0.95, stoneDark);
  addBox(procedural, 0.54, 0.14, 0.54, -1.72, 5.72, -0.95, stoneDark);
  const smokeMaterial = new THREE.MeshBasicMaterial({ color: 0xf6f2e9, transparent: true, opacity: 0.28, depthWrite: false });
  const smoke = [];
  for (let i = 0; i < 4; i += 1) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), smokeMaterial.clone());
    puff.position.set(-1.72, 5.9, -0.95);
    puff.userData.seed = i / 4;
    procedural.add(puff);
    smoke.push(puff);
  }

  // Windows: frame + warm pane + mullions.
  const addWindow = (w, h, x, y, z, rotationY = 0, addBoxPlanter = false) => {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    win.rotation.y = rotationY;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), glowMaterial);
    win.add(pane);
    const frame = 0.1;
    const depth = 0.12;
    addBox(win, w + frame * 2, frame, depth, 0, h / 2 + frame / 2, 0.03, timberDark);
    addBox(win, w + frame * 2, frame, depth, 0, -h / 2 - frame / 2, 0.03, timberDark);
    addBox(win, frame, h, depth, -w / 2 - frame / 2, 0, 0.03, timberDark);
    addBox(win, frame, h, depth, w / 2 + frame / 2, 0, 0.03, timberDark);
    addBox(win, 0.045, h, 0.06, 0, 0, 0.065, timberDark, false, false);
    addBox(win, w, 0.045, 0.06, 0, 0, 0.065, timberDark, false, false);
    addBox(win, w + frame * 2 + 0.14, 0.09, 0.2, 0, -h / 2 - frame - 0.03, 0.06, timberDark);
    if (addBoxPlanter) {
      addBox(win, w + 0.2, 0.24, 0.32, 0, -h / 2 - frame - 0.22, 0.22, timberLight);
      const leaf = new THREE.MeshStandardMaterial({ color: 0x4f7f4d, roughness: 1, flatShading: true });
      for (let i = 0; i < 4; i += 1) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), leaf);
        blob.position.set(-w / 2 + 0.12 + i * (w - 0.24) / 3, -h / 2 - frame - 0.08, 0.28);
        win.add(blob);
        const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffd35f : 0xf7a86b, roughness: 0.7 }));
        bloom.position.set(blob.position.x + 0.05, blob.position.y + 0.12, 0.34);
        win.add(bloom);
      }
    }
    procedural.add(win);
    return win;
  };

  addWindow(1.08, 1.12, -1.28, 2.12, 2.0, 0, true);
  addWindow(1.08, 1.12, 1.28, 2.12, 2.0, 0, true);
  addWindow(0.9, 1.06, 2.36, 2.12, -0.98, Math.PI / 2);
  addWindow(0.9, 1.06, 2.36, 2.12, 0.78, Math.PI / 2);
  addWindow(0.9, 1.06, -2.36, 2.12, 0.68, -Math.PI / 2);

  // Round gable window.
  const gableWindow = new THREE.Group();
  gableWindow.position.set(0, 3.95, 1.99);
  const roundPane = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), glowMaterial);
  gableWindow.add(roundPane);
  const roundFrame = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.075, 8, 28), timberDark);
  roundFrame.position.z = 0.035;
  gableWindow.add(roundFrame);
  addBox(gableWindow, 0.045, 0.8, 0.05, 0, 0, 0.05, timberDark, false, false);
  addBox(gableWindow, 0.8, 0.045, 0.05, 0, 0, 0.05, timberDark, false, false);
  procedural.add(gableWindow);

  // Door with small glowing pane and brass handle.
  const door = new THREE.Group();
  door.position.set(0, 1.78, 2.0);
  addBox(door, 0.98, 2.02, 0.12, 0, 0, 0, timberDark);
  addBox(door, 0.86, 1.9, 0.14, 0, 0, 0.03, doorMaterial);
  addBox(door, 0.5, 0.48, 0.06, 0, 0.48, 0.1, glowMaterialSoft, false, false);
  addBox(door, 0.035, 0.48, 0.075, 0, 0.48, 0.115, timberDark, false, false);
  addBox(door, 0.5, 0.035, 0.075, 0, 0.48, 0.115, timberDark, false, false);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), brass);
  handle.position.set(0.31, -0.08, 0.12);
  door.add(handle);
  procedural.add(door);

  // Porch deck, steps, posts, and pitched porch roof.
  addBox(procedural, 5.1, 0.22, 1.7, 0, 0.65, 2.82, timber);
  addBox(procedural, 1.75, 0.17, 0.6, 0, 0.5, 3.9, timberLight);
  addBox(procedural, 1.95, 0.14, 0.55, 0, 0.34, 4.35, stone);
  for (const side of [-1, 1]) {
    addBox(procedural, 0.18, 2.52, 0.18, side * 2.18, 1.96, 3.46, timberDark);
    addBox(procedural, 0.26, 0.16, 0.26, side * 2.18, 0.78, 3.46, stoneDark);
  }
  addBox(procedural, 4.95, 0.18, 0.2, 0, 3.16, 3.46, timberDark);
  const porchRoof = addBox(procedural, 5.25, 0.14, 2.15, 0, 3.31, 2.72, roof);
  porchRoof.rotation.x = 0.22;
  // Simple side railings.
  for (const side of [-1, 1]) {
    addBox(procedural, 1.0, 0.09, 0.12, side * 1.5, 1.34, 3.46, timberLight);
    for (let i = 0; i < 3; i += 1) {
      addBox(procedural, 0.08, 0.72, 0.08, side * (1.12 + i * 0.38), 0.98, 3.46, timberLight);
    }
  }

  // Glow lights (real point lights + bloom handles the halo).
  const lights = [];
  const porchLight = new THREE.PointLight(0xffb55c, 34, 15, 2);
  porchLight.position.set(0, 2.35, 3.05);
  procedural.add(porchLight);
  lights.push({ light: porchLight, base: 34 });
  const sideLight = new THREE.PointLight(0xffb55c, 18, 10, 2);
  sideLight.position.set(3.1, 2.2, 0.2);
  procedural.add(sideLight);
  lights.push({ light: sideLight, base: 18 });

  // Warm glow sprite at the door and side windows for extra softness.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const gradient = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,190,95,0.85)');
  gradient.addColorStop(0.45, 'rgba(255,170,70,0.26)');
  gradient.addColorStop(1, 'rgba(255,160,60,0)');
  gctx.fillStyle = gradient;
  gctx.fillRect(0, 0, 128, 128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  const halos = [];
  const haloSpecs = [[0, 2.12, 2.15, 2.0], [3.02, 2.12, 0.2, 2.5], [-2.2, 2.12, 1.15, 1.7]];
  for (const [hx, hy, hz, size] of haloSpecs) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffc16e, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.position.set(hx, hy, hz);
    sprite.scale.set(size, size, 1);
    procedural.add(sprite);
    halos.push(sprite);
  }

  // Small porch boot brush / bench detail.
  addBox(procedural, 1.15, 0.1, 0.36, -1.45, 0.99, 2.85, timberLight);
  for (const bx of [-1.9, -1.0]) addBox(procedural, 0.12, 0.32, 0.32, bx, 0.9, 2.85, timberDark);

  scene.add(group);

  const cabin = {
    group,
    procedural,
    glowMaterials,
    glowLights: lights,
    halos,
    smoke,
    lightsOn: true,
    setLights(on) {
      cabin.lightsOn = Boolean(on);
      for (const item of glowMaterials) item.material.emissiveIntensity = cabin.lightsOn ? item.base : 0.025;
      for (const item of lights) item.light.intensity = cabin.lightsOn ? item.base : 0;
      for (const halo of halos) halo.visible = cabin.lightsOn;
    },
    update(time, motion) {
      const localTime = time * motion;
      for (const puff of smoke) {
        const phase = (puff.userData.seed + localTime * 0.065) % 1;
        puff.position.y = 5.95 + phase * 2.6;
        puff.position.x = -1.72 + Math.sin(phase * 5.2 + puff.userData.seed * 8) * 0.42 * phase;
        puff.position.z = -0.95 + Math.cos(phase * 4.1 + puff.userData.seed * 5) * 0.25 * phase;
        const s = 0.55 + phase * 1.35;
        puff.scale.setScalar(s);
        puff.material.opacity = (1 - phase) * 0.3 * (motion > 0 ? 1 : 0.75);
      }
    },
  };
  return cabin;
}

/* ------------------------------------------------------------------ */
/* Scene API: lights, mood, picking, update, optional GLB/HDR hooks    */
/* ------------------------------------------------------------------ */

function attachSceneApi(world, env, cabin) {
  const { scene, camera, renderer, controls, anchors } = world;
  const raycaster = new THREE.Raycaster();

  world.setCabinLights = (on) => {
    world.cabinLightsOn = Boolean(on);
    cabin.setLights(world.cabinLightsOn);
    if (typeof world.onLightsChange === 'function') world.onLightsChange(world.cabinLightsOn);
  };

  world.applyMood = (moodId) => {
    const id = MOOD_PALETTES[moodId] ? moodId : 'sunlit';
    const palette = MOOD_PALETTES[id];
    world.mood = id;
    env.skyUniforms.uTop.value.setHex(palette.skyTop);
    env.skyUniforms.uHorizon.value.setHex(palette.skyHorizon);
    env.skyUniforms.uSunColor.value.setHex(palette.sunGlow);
    const skySun = id === 'dusk' ? [-0.72, 0.07, -0.48] : id === 'golden' ? [-0.68, 0.22, -0.44] : [-0.52, 0.46, -0.55];
    env.skyUniforms.uSunDirection.value.set(skySun[0], skySun[1], skySun[2]).normalize();
    scene.fog.color.setHex(palette.fogColor);
    scene.fog.density = palette.fogDensity;
    renderer.toneMappingExposure = palette.exposure;
    env.sun.color.setHex(palette.sunColor);
    env.sun.intensity = palette.sunIntensity;
    env.sun.position.set(...palette.sunPosition);
    env.sun.target.updateMatrixWorld();
    env.hemi.color.setHex(palette.hemiSky);
    env.hemi.groundColor.setHex(palette.hemiGround);
    env.hemi.intensity = palette.hemiIntensity;
    env.fill.color.setHex(palette.fillColor);
    env.fill.intensity = palette.fillIntensity;
    scene.environmentIntensity = palette.envIntensity;
    if (world.bloomPass) world.bloomPass.strength = palette.bloom;
    if (env.water) {
      env.water.waterMaterial.color.setHex(palette.waterShallow);
      env.water.poolMaterial.color.setHex(palette.waterShallow);
      env.water.moteUniforms.uColor.value.setHex(id === 'dusk' ? 0xffd7a3 : 0xffe9b8);
      env.water.fall.material.uniforms.uTime.value = env.water.fallUniforms.uTime.value;
    }
    if (env.backdrop?.clouds) {
      env.backdrop.clouds.children.forEach((bank) => {
        bank.children.forEach((puff) => {
          puff.material.color.setHex(id === 'dusk' ? 0x8b8fa8 : id === 'golden' ? 0xffd7b0 : 0xfff8ec);
        });
      });
    }
    if (env.backdrop?.rays) env.backdrop.rays.visible = id !== 'dusk';
  };

  world.setCalm = (on) => {
    world.calm = Boolean(on);
  };

  world.setReducedMotion = (on) => {
    world.reducedMotion = Boolean(on);
  };

  world.ndcFromEvent = (event) => {
    const rect = world.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  };

  world.pick = (ndc, objects) => {
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(objects, true);
  };

  world.update = (dt, time) => {
    const step = Math.min(dt, 0.05);
    controls.update();
    const motion = world.reducedMotion ? 0 : world.calm ? 0.5 : 1;
    const water = env.water;
    if (water) {
      water.waterTexture.offset.y -= step * 0.032 * motion;
      water.waterTexture.offset.x = Math.sin(time * 0.11) * 0.018 * motion;
      water.fallUniforms.uTime.value = time * motion;
      water.mistUniforms.uTime.value = time * motion;
      water.moteUniforms.uTime.value = time * motion;
      water.motes.visible = !world.reducedMotion;
    }
    cabin.update(time, motion);
  };

  world.render = () => {
    if (world.composer) world.composer.render();
    else renderer.render(scene, camera);
  };

  // Apply the opening mood + default Lights On state.
  world.applyMood('sunlit');
  world.setCabinLights(true);

  world.ready = (async () => {
    const tasks = [];

    // 1) Optional HDRI environment for PBR reflections.
    tasks.push(loadOptionalHDR(ASSET_SLOTS.environment.skyHdri).then((texture) => {
      if (!texture) return;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = texture;
      scene.environmentIntensity = MOOD_PALETTES[world.mood]?.envIntensity ?? 0.55;
      world.assetsLoaded.skyHdri = true;
      world.onAsset?.('skyHdri');
    }));

    // 2) Optional ridge backdrop GLB (replaces procedural far peaks/clouds).
    tasks.push(loadOptionalGLTF(ASSET_SLOTS.environment.ridgeBackdrop).then((gltf) => {
      if (!gltf) return;
      const model = gltf.scene;
      model.name = 'RidgeBackdropGLB';
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
      });
      scene.add(model);
      if (env.backdrop?.group) env.backdrop.group.visible = false;
      world.assetsLoaded.ridgeBackdrop = true;
      world.onAsset?.('ridgeBackdrop');
    }));

    // 3) Optional cabin GLB (replaces procedural cabin shell, keeps light rig).
    tasks.push(loadOptionalGLTF(ASSET_SLOTS.environment.cabin).then((gltf) => {
      if (!gltf) return;
      const model = gltf.scene;
      model.name = 'CabinGLB';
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
        cabin.glowMaterials.push({ material, base });
      }
      cabin.setLights(world.cabinLightsOn);
      world.assetsLoaded.cabin = true;
      world.onAsset?.('cabin');
    }));

    await Promise.all(tasks);
  })();

  return world;
}

export default createRidgeScene;
