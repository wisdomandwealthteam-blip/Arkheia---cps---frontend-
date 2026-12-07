const encoder = new TextEncoder();

export function canonical(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  throw new Error("Cannot canonicalize this value or an unsafe integer.");
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function localReceipt(prefix, payload) {
  const digest = await sha256(canonical(payload));
  return { receipt_id: `${prefix}${digest}`, algorithm: "SHA-256", sha256_digest: digest };
}

const isBasisPoint = (key) => /bps|basis[_ -]?points?/i.test(key);
export function parseVerifierJson(text) {
  const value = JSON.parse(text);
  function check(item) {
    if (!item || typeof item !== "object") return;
    for (const [key, child] of Object.entries(item)) {
      if (isBasisPoint(key) && (!Number.isSafeInteger(child))) throw new Error(`Basis-point field "${key}" must be an integer.`);
      check(child);
    }
  }
  check(value);
  // JSON.parse normalizes 1.0 and 1e0 to integers; reject those spellings for basis-point fields too.
  const tokens = text.match(/"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]|true|false|null/g) || [];
  for (let i = 0; i < tokens.length - 2; i++) {
    if (tokens[i][0] === '"' && tokens[i + 1] === ":" && /^-?\d/.test(tokens[i + 2]) &&
        isBasisPoint(JSON.parse(tokens[i])) && /[.eE]/.test(tokens[i + 2])) {
      throw new Error(`Basis-point field "${JSON.parse(tokens[i])}" must use integer notation.`);
    }
  }
  canonical(value);
  return value;
}

export function screenText(text) {
  const checks = [
    ["Private key", /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/i],
    ["API key or token", /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16}|(?:api[_ -]?key|access[_ -]?token|secret[_ -]?key)\s*[:=]\s*["']?[A-Za-z0-9_./+~-]{8,})/i],
    ["Email address", /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i],
    ["Social Security number", /\b\d{3}[- ]\d{2}[- ]\d{4}\b/],
    ["Phone number", /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/],
    ["Localhost URL", /http:\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?=[:/?#\s]|$)/i],
  ];
  return checks.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
}

export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
