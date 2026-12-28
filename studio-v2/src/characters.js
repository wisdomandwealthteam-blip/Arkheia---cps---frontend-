import * as THREE from 'three';
import { ASSET_SLOTS, loadOptionalGLTF } from './assets.js';

/* ------------------------------------------------------------------ */
/* Procedural cast fallbacks (replaced automatically when .glb exists) */
/* ------------------------------------------------------------------ */

const material = (color, options = {}) => new THREE.MeshStandardMaterial({
  color, roughness: 0.82, metalness: 0, ...options,
});

function addMesh(parent, geometry, mat, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], cast = true } = {}) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(p[0], p[1], p[2]);
  mesh.scale.set(s[0], s[1], s[2]);
  mesh.rotation.set(r[0], r[1], r[2]);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const GEO = {
  sphere: new THREE.SphereGeometry(1, 18, 14),
  smallSphere: new THREE.SphereGeometry(1, 12, 9),
  box: new THREE.BoxGeometry(1, 1, 1),
  capsule: (radius, length) => new THREE.CapsuleGeometry(radius, length, 6, 14),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
  cone: new THREE.ConeGeometry(1, 1, 12),
};

function buildHumanoid(kind) {
  const isWisdom = kind === 'wisdom';
  const root = new THREE.Group();
  const scale = isWisdom ? 1 : 0.73;

  const skin = material(isWisdom ? 0x9b603d : 0xaa6d46, { roughness: 0.7 });
  const skinShade = material(isWisdom ? 0x844f31 : 0x925a38, { roughness: 0.74 });
  const hair = material(0x2d201a, { roughness: 0.82 });
  const jacket = material(isWisdom ? 0x416852 : 0xf0c535, { roughness: 0.86 });
  const jacketShade = material(isWisdom ? 0x335544 : 0xdcae28, { roughness: 0.88 });
  const pants = material(isWisdom ? 0x34434e : 0x2f6c74, { roughness: 0.9 });
  const boot = material(isWisdom ? 0x6d4934 : 0xf1e7d3, { roughness: 0.86 });
  const sole = material(isWisdom ? 0x2d2520 : 0xffffff, { roughness: 0.8 });
  const dark = material(0x2a1b16, { roughness: 0.7 });
  const eyeWhite = material(0xfdf8ee, { roughness: 0.45 });
  const eyeShine = material(0xffffff, { roughness: 0.2 });
  const lip = material(0x5a3325, { roughness: 0.7 });

  const hipY = 0.92;
  const legLength = 0.72;

  // Legs + boots.
  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, hipY, 0);
    addMesh(pivot, GEO.capsule(0.105, 0.5), pants, { p: [0, -0.34, 0] });
    addMesh(pivot, GEO.box, boot, { p: [0, -0.81, 0.055], s: [0.24, 0.22, 0.37] });
    addMesh(pivot, GEO.box, sole, { p: [0, -0.9, 0.06], s: [0.26, 0.055, 0.4] });
    addMesh(pivot, GEO.box, jacketShade, { p: [0, -0.59, 0.02], s: [0.225, 0.06, 0.245] });
    root.add(pivot);
    return pivot;
  });

  // Torso, belt, collar.
  const body = new THREE.Group();
  body.position.y = hipY;
  root.add(body);
  addMesh(body, GEO.capsule(0.26, 0.33), jacket, { p: [0, 0.32, 0] });
  addMesh(body, GEO.cylinder, jacketShade, { p: [0, 0.05, 0], s: [0.275, 0.15, 0.255] });
  if (isWisdom) {
    addMesh(body, GEO.cylinder, material(0x3a2d25, { roughness: 0.85 }), { p: [0, 0.18, 0], s: [0.272, 0.085, 0.262] });
    addMesh(body, new THREE.TorusGeometry(0.185, 0.058, 8, 20), material(0xd5a34e, { roughness: 0.9 }), { p: [0, 0.68, 0.01], r: [Math.PI / 2, 0, 0] });
    addMesh(body, GEO.box, material(0xd5a34e, { roughness: 0.9 }), { p: [0.13, 0.48, 0.24], s: [0.085, 0.42, 0.045], r: [0, 0, -0.08] });
  } else {
    addMesh(body, GEO.box, jacketShade, { p: [0, 0.33, 0.252], s: [0.026, 0.48, 0.03] });
    for (let i = 0; i < 3; i += 1) {
      addMesh(body, GEO.smallSphere, dark, { p: [0.055, 0.46 - i * 0.14, 0.266], s: [0.022, 0.022, 0.014] });
    }
    addMesh(body, new THREE.TorusGeometry(0.185, 0.068, 8, 20), jacketShade, { p: [0, 0.68, -0.01], r: [Math.PI / 2, 0, 0] });
    addMesh(body, GEO.sphere, jacketShade, { p: [0, 0.62, -0.19], s: [0.3, 0.19, 0.2] });
  }

  // Backpack for Wisdom (rust orange, side bottle, shoulder straps).
  let backpack = null;
  if (isWisdom) {
    backpack = new THREE.Group();
    const packMat = material(0xb95f3b, { roughness: 0.9 });
    const packShade = material(0x91452d, { roughness: 0.9 });
    addMesh(backpack, GEO.box, packMat, { p: [0, 0.33, -0.33], s: [0.52, 0.66, 0.27] });
    addMesh(backpack, GEO.box, packShade, { p: [0, 0.53, -0.475], s: [0.48, 0.24, 0.07] });
    addMesh(backpack, GEO.cylinder, packShade, { p: [0, 0.68, -0.33], s: [0.1, 0.5, 0.1], r: [0, 0, Math.PI / 2] });
    addMesh(backpack, GEO.box, packShade, { p: [-0.28, 0.22, -0.33], s: [0.08, 0.32, 0.2] });
    addMesh(backpack, GEO.cylinder, material(0x3e7d86, { roughness: 0.5 }), { p: [0.29, 0.24, -0.34], s: [0.065, 0.3, 0.065] });
    addMesh(backpack, GEO.cylinder, material(0xd6d0c2, { roughness: 0.6 }), { p: [0.29, 0.405, -0.34], s: [0.05, 0.05, 0.05] });
    // Shoulder straps visible from the front.
    for (const side of [-1, 1]) {
      addMesh(body, GEO.box, packShade, { p: [side * 0.17, 0.48, 0.245], s: [0.06, 0.46, 0.035] });
      addMesh(body, GEO.box, packShade, { p: [side * 0.18, 0.69, 0.04], s: [0.06, 0.04, 0.5] });
    }
    body.add(backpack);
  }

  // Arms.
  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.325, 1.5, 0);
    addMesh(pivot, GEO.capsule(0.09, 0.39), jacket, { p: [0, -0.28, 0] });
    addMesh(pivot, GEO.cylinder, jacketShade, { p: [0, -0.54, 0], s: [0.1, 0.09, 0.1] });
    addMesh(pivot, GEO.sphere, skin, { p: [0, -0.65, 0.015], s: [0.1, 0.11, 0.1] });
    pivot.rotation.z = side * 0.14;
    root.add(pivot);
    return pivot;
  });

  // Neck + head.
  addMesh(root, GEO.cylinder, skinShade, { p: [0, 1.7, 0], s: [0.1, 0.14, 0.1] });
  const head = new THREE.Group();
  head.position.set(0, 1.985, 0);
  if (!isWisdom) head.scale.setScalar(1.13);
  root.add(head);
  addMesh(head, GEO.sphere, skin, { s: [0.29, 0.305, 0.28] });
  addMesh(head, GEO.sphere, skin, { p: [-0.28, -0.01, 0], s: [0.055, 0.075, 0.06] });
  addMesh(head, GEO.sphere, skin, { p: [0.28, -0.01, 0], s: [0.055, 0.075, 0.06] });
  addMesh(head, GEO.sphere, skinShade, { p: [0, -0.03, 0.275], s: [0.045, 0.05, 0.045] });
  addMesh(head, new THREE.TorusGeometry(0.07, 0.014, 6, 14, Math.PI), lip, { p: [0, -0.11, 0.258], r: [0, 0, Math.PI] });

  // Hair.
  if (isWisdom) {
    addMesh(head, GEO.sphere, hair, { p: [0, 0.065, -0.06], s: [0.302, 0.29, 0.285] });
    addMesh(head, GEO.sphere, hair, { p: [0, 0.29, -0.19], s: [0.17, 0.15, 0.16] });
    addMesh(head, GEO.sphere, hair, { p: [-0.24, 0.07, 0.06], s: [0.085, 0.16, 0.11], r: [0, 0, 0.28] });
    addMesh(head, GEO.sphere, hair, { p: [0.24, 0.07, 0.06], s: [0.085, 0.16, 0.11], r: [0, 0, -0.28] });
    addMesh(head, GEO.sphere, hair, { p: [-0.27, -0.08, -0.04], s: [0.065, 0.075, 0.075] });
    addMesh(head, GEO.sphere, hair, { p: [0.27, -0.08, -0.04], s: [0.065, 0.075, 0.075] });
  } else {
    addMesh(head, GEO.sphere, hair, { p: [0, 0.05, -0.07], s: [0.305, 0.29, 0.285] });
    const curls = [
      [-0.2, 0.2, 0.07, 0.115], [0.2, 0.2, 0.07, 0.115], [0, 0.31, 0.03, 0.13],
      [-0.29, 0.07, -0.03, 0.11], [0.29, 0.07, -0.03, 0.11],
      [-0.21, 0.16, -0.2, 0.125], [0.21, 0.16, -0.2, 0.125], [0, 0.24, -0.23, 0.13],
      [-0.27, -0.07, -0.1, 0.1], [0.27, -0.07, -0.1, 0.1], [0, 0.07, -0.29, 0.12],
      [-0.11, 0.3, 0.14, 0.085], [0.12, 0.29, 0.13, 0.085],
    ];
    for (const [cx, cy, cz, cr] of curls) {
      addMesh(head, GEO.smallSphere, hair, { p: [cx, cy, cz], s: [cr, cr, cr] });
    }
  }

  // Eyes group (blink = scale.y) + brows.
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.025, 0);
  head.add(eyes);
  for (const side of [-1, 1]) {
    addMesh(eyes, GEO.smallSphere, eyeWhite, { p: [side * 0.102, 0, 0.245], s: [0.06, 0.072, 0.035] });
    addMesh(eyes, GEO.smallSphere, dark, { p: [side * 0.102 + side * 0.004, -0.002, 0.273], s: [0.033, 0.04, 0.02] });
    addMesh(eyes, GEO.smallSphere, eyeShine, { p: [side * 0.102 + side * 0.015, 0.016, 0.29], s: [0.011, 0.013, 0.007], cast: false });
    addMesh(head, GEO.box, hair, { p: [side * 0.103, 0.112, 0.252], s: [0.1, 0.02, 0.02], r: [0, 0, -side * 0.1], cast: false });
  }

  root.scale.setScalar(scale);
  return {
    root,
    rig: { head, eyes, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], body, backpack, kind },
  };
}

