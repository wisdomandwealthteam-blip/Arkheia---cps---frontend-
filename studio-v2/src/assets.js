import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

/**
 * Single source of truth for every optional asset drop-in slot.
 * Files live in studio-v2/public/assets/** and are served at /assets/**.
 * If a file is absent, the scene keeps its procedural fallback.
 * See studio-v2/README.md for scale, orientation, naming, and animation contracts.
 */
export const ASSET_SLOTS = Object.freeze({
  characters: Object.freeze({
    wisdom: 'assets/models/characters/wisdom.glb',
    forever: 'assets/models/characters/forever.glb',
    cat: 'assets/models/characters/cat.glb',
    owl: 'assets/models/characters/owl.glb',
  }),
  build: Object.freeze({
    steps: 'assets/models/build/cliffside-step.glb',
    bridge: 'assets/models/build/timber-bridge-piece.glb',
    lantern: 'assets/models/build/lantern-post.glb',
  }),
  environment: Object.freeze({
    skyHdri: 'assets/env/pnw-sky.hdr',
    ridgeBackdrop: 'assets/models/environment/ridge-backdrop.glb',
    cabin: 'assets/models/environment/cabin.glb',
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

/**
 * Load an optional GLB. Returns null (never throws) when the slot is empty.
 * @param {string} relativePath path from ASSET_SLOTS
 * @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF|null>}
 */
export function loadOptionalGLTF(relativePath) {
  if (!relativePath) return Promise.resolve(null);
  const url = resolveAsset(relativePath);
  if (!gltfCache.has(url)) {
    const promise = (async () => {
      if (!(await assetExists(url))) return null;
      try {
        return await new GLTFLoader().loadAsync(url);
      } catch (error) {
        console.info(`[Ridge Builder] Optional GLB skipped: ${relativePath}`, error?.message || error);
        return null;
      }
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
