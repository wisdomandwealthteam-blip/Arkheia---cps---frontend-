import { API_BASE_URL } from "./apiOrigin.js";
import { verifyBackendContract } from "./backendContract.js";
export const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, status = 0, code = "request_failed") {
    super(message); this.name = "ApiError"; this.status = status; this.code = code;
  }
}

function errorMessage(status, data) {
  if (status === 401) return "This browser's access could not be authorized. Do not clear browser storage; retry or contact support.";
  if (status === 402 || status === 403) return "Report locked. Paid access has not been confirmed for this browser.";
  if (status === 404) return "Not found or not available to this browser's owner session.";
  if (status === 409) return "No recurring subscription is available to manage. One-time report access does not require cancellation.";
  // Never copy capability-like tokens or validation payloads into visible errors.
  if (typeof data?.detail === "string" && data.detail.length <= 240 && !/[\u0000-\u001f]|[A-Za-z0-9_-]{32,}|cs_[A-Za-z0-9_]+|@/.test(data.detail)) return data.detail;
  return `Request failed (${status}). Please retry; no payment or access is assumed.`;
}

export async function request(path, { method = "GET", body, apiKey, ownerToken, signal, timeoutMs = REQUEST_TIMEOUT_MS, validate } = {}) {
  if (!/^\/(?!\/)/.test(path) || path.includes("?") || path.includes("#")) throw new ApiError("Invalid API request path.");
  const controller = new AbortController();
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (ownerToken) headers.Authorization = `Bearer ${ownerToken}`;
  else if (apiKey) headers["X-API-Key"] = apiKey;
  let timer, onAbort;
  const cancellation = new Promise((_, reject) => {
    onAbort = () => { controller.abort(); reject(new ApiError("The request was cancelled.", 0, "aborted")); };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => { controller.abort(); reject(new ApiError("The service did not respond in time. Retry; no access is assumed.", 0, "timeout")); },
      Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, REQUEST_TIMEOUT_MS) : REQUEST_TIMEOUT_MS);
  });
  const run = async () => {
    if (controller.signal.aborted) throw new ApiError("The request was cancelled.", 0, "aborted");
    const contract = await verifyBackendContract({ signal: controller.signal, timeoutMs });
    if (contract.state !== "available") {
      const code = contract.state === "mismatch" ? "contract_mismatch"
        : contract.reason === "timeout" ? "timeout"
        : contract.reason === "aborted" ? "aborted"
        : `backend_${contract.reason}`;
      throw new ApiError(contract.message, 0, code);
    }
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      credentials: "omit", redirect: "error", cache: "no-store", mode: "cors", referrerPolicy: "no-referrer", signal: controller.signal,
    });
    if (response.redirected) throw new ApiError("API redirects are not accepted.", 0, "invalid_response");
    let data;
    try { data = await response.json(); } catch {
      throw new ApiError(response.ok ? "The service returned an invalid response. Please retry." : `Request failed (${response.status}). Please retry.`, response.status, "invalid_response");
    }
    if (!response.ok) throw new ApiError(errorMessage(response.status, data), response.status);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new ApiError("The service returned an invalid response. Please retry.", 0, "invalid_response");
    return validate ? validate(data) : data;
  };
  try { return await Promise.race([cancellation, run()]); }
  catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Could not reach the CPS backend. Check your connection and retry.", 0, "offline");
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); }
}
