import * as THREE from 'three';

/**
 * pieces.js — Procedural build pieces, shared materials, hit volumes, and
 * GLB helper functions. Keeps builder.js focused on placement + interaction.
 * Local +Z is forward / uphill; bridge spans local X; base sits at y = 0.
 */

export const PIECE_DEFS = Object.freeze({
  // Guided blueprints
  steps: Object.freeze({
    id: 'steps', label: 'Cliffside Steps', short: 'Steps', sound: 'stone', dust: 0xe6d8be,
    markerY: 1.95, ringRadius: 1.02, template: 'steps',
    hit: { type: 'box', size: [2.6, 1.5, 1.9], pos: [0, 0.25, 0] },
  }),
  bridge: Object.freeze({
    id: 'bridge', label: 'Timber Bridge', short: 'Bridge', sound: 'wood', dust: 0xe3bd92,
    markerY: 1.95, ringRadius: 1.02, template: 'bridge',
    hit: { type: 'box', size: [1.55, 1.45, 2.5], pos: [0, 0.5, 0] },
  }),
  lanterns: Object.freeze({
    id: 'lanterns', label: 'Lanterns', short: 'Lanterns', sound: 'stone', dust: 0xffdf9e,
    markerY: 3.45, ringRadius: 0.64, template: 'lanterns',
    hit: { type: 'cylinder', radius: 0.62, height: 2.6, pos: [0, 1.3, 0] },
  }),
  // Freeform palette pieces
  'stone-steps': Object.freeze({
    id: 'stone-steps', label: 'Stone Steps', short: 'Stone Steps', sound: 'stone', dust: 0xe6d8be,
    markerY: 1.95, ringRadius: 1.02, template: 'steps',
    hit: { type: 'box', size: [2.6, 1.5, 1.9], pos: [0, 0.25, 0] },
  }),
  'timber-bridge': Object.freeze({
    id: 'timber-bridge', label: 'Timber Bridge', short: 'Timber Bridge', sound: 'wood', dust: 0xe3bd92,
    markerY: 1.95, ringRadius: 1.02, template: 'bridge',
    hit: { type: 'box', size: [1.55, 1.45, 2.5], pos: [0, 0.5, 0] },
  }),
  'pine-tree': Object.freeze({
    id: 'pine-tree', label: 'Pine Tree', short: 'Pine Tree', sound: 'wood', dust: 0xbcd49a,
    markerY: 5.35, ringRadius: 0.95, template: null,
    hit: { type: 'cylinder', radius: 0.9, height: 4.4, pos: [0, 2.2, 0] },
  }),
  wildflowers: Object.freeze({
    id: 'wildflowers', label: 'Wildflowers', short: 'Wildflowers', sound: 'wood', dust: 0xdce7b2,
    markerY: 1.35, ringRadius: 0.74, template: null,
    hit: { type: 'cylinder', radius: 0.72, height: 1.05, pos: [0, 0.5, 0] },
  }),
  'moss-boulder': Object.freeze({
    id: 'moss-boulder', label: 'Moss Boulder', short: 'Moss Boulder', sound: 'stone', dust: 0xc5c8b4,
    markerY: 1.75, ringRadius: 0.96, template: null,
    hit: { type: 'cylinder', radius: 0.98, height: 1.35, pos: [0, 0.65, 0] },
  }),
  'garden-lantern': Object.freeze({
    id: 'garden-lantern', label: 'Garden Lantern', short: 'Garden Lantern', sound: 'stone', dust: 0xffdf9e,
    markerY: 2.65, ringRadius: 0.62, template: null,
    hit: { type: 'cylinder', radius: 0.56, height: 2.0, pos: [0, 1.0, 0] },
  }),
});