function buildCat() {
  const root = new THREE.Group();
  const orange = material(0xd98a4b, { roughness: 0.88 });
  const orangeDark = material(0xb96b36, { roughness: 0.9 });
  const cream = material(0xf7ead4, { roughness: 0.86 });
  const pink = material(0xe9a39c, { roughness: 0.75 });
  const dark = material(0x2a1b16, { roughness: 0.6 });
  const eyeWhite = material(0xfff7e6, { roughness: 0.4 });
  const iris = material(0xa7c667, { roughness: 0.35 });
  const shine = material(0xffffff, { roughness: 0.2 });

  const body = new THREE.Group();
  root.add(body);
  addMesh(body, GEO.sphere, orange, { p: [0, 0.3, -0.03], s: [0.27, 0.31, 0.29] });
  addMesh(body, GEO.sphere, cream, { p: [0, 0.38, 0.18], s: [0.18, 0.21, 0.13] });
  addMesh(body, GEO.sphere, orange, { p: [-0.2, 0.09, 0.08], s: [0.105, 0.075, 0.145] });
  addMesh(body, GEO.sphere, orange, { p: [0.2, 0.09, 0.08], s: [0.105, 0.075, 0.145] });
  for (const side of [-1, 1]) {
    addMesh(body, GEO.capsule(0.062, 0.2), cream, { p: [side * 0.125, 0.14, 0.275], r: [0.08, 0, 0] });
  }
  // Back stripes.
  for (const [z, y] of [[-0.15, 0.53], [0.0, 0.575], [0.14, 0.56]]) {
    addMesh(body, GEO.box, orangeDark, { p: [0, y, z], s: [0.26, 0.035, 0.06], r: [0.15, 0, 0], cast: false });
  }

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 0.67, 0.1);
  body.add(head);
  addMesh(head, GEO.sphere, orange, { s: [0.27, 0.24, 0.245] });
  addMesh(head, GEO.sphere, cream, { p: [-0.045, -0.065, 0.2], s: [0.075, 0.065, 0.065] });
  addMesh(head, GEO.sphere, cream, { p: [0.045, -0.065, 0.2], s: [0.075, 0.065, 0.065] });
  addMesh(head, GEO.sphere, pink, { p: [0, -0.025, 0.263], s: [0.036, 0.028, 0.026] });
  // Ears.
  for (const side of [-1, 1]) {
    addMesh(head, GEO.cone, orange, { p: [side * 0.155, 0.21, -0.01], s: [0.115, 0.25, 0.09], r: [0, Math.PI / 4, -side * 0.18] });
    addMesh(head, GEO.cone, pink, { p: [side * 0.15, 0.2, 0.035], s: [0.062, 0.15, 0.045], r: [0, Math.PI / 4, -side * 0.18], cast: false });
    addMesh(head, GEO.box, orangeDark, { p: [side * 0.075, 0.215, 0.03], s: [0.03, 0.1, 0.03], r: [0, 0, side * 0.15], cast: false });
  }
  // Eyes.
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.04, 0.195);
  head.add(eyes);
  for (const side of [-1, 1]) {
    addMesh(eyes, GEO.smallSphere, eyeWhite, { p: [side * 0.098, 0, 0], s: [0.068, 0.078, 0.038] });
    addMesh(eyes, GEO.smallSphere, iris, { p: [side * 0.098, 0, 0.03], s: [0.044, 0.054, 0.022] });
    addMesh(eyes, GEO.smallSphere, dark, { p: [side * 0.098, 0, 0.048], s: [0.022, 0.042, 0.014] });
    addMesh(eyes, GEO.smallSphere, shine, { p: [side * 0.098 + 0.018, 0.022, 0.061], s: [0.011, 0.012, 0.007], cast: false });
  }
  // Whiskers.
  const whiskerMat = material(0xfff3df, { roughness: 0.6 });
  for (const side of [-1, 1]) {
    addMesh(head, GEO.cylinder, whiskerMat, { p: [side * 0.245, -0.055, 0.21], s: [0.006, 0.28, 0.006], r: [0, 0, Math.PI / 2 + side * 0.12], cast: false });
    addMesh(head, GEO.cylinder, whiskerMat, { p: [side * 0.24, -0.085, 0.2], s: [0.006, 0.26, 0.006], r: [0, 0, Math.PI / 2 - side * 0.12], cast: false });
  }

  // Tail with ring stripes and a dark tip.
  const tail = new THREE.Group();
  tail.position.set(0, 0.28, -0.26);
  body.add(tail);
  const tailSegments = [
    [0, 0.02, -0.11, 0.07, orange], [0, 0.16, -0.21, 0.066, orangeDark], [0, 0.33, -0.25, 0.064, orange],
    [0, 0.49, -0.22, 0.06, orangeDark], [0, 0.62, -0.14, 0.057, orange],
  ];
  for (const [tx, ty, tz, tr, mat] of tailSegments) {
    addMesh(tail, GEO.sphere, mat, { p: [tx, ty, tz], s: [tr, tr * 1.1, tr] });
  }
  addMesh(tail, GEO.sphere, orangeDark, { p: [0, 0.72, -0.05], s: [0.055, 0.075, 0.055] });

  root.scale.setScalar(0.86);
  return { root, rig: { body, head, eyes, tail, kind: 'cat' } };
}

