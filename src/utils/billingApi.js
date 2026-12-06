// Enterprise-only integration client; consumer billing uses api.clearCheck* owner methods.
import { request, ApiError } from "./httpClient.js";
import { stripeRedirect } from "./ownerSession.js";
function enterprise(path, options) {
  if (typeof options.apiKey !== "string" || !options.apiKey.trim()) throw new ApiError("Enterprise billing requires a separately provisioned server-side identity. Use the customer Portal for ClearCheck purchases.", 401);
  return request(path, options);
}
export const billingApi = {
  getStatus: (apiKey) => enterprise("/billing/status", { apiKey, validate(data) {
    if (typeof data.display_name !== "string" || !Array.isArray(data.allowed_modules) || !data.allowed_modules.every((m) => typeof m === "string") || !Number.isFinite(data.rate_limit_per_minute)) throw new ApiError("Invalid enterprise billing response.", 0, "invalid_response");
    return data;
  } }),
  createCheckoutSession: (tier, apiKey, customerEmail) => enterprise("/billing/create-checkout-session", { method: "POST", apiKey, body: { tier, customer_email: customerEmail || null }, validate: (data) => ({ checkout_url: stripeRedirect(data) }) }),
  createPortalSession: (apiKey) => enterprise("/billing/create-portal-session", { method: "POST", apiKey, body: {}, validate: (data) => ({ portal_url: stripeRedirect(data, "portal") }) }),
};
