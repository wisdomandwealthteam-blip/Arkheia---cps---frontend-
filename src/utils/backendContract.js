import { API_BASE_URL } from "./apiOrigin.js";

export const EXPECTED_API_CONTRACT_VERSION = "1.0.1";
export const BACKEND_CONTRACT_TIMEOUT_MS = 5000;

/**
 * @typedef {{ state: "available", api_contract_version: string }} BackendContractAvailable
 * @typedef {{ state: "unavailable", reason: "offline" | "timeout" | "http_error" | "invalid_response" | "aborted", message: string }} BackendContractUnavailable
 * @typedef {{ state: "mismatch", reason: "version_mismatch", message: string, receivedVersion: string | null }} BackendContractMismatch
 * @typedef {BackendContractAvailable | BackendContractUnavailable | BackendContractMismatch} BackendContractResult
 */

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function unavailable(reason, message) {
  return { state: "unavailable", reason, message };
}

/**
 * @param {{ fetchImpl?: typeof fetch, signal?: AbortSignal, timeoutMs?: number }} [options]
 * @returns {Promise<BackendContractResult>}
 */
export async function verifyBackendContract({
  fetchImpl = globalThis.fetch,
  signal,
  timeoutMs = BACKEND_CONTRACT_TIMEOUT_MS,
} = {}) {
  if (typeof fetchImpl !== "function") {
    return unavailable("offline", "The backend is unavailable. Please retry; no result is assumed.");
  }
  if (signal?.aborted) {
    return unavailable("aborted", "The backend check was cancelled. No result is assumed.");
  }

  const controller = new AbortController();
  let timer;
  let onAbort;
  const cancellation = new Promise((resolve) => {
    onAbort = () => {
      controller.abort();
      resolve(unavailable("aborted", "The backend check was cancelled. No result is assumed."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const duration = Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.min(timeoutMs, BACKEND_CONTRACT_TIMEOUT_MS)
      : BACKEND_CONTRACT_TIMEOUT_MS;
    timer = setTimeout(() => {
      controller.abort();
      resolve(unavailable("timeout", "The backend did not respond in time. Please retry; no result is assumed."));
    }, duration);
  });

  const check = async () => {
    try {
      const response = await fetchImpl(`${API_BASE_URL}/health`, {
        method: "GET",
        headers: { Accept: "application/json" },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        mode: "cors",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      });
      if (response.redirected) {
        return unavailable("invalid_response", "The backend redirected its health check. Please retry; no result is assumed.");
      }
      if (!Number.isInteger(response.status) || response.status < 200 || response.status >= 300) {
        return unavailable("http_error", "The backend health check failed. Please retry; no result is assumed.");
      }

      let data;
      try {
        data = await response.json();
      } catch {
        return unavailable("invalid_response", "The backend returned an invalid health response. Please retry; no result is assumed.");
      }
      if (!isRecord(data) || data.status !== "ok") {
        return unavailable("invalid_response", "The backend returned an invalid health response. Please retry; no result is assumed.");
      }
      if (data.api_contract_version !== EXPECTED_API_CONTRACT_VERSION) {
        return {
          state: "mismatch",
          reason: "version_mismatch",
          message: "The backend API version is incompatible. Please retry later; no result was accepted.",
          receivedVersion: typeof data.api_contract_version === "string" ? data.api_contract_version : null,
        };
      }
      return { state: "available", api_contract_version: EXPECTED_API_CONTRACT_VERSION };
    } catch {
      return unavailable("offline", "The backend is unavailable. Check your connection and retry; no result is assumed.");
    }
  };

  try {
    return await Promise.race([cancellation, check()]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * @param {Parameters<typeof verifyBackendContract>[0]} [options]
 * @returns {Promise<BackendContractAvailable>}
 */
export async function requireBackendContract(options) {
  const result = await verifyBackendContract(options);
  if (result.state !== "available") {
    const error = new Error(result.message);
    error.name = "BackendContractError";
    error.code = result.state === "mismatch" ? "contract_mismatch" : `backend_${result.reason}`;
    error.contractState = result.state;
    throw error;
  }
  return result;
}