function buildOwl() {
  const root = new THREE.Group();
  const brown = material(0x87684b, { roughness: 0.92 });
  const brownDark = material(0x6d523b, { roughness: 0.92 });
  const cream = material(0xeadbc0, { roughness: 0.9 });
  const gold = material(0xd9a84d, { roughness: 0.62 });
  const dark = material(0x2b1c15, { roughness: 0.55 });
  const eyeGold = material(0xf2c13a, { roughness: 0.35 });
  const shine = material(0xffffff, { roughness: 0.2 });
  const pink = material(0xc58f74, { roughness: 0.7 });

  const body = new THREE.Group();
  root.add(body);
  addMesh(body, GEO.sphere, brown, { p: [0, 0.45, 0], s: [0.3, 0.37, 0.27] });
  addMesh(body, GEO.sphere, cream, { p: [0, 0.42, 0.155], s: [0.235, 0.3, 0.155] });
  // Barred belly markings.
  for (let i = 0; i < 5; i += 1) {
    for (const side of [-1, 1]) {
      addMesh(body, GEO.box, brownDark, {
        p: [side * (0.075 + (i % 2) * 0.035), 0.27 + i * 0.075, 0.295 - Math.abs(i - 2) * 0.012],
        s: [0.09, 0.025, 0.02], r: [0, 0, side * 0.25], cast: false,
      });
    }
  }
  // Tail feathers.
  for (const side of [-1, 0, 1]) {
    addMesh(body, GEO.cone, brownDark, { p: [side * 0.11, 0.22, -0.25], s: [0.1, 0.32, 0.07], r: [-1.15, 0, side * 0.15] });
  }
  // Feet.
  for (const side of [-1, 1]) {
    addMesh(body, GEO.cylinder, gold, { p: [side * 0.11, 0.075, 0.04], s: [0.04, 0.11, 0.04] });
    for (let t = -1; t <= 1; t += 1) {
      addMesh(body, GEO.cone, gold, { p: [side * 0.11 + t * 0.045, 0.025, 0.11], s: [0.028, 0.1, 0.028], r: [Math.PI / 2, 0, 0] });
    }
  }

  // Head.
  const head = new THREE.Group();
  head.position.set(0, 0.84, 0.02);
  body.add(head);
  addMesh(head, GEO.sphere, brown, { s: [0.31, 0.265, 0.265] });
  for (const side of [-1, 1]) {
    addMesh(head, GEO.sphere, cream, { p: [side * 0.105, 0, 0.195], s: [0.135, 0.145, 0.06] });
    addMesh(head, GEO.cone, brownDark, { p: [side * 0.18, 0.245, -0.01], s: [0.075, 0.21, 0.065], r: [0, 0, -side * 0.28] });
    addMesh(head, GEO.box, brownDark, { p: [side * 0.12, 0.15, 0.17], s: [0.13, 0.04, 0.035], r: [0, 0, -side * 0.35], cast: false });
  }
  // Eyes.
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.005, 0.235);
  head.add(eyes);
  for (const side of [-1, 1]) {
    addMesh(eyes, GEO.smallSphere, eyeGold, { p: [side * 0.102, 0, 0], s: [0.082, 0.086, 0.042] });
    addMesh(eyes, GEO.smallSphere, dark, { p: [side * 0.102, 0, 0.036], s: [0.048, 0.052, 0.026] });
    addMesh(eyes, GEO.smallSphere, shine, { p: [side * 0.102 + 0.024, 0.026, 0.056], s: [0.015, 0.017, 0.009], cast: false });
  }
  // Beak.
  addMesh(head, GEO.cone, gold, { p: [0, -0.075, 0.285], s: [0.06, 0.15, 0.06], r: [Math.PI / 2.15, 0, 0] });
  addMesh(head, GEO.smallSphere, pink, { p: [0, -0.1, 0.225], s: [0.04, 0.025, 0.03], cast: false });

  // Wings (pivot groups for gentle clue flaps).
  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26, 0.56, -0.02);
    addMesh(pivot, GEO.sphere, brownDark, { p: [side * 0.085, -0.19, 0], s: [0.105, 0.27, 0.18] });
    for (let f = 0; f < 3; f += 1) {
      addMesh(pivot, GEO.sphere, brown, { p: [side * 0.12, -0.3 - f * 0.055, 0.02 + f * 0.025], s: [0.055, 0.12, 0.075], r: [0, 0, side * (0.15 + f * 0.12)], cast: false });
    }
    pivot.rotation.z = side * 0.16;
    body.add(pivot);
    return pivot;
  });

  root.scale.setScalar(0.82);
  return { root, rig: { body, head, eyes, wingL: wings[0], wingR: wings[1], kind: 'owl' } };
}

