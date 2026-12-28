/**
 * layout-store.js — Safe, versioned localStorage persistence for the ridge layout.
 * Storage is optional: blocked or corrupt storage simply falls back to a fresh ridge.
 */

export const LAYOUT_KEY = 'ridge-builder-layout-v1';

export function loadLayout() {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return null;
    if (!Array.isArray(parsed.pieces)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLayout(snapshot) {
  try {
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify({ version: 1, ...snapshot }));
    return true;
  } catch {
    return false;
  }
}

export function clearLayout() {
  try {
    window.localStorage.removeItem(LAYOUT_KEY);
    return true;
  } catch {
    return false;
  }
}