export const M = {
  stone: new THREE.MeshStandardMaterial({ color: 0xaaa79a, roughness: 0.98, flatShading: true }),
  stoneLight: new THREE.MeshStandardMaterial({ color: 0xc0bbab, roughness: 0.96, flatShading: true }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x7e7e77, roughness: 1, flatShading: true }),
  stoneWarm: new THREE.MeshStandardMaterial({ color: 0xb9ad94, roughness: 0.96, flatShading: true }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d5b3a, roughness: 0.9 }),
  woodLight: new THREE.MeshStandardMaterial({ color: 0xad784b, roughness: 0.88 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5c3c2b, roughness: 0.92 }),
  woodEnd: new THREE.MeshStandardMaterial({ color: 0xc18a58, roughness: 0.86 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.55, metalness: 0.45 }),
  moss: new THREE.MeshStandardMaterial({ color: 0x628550, roughness: 1, flatShading: true }),
  mossLight: new THREE.MeshStandardMaterial({ color: 0x7c9a5c, roughness: 1, flatShading: true }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf5c35a, roughness: 0.55, metalness: 0.25 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x3f6b4c, roughness: 0.96, flatShading: true }),
  pineLight: new THREE.MeshStandardMaterial({ color: 0x527e59, roughness: 0.96, flatShading: true }),
  pineDark: new THREE.MeshStandardMaterial({ color: 0x315843, roughness: 0.98, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x6d4b34, roughness: 0.96, flatShading: true }),
  boulder: new THREE.MeshStandardMaterial({ color: 0x878b84, roughness: 1, flatShading: true }),
  boulderDark: new THREE.MeshStandardMaterial({ color: 0x6b706b, roughness: 1, flatShading: true }),
  stem: new THREE.MeshStandardMaterial({ color: 0x5f8a4c, roughness: 0.95 }),
  flowerYellow: new THREE.MeshStandardMaterial({ color: 0xffd35f, roughness: 0.72, flatShading: true }),
  flowerCoral: new THREE.MeshStandardMaterial({ color: 0xf7a86b, roughness: 0.72, flatShading: true }),
  flowerCream: new THREE.MeshStandardMaterial({ color: 0xf5ead0, roughness: 0.8, flatShading: true }),
  flowerLilac: new THREE.MeshStandardMaterial({ color: 0xc7b3e8, roughness: 0.76, flatShading: true }),
};

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 12),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  icosa: new THREE.IcosahedronGeometry(1, 0),
  sphere: new THREE.SphereGeometry(1, 12, 9),
};

export const ghostMaterial = new THREE.MeshStandardMaterial({
  color: 0xffd46f, emissive: 0xffa92e, emissiveIntensity: 1.85, roughness: 0.3, metalness: 0.12,
  transparent: true, opacity: 0.82, depthWrite: false,
});
export const ghostEdgeMaterial = new THREE.LineBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 1 });
export const ghostBeaconMaterial = new THREE.MeshBasicMaterial({
  color: 0xffcf6a, transparent: true, opacity: 0.2, depthWrite: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
});
export const ghostMarkerMaterial = new THREE.MeshStandardMaterial({
  color: 0xffdc80, emissive: 0xffb12f, emissiveIntensity: 2.4, roughness: 0.24, metalness: 0.2,
});

function addPart(parent, geometry, material, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], ghost = false, cast = true } = {}) {
  const mesh = new THREE.Mesh(geometry, ghost ? ghostMaterial : material);
  mesh.position.set(p[0], p[1], p[2]);
  mesh.scale.set(s[0], s[1], s[2]);
  mesh.rotation.set(r[0], r[1], r[2]);
  mesh.castShadow = !ghost && cast;
  mesh.receiveShadow = !ghost;
  parent.add(mesh);
  if (ghost) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), ghostEdgeMaterial);
    edges.position.copy(mesh.position);
    edges.scale.copy(mesh.scale);
    edges.rotation.copy(mesh.rotation);
    edges.renderOrder = 6;
    parent.add(edges);
  }
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Procedural piece factories                                          */
/* ------------------------------------------------------------------ */

function makeStepPiece(index, ghost = false) {
  const group = new THREE.Group();
  const slabMat = index % 2 === 0 ? M.stoneLight : M.stoneWarm;
  // Slab top is local y = 0 (the snap anchor).
  addPart(group, GEO.box, slabMat, { p: [0, -0.14, 0], s: [2.18, 0.28, 1.38], ghost });
  addPart(group, GEO.box, M.stone, { p: [0, -0.05, 0.61], s: [2.3, 0.2, 0.2], ghost });
  addPart(group, GEO.box, M.stoneDark, { p: [-0.58, -0.58, -0.05], s: [0.68, 0.62, 0.98], ghost });
  addPart(group, GEO.box, M.stone, { p: [0.58, -0.62, 0.02], s: [0.7, 0.7, 0.9], ghost });
  addPart(group, GEO.box, M.stoneDark, { p: [0.05, -0.3, 0.56], s: [1.92, 0.24, 0.18], ghost });
  const side = index % 2 === 0 ? 1 : -1;
  addPart(group, GEO.dodeca, M.stone, { p: [side * 1.12, -0.16, -0.25], s: [0.24, 0.2, 0.3], r: [0.2, 0.6, 0.1], ghost });
  addPart(group, GEO.dodeca, M.stoneLight, { p: [-side * 1.06, -0.1, 0.38], s: [0.2, 0.16, 0.22], r: [0.1, 0.3, 0.2], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [-side * 0.96, 0.02, -0.52], s: [0.26, 0.1, 0.18], ghost: ghost, cast: false });
  addPart(group, GEO.box, M.stoneLight, { p: [side * 0.15, -0.01, 0.43], s: [0.5, 0.04, 0.24], ghost, cast: false });
  return group;
}