/* ------------------------------------------------------------------ */
/* Character state machines + cast manager                             */
/* ------------------------------------------------------------------ */

const SPECS = {
  wisdom: {
    slot: ASSET_SLOTS.characters.wisdom, height: 2.35, speed: 1.85, blinkInterval: 4.4,
    maxHeadYaw: 0.82, maxHeadPitch: 0.34, homeYaw: -2.55, build: () => buildHumanoid('wisdom'),
  },
  forever: {
    slot: ASSET_SLOTS.characters.forever, height: 1.72, speed: 2.15, blinkInterval: 3.6,
    maxHeadYaw: 0.9, maxHeadPitch: 0.34, homeYaw: 0.3, build: () => buildHumanoid('forever'),
  },
  cat: {
    slot: ASSET_SLOTS.characters.cat, height: 0.84, speed: 2.6, blinkInterval: 3.2,
    maxHeadYaw: 0.95, maxHeadPitch: 0.4, homeYaw: -0.72, build: buildCat,
  },
  owl: {
    slot: ASSET_SLOTS.characters.owl, height: 0.95, speed: 1.2, blinkInterval: 4.9,
    maxHeadYaw: 1.45, maxHeadPitch: 0.45, homeYaw: -0.62, build: buildOwl,
  },
};

const STATE_DURATION = { speak: 3.6, clue: 2.9, celebrate: 3.5 };

function wrapAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function lerpAngle(current, target, alpha) {
  return current + wrapAngle(target - current) * alpha;
}

function clipByName(clips, patterns) {
  for (const pattern of patterns) {
    const found = clips.find((clip) => pattern.test(clip.name));
    if (found) return found;
  }
  return null;
}

class CastMember {
  constructor(id, world, onAsset) {
    this.id = id;
    this.world = world;
    this.spec = SPECS[id];
    this.onAsset = onAsset;

    this.root = new THREE.Group();
    this.root.name = `Cast_${id}`;
    const home = world.anchors.characterHome[id];
    this.root.position.copy(home);
    this.root.rotation.y = this.spec.homeYaw;
    this.visual = new THREE.Group();
    this.root.add(this.visual);

    // Generous invisible hit volumes for Cat and Owl clue taps.
    if (id === 'cat' || id === 'owl') {
      const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
      this.hitMesh = new THREE.Mesh(new THREE.SphereGeometry(id === 'owl' ? 0.72 : 0.64, 10, 8), hitMaterial);
      this.hitMesh.position.y = id === 'owl' ? 0.48 : 0.42;
      this.hitMesh.userData.castId = id;
      this.root.add(this.hitMesh);
    } else {
      this.hitMesh = null;
    }

    const built = this.spec.build();
    this.procedural = built.root;
    this.rig = built.rig;
    this.visual.add(this.procedural);
    world.scene.add(this.root);

    this.usingGLB = false;
    this.mixer = null;
    this.actions = {};
    this.activeAction = null;
    this.glbModel = null;

    // Explicit state machine: idle | follow | speak | clue | celebrate.
    // Blink and head-turn are continuous micro-behaviours layered on top.
    this.state = 'idle';
    this.stateTime = 0;
    this.stateDuration = Infinity;

    this.target = home.clone();
    this.lookTarget = home.clone().add(new THREE.Vector3(0, 1, 0));
    this.focusLook = this.lookTarget.clone();
    this.lookOverride = new THREE.Vector3();
    this.lookHold = 0;
    this.forceBlink = 0;
    this.dash = null;
    this.yaw = this.spec.homeYaw;
    this.headYaw = 0;
    this.headPitch = 0;
    this.walkPhase = id.length * 1.37;
    this.moving = false;
    this.seed = { wisdom: 0.2, forever: 0.55, cat: 0.8, owl: 0.35 }[id];
    this.blink = 1;
    this.blinkFlag = false;

    this._loadGLB();
  }

  _loadGLB() {
    loadOptionalGLTF(this.spec.slot).then((gltf) => {
      if (!gltf || !gltf.scene) return;
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const scale = size.y > 0.0001 ? this.spec.height / size.y : 1;
      model.scale.setScalar(scale);
      box.setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      model.position.x -= center.x;
      model.position.z -= center.z;
      model.position.y -= box.min.y;
      model.traverse((node) => {
        if (!node.isMesh) return;
        node.castShadow = true;
        node.receiveShadow = true;
      });
      this.visual.remove(this.procedural);
      this.visual.add(model);
      this.usingGLB = true;
      this.glbModel = model;

      if (gltf.animations?.length) {
        this.mixer = new THREE.AnimationMixer(model);
        const clips = gltf.animations;
        const idleClip = clipByName(clips, [/idle|breath|stand/i]) || clips[0];
        const followClip = clipByName(clips, [/walk|run|follow|move/i]) || idleClip;
        const speakClip = clipByName(clips, [/talk|speak|wave|greet/i]) || idleClip;
        const clueClip = clipByName(clips, [/clue|point|signal|notice|alert/i]) || speakClip;
        const celebrateClip = clipByName(clips, [/celebrat|cheer|jump|happy|dance|victory/i]) || speakClip;
        this.actions = {
          idle: this.mixer.clipAction(idleClip),
          follow: this.mixer.clipAction(followClip),
          speak: this.mixer.clipAction(speakClip),
          clue: this.mixer.clipAction(clueClip),
          celebrate: this.mixer.clipAction(celebrateClip),
        };
        this._playStateAction(true);
      }
      this.onAsset?.(this.id);
    }).catch(() => {});
  }

