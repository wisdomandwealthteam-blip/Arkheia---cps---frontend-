export const DEFAULT_API_ORIGIN = "https://arkheia-cps-10.onrender.com";

export function normalizeApiOrigin(value = DEFAULT_API_ORIGIN) {
  if (typeof value !== "string" || !value.trim() || /[\s\\]/.test(value.trim())) throw new Error("Invalid API origin configuration.");
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error("Invalid API origin configuration."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password ||
      url.search || url.hash || url.pathname !== "/") throw new Error("API configuration must be an HTTPS origin (HTTP is allowed only on localhost).");
  return url.origin;
}

export const API_BASE_URL = normalizeApiOrigin(import.meta.env?.VITE_API_BASE_URL ?? DEFAULT_API_ORIGIN);
