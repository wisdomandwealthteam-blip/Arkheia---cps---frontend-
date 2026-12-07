export const HARMONY_PUBLIC_KEY_NAME = "VITE_HARMONY_PUBLIC_KEY";
export const HARMONY_PUBLIC_KEY_META_NAME = "harmony-public-key";
export const HARMONY_PUBLIC_KEY_HEX = "a701b0b2c78071a84e22a7702180f00702f41a2b51ac03537144a9cc1a59ce35";

export function normalizeHarmonyPublicKey(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : null;
}

export function readHarmonyPublicKey({
  env = import.meta.env,
  documentRef = typeof document === "undefined" ? null : document,
} = {}) {
  const buildKey = normalizeHarmonyPublicKey(env?.[HARMONY_PUBLIC_KEY_NAME]);
  if (buildKey) return buildKey;

  const metaKey = normalizeHarmonyPublicKey(
    documentRef?.querySelector?.(`meta[name="${HARMONY_PUBLIC_KEY_META_NAME}"]`)?.content
  );
  if (metaKey) return metaKey;

  return normalizeHarmonyPublicKey(HARMONY_PUBLIC_KEY_HEX);
}

function decodeHex(value) {
  if (typeof value !== "string" || !/^[a-f0-9]*$/i.test(value) || value.length % 2 !== 0) {
    throw new TypeError("Harmony key material must be hexadecimal.");
  }
  return Uint8Array.from(value.match(/.{2}/g)?.map((byte) => parseInt(byte, 16)) ?? []);
}

function decodeSignature(value) {
  if (typeof value !== "string") throw new TypeError("Harmony receipt signature must be a string.");
  if (/^[a-f0-9]{128}$/i.test(value)) return decodeHex(value);

  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length % 4 === 1) {
    throw new TypeError("Harmony receipt signature must be 64-byte hex or base64.");
  }
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  if (bytes.length !== 64) throw new TypeError("Harmony receipt signature must be 64 bytes.");
  return bytes;
}

export async function verifyHarmonyEd25519Signature({
  message,
  signature,
  publicKeyHex,
  cryptoRef = globalThis.crypto,
} = {}) {
  const publicKey = normalizeHarmonyPublicKey(publicKeyHex ?? readHarmonyPublicKey());
  if (!publicKey) throw new Error("Harmony Ed25519 public key is not configured.");
  if (!cryptoRef?.subtle) throw new Error("Web Crypto is unavailable.");

  const messageBytes = typeof message === "string"
    ? new TextEncoder().encode(message)
    : message instanceof Uint8Array
      ? message
      : message instanceof ArrayBuffer
        ? new Uint8Array(message)
        : null;
  if (!messageBytes) throw new TypeError("Harmony signed message must be a string or binary value.");

  const key = await cryptoRef.subtle.importKey(
    "raw",
    decodeHex(publicKey),
    { name: "Ed25519" },
    false,
    ["verify"]
  );
  return cryptoRef.subtle.verify(
    { name: "Ed25519" },
    key,
    decodeSignature(signature),
    messageBytes
  );
}
