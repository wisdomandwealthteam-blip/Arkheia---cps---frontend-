import { API_BASE_URL } from "../utils/apiOrigin.js";
import { requireBackendContract } from "../utils/backendContract.js";
import { readHarmonyPublicKey } from "../utils/harmonyGateway.js";
import { canonical, sha256 } from "./core.js";

export const RECEIPT_SCHEMA = "arkheia-receipt-1.0.0";
const HEX_64 = /^[a-f0-9]{64}$/;
const COMMIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function decodeBytes(value) {
  if (typeof value !== "string" || !value) throw new Error("Missing Ed25519 key or signature.");
  if (/^(?:[a-f0-9]{2})+$/i.test(value)) {
    return Uint8Array.from(value.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) throw new Error("Invalid Ed25519 key or signature encoding.");
  const binary = atob(normalized);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function importPublicKey(value, subtle) {
  const key = value.trim();
  if (key.startsWith("-----BEGIN PUBLIC KEY-----")) {
    const body = key.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g, "");
    return subtle.importKey("spki", decodeBytes(body), { name: "Ed25519" }, false, ["verify"]);
  }
  const raw = decodeBytes(key);
  if (raw.length !== 32) throw new Error("Ed25519 public key must be 32 raw bytes or a public-key PEM.");
  return subtle.importKey("raw", raw, { name: "Ed25519" }, false, ["verify"]);
}

function containsDigest(value, digest) {
  if (typeof value === "string") return value === digest;
  if (Array.isArray(value)) return value.some((entry) => containsDigest(entry, digest));
  if (isRecord(value)) return Object.values(value).some((entry) => containsDigest(entry, digest));
  return false;
}

function hasReceiptSchema(value) {
  if (value === RECEIPT_SCHEMA) return true;
  if (Array.isArray(value)) return value.some(hasReceiptSchema);
  if (isRecord(value)) return Object.values(value).some(hasReceiptSchema);
  return false;
}

function getSignedFields(receipt, requestDigest, expected) {
  if (!isRecord(receipt) || !hasReceiptSchema(receipt) ||
      !isRecord(receipt.signed_fields) || !isRecord(receipt.signature)) {
    throw new Error("Gateway response did not contain a supported signed receipt.");
  }
  const fields = receipt.signed_fields;
  const verdict = fields.verdict_payload;
  const signature = receipt.signature;
  if (signature.algorithm !== "Ed25519" ||
      typeof signature.value !== "string" ||
      fields.engine_id !== "harmony" ||
      fields.wrapper_domain !== "provenancecheck" ||
      !COMMIT_SHA.test(fields.commit_sha) ||
      fields.sequence !== 0 ||
      fields.input_digest !== requestDigest ||
      !isRecord(verdict) ||
      verdict.verdict !== "VERIFIED" ||
      !isRecord(verdict.rule_set) ||
      verdict.rule_set.id !== expected.ruleSet ||
      verdict.rule_set.version !== "1.0.0" ||
      !(isRecord(verdict.evidence_digests) || Array.isArray(verdict.evidence_digests)) ||
      !expected.digests.every((digest) => containsDigest(verdict.evidence_digests, digest))) {
    throw new Error("Gateway receipt does not bind this Harmony operation and its results.");
  }
  return { fields, signature };
}

export async function verifyHarmonyReceipt(receipt, request, expected, publicKey, subtle = globalThis.crypto?.subtle) {
  publicKey = publicKey || readHarmonyPublicKey();
  if (!publicKey) throw new Error("VITE_HARMONY_PUBLIC_KEY is not configured.");
  if (!subtle) throw new Error("Ed25519 verification is unavailable in this browser.");
  const requestDigest = await sha256(canonical(request));
  const { fields, signature } = getSignedFields(receipt, requestDigest, expected);
  const key = await importPublicKey(publicKey, subtle);
  const signatureBytes = decodeBytes(signature.value);
  if (signatureBytes.length !== 64 ||
      !await subtle.verify({ name: "Ed25519" }, key, signatureBytes, new TextEncoder().encode(canonical(fields)))) {
    throw new Error("Gateway receipt signature verification failed.");
  }
  return receipt;
}

export async function requestHarmonyPhase2(path, payload, expected, {
  apiOrigin = API_BASE_URL,
  publicKey = readHarmonyPublicKey(),
  fetchImpl = globalThis.fetch,
  verifyReceipt = verifyHarmonyReceipt,
} = {}) {
  if (!publicKey) throw new Error("VITE_HARMONY_PUBLIC_KEY is not configured.");
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable.");
  await requireBackendContract({ fetchImpl, timeoutMs: 10000 });
  const response = await fetchImpl(`${apiOrigin}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: canonical(payload),
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Gateway returned HTTP ${response.status}.`);
  const result = await response.json();
  if (!isRecord(result) || result.status !== "PASS" || !isRecord(result.receipt)) {
    throw new Error("Gateway did not return a PASS response with a signed receipt.");
  }
  await verifyReceipt(result.receipt, payload, expected, publicKey);
  if (typeof expected.validateResult === "function" && !expected.validateResult(result)) {
    throw new Error("Gateway response did not match the submitted Harmony operation.");
  }
  return result;
}

export async function attemptHarmonyPhase2(path, payload, expected, options) {
  try {
    return { verified: true, response: await requestHarmonyPhase2(path, payload, expected, options) };
  } catch (error) {
    return {
      verified: false,
      notice: `Phase 2 unavailable or unverified: ${error.message} Falling back to Phase 1 local SHA-256.`,
    };
  }
}

export async function attemptHarmonyScreen(text, {
  apiOrigin = API_BASE_URL,
  fetchImpl = globalThis.fetch,
} = {}) {
  try {
    if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable.");
    await requireBackendContract({ fetchImpl, timeoutMs: 10000 });
    const response = await fetchImpl(`${apiOrigin}/api/harmony/scratchpad/screen`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: canonical({ content: text }),
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Gateway returned HTTP ${response.status}.`);
    const result = await response.json();
    const categories = new Set(["API_KEY", "PRIVATE_KEY", "EMAIL", "SSN", "PHONE", "LOCALHOST"]);
    if (!isRecord(result) || !validHarmonyId(result.governance_id, "gov_") ||
        !["PASS", "HOLD"].includes(result.status) || typeof result.promotion_allowed !== "boolean" ||
        !Array.isArray(result.findings) || result.findings.some((finding) => !categories.has(finding)) ||
        (result.status === "PASS" && (result.promotion_allowed !== true || result.findings.length !== 0)) ||
        (result.status === "HOLD" && result.promotion_allowed !== false)) {
      throw new Error("Gateway returned an invalid screening response.");
    }
    return { status: result.status, findings: result.findings };
  } catch (error) {
    return { status: "UNAVAILABLE", findings: [], notice: error.message };
  }
}

export function validHarmonyId(value, prefix) {
  return typeof value === "string" && value.startsWith(prefix) && HEX_64.test(value.slice(prefix.length));
}