function makeBridgePiece(index, ghost = false) {
  const group = new THREE.Group();
  // Deck top is local y = 0. Span runs along local X (1.4 m per piece).
  for (let i = 0; i < 5; i += 1) {
    const x = -0.56 + i * 0.28;
    addPart(group, GEO.box, i % 2 === 0 ? M.woodLight : M.wood, {
      p: [x, -0.065, 0], s: [0.245, 0.13, 2.12], r: [0, 0, (i % 2 ? 1 : -1) * 0.008], ghost,
    });
    addPart(group, GEO.box, M.woodEnd, { p: [x, -0.07, 1.065], s: [0.235, 0.105, 0.035], ghost, cast: false });
    addPart(group, GEO.box, M.woodEnd, { p: [x, -0.07, -1.065], s: [0.235, 0.105, 0.035], ghost, cast: false });
  }
  for (const z of [-0.8, 0.8]) {
    addPart(group, GEO.box, M.woodDark, { p: [0, -0.21, z], s: [1.4, 0.22, 0.16], ghost });
  }
  for (const z of [-0.94, 0.94]) {
    for (const x of [-0.56, 0.56]) {
      addPart(group, GEO.box, M.woodDark, { p: [x, 0.48, z], s: [0.12, 1.04, 0.12], ghost });
      addPart(group, GEO.box, M.woodEnd, { p: [x, 1.02, z], s: [0.15, 0.06, 0.15], ghost });
    }
    addPart(group, GEO.box, M.wood, { p: [0, 0.9, z], s: [1.4, 0.09, 0.1], ghost });
    addPart(group, GEO.box, M.woodDark, { p: [0, 0.48, z], s: [1.32, 0.065, 0.075], ghost });
  }
  addPart(group, GEO.box, index % 2 === 0 ? M.stone : M.stoneDark, { p: [0, -0.64, 0], s: [0.74, 0.72, 0.62], ghost });
  addPart(group, GEO.box, M.stoneLight, { p: [0, -0.92, 0], s: [0.96, 0.28, 0.82], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [0.24, -0.26, 0.76], s: [0.2, 0.09, 0.15], ghost, cast: false });
  return group;
}

function makeLanternPiece(index, ghost = false) {
  const group = new THREE.Group();
  const glassMaterial = ghost ? ghostMaterial : new THREE.MeshStandardMaterial({
    color: 0xffdf9e, emissive: 0xffb14d, emissiveIntensity: 1.9, roughness: 0.3, metalness: 0,
  });
  addPart(group, GEO.cylinder, M.stoneDark, { p: [0, 0.11, 0], s: [0.34, 0.22, 0.34], ghost });
  addPart(group, GEO.dodeca, M.stone, { p: [0.3, 0.12, 0.12], s: [0.22, 0.15, 0.24], r: [0.2, 0.4, 0], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [-0.24, 0.18, 0.16], s: [0.2, 0.11, 0.16], ghost, cast: false });
  addPart(group, GEO.box, M.woodDark, { p: [0, 1.23, 0], s: [0.17, 2.05, 0.17], ghost });
  addPart(group, GEO.box, M.wood, { p: [0, 2.22, 0], s: [0.82, 0.13, 0.15], ghost });
  addPart(group, GEO.box, M.woodDark, { p: [0, 2.02, 0], s: [0.56, 0.085, 0.11], r: [0, 0, -0.55], ghost });
  addPart(group, GEO.box, M.woodEnd, { p: [0.38, 2.14, 0], s: [0.18, 0.16, 0.18], ghost });
  const lx = 0.28;
  addPart(group, GEO.cylinder, M.metal, { p: [lx, 2.1, 0], s: [0.025, 0.14, 0.025], ghost });
  addPart(group, GEO.cone, M.metal, { p: [lx, 1.98, 0], s: [0.21, 0.16, 0.21], r: [0, Math.PI / 4, 0], ghost });
  addPart(group, GEO.box, glassMaterial, { p: [lx, 1.8, 0], s: [0.23, 0.28, 0.23], ghost });
  addPart(group, GEO.box, M.metal, { p: [lx, 1.65, 0], s: [0.27, 0.055, 0.27], ghost });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addPart(group, GEO.box, M.metal, { p: [lx + sx * 0.125, 1.8, sz * 0.125], s: [0.035, 0.34, 0.035], ghost, cast: false });
    }
  }
  if (!ghost) {
    group.userData.glow = [{ material: glassMaterial, base: 1.9 }];
  }
  return group;
}

