import { request, ApiError } from "./httpClient.js";
import { ownerRequest, stripeRedirect } from "./ownerSession.js";
import { validCheckId, validatePreview, validateReport, validateTrial, validateOrders } from "./clearCheckContracts.js";
import { validStripeSessionId } from "./stripeSession.js";
import { verifyBackendContract } from "./backendContract.js";
export { API_BASE_URL } from "./apiOrigin.js";
export { ApiError };
export { EXPECTED_API_CONTRACT_VERSION, verifyBackendContract } from "./backendContract.js";
function checkPath(checkId) {
  if (!validCheckId(checkId)) throw new ApiError("Invalid report identifier.", 0, "invalid_input");
  return `/api/clearcheck/report/${encodeURIComponent(checkId)}`;
}
function risk(data) {
  if (typeof data.type !== "string" || !Number.isFinite(data.risk_score) || data.risk_score < 0 || data.risk_score > 100 || typeof data.risk_tier !== "string" ||
      !data.raw || typeof data.raw !== "object" || Array.isArray(data.raw) || Object.values(data.raw).some((v) => !["string", "number", "boolean"].includes(typeof v) || (typeof v === "number" && !Number.isFinite(v))) || typeof data.model_version !== "string") {
    throw new ApiError("The service returned an invalid risk response. Retry; no result is assumed.", 0, "invalid_response");
  }
  return data;
}
// The API requires a non-empty vin/address but scores neither, so the typed value
// is replaced here and never leaves the browser.
const REDACTED = "REDACTED";
export const redactAuto = (contract) => ({ ...contract, vin: REDACTED });
export const redactHousing = (contract) => ({ ...contract, address: REDACTED });
const checkoutResponse = (data) => ({ checkout_url: stripeRedirect(data) });
export const api = {
  health: verifyBackendContract,
  evaluateAuto: (contract, apiKey) => request("/risk/auto", { method: "POST", body: redactAuto(contract), apiKey, validate: risk }),
  evaluateHousing: (contract, apiKey) => request("/risk/housing", { method: "POST", body: redactHousing(contract), apiKey, validate: risk }),
  evaluateAggregate: (payload, apiKey) => request("/risk/aggregate", { method: "POST", body: payload, apiKey }),
  clearCheckPreview: (payload, options = {}) => ownerRequest("/api/clearcheck/preview", { ...options, method: "POST", body: payload, validate: validatePreview }, true),
  clearCheckReport: (checkId, options = {}) => ownerRequest(checkPath(checkId), { ...options, validate: (data) => validateReport(data, checkId) }),
  clearCheckCheckout: (checkId, customerEmail, options = {}) => {
    checkPath(checkId);
    return ownerRequest("/api/clearcheck/checkout", { ...options, method: "POST", body: { check_id: checkId, customer_email: customerEmail || null }, validate: checkoutResponse });
  },
  clearCheckTrialCheckout: (options = {}) => ownerRequest("/api/clearcheck/checkout", { ...options, method: "POST", body: { plan: "trial_7d" }, validate: checkoutResponse }, true),
  clearCheckTrialExchange: (sessionId, options = {}) => {
    if (!validStripeSessionId(sessionId)) throw new ApiError("A valid checkout return is required.", 0, "invalid_input");
    return ownerRequest("/api/clearcheck/trial/exchange", { ...options, method: "POST", body: { session_id: sessionId }, validate: validateTrial });
  },
  clearCheckTrialStatus: (options = {}) => ownerRequest("/api/clearcheck/trial/status", { ...options, validate: validateTrial }),
  clearCheckPortal: (options = {}) => ownerRequest("/api/clearcheck/trial/portal", { ...options, method: "POST", body: {}, validate: (data) => ({ portal_url: stripeRedirect(data, "portal") }) }),
  clearCheckOrders: (options = {}) => ownerRequest("/api/clearcheck/orders", { ...options, validate: validateOrders }),
  // Explicit enterprise keys are supported for integrations, never embedded by App.
  governanceCheck: (payload, apiKey) => request("/api/governance/check", { method: "POST", body: payload, apiKey }),
  governanceReceipt: (receiptId, apiKey) => request(`/api/governance/checks/${encodeURIComponent(receiptId)}`, { apiKey }),
  settlementCheck: (payload, apiKey) => request("/api/settlement/check", { method: "POST", body: payload, apiKey }),
  provenanceCheck: (payload, apiKey) => request("/api/provenance/check", { method: "POST", body: payload, apiKey }),
  custodyCheck: (payload, apiKey) => request("/api/custody/check", { method: "POST", body: payload, apiKey }),
  edgeCheck: (payload, apiKey) => request("/api/edge/check", { method: "POST", body: payload, apiKey }),
};
