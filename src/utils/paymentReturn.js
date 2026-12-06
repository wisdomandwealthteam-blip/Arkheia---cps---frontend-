import { validCheckId } from "./clearCheckContracts.js";
import { validStripeSessionId } from "./stripeSession.js";
const snapshots = new WeakMap();
export function capturePaymentReturn(browser) {
  const params = new URLSearchParams(browser.location.search);
  const result = {
    checkout: ["success", "cancelled"].includes(params.get("checkout")) ? params.get("checkout") : null,
    trial: ["active", "canceled"].includes(params.get("trial")) ? params.get("trial") : null,
    checkId: validCheckId(params.get("check_id")) ? params.get("check_id") : null,
    sessionId: validStripeSessionId(params.get("session_id")) ? params.get("session_id") : null,
    tab: ["billing", "clearcheck"].includes(params.get("tab")) ? params.get("tab") : null,
  };
  const hadReturn = ["checkout", "trial", "check_id", "session_id"].some((key) => params.has(key));
  if (hadReturn) {
    ["checkout", "trial", "check_id", "session_id", "tab"].forEach((key) => params.delete(key));
    const query = params.toString();
    browser.history.replaceState({}, "", `${browser.location.pathname}${query ? `?${query}` : ""}${browser.location.hash || ""}`);
  }
  try { ["clearcheck_trial_session_id", "trial_active", "clearcheck_trial_expires_at"].forEach((key) => browser.localStorage.removeItem(key)); } catch { /* Never use legacy credentials. */ }
  return result;
}
export function readPaymentReturn(browser = window) {
  if (snapshots.has(browser)) return snapshots.get(browser);
  const raw = browser.__arkheiaPaymentReturn;
  const result = raw ? {
    checkout: ["success", "cancelled"].includes(raw.checkout) ? raw.checkout : null,
    trial: ["active", "canceled"].includes(raw.trial) ? raw.trial : null,
    checkId: validCheckId(raw.checkId) ? raw.checkId : null,
    sessionId: validStripeSessionId(raw.sessionId) ? raw.sessionId : null,
    tab: ["billing", "clearcheck"].includes(raw.tab) ? raw.tab : null,
  } : capturePaymentReturn(browser);
  delete browser.__arkheiaPaymentReturn;
  snapshots.set(browser, result);
  return result;
}
// Drop the one-time exchange value as soon as an exchange attempt completes.
export function forgetPaymentSession(result) { result.sessionId = null; }