  _playStateAction(force = false) {
    if (!this.mixer) return;
    const action = this.actions[this.state] || this.actions.idle;
    if (!action || (!force && action === this.activeAction)) return;
    action.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.25).play();
    if (this.activeAction && this.activeAction !== action) this.activeAction.fadeOut(0.25);
    this.activeAction = action;
  }

  transition(state, duration = Infinity) {
    this.state = state;
    this.stateTime = 0;
    this.stateDuration = duration;
    this._playStateAction();
  }

  react(mode = 'speak') {
    const next = ['clue', 'celebrate', 'speak'].includes(mode) ? mode : 'speak';
    this.transition(next, STATE_DURATION[next]);
  }

  tapReact(mode = 'clue') {
    this.forceBlink = 0.62;
    this.lookAt(this.world.camera.position, 1.8);
    this.react(mode);
  }

  lookAt(position, hold = 1.8) {
    this.lookOverride.copy(position);
    this.lookHold = hold;
    this.lookTarget.copy(position);
  }

  dashTo(target, { maxTravel = 1.6, speakFor = 1.7 } = {}) {
    if (this.world.reducedMotion) {
      this.lookAt(target.clone().add(new THREE.Vector3(0, 0.8, 0)), 1.8);
      this.react('speak');
      return;
    }
    this.dash = { elapsed: 0, maxTravel, speakFor, returnTarget: this.target.clone() };
    this.target.copy(target);
    if (this.state !== 'follow') this.transition('follow');
  }

  setTarget(position) {
    if (this.dash) {
      this.dash.returnTarget.copy(position);
      return;
    }
    this.target.copy(position);
    const distance = Math.hypot(this.target.x - this.root.position.x, this.target.z - this.root.position.z);
    if (distance > 0.22 && ['idle', 'speak', 'celebrate'].includes(this.state)) {
      this.transition('follow');
    } else if (distance <= 0.22 && this.state === 'follow') {
      this.transition('idle');
    }
  }

  setLookTarget(position) {
    this.focusLook.copy(position);
    if (this.lookHold <= 0) this.lookTarget.copy(position);
  }

  update(rawDt, time) {
    const dt = Math.min(rawDt, 0.05);
    const motion = this.world.reducedMotion ? 0 : this.world.calm ? 0.55 : 1;
    const position = this.root.position;
    const dx = this.target.x - position.x;
    const dz = this.target.z - position.z;
    const distance = Math.hypot(dx, dz);

    this.stateTime += dt;
    if (Number.isFinite(this.stateDuration) && this.stateTime >= this.stateDuration) {
      this.transition(distance > 0.16 ? 'follow' : 'idle');
    }

    if (this.dash) {
      this.dash.elapsed += dt;
      const dashDistance = Math.hypot(this.target.x - position.x, this.target.z - position.z);
      if (dashDistance < 0.34 || this.dash.elapsed >= this.dash.maxTravel) {
        const { speakFor, returnTarget } = this.dash;
        this.dash = null;
        this.target.copy(returnTarget);
        if (this.state === 'follow' || this.state === 'idle') this.transition('speak', speakFor);
      }
    }

    const canWalk = this.state === 'follow' || this.state === 'idle';
    if (canWalk && distance > 0.03) {
      if (this.state === 'idle') this.transition('follow');
      const walkSpeed = this.spec.speed * (this.world.calm ? 0.55 : 1) * (this.dash ? 1.65 : 1);
      const step = this.world.reducedMotion ? distance : Math.min(distance, walkSpeed * dt);
      position.x += (dx / distance) * step;
      position.z += (dz / distance) * step;
      position.y = this.world.reducedMotion
        ? this.target.y
        : THREE.MathUtils.lerp(position.y, this.target.y, 1 - Math.exp(-10 * dt));
      const desiredYaw = Math.atan2(dx, dz);
      this.yaw = lerpAngle(this.yaw, desiredYaw, 1 - Math.exp(-8 * dt));
      this.moving = step > 0.001;
      if (distance - step < 0.05) {
        position.x = this.target.x;
        position.z = this.target.z;
        position.y = this.target.y;
        this.moving = false;
        if (this.state === 'follow') this.transition('idle');
      }
    } else {
      this.moving = false;
    }
    this.root.rotation.y = this.yaw;

    // Blink micro-state (natural, slow; independent of timers). Tap reactions force one gentle blink.
    if (this.forceBlink > 0) {
      this.forceBlink = Math.max(0, this.forceBlink - dt);
      this.blinkFlag = true;
    } else {
      const blinkCycle = (time + this.seed * this.spec.blinkInterval * 2.3) % this.spec.blinkInterval;
      this.blinkFlag = blinkCycle < 0.14;
    }
    this.blink = this.blinkFlag ? 0.12 : 1;

    // Head-turn micro-state: look toward the active piece without snapping.
    if (this.lookHold > 0) {
      this.lookHold = Math.max(0, this.lookHold - dt);
      if (this.lookHold > 0) this.lookTarget.copy(this.lookOverride);
      else this.lookTarget.copy(this.focusLook);
    }
    const lookDx = this.lookTarget.x - position.x;
    const lookDz = this.lookTarget.z - position.z;
    const lookHorizontal = Math.max(0.01, Math.hypot(lookDx, lookDz));
    const lookY = this.lookTarget.y - (position.y + this.spec.height * 0.72);
    const rawHeadYaw = wrapAngle(Math.atan2(lookDx, lookDz) - this.yaw);
    const wantedYaw = THREE.MathUtils.clamp(rawHeadYaw, -this.spec.maxHeadYaw, this.spec.maxHeadYaw);
    const wantedPitch = THREE.MathUtils.clamp(-Math.atan2(lookY, lookHorizontal) * 0.55, -this.spec.maxHeadPitch, this.spec.maxHeadPitch);
    const headAlpha = 1 - Math.exp(-5 * dt);
    this.headYaw = lerpAngle(this.headYaw, wantedYaw, headAlpha);
    this.headPitch = THREE.MathUtils.lerp(this.headPitch, wantedPitch, headAlpha);

    if (this.moving) this.walkPhase += dt * (this.world.calm ? 5.2 : 8.4) * Math.max(0.35, motion);

    if (this.mixer) {
      this.mixer.update(dt);
    } else {
      this._animateProcedural(time, dt, motion);
    }
  }

  _animateProcedural(time, dt, motion) {
    const rig = this.rig;
    const state = this.state;
    const t = this.stateTime;
    const kind = rig.kind;
    this.visual.position.y = 0;
    this.visual.rotation.y = 0;

    if (kind === 'wisdom' || kind === 'forever') {
      const swing = this.moving ? Math.sin(this.walkPhase) * 0.58 * motion : 0;
      rig.legL.rotation.x = swing;
      rig.legR.rotation.x = -swing;
      rig.armL.rotation.x = -swing * 0.7;
      rig.armR.rotation.x = swing * 0.7;
      rig.armL.rotation.z = -0.14;
      rig.armR.rotation.z = 0.14;
      rig.body.rotation.x = this.moving ? 0.035 * motion : 0;
      rig.body.rotation.z = 0;
      rig.body.position.y = 0.92 + Math.sin(time * 1.5 + this.seed * 9) * 0.012 * motion;
      let extraHop = 0;
      let nod = 0;
      let tilt = 0;

      if (state === 'speak') {
        nod = Math.sin(t * 5.2) * 0.045 * motion;
        if (kind === 'forever') {
          rig.armR.rotation.x = -0.75 + Math.sin(t * 4.2) * 0.12 * motion;
          rig.armR.rotation.z = 0.42 + Math.sin(t * 4.2) * 0.08 * motion;
        } else {
          rig.armR.rotation.x = -0.5 + Math.sin(t * 3.2) * 0.08 * motion;
        }
      } else if (state === 'clue') {
        tilt = Math.sin(t * 3.4) * 0.05 * motion;
        if (kind === 'wisdom') {
          rig.armR.rotation.x = -1.18 + Math.sin(t * 5) * 0.06 * motion;
          rig.armR.rotation.z = 0.08;
        } else {
          rig.armL.rotation.z = -0.72 - Math.sin(t * 5) * 0.1 * motion;
          rig.armR.rotation.z = 0.72 + Math.sin(t * 5) * 0.1 * motion;
          extraHop = Math.abs(Math.sin(t * 5.4)) * 0.06 * motion;
        }
      } else if (state === 'celebrate') {
        nod = Math.sin(t * 6) * 0.06 * motion;
        if (kind === 'forever') {
          rig.armL.rotation.z = -2.35 - Math.sin(t * 6) * 0.12 * motion;
          rig.armR.rotation.z = 2.35 + Math.sin(t * 6) * 0.12 * motion;
          extraHop = Math.abs(Math.sin(t * 5.8)) * 0.16 * motion;
          this.visual.rotation.y = Math.sin(t * 3.1) * 0.34 * motion;
        } else {
          rig.armR.rotation.x = -0.65 + Math.sin(t * 4) * 0.12 * motion;
          rig.armL.rotation.z = -0.38;
          extraHop = Math.abs(Math.sin(t * 4.2)) * 0.035 * motion;
          tilt = Math.sin(t * 2.8) * 0.04 * motion;
        }
      } else if (this.moving) {
        rig.armL.rotation.z = -0.18;
        rig.armR.rotation.z = 0.18;
      }

      this.visual.position.y = (this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.045 * motion : 0) + extraHop;
      rig.head.rotation.set(this.headPitch + nod, this.headYaw, tilt);
      rig.eyes.scale.y = this.blink;
      return;
    }

    if (kind === 'cat') {
      const sway = Math.sin(time * 1.7 + this.seed * 7) * 0.26 * motion;
      rig.tail.rotation.y = sway + (state === 'clue' ? Math.sin(t * 7) * 0.5 * motion : 0) + (state === 'celebrate' ? Math.sin(t * 8) * 0.55 * motion : 0);
      rig.tail.rotation.x = -0.08 + Math.sin(time * 1.2 + this.seed) * 0.06 * motion;
      rig.body.scale.set(1, 1 + Math.sin(time * 1.8 + this.seed * 9) * 0.012 * motion, 1);
      rig.body.rotation.z = this.moving ? Math.sin(this.walkPhase) * 0.045 * motion : 0;
      rig.body.rotation.x = 0;
      let hop = this.moving ? Math.abs(Math.sin(this.walkPhase)) * 0.035 * motion : 0;
      let tilt = 0;
      if (state === 'clue') {
        hop += Math.abs(Math.sin(t * 6)) * 0.17 * motion * Math.max(0.15, 1 - t / 2.7);
        tilt = Math.sin(t * 3.5) * 0.12 * motion;
      } else if (state === 'celebrate') {
        hop += Math.abs(Math.sin(t * 6.4)) * 0.22 * motion;
        this.visual.rotation.y = Math.sin(t * 4.2) * 0.36 * motion;
        tilt = Math.sin(t * 4) * 0.1 * motion;
      } else if (state === 'speak') {
        tilt = Math.sin(t * 4) * 0.08 * motion;
      }
      this.visual.position.y = hop;
      rig.head.rotation.set(this.headPitch + Math.sin(t * 4.6) * (state === 'clue' ? 0.06 : 0) * motion, this.headYaw, tilt);
      rig.eyes.scale.y = this.blink;
      return;
    }

    // Owl: perched, expressive head swivel, soft wing flaps on clues.
    let lift = 0;
    let bob = Math.sin(time * 1.3 + this.seed * 6) * 0.012 * motion;
    let roll = 0;
    if (state === 'clue') {
      lift = 0.42 + Math.sin(t * 9.5) * 0.32 * motion;
      roll = Math.sin(t * 3.6) * 0.13 * motion;
    } else if (state === 'celebrate') {
      lift = 0.34 + Math.sin(t * 8) * 0.24 * motion;
      roll = Math.sin(t * 4.2) * 0.1 * motion;
      bob += Math.abs(Math.sin(t * 5.2)) * 0.06 * motion;
    } else if (state === 'speak') {
      lift = 0.08 + Math.sin(t * 4) * 0.08 * motion;
    }
    rig.wingL.rotation.z = -(0.16 + Math.max(0, lift));
    rig.wingR.rotation.z = 0.16 + Math.max(0, lift);
    rig.body.position.y = bob;
    rig.head.rotation.set(this.headPitch + (state === 'clue' ? Math.sin(t * 5) * 0.05 * motion : 0), this.headYaw, roll);
    rig.eyes.scale.y = this.blink;
  }
}

