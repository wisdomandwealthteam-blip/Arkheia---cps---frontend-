import * as THREE from 'three';
import { ASSET_SLOTS, loadOptionalGLTF } from './assets.js';

/**
 * builder.js — Snap-together architecture with golden previews, instant undo,
 * and zero fail states. Every blueprint is always completable in any order.
 */

export const BLUEPRINTS = Object.freeze({
  steps: Object.freeze({
    id: 'steps', label: 'Cliffside Steps', short: 'Steps', pieceLabel: 'step', total: 5,
    addLabel: 'Add step', doneLabel: 'Steps complete', hint: 'Five warm stone landings climb to the cabin porch.',
  }),
  bridge: Object.freeze({
    id: 'bridge', label: 'Timber Bridge', short: 'Bridge', pieceLabel: 'section', total: 4,
    addLabel: 'Add section', doneLabel: 'Bridge complete', hint: 'Four cedar sections join the two creek banks.',
  }),
  lanterns: Object.freeze({
    id: 'lanterns', label: 'Lanterns', short: 'Lanterns', pieceLabel: 'lantern', total: 4,
    addLabel: 'Add lantern', doneLabel: 'Lanterns complete', hint: 'Four trail lanterns glow whenever the cabin lights are on.',
  }),
});

export const BLUEPRINT_ORDER = Object.freeze(['steps', 'bridge', 'lanterns']);

const M = {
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
  gold: new THREE.MeshStandardMaterial({ color: 0xf5c35a, roughness: 0.55, metalness: 0.25 }),
};

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 12),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  icosa: new THREE.IcosahedronGeometry(1, 0),
  sphere: new THREE.SphereGeometry(1, 12, 9),
};

const ghostMaterial = new THREE.MeshStandardMaterial({
  color: 0xffd46f, emissive: 0xffa92e, emissiveIntensity: 1.85, roughness: 0.3, metalness: 0.12,
  transparent: true, opacity: 0.82, depthWrite: false,
});
const ghostEdgeMaterial = new THREE.LineBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 1 });
const ghostBeaconMaterial = new THREE.MeshBasicMaterial({
  color: 0xffcf6a, transparent: true, opacity: 0.2, depthWrite: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
});
const ghostMarkerMaterial = new THREE.MeshStandardMaterial({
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
/* Local +Z is forward / uphill; bridge spans local X.                 */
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
  // Small edge stones and moss make each landing feel hand-set.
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
  // Stringers under the deck.
  for (const z of [-0.8, 0.8]) {
    addPart(group, GEO.box, M.woodDark, { p: [0, -0.21, z], s: [1.4, 0.22, 0.16], ghost });
  }
  // Posts, top rail, and mid rail on both sides.
  for (const z of [-0.94, 0.94]) {
    for (const x of [-0.56, 0.56]) {
      addPart(group, GEO.box, M.woodDark, { p: [x, 0.48, z], s: [0.12, 1.04, 0.12], ghost });
      addPart(group, GEO.box, M.woodEnd, { p: [x, 1.02, z], s: [0.15, 0.06, 0.15], ghost });
    }
    addPart(group, GEO.box, M.wood, { p: [0, 0.9, z], s: [1.4, 0.09, 0.1], ghost });
    addPart(group, GEO.box, M.woodDark, { p: [0, 0.48, z], s: [1.32, 0.065, 0.075], ghost });
  }
  // Stone pier that drops into the creek bed.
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
  // Hanging lantern under the right end of the crossarm.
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
    const light = new THREE.PointLight(0xffb45e, 15, 8.5, 2);
    light.position.set(lx, 1.82, 0);
    group.add(light);
    group.userData.glow = [{ material: glassMaterial, base: 1.9 }];
    group.userData.light = light;
    group.userData.baseLight = 15;
  }
  return group;
}

function createProceduralPiece(kind, index, ghost = false) {
  if (kind === 'steps') return makeStepPiece(index, ghost);
  if (kind === 'bridge') return makeBridgePiece(index, ghost);
  return makeLanternPiece(index, ghost);
}