function makeGardenLanternPiece(index, ghost = false) {
  const group = new THREE.Group();
  const glassMaterial = ghost ? ghostMaterial : new THREE.MeshStandardMaterial({
    color: 0xffe3a8, emissive: 0xffb14d, emissiveIntensity: 2.0, roughness: 0.26, metalness: 0,
  });
  addPart(group, GEO.cylinder, M.stoneDark, { p: [0, 0.12, 0], s: [0.38, 0.24, 0.38], ghost });
  addPart(group, GEO.dodeca, M.stone, { p: [0.27, 0.13, 0.1], s: [0.21, 0.15, 0.23], r: [0.2, 0.4, 0], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [-0.24, 0.18, 0.14], s: [0.2, 0.11, 0.16], ghost, cast: false });
  addPart(group, GEO.box, M.woodDark, { p: [0, 0.95, 0], s: [0.16, 1.55, 0.16], ghost });
  addPart(group, GEO.box, M.wood, { p: [0, 1.66, 0], s: [0.64, 0.11, 0.13], ghost });
  addPart(group, GEO.box, M.woodDark, { p: [0, 1.5, 0], s: [0.44, 0.075, 0.1], r: [0, 0, -0.5], ghost });
  addPart(group, GEO.box, M.woodEnd, { p: [0.3, 1.6, 0], s: [0.16, 0.14, 0.16], ghost });
  const lx = 0.25;
  addPart(group, GEO.cylinder, M.metal, { p: [lx, 1.55, 0], s: [0.022, 0.12, 0.022], ghost });
  addPart(group, GEO.cone, M.metal, { p: [lx, 1.45, 0], s: [0.2, 0.14, 0.2], r: [0, Math.PI / 4, 0], ghost });
  addPart(group, GEO.sphere, glassMaterial, { p: [lx, 1.27, 0], s: [0.16, 0.18, 0.16], ghost });
  addPart(group, GEO.cylinder, M.metal, { p: [lx, 1.09, 0], s: [0.1, 0.045, 0.1], ghost });
  if (!ghost) {
    group.userData.glow = [{ material: glassMaterial, base: 2.0 }];
  }
  return group;
}

function makePinePiece(index, ghost = false) {
  const group = new THREE.Group();
  const sway = (index % 5) * 0.18;
  addPart(group, GEO.cylinder, M.trunk, { p: [0, 1.08, 0], s: [0.22, 2.16, 0.22], ghost });
  addPart(group, GEO.dodeca, M.trunk, { p: [0.05, 0.13, 0.02], s: [0.4, 0.24, 0.38], r: [0, sway, 0.1], ghost });
  const tiers = [
    [1.38, 2.05, 2.2, M.pine],
    [1.1, 1.85, 3.2, M.pineLight],
    [0.84, 1.6, 4.08, M.pine],
    [0.56, 1.35, 4.82, M.pineDark],
  ];
  tiers.forEach(([radius, height, y, mat], i) => {
    addPart(group, GEO.cone, mat, { p: [0, y, 0], s: [radius, height, radius], r: [0, sway + i * 0.62, 0], ghost });
  });
  addPart(group, GEO.icosa, M.moss, { p: [0.42, 0.08, 0.36], s: [0.24, 0.12, 0.2], ghost, cast: false });
  return group;
}

