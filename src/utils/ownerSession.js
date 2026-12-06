import { ApiError, request, REQUEST_TIMEOUT_MS } from "./httpClient.js";
export const OWNER_STORAGE_KEY = "arkheia_clearcheck_owner_v1";
const validToken = (value) => typeof value === "string" && !value.startsWith("cs_") && /^[A-Za-z0-9_-]{32,121}$/.test(value);
let pending = null;
let pendingStorage = null;

function storage() {
  try {
    if (!globalThis.window?.localStorage) throw new Error();
    return window.localStorage;
  } catch { throw new ApiError("Browser storage is unavailable. Enable first-party storage to keep private report ownership.", 0, "storage_unavailable"); }
}
export function hasOwnerSession() {
  try { return validToken(storage().getItem(OWNER_STORAGE_KEY)); } catch { return false; }
}
export async function ensureOwnerSession() {
  const store = storage();
  let existing;
  try { existing = store.getItem(OWNER_STORAGE_KEY); } catch { throw new ApiError("Browser storage is unavailable. Enable first-party storage.", 0, "storage_unavailable"); }
  if (existing !== null && !validToken(existing)) throw new ApiError("This browser's private session is invalid. Contact support before clearing storage.", 0, "invalid_owner");
  if (existing) return existing;
  if (pending && pendingStorage === store) return pending;
  const bootstrap = async () => {
    // Web Locks prevents two tabs from minting different owners concurrently.
    const stored = store.getItem(OWNER_STORAGE_KEY);
    if (validToken(stored)) return stored;
    const result = await request("/api/clearcheck/session", { method: "POST", body: {}, validate(data) {
      if (!validToken(data.owner_token)) throw new ApiError("The service returned an invalid owner session.", 0, "invalid_response");
      return data;
    } });
    try {
      const concurrentOwner = store.getItem(OWNER_STORAGE_KEY);
      if (validToken(concurrentOwner)) return concurrentOwner;
      if (concurrentOwner !== null) throw new Error();
      store.setItem(OWNER_STORAGE_KEY, result.owner_token);
      if (store.getItem(OWNER_STORAGE_KEY) !== result.owner_token) throw new Error();
    }
    catch { throw new ApiError("Could not save private report ownership. Enable browser storage before continuing.", 0, "storage_unavailable"); }
    return result.owner_token;
  };
  const task = globalThis.navigator?.locks?.request
    ? navigator.locks.request("arkheia-owner-bootstrap", bootstrap) : bootstrap();
  pendingStorage = store;
  pending = task;
  try { return await task; } finally { if (pending === task) { pending = null; pendingStorage = null; } }
}

export async function ownerRequest(path, options = {}) {
  if (options.signal?.aborted) throw new ApiError("The request was cancelled.", 0, "aborted");
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? Math.min(options.timeoutMs, REQUEST_TIMEOUT_MS) : REQUEST_TIMEOUT_MS;
  const started = Date.now();
  let timer, onAbort;
  const cancellation = new Promise((_, reject) => {
    onAbort = () => reject(new ApiError("The request was cancelled.", 0, "aborted"));
    options.signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => reject(new ApiError("The service did not respond in time. Retry; no access is assumed.", 0, "timeout")), timeoutMs);
  });
  try {
    // Cancelling one caller must not abort a shared anonymous bootstrap for other callers.
    const ownerToken = await Promise.race([ensureOwnerSession(), cancellation]);
    const remaining = timeoutMs - (Date.now() - started);
    if (remaining <= 0) throw new ApiError("The service did not respond in time. Retry; no access is assumed.", 0, "timeout");
    return await Promise.race([request(path, { ...options, timeoutMs: remaining, apiKey: undefined, ownerToken }), cancellation]);
  } finally { clearTimeout(timer); options.signal?.removeEventListener("abort", onAbort); }
}

export function stripeRedirect(data, kind = "checkout") {
  const aliases = kind === "portal" ? [data?.portal_url, data?.url] : [data?.checkout_url, data?.url];
  const urls = aliases.filter((value) => value !== undefined && value !== null);
  const invalid = () => new ApiError(`A valid Stripe ${kind === "portal" ? "billing" : "checkout"} link was not returned. Please retry.`, 0, "invalid_redirect");
  if (!urls.length || urls.some((value) => typeof value !== "string" || value !== urls[0] || /[\s\\]/.test(value))) throw invalid();
  let url;
  try { url = new URL(urls[0]); } catch { throw invalid(); }
  const origin = kind === "portal" ? "https://billing.stripe.com" : "https://checkout.stripe.com";
  if (url.origin !== origin || url.protocol !== "https:" || url.username || url.password || url.port || !url.pathname.startsWith("/")) throw invalid();
  return url.href;
}