export function createCast({ world, onAsset = () => {} }) {
  const members = {};
  for (const id of Object.keys(SPECS)) {
    members[id] = new CastMember(id, world, onAsset);
  }

  const cast = {
    members,
    focusId: 'steps',

    setFocus(id, nextPosition = null) {
      cast.focusId = id;
      const anchors = world.anchors;
      const home = anchors.characterHome;
      const ground = (x, z) => new THREE.Vector3(x, world.heightAt(x, z) + 0.02, z);
      const targets = {
        wisdom: home.wisdom.clone(),
        forever: home.forever.clone(),
        cat: home.cat.clone(),
        owl: anchors.owlPerch.clone(),
      };
      const stepDir = new THREE.Vector3(
        anchors.steps.end.x - anchors.steps.start.x, 0, anchors.steps.end.z - anchors.steps.start.z,
      ).normalize();
      const stepRight = new THREE.Vector3(-stepDir.z, 0, stepDir.x);
      let look = anchors.cabin.clone().add(new THREE.Vector3(0, 1.4, 0));

      if (id === 'steps') {
        const point = nextPosition
          ? new THREE.Vector3(nextPosition.x, nextPosition.y, nextPosition.z)
          : anchors.steps.points[anchors.steps.points.length - 1].position.clone();
        look.copy(point).add(new THREE.Vector3(0, 0.85, 0));
        targets.wisdom.copy(ground(
          point.x + stepRight.x * 0.98 - stepDir.x * 0.42,
          point.z + stepRight.z * 0.98 - stepDir.z * 0.42,
        ));
        targets.forever.copy(ground(
          point.x + stepRight.x * 0.62 - stepDir.x * 1.8,
          point.z + stepRight.z * 0.62 - stepDir.z * 1.8,
        ));
        const first = anchors.steps.points[0].position;
        targets.cat.copy(ground(first.x + stepRight.x * 1.22, first.z + stepRight.z * 1.22));
      } else if (id === 'bridge') {
        const point = nextPosition
          ? new THREE.Vector3(nextPosition.x, nextPosition.y, nextPosition.z)
          : anchors.bridge.west.clone();
        look.copy(point).add(new THREE.Vector3(0, 0.75, 0));
        targets.wisdom.copy(ground(anchors.bridge.west.x - 0.1, anchors.bridge.z + 1.35));
        targets.forever.copy(ground(anchors.bridge.west.x - 1.15, anchors.bridge.z + 1.82));
      } else {
        const point = nextPosition
          ? new THREE.Vector3(nextPosition.x, nextPosition.y, nextPosition.z)
          : anchors.lanterns[0].position.clone();
        look.copy(point).add(new THREE.Vector3(0, 1.05, 0));
        targets.wisdom.copy(ground(point.x + 1.0, point.z + 0.95));
        targets.forever.copy(ground(point.x + 1.75, point.z + 1.55));
      }

      for (const memberId of Object.keys(members)) {
        members[memberId].setLookTarget(look);
        members[memberId].setTarget(targets[memberId]);
      }
    },

    react(speakerId, mode = 'speak') {
      members[speakerId]?.react(mode);
    },

    tap(speakerId, mode = 'clue') {
      members[speakerId]?.tapReact(mode);
    },

    pickAt(ndc) {
      const pickables = Object.values(members).map((member) => member.hitMesh).filter(Boolean);
      if (!pickables.length) return null;
      const hits = world.pick(ndc, pickables);
      if (!hits.length) return null;
      return hits[0].object?.userData?.castId || null;
    },

    getBubbleAnchor(speakerId) {
      const member = members[speakerId];
      if (!member) return null;
      return member.root.position.clone().add(new THREE.Vector3(0, member.spec.height + 0.42, 0));
    },

    reactToPlace({ point, kind = 'steps' } = {}) {
      if (!point) return;
      const forever = members.forever;
      if (!forever) return;
      const placePoint = point.isVector3
        ? point.clone()
        : new THREE.Vector3(point.x, point.y, point.z);
      const lookPoint = placePoint.clone().add(new THREE.Vector3(0, 0.78, 0));
      for (const id of ['wisdom', 'cat', 'owl']) {
        members[id]?.lookAt(lookPoint, 2.2);
      }
      forever.lookAt(lookPoint, 2.2);
      const dir = new THREE.Vector3().subVectors(forever.root.position, placePoint);
      dir.y = 0;
      if (dir.lengthSq() < 0.04) dir.set(-1, 0, 1);
      dir.normalize();
      const offset = kind === 'pine-tree' ? 2.0 : kind === 'timber-bridge' || kind === 'bridge' ? 1.7 : 1.45;
      const tx = placePoint.x + dir.x * offset;
      const tz = placePoint.z + dir.z * offset;
      const target = new THREE.Vector3(tx, world.heightAt(tx, tz) + 0.02, tz);
      forever.dashTo(target);
    },

    reactAll(mode = 'celebrate') {
      Object.values(members).forEach((member) => member.react(mode));
    },

    update(dt, time) {
      Object.values(members).forEach((member) => member.update(dt, time));
    },
  };

  cast.setFocus('steps');
  return cast;
}

export default createCast;
