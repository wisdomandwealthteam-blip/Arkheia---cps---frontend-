import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import manifest from '../assets/manifest.json';

/**
 * assets.js — single source of truth for optional asset drop-in slots.
 *
 * The canonical slot list lives in studio-v2/assets/manifest.json. Files are
 * dropped into studio-v2/public/ at the manifest's `path` (served at /assets/**).
 * If a file is absent or invalid, loaders return null and the scene keeps its
 * procedural fallback mesh.
 */
export const ASSET_MANIFEST = manifest;

const slotsById = new Map((manifest.slots || []).map((slot) => [slot.id, slot]));
const legacyByPath = new Map();
for (const slot of manifest.slots || []) {
  if (slot.legacyPath) legacyByPath.set(slot.path, slot.legacyPath);
}

export function getAssetSlot(id) {
  return slotsById.get(id) || null;
}

const slotPath = (id) => slotsById.get(id)?.path || '';

export const ASSET_SLOTS = Object.freeze({
  characters: Object.freeze({
    wisdom: slotPath('wisdom'),
    forever: slotPath('forever'),
    cat: slotPath('cat'),
    owl: slotPath('owl'),
    duck: slotPath('duck'),
    frog: slotPath('frog'),
  }),
  build: Object.freeze({
    steps: slotPath('cliffside_step'),
    bridge: slotPath('timber_bridge'),
    lantern: slotPath('lantern_post'),
  }),
  environment: Object.freeze({
    skyHdri: slotPath('pnw_sky'),
    valleyCliffs: slotPath('valley_cliffs'),
    ridgeBackdrop: slotPath('valley_cliffs'),
    ridgeCabin: slotPath('ridge_cabin'),
    cabin: slotPath('ridge_cabin'),
  }),
});

const BASE = import.meta.env.BASE_URL || './';
const gltfCache = new Map();
const hdrCache = new Map();

function resolveAsset(relativePath) {
  return `${BASE}${String(relativePath).replace(/^\/+/, '')}`;
}

async function assetExists(url) {
  try {
    let response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    if (response.status === 405 || response.status === 501) {
      response = await fetch(url, { cache: 'no-store' });
    }
    if (!response.ok) return false;
    // Vite's SPA fallback returns index.html with HTTP 200 for missing files.
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    return !contentType.includes('text/html');
  } catch {
    return false;
  }
}

async function loadGLTFAt(relativePath) {
  const url = resolveAsset(relativePath);
  if (!(await assetExists(url))) return null;
  try {
    return await new GLTFLoader().loadAsync(url);
  } catch (error) {
    console.info(`[Ridge Builder] Optional GLB skipped: ${relativePath}`, error?.message || error);
    return null;
  }
}

/**
 * Load an optional GLB. Returns null (never throws) when the slot is empty.
 * Tries the manifest's canonical path first, then its legacyPath when present.
 * @param {string} relativePath path from ASSET_SLOTS
 * @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF|null>}
 */
export function loadOptionalGLTF(relativePath) {
  if (!relativePath) return Promise.resolve(null);
  const url = resolveAsset(relativePath);
  if (!gltfCache.has(url)) {
    const promise = (async () => {
      const primary = await loadGLTFAt(relativePath);
      if (primary) return primary;
      const legacy = legacyByPath.get(relativePath);
      if (!legacy) return null;
      return loadGLTFAt(legacy);
    })();
    gltfCache.set(url, promise);
  }
  return gltfCache.get(url);
}

/**
 * Load an optional equirectangular HDR environment. Returns null when empty.
 * @param {string} relativePath path from ASSET_SLOTS
 * @returns {Promise<import('three').DataTexture|null>}
 */
export function loadOptionalHDR(relativePath) {
  if (!relativePath) return Promise.resolve(null);
  const url = resolveAsset(relativePath);
  if (!hdrCache.has(url)) {
    const promise = (async () => {
      if (!(await assetExists(url))) return null;
      try {
        return await new HDRLoader().loadAsync(url);
      } catch (error) {
        console.info(`[Ridge Builder] Optional HDR skipped: ${relativePath}`, error?.message || error);
        return null;
      }
    })();
    hdrCache.set(url, promise);
  }
  return hdrCache.get(url);
}
