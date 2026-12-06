import { ApiError } from "./httpClient.js";
const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const string = (v, max = 4000) => typeof v === "string" && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
export const validCheckId = (v) => typeof v === "string" && /^chk_[A-Za-z0-9_-]{16,128}$/.test(v);
const count = (v) => Number.isSafeInteger(v) && v >= 0;
const invalid = () => { throw new ApiError("The service returned an invalid ClearCheck response. No access is assumed; retry.", 0, "invalid_response"); };
function common(data) {
  if (!record(data) || !validCheckId(data.check_id) || !count(data.findings_count) || data.findings_count > 10000 ||
      !string(data.jurisdiction, 16) || !/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/.test(data.jurisdiction) || !record(data.jurisdiction_metadata) || !string(data.notice)) invalid();
  const meta = data.jurisdiction_metadata;
  for (const key of ["name", "primary_statute", "regulator"]) if (meta[key] !== undefined && meta[key] !== null && !string(meta[key])) invalid();
  if (meta.dispute_window_days !== undefined && meta.dispute_window_days !== null && !count(meta.dispute_window_days)) invalid();
}
export function validatePreview(data) {
  common(data);
  if (typeof data.unlock_required !== "boolean" || !Array.isArray(data.redacted_summary) || data.redacted_summary.length > 10000 || !data.redacted_summary.every((v) => string(v))) invalid();
  return data;
}
export function validateReport(data, expectedId) {
  common(data);
  if (data.check_id !== expectedId || data.unlocked !== true || !Array.isArray(data.findings) || data.findings.length !== data.findings_count ||
      !data.findings.every((f) => record(f) && string(f.code, 128) && /^[A-Z0-9_]+$/.test(f.code) && ["low", "medium", "high"].includes(f.severity) &&
        string(f.account_ref, 64) && /^\*+(?:[^*\s]{1,4})?$/.test(f.account_ref) && string(f.field, 128) && f.field.length > 0 && string(f.description))) invalid();
  return data;
}
export function validateTrial(data) {
  if (!record(data) || typeof data.trial_active !== "boolean" ||
      !(data.trial_expires_at === null || (typeof data.trial_expires_at === "number" && Number.isFinite(data.trial_expires_at) && data.trial_expires_at > 0)) ||
      (data.trial_active && data.trial_expires_at === null) ||
      (data.has_recurring_subscription !== undefined && typeof data.has_recurring_subscription !== "boolean")) invalid();
  return { trial_active: data.trial_active && data.trial_expires_at > Date.now() / 1000, trial_expires_at: data.trial_expires_at, has_recurring_subscription: data.has_recurring_subscription === true };
}
export function validateOrders(data) {
  if (!record(data) || !Array.isArray(data.orders) || data.orders.length > 10000) invalid();
  const ids = new Set();
  return { orders: data.orders.map((o) => {
    if (!record(o) || !string(o.order_id, 160) || !/^(?!cs_|cus_)[A-Za-z0-9_-]{16,160}$/.test(o.order_id) || ids.has(o.order_id) ||
        !(o.check_id === null || validCheckId(o.check_id)) || !["single_report", "trial_7d"].includes(o.plan) || !string(o.status, 64) || !/^[a-z_]+$/.test(o.status) ||
        !count(o.amount_cents) || !string(o.currency, 3) || !/^[a-zA-Z]{3}$/.test(o.currency) ||
        !((typeof o.created_at === "number" && Number.isFinite(o.created_at) && o.created_at > 0) || (typeof o.created_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(o.created_at) && Number.isFinite(Date.parse(o.created_at))))) invalid();
    ids.add(o.order_id);
    return { order_id: o.order_id, check_id: o.check_id, plan: o.plan, status: o.status, amount_cents: o.amount_cents, currency: o.currency.toUpperCase(), created_at: o.created_at };
  }) };
}