/* ------------------------------------------------------------------ */
/* GLB piece template helpers                                          */
/* ------------------------------------------------------------------ */

function markShadows(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

function applyGhostMaterial(root) {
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

function attachLanternGlow(group, root) {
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
  const light = new THREE.PointLight(0xffb45e, 15, 8.5, 2);
  light.position.set(0.15, 1.85, 0);
  group.add(light);
  group.userData.glow = glow;
  group.userData.light = light;
  group.userData.baseLight = 15;
}

/* ------------------------------------------------------------------ */
/* Builder runtime                                                     */
/* ------------------------------------------------------------------ */

function makeHitVolume(kind) {
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  let geometry;
  let position;
  if (kind === 'lanterns') {
    geometry = new THREE.CylinderGeometry(0.62, 0.62, 2.6, 8);
    position = [0, 1.3, 0];
  } else if (kind === 'bridge') {
    geometry = new THREE.BoxGeometry(1.55, 1.45, 2.5);
    position = [0, 0.5, 0];
  } else {
    geometry = new THREE.BoxGeometry(2.6, 1.5, 1.9);
    position = [0, 0.25, 0];
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.userData.isGhostHit = true;
  return mesh;
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export function createBuilder({ world, onChange = () => {}, onEvent = () => {}, onFocus = () => {} }) {
  const scene = world.scene;
  const anchors = world.anchors;
  const piecesGroup = new THREE.Group();
  piecesGroup.name = 'BuiltStructures';
  scene.add(piecesGroup);
  const ghostLayer = new THREE.Group();
  ghostLayer.name = 'GoldenPreviewLayer';
  scene.add(ghostLayer);

  const templates = {};
  const placedGroups = { steps: [], bridge: [], lanterns: [] };
  const history = [];
  const pops = [];
  const lanterns = [];
  const state = {
    active: 'steps',
    placed: { steps: 0, bridge: 0, lanterns: 0 },
    complete: { steps: false, bridge: false, lanterns: false },
  };
  let lanternsLit = true;
  let ghostGroup = null;
  let ghostBaseY = 0;
  let ghostMarker = null;
  let ghostMarkerY = 1.95;
  let previewAnchor = null;

  const anchorFor = (kind, index) => {
    if (kind === 'steps') return anchors.steps.points[index];
    if (kind === 'bridge') return anchors.bridge.points[index];
    return anchors.lanterns[index];
  };

  const getState = () => {
    const bp = BLUEPRINTS[state.active];
    const placed = state.placed[state.active];
    const remaining = Math.max(0, bp.total - placed);
    const allComplete = BLUEPRINT_ORDER.every((id) => state.complete[id]);
    return {
      active: state.active,
      placed: { ...state.placed },
      totals: { steps: BLUEPRINTS.steps.total, bridge: BLUEPRINTS.bridge.total, lanterns: BLUEPRINTS.lanterns.total },
      complete: { ...state.complete },
      activeComplete: state.complete[state.active],
      remaining,
      allComplete,
      canUndo: history.length > 0,
      canReset: history.length > 0,
      historyLength: history.length,
      hint: bp.hint,
      addLabel: remaining > 0 ? bp.addLabel : bp.doneLabel,
      nextPieceNumber: remaining > 0 ? placed + 1 : bp.total,
    };
  };

  const emitChange = () => onChange(getState());

  const applyLanternLight = (group) => {
    const glow = group.userData.glow || [];
    for (const item of glow) {
      item.material.emissiveIntensity = lanternsLit ? item.base : 0.025;
    }
    const light = group.userData.light;
    if (light) light.intensity = lanternsLit ? (group.userData.baseLight ?? 15) : 0;
  };

  const buildPiece = (kind, index, ghost) => {
    const group = new THREE.Group();
    const template = templates[kind];
    if (template) {
      const clone = template.clone(true);
      if (ghost) {
        applyGhostMaterial(clone);
      } else {
        markShadows(clone);
        if (kind === 'lanterns') attachLanternGlow(group, clone);
      }
      group.add(clone);
    } else {
      const piece = createProceduralPiece(kind, index, ghost);
      group.add(piece);
      if (!ghost && kind === 'lanterns') {
        group.userData.glow = piece.userData.glow;
        group.userData.light = piece.userData.light;
        group.userData.baseLight = piece.userData.baseLight;
      }
    }
    return group;
  };

  const clearGhost = () => {
    if (ghostGroup) {
      ghostLayer.remove(ghostGroup);
      ghostGroup = null;
    }
    ghostMarker = null;
  };

  const refreshGhost = () => {
    clearGhost();
    const kind = state.active;
    const bp = BLUEPRINTS[kind];
    const index = state.placed[kind];

    if (index < bp.total) {
      const anchor = anchorFor(kind, index);
      previewAnchor = anchor.position;
      ghostGroup = new THREE.Group();
      ghostGroup.name = 'GoldenSnapPreview';
      ghostGroup.position.copy(anchor.position);
      ghostGroup.rotation.y = anchor.yaw || 0;
      ghostBaseY = anchor.position.y;

      ghostGroup.add(buildPiece(kind, index, true));
      ghostGroup.add(makeHitVolume(kind));

      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.4, 2.5, 12, 1, true), ghostBeaconMaterial);
      beam.position.y = kind === 'lanterns' ? 2.95 : 1.35;
      beam.renderOrder = 5;
      ghostGroup.add(beam);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(kind === 'lanterns' ? 0.64 : 1.02, 0.04, 6, 36), ghostBeaconMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.035;
      ring.renderOrder = 5;
      ghostGroup.add(ring);

      ghostMarkerY = kind === 'lanterns' ? 3.45 : 1.95;
      ghostMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), ghostMarkerMaterial);
      ghostMarker.scale.set(0.85, 1.4, 0.85);
      ghostMarker.position.y = ghostMarkerY;
      ghostMarker.renderOrder = 7;
      ghostGroup.add(ghostMarker);

      ghostLayer.add(ghostGroup);
    } else {
      previewAnchor = anchorFor(kind, bp.total - 1).position;
    }

    onFocus(kind, previewAnchor);
  };

  const select = (kind) => {
    if (!BLUEPRINTS[kind] || kind === state.active) return false;
    state.active = kind;
    refreshGhost();
    emitChange();
    onEvent({ type: 'select', blueprint: kind });
    return true;
  };

  const place = () => {
    const kind = state.active;
    const bp = BLUEPRINTS[kind];
    const index = state.placed[kind];
    if (index >= bp.total) return false;

    const anchor = anchorFor(kind, index);
    const piece = buildPiece(kind, index, false);
    piece.position.copy(anchor.position);
    piece.rotation.y = anchor.yaw || 0;
    piece.userData.kind = kind;
    piece.userData.index = index;
    piecesGroup.add(piece);
    placedGroups[kind].push(piece);
    history.push({ kind, index, group: piece });

    if (kind === 'lanterns') {
      lanterns.push(piece);
      applyLanternLight(piece);
    }

    state.placed[kind] += 1;
    state.complete[kind] = state.placed[kind] >= bp.total;
    if (!world.reducedMotion) {
      pops.push({ group: piece, t: 0, baseY: anchor.position.y, baseRotY: piece.rotation.y });
    }

    refreshGhost();
    emitChange();
    onEvent({
      type: 'place',
      blueprint: kind,
      index,
      placed: state.placed[kind],
      total: bp.total,
      remaining: bp.total - state.placed[kind],
      justCompleted: state.complete[kind],
      allComplete: BLUEPRINT_ORDER.every((id) => state.complete[id]),
    });
    return true;
  };

  const undo = () => {
    const last = history.pop();
    if (!last) return false;
    const { kind, index, group } = last;
    piecesGroup.remove(group);
    const list = placedGroups[kind];
    const listIndex = list.indexOf(group);
    if (listIndex >= 0) list.splice(listIndex, 1);
    if (kind === 'lanterns') {
      const lanternIndex = lanterns.indexOf(group);
      if (lanternIndex >= 0) lanterns.splice(lanternIndex, 1);
    }
    state.placed[kind] = Math.max(0, state.placed[kind] - 1);
    state.complete[kind] = state.placed[kind] >= BLUEPRINTS[kind].total;
    state.active = kind;
    refreshGhost();
    emitChange();
    onEvent({
      type: 'undo',
      blueprint: kind,
      index,
      remaining: BLUEPRINTS[kind].total - state.placed[kind],
      allComplete: BLUEPRINT_ORDER.every((id) => state.complete[id]),
    });
    return true;
  };

  const reset = () => {
    if (history.length === 0) return false;
    history.length = 0;
    pops.length = 0;
    lanterns.length = 0;
    for (const kind of BLUEPRINT_ORDER) {
      for (const group of placedGroups[kind]) piecesGroup.remove(group);
      placedGroups[kind].length = 0;
      state.placed[kind] = 0;
      state.complete[kind] = false;
    }
    refreshGhost();
    emitChange();
    onEvent({ type: 'reset', blueprint: state.active });
    return true;
  };

  const pickAt = (ndc) => {
    if (!ghostGroup) return false;
    const hits = world.pick(ndc, [ghostGroup]);
    if (!hits.length) return false;
    return place();
  };

  const setLanternsLit = (on) => {
    lanternsLit = Boolean(on);
    for (const group of lanterns) applyLanternLight(group);
  };

  const update = (dt, time) => {
    const motion = world.reducedMotion ? 0 : world.calm ? 0.5 : 1;
    const pulse = Math.sin(time * 2.15);
    ghostMaterial.emissiveIntensity = 1.85 + pulse * 0.3 * motion;
    ghostMaterial.opacity = 0.82 + pulse * 0.045 * motion;
    ghostBeaconMaterial.opacity = 0.2 + Math.sin(time * 1.55) * 0.04 * motion;
    if (ghostGroup) ghostGroup.position.y = ghostBaseY + pulse * 0.042 * motion;
    if (ghostMarker) {
      ghostMarker.rotation.y = time * 0.9 * motion;
      ghostMarker.position.y = ghostMarkerY + Math.sin(time * 2.15 + 1.2) * 0.09 * motion;
    }

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const pop = pops[i];
      if (!pop.group.parent || world.reducedMotion) {
        if (pop.group.parent) {
          pop.group.scale.setScalar(1);
          pop.group.position.y = pop.baseY;
        }
        pops.splice(i, 1);
        continue;
      }
      pop.t += Math.min(dt, 0.05);
      const k = Math.min(1, pop.t / 0.38);
      const s = 0.84 + 0.16 * easeOutBack(k);
      pop.group.scale.setScalar(s);
      pop.group.position.y = pop.baseY + 0.13 * (1 - easeOutCubic(k));
      if (k >= 1) {
        pop.group.scale.setScalar(1);
        pop.group.position.y = pop.baseY;
        pops.splice(i, 1);
      }
    }
  };

  // Optional GLB piece templates: swap in without reloading when dropped into public/assets.
  for (const kind of BLUEPRINT_ORDER) {
    loadOptionalGLTF(ASSET_SLOTS.build[kind]).then((gltf) => {
      if (!gltf?.scene) return;
      templates[kind] = gltf.scene;
      if (state.active === kind) refreshGhost();
      emitChange();
      onEvent({ type: 'asset', kind });
    }).catch(() => {});
  }

  refreshGhost();
  emitChange();

  return {
    getState,
    select,
    place,
    undo,
    reset,
    pickAt,
    setLanternsLit,
    update,
    refreshGhost,
    getFocusPoint: () => previewAnchor,
    getPreviewObject: () => ghostGroup,
    getPlacedGroup: () => piecesGroup,
  };
}

export default createBuilder;
