import * as THREE from 'three';
import { ASSET_SLOTS, loadOptionalGLTF } from './assets.js';
import {
  PIECE_DEFS, ghostMaterial, ghostBeaconMaterial, ghostMarkerMaterial,
  createProceduralPiece, makeHitVolume, applyGhostMaterial, markShadows, attachLanternGlow,
} from './pieces.js';
import { createDustFx } from './fx.js';
import { loadLayout, saveLayout, clearLayout } from './layout-store.js';

/**
 * builder.js — Tactile snap-together building with golden previews, freeform
 * placement, rotate/lift/remove, instant undo, and automatic layout saving.
 * Zero timers and zero fail states: every action is reversible.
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

export const FREEFORM_PIECES = Object.freeze({
  'stone-steps': Object.freeze({ id: 'stone-steps', label: 'Stone Steps', short: 'Stone Steps', hint: 'A warm stone landing for any slope.' }),
  'timber-bridge': Object.freeze({ id: 'timber-bridge', label: 'Timber Bridge', short: 'Timber Bridge', hint: 'A cedar bridge section, ready to span.' }),
  'pine-tree': Object.freeze({ id: 'pine-tree', label: 'Pine Tree', short: 'Pine Tree', hint: 'A tall evergreen for the ridge.' }),
  wildflowers: Object.freeze({ id: 'wildflowers', label: 'Wildflowers', short: 'Wildflowers', hint: 'A soft patch of wildflowers.' }),
  'moss-boulder': Object.freeze({ id: 'moss-boulder', label: 'Moss Boulder', short: 'Moss Boulder', hint: 'A mossy boulder to shape the ground.' }),
  'garden-lantern': Object.freeze({ id: 'garden-lantern', label: 'Garden Lantern', short: 'Garden Lantern', hint: 'A warm lantern that glows with the cabin lights.' }),
});

export const FREEFORM_ORDER = Object.freeze([
  'stone-steps', 'timber-bridge', 'pine-tree', 'wildflowers', 'moss-boulder', 'garden-lantern',
]);

export const TOTAL_GUIDED = BLUEPRINT_ORDER.reduce((sum, id) => sum + BLUEPRINTS[id].total, 0);

const ROTATION_STEP = Math.PI / 4;
const LIFT_STEP = 0.25;
const LIFT_MIN = -0.45;
const LIFT_MAX = 2.5;
const CURSOR_BOUNDS = Object.freeze({ minX: -11.5, maxX: 18.5, minZ: -15.5, maxZ: 21.0 });
const DEFAULT_CURSOR = Object.freeze({ x: 6.6, z: 9.2 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const lerpAngle = (current, target, alpha) => current + wrapAngle(target - current) * alpha;
const isLanternKind = (kind) => kind === 'lanterns' || kind === 'garden-lantern';

export function createBuilder({ world, onChange = () => {}, onEvent = () => {}, onFocus = () => {} }) {
  const scene = world.scene;
  const anchors = world.anchors;
  const piecesGroup = new THREE.Group();
  piecesGroup.name = 'BuiltStructures';
  scene.add(piecesGroup);
  const ghostLayer = new THREE.Group();
  ghostLayer.name = 'GoldenPreviewLayer';
  scene.add(ghostLayer);
  const selectionLayer = new THREE.Group();
  selectionLayer.name = 'SelectionLayer';
  scene.add(selectionLayer);

  const dustFx = createDustFx({ scene });

  // Fixed pool of warm lantern lights (always present, zero intensity when unused)
  // so placing a lantern never changes the scene's light count or recompiles shaders.
  const LANTERN_LIGHT_POOL_SIZE = 4;
  const LANTERN_OFFSETS = {
    lanterns: { lx: 0.28, ly: 1.82, base: 15 },
    'garden-lantern': { lx: 0.25, ly: 1.3, base: 13 },
  };
  const lanternLightPool = [];
  for (let i = 0; i < LANTERN_LIGHT_POOL_SIZE; i += 1) {
    const light = new THREE.PointLight(0xffb45e, 0, 8.5, 2);
    light.name = `LanternPoolLight${i + 1}`;
    light.position.set(0, -60, 0);
    scene.add(light);
    lanternLightPool.push(light);
  }

  const templates = {};
  const history = [];
  const guidedSlots = { steps: new Map(), bridge: new Map(), lanterns: new Map() };
  const lanterns = [];
  const pops = [];
  let nextId = 1;

  let mode = 'guided';
  let active = 'steps';
  let freeformKind = 'stone-steps';
  const cursor = new THREE.Vector3(DEFAULT_CURSOR.x, 0, DEFAULT_CURSOR.z);
  let selectedId = null;
  let lanternsLit = true;
  let lanternGlowScale = 1;

  let ghostGroup = null;
  let ghostBaseY = 0;
  let ghostMarker = null;
  let ghostMarkerY = 1.95;
  let previewAnchor = null;
  let previewAnchorYaw = 0;
  let previewGroundY = 0;
  let previewRotation = 0;
  let previewRotationTarget = 0;
  let previewLift = 0;
  let previewLiftTarget = 0;

  // Soft golden selection ring + floating marker for a placed piece.
  const selectionRingMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd46f, transparent: true, opacity: 0.5, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const selectionRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 40), selectionRingMaterial);
  selectionRing.rotation.x = Math.PI / 2;
  selectionRing.renderOrder = 5;
  selectionRing.visible = false;
  const selectionMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), ghostMarkerMaterial);
  selectionMarker.scale.set(0.8, 1.3, 0.8);
  selectionMarker.renderOrder = 7;
  selectionMarker.visible = false;
  selectionLayer.add(selectionRing, selectionMarker);

  const activeKind = () => (mode === 'free' ? freeformKind : active);
  const isGuided = (kind) => BLUEPRINT_ORDER.includes(kind);
  const getRecord = (id) => history.find((record) => record.id === id) || null;
  const getSelectedRecord = () => (selectedId ? getRecord(selectedId) : null);

  const anchorFor = (kind, index) => {
    if (kind === 'steps') return anchors.steps.points[index];
    if (kind === 'bridge') return anchors.bridge.points[index];
    return anchors.lanterns[index];
  };

  const nextGuidedIndex = (kind) => {
    const total = BLUEPRINTS[kind].total;
    for (let i = 0; i < total; i += 1) {
      if (!guidedSlots[kind].has(i)) return i;
    }
    return null;
  };

  const previewExists = () => mode === 'free' || nextGuidedIndex(active) !== null;

  const resetPreviewOffsets = () => {
    previewRotation = 0;
    previewRotationTarget = 0;
    previewLift = 0;
    previewLiftTarget = 0;
  };

  const syncLanternLights = () => {
    for (let i = 0; i < lanternLightPool.length; i += 1) {
      const light = lanternLightPool[i];
      const record = lanterns[i];
      if (!record) {
        light.intensity = 0;
        light.position.set(0, -60, 0);
        continue;
      }
      const offset = LANTERN_OFFSETS[record.kind] || LANTERN_OFFSETS.lanterns;
      const rot = record.group.rotation.y;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      light.position.set(
        record.group.position.x + offset.lx * cos,
        record.group.position.y + offset.ly,
        record.group.position.z - offset.lx * sin,
      );
      light.intensity = lanternsLit ? offset.base * lanternGlowScale : 0;
    }
  };

  const applyLanternLight = (record) => {
    const group = record.group;
    const glow = group.userData.glow || [];
    for (const item of glow) {
      item.material.emissiveIntensity = lanternsLit ? item.base * lanternGlowScale : 0.025;
    }
    syncLanternLights();
  };

  const buildPiece = (kind, index, ghost) => {
    const group = new THREE.Group();
    const templateKey = PIECE_DEFS[kind]?.template;
    const template = templateKey ? templates[templateKey] : null;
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
      if (!ghost && isLanternKind(kind)) {
        group.userData.glow = piece.userData.glow;
        group.userData.light = piece.userData.light;
        group.userData.baseLight = piece.userData.baseLight;
      }
    }
    if (!ghost) {
      const hit = makeHitVolume(kind, false);
      hit.userData.recordId = group.userData.recordId || null;
      group.add(hit);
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

  const buildGhost = (kind, index, x, y, z, baseYaw, groundY) => {
    const def = PIECE_DEFS[kind];
    ghostGroup = new THREE.Group();
    ghostGroup.name = 'GoldenSnapPreview';
    ghostGroup.position.set(x, groundY + previewLift, z);
    ghostGroup.rotation.y = baseYaw + previewRotation;
    ghostBaseY = groundY + previewLift;

    ghostGroup.add(buildPiece(kind, index, true));
    const hit = makeHitVolume(kind, true);
    ghostGroup.add(hit);

    const beamHeight = kind === 'pine-tree' ? 3.2 : 2.5;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.4, beamHeight, 12, 1, true), ghostBeaconMaterial);
    beam.position.y = kind === 'pine-tree' ? 3.0 : kind === 'lanterns' || kind === 'garden-lantern' ? 2.6 : 1.35;
    beam.renderOrder = 5;
    ghostGroup.add(beam);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(def.ringRadius, 0.04, 6, 36), ghostBeaconMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.035;
    ring.renderOrder = 5;
    ghostGroup.add(ring);

    ghostMarkerY = def.markerY;
    ghostMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), ghostMarkerMaterial);
    ghostMarker.scale.set(0.85, 1.4, 0.85);
    ghostMarker.position.y = ghostMarkerY;
    ghostMarker.renderOrder = 7;
    ghostGroup.add(ghostMarker);

    ghostLayer.add(ghostGroup);
  };

  const refreshGhost = () => {
    clearGhost();
    const kind = activeKind();
    if (mode === 'guided') {
      const bp = BLUEPRINTS[active];
      const index = nextGuidedIndex(active);
      if (index !== null) {
        const anchor = anchorFor(active, index);
        previewAnchor = anchor.position;
        previewAnchorYaw = anchor.yaw || 0;
        previewGroundY = anchor.position.y;
        buildGhost(kind, index, anchor.position.x, anchor.position.y, anchor.position.z, previewAnchorYaw, previewGroundY);
      } else {
        previewAnchor = anchorFor(active, bp.total - 1).position;
        previewAnchorYaw = 0;
        previewGroundY = previewAnchor.y;
      }
    } else {
      const groundY = world.heightAt(cursor.x, cursor.z) + 0.02;
      cursor.y = groundY;
      previewAnchor = cursor;
      previewAnchorYaw = 0;
      previewGroundY = groundY;
      buildGhost(kind, history.length, cursor.x, cursor.y, cursor.z, 0, groundY);
    }
    onFocus(kind, previewAnchor);
  };

  const getState = () => {
    const selected = getSelectedRecord();
    const bp = BLUEPRINTS[active];
    const placed = {
      steps: guidedSlots.steps.size,
      bridge: guidedSlots.bridge.size,
      lanterns: guidedSlots.lanterns.size,
    };
    const complete = {
      steps: placed.steps >= BLUEPRINTS.steps.total,
      bridge: placed.bridge >= BLUEPRINTS.bridge.total,
      lanterns: placed.lanterns >= BLUEPRINTS.lanterns.total,
    };
    const remaining = Math.max(0, bp.total - placed[active]);
    const allComplete = BLUEPRINT_ORDER.every((id) => complete[id]);
    const freeformCount = history.filter((record) => record.mode === 'free').length;
    const hasPreview = previewExists();
    const kind = activeKind();
    const def = PIECE_DEFS[kind];
    const nextIndex = mode === 'guided' ? nextGuidedIndex(active) : null;

    let hint;
    if (selected) {
      hint = `${PIECE_DEFS[selected.kind].label} selected. Rotate, lift, lower, or remove it.`;
    } else if (mode === 'free') {
      hint = `${def.label}: tap the ridge to move the golden glow, then Place.`;
    } else if (complete[active]) {
      hint = `${bp.label} complete. Open Free build to keep shaping the ridge.`;
    } else {
      hint = bp.hint;
    }

    return {
      mode,
      active,
      activeKind: kind,
      freeform: mode === 'free' ? freeformKind : null,
      placed,
      totals: { steps: BLUEPRINTS.steps.total, bridge: BLUEPRINTS.bridge.total, lanterns: BLUEPRINTS.lanterns.total },
      complete,
      activeComplete: mode === 'guided' ? complete[active] : false,
      remaining,
      allComplete,
      hasPreview,
      canUndo: history.length > 0,
      canReset: history.length > 0,
      historyLength: history.length,
      freeformCount,
      totalPlaced: history.length,
      selectedId: selected?.id ?? null,
      selectedKind: selected?.kind ?? null,
      selectedMode: selected?.mode ?? null,
      previewRotationDeg: Math.round(THREE.MathUtils.radToDeg(previewRotationTarget)),
      previewLift: Number(previewLiftTarget.toFixed(2)),
      liftMin: LIFT_MIN,
      liftMax: LIFT_MAX,
      activeLift: Number((selected ? selected.lift : previewLiftTarget).toFixed(2)),
      selectedRotationDeg: selected ? Math.round(THREE.MathUtils.radToDeg(selected.rotation)) : 0,
      selectedLift: selected ? Number(selected.lift.toFixed(2)) : 0,
      hint,
      addLabel: mode === 'free' ? `Place ${def.short.toLowerCase()}` : (remaining > 0 ? bp.addLabel : bp.doneLabel),
      nextPieceNumber: mode === 'guided' ? (nextIndex !== null ? nextIndex + 1 : bp.total) : freeformCount + 1,
    };
  };

  const emitChange = () => onChange(getState());

  const snapshotLayout = () => ({
    mode,
    guidedActive: active,
    freeformKind,
    cursor: { x: Number(cursor.x.toFixed(2)), z: Number(cursor.z.toFixed(2)) },
    previewRotation: mode === 'free' ? previewRotationTarget : 0,
    pieces: history.map((record) => ({
      kind: record.kind,
      mode: record.mode,
      index: record.index,
      x: Number(record.x.toFixed(2)),
      z: Number(record.z.toFixed(2)),
      lift: Number(record.lift.toFixed(3)),
      rotation: Number(record.rotation.toFixed(4)),
    })),
  });
  const persist = () => saveLayout(snapshotLayout());

  const registerRecord = (record, { silent = false } = {}) => {
    piecesGroup.add(record.group);
    record.group.userData.recordId = record.id;
    record.group.traverse((node) => {
      if (node.userData?.isPieceHit) node.userData.recordId = record.id;
    });
    history.push(record);
    if (record.mode === 'guided') guidedSlots[record.kind].set(record.index, record);
    if (isLanternKind(record.kind)) {
      lanterns.push(record);
      applyLanternLight(record);
    }
    if (!silent) {
      record.group.position.y = record.baseY;
      record.group.rotation.y = record.rotation;
    }
  };

  const makeRecord = ({ kind, pieceMode, index, x, z, groundY, lift, rotation }) => {
    const id = `p${nextId}`;
    nextId += 1;
    const group = buildPiece(kind, index, false);
    group.userData.kind = kind;
    group.userData.pieceId = id;
    group.userData.mode = pieceMode;
    group.position.set(x, groundY + lift, z);
    group.rotation.y = rotation;
    return {
      id, kind, mode: pieceMode, index, x, z, groundY, lift, rotation, baseY: groundY + lift, group,
    };
  };

  const removeRecord = (record) => {
    piecesGroup.remove(record.group);
    if (record.mode === 'guided' && guidedSlots[record.kind]) guidedSlots[record.kind].delete(record.index);
    if (isLanternKind(record.kind)) {
      const lanternIndex = lanterns.indexOf(record);
      if (lanternIndex >= 0) lanterns.splice(lanternIndex, 1);
      syncLanternLights();
    }
    const historyIndex = history.indexOf(record);
    if (historyIndex >= 0) history.splice(historyIndex, 1);
    for (let i = pops.length - 1; i >= 0; i -= 1) {
      if (pops[i].record === record) pops.splice(i, 1);
    }
    if (selectedId === record.id) selectedId = null;
  };

  const spawnDust = (kind, x, baseY, z) => {
    if (world.reducedMotion) return;
    const def = PIECE_DEFS[kind] || PIECE_DEFS.steps;
    const motion = world.calm ? 0.5 : 1;
    const count = kind === 'pine-tree' ? 12 : kind === 'wildflowers' ? 6 : 9;
    dustFx.spawn(new THREE.Vector3(x, baseY, z), { color: def.dust, count, motion });
  };

  const place = () => {
    const kind = activeKind();
    const def = PIECE_DEFS[kind];
    let x; let z; let groundY; let index; let baseYaw = 0;
    if (mode === 'guided') {
      const nextIndex = nextGuidedIndex(active);
      if (nextIndex === null) return false;
      const anchor = anchorFor(active, nextIndex);
      index = nextIndex;
      x = anchor.position.x;
      z = anchor.position.z;
      groundY = anchor.position.y;
      baseYaw = anchor.yaw || 0;
    } else {
      x = cursor.x;
      z = cursor.z;
      groundY = world.heightAt(x, z) + 0.02;
      index = history.length;
    }
    const rotation = baseYaw + previewRotationTarget;
    const lift = previewLiftTarget;
    const record = makeRecord({ kind, pieceMode: mode, index, x, z, groundY, lift, rotation });
    registerRecord(record);

    if (!world.reducedMotion) {
      pops.push({ record, t: 0, duration: 0.52 });
    }
    spawnDust(kind, x, record.baseY, z);

    selectedId = null;
    resetPreviewOffsets();
    if (mode === 'free') {
      // Slide the golden preview beside the piece that just settled so the real
      // piece stays visible and repeated Place taps feel like laying a row.
      const right = new THREE.Vector3().setFromMatrixColumn(world.camera.matrixWorld, 0);
      right.y = 0;
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      right.normalize();
      const nudge = kind === 'timber-bridge' ? 2.1 : 1.75;
      let nx = cursor.x + right.x * nudge;
      let nz = cursor.z + right.z * nudge;
      if (nx < CURSOR_BOUNDS.minX || nx > CURSOR_BOUNDS.maxX || nz < CURSOR_BOUNDS.minZ || nz > CURSOR_BOUNDS.maxZ) {
        nx = cursor.x - right.x * nudge;
        nz = cursor.z - right.z * nudge;
      }
      nx = clamp(nx, CURSOR_BOUNDS.minX, CURSOR_BOUNDS.maxX);
      nz = clamp(nz, CURSOR_BOUNDS.minZ, CURSOR_BOUNDS.maxZ);
      cursor.set(nx, world.heightAt(nx, nz) + 0.02, nz);
    }
    refreshGhost();
    emitChange();
    persist();

    const placedCount = mode === 'guided' ? guidedSlots[kind].size : history.filter((r) => r.mode === 'free').length;
    const bp = mode === 'guided' ? BLUEPRINTS[kind] : null;
    const remaining = bp ? Math.max(0, bp.total - placedCount) : null;
    const justCompleted = bp ? placedCount >= bp.total : false;
    const allComplete = Boolean(bp) && justCompleted && BLUEPRINT_ORDER.every((id) => guidedSlots[id].size >= BLUEPRINTS[id].total);

    onEvent({
      type: 'place',
      id: record.id,
      kind,
      blueprint: mode === 'guided' ? kind : null,
      mode,
      index,
      x,
      y: record.baseY,
      z,
      rotation,
      lift,
      placed: placedCount,
      total: bp ? bp.total : null,
      remaining,
      justCompleted,
      allComplete,
      freeformCount: history.filter((r) => r.mode === 'free').length,
      sound: def.sound,
      dust: def.dust,
    });
    return true;
  };

  const undo = () => {
    const record = history[history.length - 1];
    if (!record) return false;
    removeRecord(record);
    resetPreviewOffsets();
    refreshGhost();
    emitChange();
    persist();
    onEvent({
      type: 'undo',
      id: record.id,
      kind: record.kind,
      blueprint: record.mode === 'guided' ? record.kind : null,
      mode: record.mode,
      remaining: record.mode === 'guided' ? BLUEPRINTS[record.kind].total - guidedSlots[record.kind].size : null,
      allComplete: false,
    });
    return true;
  };

  const removeSelected = () => {
    const record = getSelectedRecord();
    if (!record) return undo();
    removeRecord(record);
    selectedId = null;
    resetPreviewOffsets();
    refreshGhost();
    emitChange();
    persist();
    onEvent({
      type: 'remove',
      id: record.id,
      kind: record.kind,
      blueprint: record.mode === 'guided' ? record.kind : null,
      mode: record.mode,
      remaining: record.mode === 'guided' ? BLUEPRINTS[record.kind].total - guidedSlots[record.kind].size : null,
      allComplete: false,
    });
    return true;
  };

  const clearSelection = () => {
    if (!selectedId) return false;
    selectedId = null;
    emitChange();
    return true;
  };

  const select = (kind) => {
    if (!BLUEPRINTS[kind]) return false;
    if (mode === 'guided' && active === kind) return false;
    mode = 'guided';
    active = kind;
    selectedId = null;
    resetPreviewOffsets();
    refreshGhost();
    emitChange();
    persist();
    onEvent({ type: 'select', blueprint: kind, mode: 'guided' });
    return true;
  };

  const selectFreeform = (kind) => {
    if (!FREEFORM_PIECES[kind]) return false;
    mode = 'free';
    freeformKind = kind;
    selectedId = null;
    resetPreviewOffsets();
    refreshGhost();
    emitChange();
    persist();
    onEvent({ type: 'selectFreeform', kind });
    return true;
  };

  const rotate = () => {
    const selected = getSelectedRecord();
    if (selected) {
      selected.rotation = wrapAngle(selected.rotation + ROTATION_STEP);
      if (world.reducedMotion) selected.group.rotation.y = selected.rotation;
      emitChange();
      persist();
      onEvent({ type: 'rotate', target: 'piece', id: selected.id, kind: selected.kind, rotation: selected.rotation });
      return true;
    }
    if (!previewExists()) return false;
    previewRotationTarget = wrapAngle(previewRotationTarget + ROTATION_STEP);
    if (world.reducedMotion && ghostGroup) {
      previewRotation = previewRotationTarget;
      ghostGroup.rotation.y = previewAnchorYaw + previewRotation;
    }
    emitChange();
    if (mode === 'free') persist();
    onEvent({ type: 'rotate', target: 'preview', kind: activeKind(), rotation: previewRotationTarget });
    return true;
  };

  const lift = (delta = LIFT_STEP) => {
    const step = Number(delta) || 0;
    if (!step) return false;
    const selected = getSelectedRecord();
    if (selected) {
      selected.lift = clamp(selected.lift + step, LIFT_MIN, LIFT_MAX);
      selected.baseY = selected.groundY + selected.lift;
      if (world.reducedMotion) selected.group.position.y = selected.baseY;
      emitChange();
      persist();
      onEvent({ type: 'lift', target: 'piece', id: selected.id, kind: selected.kind, lift: selected.lift });
      return true;
    }
    if (!previewExists()) return false;
    previewLiftTarget = clamp(previewLiftTarget + step, LIFT_MIN, LIFT_MAX);
    if (world.reducedMotion && ghostGroup) {
      previewLift = previewLiftTarget;
      ghostBaseY = previewGroundY + previewLift;
      ghostGroup.position.y = ghostBaseY;
    }
    emitChange();
    if (mode === 'free') persist();
    onEvent({ type: 'lift', target: 'preview', kind: activeKind(), lift: previewLiftTarget });
    return true;
  };

  const reset = () => {
    if (history.length === 0) return false;
    for (const record of [...history]) removeRecord(record);
    history.length = 0;
    lanterns.length = 0;
    selectedId = null;
    pops.length = 0;
    resetPreviewOffsets();
    refreshGhost();
    emitChange();
    clearLayout();
    onEvent({ type: 'reset', blueprint: active, mode });
    return true;
  };

  const pickAt = (ndc) => {
    if (!ghostGroup) return false;
    const hits = world.pick(ndc, [ghostGroup]);
    if (!hits.length) return false;
    return place();
  };

  const selectAt = (ndc) => {
    const hits = world.pick(ndc, [piecesGroup]);
    if (!hits.length) return null;
    let node = hits[0].object;
    let id = null;
    while (node) {
      if (node.userData?.recordId) {
        id = node.userData.recordId;
        break;
      }
      node = node.parent;
    }
    if (!id) return null;
    if (selectedId === id) {
      selectedId = null;
      emitChange();
      return 'deselected';
    }
    selectedId = id;
    const record = getRecord(id);
    emitChange();
    onEvent({ type: 'selectPiece', id, kind: record?.kind, mode: record?.mode });
    return 'selected';
  };

  const moveCursorToPoint = (point, { silent = false, persist: shouldPersist = true } = {}) => {
    if (mode !== 'free' || !point) return false;
    const x = clamp(point.x, CURSOR_BOUNDS.minX, CURSOR_BOUNDS.maxX);
    const z = clamp(point.z, CURSOR_BOUNDS.minZ, CURSOR_BOUNDS.maxZ);
    const y = world.heightAt(x, z) + 0.02;
    cursor.set(x, y, z);
    previewAnchor = cursor;
    previewGroundY = y;
    if (ghostGroup) {
      ghostGroup.position.x = x;
      ghostGroup.position.z = z;
      ghostBaseY = y + previewLift;
      ghostGroup.position.y = ghostBaseY;
    }
    if (!silent) {
      onFocus(freeformKind, previewAnchor);
      emitChange();
      if (shouldPersist) persist();
    }
    return true;
  };

  const moveCursorToNdc = (ndc, options = {}) => {
    if (mode !== 'free' || !world.terrain) return false;
    const hits = world.pick(ndc, [world.terrain]);
    if (!hits.length) return false;
    return moveCursorToPoint(hits[0].point, options);
  };

  const setLanternsLit = (on) => {
    lanternsLit = Boolean(on);
    for (const record of lanterns) applyLanternLight(record);
  };

  const setGlowScale = (scale) => {
    const numeric = Number(scale);
    const next = Number.isFinite(numeric) ? THREE.MathUtils.clamp(numeric, 0.6, 1.8) : 1;
    if (Math.abs(next - lanternGlowScale) < 0.001) return;
    lanternGlowScale = next;
    if (lanternsLit) {
      for (const record of lanterns) applyLanternLight(record);
    }
  };

  const update = (dt, time) => {
    const step = Math.min(dt, 0.05);
    const motion = world.reducedMotion ? 0 : world.calm ? 0.5 : 1;
    const pulse = Math.sin(time * 2.15);
    ghostMaterial.emissiveIntensity = 1.85 + pulse * 0.3 * motion;
    ghostMaterial.opacity = 0.82 + pulse * 0.045 * motion;
    ghostBeaconMaterial.opacity = 0.2 + Math.sin(time * 1.55) * 0.04 * motion;

    if (ghostGroup) {
      if (world.reducedMotion) {
        previewRotation = previewRotationTarget;
        previewLift = previewLiftTarget;
      } else {
        const alpha = 1 - Math.exp(-12 * step);
        previewRotation = lerpAngle(previewRotation, previewRotationTarget, alpha);
        previewLift = THREE.MathUtils.lerp(previewLift, previewLiftTarget, alpha);
      }
      ghostGroup.rotation.y = previewAnchorYaw + previewRotation;
      ghostBaseY = previewGroundY + previewLift;
      ghostGroup.position.y = ghostBaseY + pulse * 0.042 * motion;
    }
    if (ghostMarker) {
      ghostMarker.rotation.y = time * 0.9 * motion;
      ghostMarker.position.y = ghostMarkerY + Math.sin(time * 2.15 + 1.2) * 0.09 * motion;
    }

    // Smooth rotate / lift for placed pieces, then apply settle-bounce offsets.
    const smooth = 1 - Math.exp(-11 * step);
    for (const record of history) {
      if (world.reducedMotion) {
        record.group.rotation.y = record.rotation;
        record.group.position.y = record.baseY;
      } else {
        record.group.rotation.y = lerpAngle(record.group.rotation.y, record.rotation, smooth);
        record.group.position.y = THREE.MathUtils.lerp(record.group.position.y, record.baseY, smooth);
      }
    }

    for (let i = pops.length - 1; i >= 0; i -= 1) {
      const pop = pops[i];
      const { record } = pop;
      if (!record.group.parent || world.reducedMotion) {
        if (record.group.parent) {
          record.group.scale.setScalar(1);
          record.group.position.y = record.baseY;
        }
        pops.splice(i, 1);
        continue;
      }
      pop.t += step;
      const k = Math.min(1, pop.t / pop.duration);
      const settle = 1 - easeOutCubic(k);
      const softBounce = Math.sin(k * Math.PI * 2.2) * 0.055 * (1 - k) ** 2;
      record.group.scale.setScalar(0.92 + 0.08 * easeOutBack(k));
      record.group.position.y = record.baseY + 0.34 * settle + softBounce;
      if (k >= 1) {
        record.group.scale.setScalar(1);
        record.group.position.y = record.baseY;
        pops.splice(i, 1);
      }
    }

    // Selected-piece ring + floating marker.
    const selected = getSelectedRecord();
    if (selected) {
      const def = PIECE_DEFS[selected.kind] || PIECE_DEFS.steps;
      selectionRing.visible = true;
      selectionMarker.visible = true;
      selectionRing.position.set(selected.x, selected.baseY + 0.06, selected.z);
      selectionRing.scale.setScalar(def.ringRadius);
      selectionRingMaterial.opacity = 0.44 + Math.sin(time * 1.8) * 0.08 * motion;
      selectionMarker.position.set(selected.x, selected.baseY + def.markerY + Math.sin(time * 2.0 + 0.6) * 0.07 * motion, selected.z);
      selectionMarker.rotation.y = time * 0.8 * motion;
    } else {
      selectionRing.visible = false;
      selectionMarker.visible = false;
    }

    syncLanternLights();
    dustFx.update(dt);
  };

  // Optional GLB templates for guided and matching freeform pieces.
  for (const kind of BLUEPRINT_ORDER) {
    loadOptionalGLTF(ASSET_SLOTS.build[kind]).then((gltf) => {
      if (!gltf?.scene) return;
      templates[kind] = gltf.scene;
      if (mode === 'guided' && active === kind) refreshGhost();
      emitChange();
      onEvent({ type: 'asset', kind });
    }).catch(() => {});
  }

  // Restore a saved layout (guided + freeform pieces, mode, cursor).
  const restoreLayout = () => {
    const saved = loadLayout();
    if (!saved) return;
    if (saved.mode === 'free' || saved.mode === 'guided') mode = saved.mode;
    if (BLUEPRINTS[saved.guidedActive]) active = saved.guidedActive;
    if (FREEFORM_PIECES[saved.freeformKind]) freeformKind = saved.freeformKind;
    if (saved.cursor && Number.isFinite(saved.cursor.x) && Number.isFinite(saved.cursor.z)) {
      const x = clamp(saved.cursor.x, CURSOR_BOUNDS.minX, CURSOR_BOUNDS.maxX);
      const z = clamp(saved.cursor.z, CURSOR_BOUNDS.minZ, CURSOR_BOUNDS.maxZ);
      cursor.set(x, world.heightAt(x, z) + 0.02, z);
    }
    for (const item of saved.pieces) {
      if (!item || !PIECE_DEFS[item.kind]) continue;
      const lift = clamp(Number(item.lift) || 0, LIFT_MIN, LIFT_MAX);
      if (isGuided(item.kind)) {
        const bp = BLUEPRINTS[item.kind];
        const index = Number(item.index);
        if (!Number.isInteger(index) || index < 0 || index >= bp.total || guidedSlots[item.kind].has(index)) continue;
        const anchor = anchorFor(item.kind, index);
        const rotation = Number.isFinite(item.rotation) ? item.rotation : (anchor.yaw || 0);
        const record = makeRecord({
          kind: item.kind, pieceMode: 'guided', index,
          x: anchor.position.x, z: anchor.position.z, groundY: anchor.position.y, lift, rotation,
        });
        registerRecord(record);
      } else if (FREEFORM_ORDER.includes(item.kind)) {
        if (!Number.isFinite(item.x) || !Number.isFinite(item.z)) continue;
        const x = clamp(item.x, CURSOR_BOUNDS.minX, CURSOR_BOUNDS.maxX);
        const z = clamp(item.z, CURSOR_BOUNDS.minZ, CURSOR_BOUNDS.maxZ);
        const rotation = Number.isFinite(item.rotation) ? item.rotation : 0;
        const record = makeRecord({
          kind: item.kind, pieceMode: 'free', index: history.length,
          x, z, groundY: world.heightAt(x, z) + 0.02, lift, rotation,
        });
        registerRecord(record);
      }
    }
    if (mode === 'free' && Number.isFinite(saved.previewRotation)) {
      previewRotationTarget = wrapAngle(saved.previewRotation);
      previewRotation = previewRotationTarget;
    }
  };

  restoreLayout();
  refreshGhost();
  emitChange();

  return {
    getState,
    select,
    selectFreeform,
    place,
    undo,
    removeSelected,
    clearSelection,
    rotate,
    lift,
    reset,
    pickAt,
    selectAt,
    moveCursorToPoint,
    moveCursorToNdc,
    setLanternsLit,
    setGlowScale,
    update,
    refreshGhost,
    getFocusPoint: () => previewAnchor,
    getPreviewObject: () => ghostGroup,
    getPlacedGroup: () => piecesGroup,
  };
}

export default createBuilder;
