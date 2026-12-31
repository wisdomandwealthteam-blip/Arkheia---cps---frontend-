// Dedicated credential-free demo transport sharing the configured API origin.
import { API_BASE_URL } from "./apiOrigin.js";
import { requireBackendContract } from "./backendContract.js";
export const CLEARANCE_API_URL = API_BASE_URL;
export const DEMO_SCHEMA = "ARKHEIA/clearance/demo-verify/response/v1";
export const DEMO_POLICY_VERSION = "arkheia.mandate-aegis/1.0.1";
export const REQUEST_TIMEOUT_MS = 15000;
export const DEMO_SCENARIOS = Object.freeze([
  Object.freeze({ id: "compliant", label: "Compliant Refund ($45.00)", decision: "CLEARED", verdict: "CLEARED", reason: "OK" }),
  Object.freeze({ id: "budget_escalation", label: "Over-Cap Escalation ($2,500.00)", decision: "REJECTED", verdict: "BUDGET_ESCALATION", reason: "BUDGET_ESCALATION" }),
  Object.freeze({ id: "tampered_sig", label: "Tampered Signature", decision: "REJECTED", verdict: "REQUEST_SIG", reason: "REQUEST_SIG" }),
]);

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isHash = (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const isCounter = (value) => Number.isSafeInteger(value) && value >= 0;
const isPolicy = (value) => typeof value === "string" && value.length > 0 && value.length <= 200 && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value);
const hasSignedShape = (value) => isRecord(value) && isRecord(value.signature) &&
  value.signature.algorithm === "Ed25519" &&
  typeof value.signature.public_key_id === "string" && /^ed25519:[a-f0-9]{16}$/.test(value.signature.public_key_id) &&
  typeof value.signature.value === "string" && /^[a-f0-9]{128}$/.test(value.signature.value);

export class ClearanceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ClearanceError";
    this.code = code;
  }
}

function invalidResponse() {
  return new ClearanceError("invalid_response", "The server response did not match the expected clearance contract. No sandbox verdict is available; retry the scenario.");
}

// Normalize the existing GET route without changing it or inventing telemetry.
// Live policy versions may differ from the isolated demo's fixed policy version.
export function normalizeChainHead(data) {
  const chainHead = data?.chain_head ?? data?.head_hash;
  if (!isRecord(data) || (data.available !== undefined && data.available !== true) ||
      !isPolicy(data.policy_version) || !isCounter(data.lamport) || !isCounter(data.length) || !isHash(chainHead) ||
      (data.chain_head !== undefined && data.head_hash !== undefined && data.chain_head !== data.head_hash)) {
    throw new ClearanceError("invalid_telemetry", "Live clearance telemetry is unavailable: the server returned an unexpected head response. No ledger values are shown.");
  }
  return { available: true, policy_version: data.policy_version, lamport: data.lamport, length: data.length, chain_head: chainHead };
}

function validateTelemetry(data) {
  if (!isRecord(data) || typeof data.available !== "boolean") throw invalidResponse();
  if (data.available) {
    // The demo response contract requires chain_head; only GET permits head_hash.
    if (!isHash(data.chain_head)) throw invalidResponse();
    try {
      return normalizeChainHead(data);
    } catch {
      throw invalidResponse();
    }
  }
  if (["policy_version", "lamport", "length", "chain_head"].some((key) => data[key] !== null)) throw invalidResponse();
  return { available: false, policy_version: null, lamport: null, length: null, chain_head: null };
}

