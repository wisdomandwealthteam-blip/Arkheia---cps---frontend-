// Stripe return values are one-time exchange inputs, never owner capabilities.
export function validStripeSessionId(value) {
  return typeof value === "string" && value.length <= 255 && /^cs_(?:test|live)_[A-Za-z0-9]{16,}$/.test(value);
}