function makeWildflowerPiece(index, ghost = false) {
  const group = new THREE.Group();
  const bloomMats = [M.flowerYellow, M.flowerCoral, M.flowerCream, M.flowerLilac];
  addPart(group, GEO.dodeca, M.stoneDark, { p: [-0.18, 0.08, 0.14], s: [0.24, 0.13, 0.2], r: [0.2, 0.5, 0], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [0.26, 0.08, -0.2], s: [0.26, 0.11, 0.22], ghost, cast: false });
  const stems = 7;
  for (let i = 0; i < stems; i += 1) {
    const angle = (i / stems) * Math.PI * 2 + (index % 3) * 0.4;
    const radius = 0.12 + ((i * 7 + index * 3) % 5) * 0.085;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = 0.46 + ((i * 5 + index) % 4) * 0.11;
    const lean = (i % 2 ? 1 : -1) * 0.08;
    addPart(group, GEO.cylinder, M.stem, { p: [x, h / 2, z], s: [0.022, h, 0.022], r: [lean, 0, lean * 0.8], ghost, cast: false });
    const bloom = bloomMats[(i + index) % bloomMats.length];
    const br = 0.12 + ((i * 3) % 3) * 0.025;
    addPart(group, GEO.icosa, bloom, { p: [x + lean * h * 0.7, h + 0.02, z + lean * h * 0.5], s: [br, br * 0.72, br], r: [0, angle, 0.2], ghost });
    if (i % 2 === 0) {
      addPart(group, GEO.icosa, M.mossLight, { p: [x - 0.1, h * 0.42, z + 0.06], s: [0.12, 0.045, 0.07], r: [0, angle, 0.4], ghost, cast: false });
    }
  }
  return group;
}

function makeBoulderPiece(index, ghost = false) {
  const group = new THREE.Group();
  const turn = (index % 4) * 0.4;
  addPart(group, GEO.dodeca, M.boulder, { p: [0, 0.56, 0], s: [0.96, 0.72, 0.82], r: [0.12, turn, 0.08], ghost });
  addPart(group, GEO.dodeca, M.boulderDark, { p: [0.58, 0.3, 0.16], s: [0.56, 0.44, 0.5], r: [0.3, turn + 0.8, 0.1], ghost });
  addPart(group, GEO.dodeca, M.boulder, { p: [-0.52, 0.24, 0.28], s: [0.46, 0.36, 0.42], r: [0.1, turn + 1.5, 0.25], ghost });
  addPart(group, GEO.icosa, M.moss, { p: [-0.08, 1.04, -0.06], s: [0.68, 0.18, 0.56], r: [0.1, turn, 0], ghost, cast: false });
  addPart(group, GEO.icosa, M.mossLight, { p: [0.44, 0.62, 0.12], s: [0.3, 0.1, 0.26], r: [0, turn + 0.5, 0.2], ghost, cast: false });
  return group;
}

export function createProceduralPiece(kind, index, ghost = false) {
  switch (kind) {
    case 'steps':
    case 'stone-steps':
      return makeStepPiece(index, ghost);
    case 'bridge':
    case 'timber-bridge':
      return makeBridgePiece(index, ghost);
    case 'lanterns':
      return makeLanternPiece(index, ghost);
    case 'garden-lantern':
      return makeGardenLanternPiece(index, ghost);
    case 'pine-tree':
      return makePinePiece(index, ghost);
    case 'wildflowers':
      return makeWildflowerPiece(index, ghost);
    case 'moss-boulder':
      return makeBoulderPiece(index, ghost);
    default:
      return makeStepPiece(index, ghost);
  }
}

export function makeHitVolume(kind, forGhost = false) {
  const def = PIECE_DEFS[kind] || PIECE_DEFS.steps;
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  let geometry;
  if (def.hit.type === 'cylinder') geometry = new THREE.CylinderGeometry(def.hit.radius, def.hit.radius, def.hit.height, 8);
  else geometry = new THREE.BoxGeometry(def.hit.size[0], def.hit.size[1], def.hit.size[2]);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(def.hit.pos[0], def.hit.pos[1], def.hit.pos[2]);
  mesh.userData.isGhostHit = forGhost;
  mesh.userData.isPieceHit = !forGhost;
  return mesh;
}

/* ------------------------------------------------------------------ */
/* GLB helpers                                                         */
/* ------------------------------------------------------------------ */

export function markShadows(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

export function applyGhostMaterial(root) {
  const meshes = [];
  root.traverse((node) => {
    if (node.isMesh) meshes.push(node);
  });
  for (const mesh of meshes) {
    mesh.material = ghostMaterial;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (mesh.geometry) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), ghostEdgeMaterial);
      edges.renderOrder = 6;
      mesh.add(edges);
    }
  }
}

export function attachLanternGlow(group, root) {
  const glow = [];
  root.traverse((node) => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of materials) {
      if (!mat || !mat.emissive) continue;
      if (/glow|glass|lantern|flame|lamp/i.test(`${mat.name} ${node.name}`) || mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.08) {
        if (!glow.some((item) => item.material === mat)) {
          glow.push({ material: mat, base: Number.isFinite(mat.emissiveIntensity) ? mat.emissiveIntensity : 1.5 });
        }
      }
    }
  });
  group.userData.glow = glow;
}