export function validateDemoResponse(data, requestedScenario) {
  const expected = DEMO_SCENARIOS.find((item) => item.id === requestedScenario);
  const checks = data?.signature_verification;
  if (!expected || !isRecord(data) || data.schema !== DEMO_SCHEMA || data.demo !== true ||
      data.scope !== "isolated-memory" || data.execution_permitted !== false ||
      data.scenario !== requestedScenario || data.decision !== expected.decision ||
      data.verdict !== expected.verdict || data.audited_reason_code !== expected.reason ||
      data.policy_version !== DEMO_POLICY_VERSION ||
      !isHash(data.canonical_receipt_sha256) || !isHash(data.canonical_request_sha256) || !isHash(data.demo_engine_public_key) ||
      !isRecord(checks) || checks.lease_valid !== true || checks.receipt_valid !== true ||
      checks.request_valid !== (requestedScenario !== "tampered_sig") ||
      checks.permit_valid !== (requestedScenario === "compliant" ? true : null)) {
    throw invalidResponse();
  }

  const receipt = data.receipt;
  if (!hasSignedShape(receipt) || receipt.schema !== "ARKHEIA/clearance/receipt/v1" ||
      receipt.endpoint !== "/api/mandate/verify" || receipt.policy_version !== data.policy_version ||
      receipt.decision !== data.decision || receipt.request_hash !== data.canonical_request_sha256 ||
      !isCounter(receipt.seq) || !isCounter(receipt.lamport) || !isHash(receipt.prev_hash) ||
      !isHash(receipt.decision_core_hash) || !isRecord(receipt.decision_core)) {
    throw invalidResponse();
  }

  const permit = data.permit;
  if (requestedScenario === "compliant") {
    if (!hasSignedShape(permit) || permit.policy_version !== data.policy_version ||
        permit.signature.public_key_id !== receipt.signature.public_key_id ||
        permit.receipt_hash !== data.canonical_receipt_sha256 || permit.issued_lamport !== receipt.lamport ||
        !isCounter(permit.issued_lamport) || !isCounter(permit.expires_at) || !isCounter(permit.lease_expires_at) ||
        permit.not_after_lamport !== permit.expires_at ||
        !(permit.issued_lamport < permit.expires_at && permit.expires_at <= permit.lease_expires_at)) {
      throw invalidResponse();
    }
  } else if (permit !== null) {
    throw invalidResponse();
  }

  // Shape and cross-field checks only. No local JCS hash or Ed25519 verification.
  return {
    schema: data.schema, demo: true, scope: "isolated-memory", execution_permitted: false,
    scenario: data.scenario, decision: data.decision, verdict: data.verdict,
    audited_reason_code: data.audited_reason_code, policy_version: data.policy_version,
    canonical_receipt_sha256: data.canonical_receipt_sha256,
    canonical_request_sha256: data.canonical_request_sha256,
    signature_verification: {
      lease_valid: checks.lease_valid, request_valid: checks.request_valid,
      receipt_valid: checks.receipt_valid, permit_valid: checks.permit_valid,
    },
    demo_engine_public_key: data.demo_engine_public_key,
    receipt, permit, telemetry: validateTelemetry(data.telemetry),
  };
}

async function requestJson(path, { scenario, signal, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, REQUEST_TIMEOUT_MS) : REQUEST_TIMEOUT_MS;
  let timer;
  let onAbort;
  const cancellation = new Promise((resolve, reject) => {
    onAbort = () => {
      controller.abort();
      reject(new ClearanceError("aborted", "The clearance request was cancelled."));
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => {
      controller.abort();
      reject(new ClearanceError("timeout", "The clearance service did not respond in time. Retry when it is available; no result is assumed."));
    }, timeout);
  });

  const run = async () => {
    if (controller.signal.aborted) throw new ClearanceError("aborted", "The clearance request was cancelled.");
    try {
      await requireBackendContract({ signal: controller.signal, timeoutMs: timeout });
    } catch (error) {
      const code = error.code === "backend_timeout" ? "timeout"
        : error.code === "backend_aborted" ? "aborted"
        : error.code || "backend_unavailable";
      throw new ClearanceError(code, error.message);
    }
    const response = await fetch(`${CLEARANCE_API_URL}${path}`, {
      method: scenario === undefined ? "GET" : "POST",
      headers: scenario === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      ...(scenario === undefined ? {} : { body: JSON.stringify({ scenario }) }),
      credentials: "omit", redirect: "error", cache: "no-store", mode: "cors", signal: controller.signal,
    });
    if (response.redirected) throw new ClearanceError("redirect", "The clearance service attempted a redirect. No result is accepted.");
    if (response.status === 404) throw new ClearanceError("not_deployed", "This clearance feature is not deployed at the service yet (404). Retry after the service is updated.");
    if (response.status === 429) throw new ClearanceError("rate_limited", "The clearance service is busy or rate-limited (429). Wait before retrying; no result is assumed.");
    if (!response.ok) throw new ClearanceError("service_error", `The clearance service returned an error (${response.status}). No result is accepted; please retry.`);
    try {
      return await response.json();
    } catch {
      throw invalidResponse();
    }
  };

  try {
    return await Promise.race([cancellation, run()]);
  } catch (error) {
    if (error instanceof ClearanceError) throw error;
    throw new ClearanceError("offline", "Unable to reach the clearance service. It may be offline or blocked by the network. No result is assumed; please retry.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function fetchClearanceHead({ signal, timeoutMs } = {}) {
  return normalizeChainHead(await requestJson("/api/clearance/head", { signal, timeoutMs }));
}

export async function verifyDemoScenario(scenario, options = {}) {
  if (!DEMO_SCENARIOS.some((item) => item.id === scenario)) throw invalidResponse();
  return validateDemoResponse(await requestJson("/api/clearance/demo-verify", { ...options, scenario }), scenario);
}
