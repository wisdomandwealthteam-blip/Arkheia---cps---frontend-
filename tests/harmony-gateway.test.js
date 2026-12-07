import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  HARMONY_PUBLIC_KEY_HEX,
  normalizeHarmonyPublicKey,
  readHarmonyPublicKey,
  verifyHarmonyEd25519Signature,
} from "../src/utils/harmonyGateway.js";

const PUBLIC_KEY = "a701b0b2c78071a84e22a7702180f00702f41a2b51ac03537144a9cc1a59ce35";

test("Harmony public key configuration accepts the exact 32-byte hex key", () => {
  assert.equal(normalizeHarmonyPublicKey(PUBLIC_KEY), PUBLIC_KEY);
  assert.equal(normalizeHarmonyPublicKey(PUBLIC_KEY.toUpperCase()), PUBLIC_KEY);
  assert.equal(normalizeHarmonyPublicKey("0".repeat(63)), null);
  assert.equal(normalizeHarmonyPublicKey("g".repeat(64)), null);
});

test("Harmony public key prefers build-time env then meta fallback", () => {
  assert.equal(readHarmonyPublicKey({
    env: { VITE_HARMONY_PUBLIC_KEY: PUBLIC_KEY },
    documentRef: null,
  }), PUBLIC_KEY);

  const metaDocument = {
    querySelector: () => ({ content: PUBLIC_KEY }),
  };
  assert.equal(readHarmonyPublicKey({ env: {}, documentRef: metaDocument }), PUBLIC_KEY);
  assert.equal(HARMONY_PUBLIC_KEY_HEX, PUBLIC_KEY);
});

test("Harmony Ed25519 verification verifies a valid signature and rejects tampering", async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const publicKey = new Uint8Array(await webcrypto.subtle.exportKey("raw", pair.publicKey));
  const publicKeyHex = Buffer.from(publicKey).toString("hex");
  const message = "Harmony phase 2 receipt";
  const signature = new Uint8Array(await webcrypto.subtle.sign(
    { name: "Ed25519" },
    pair.privateKey,
    new TextEncoder().encode(message)
  ));

  assert.equal(await verifyHarmonyEd25519Signature({
    message,
    signature: Buffer.from(signature).toString("hex"),
    publicKeyHex,
    cryptoRef: webcrypto,
  }), true);
  assert.equal(await verifyHarmonyEd25519Signature({
    message: `${message} tampered`,
    signature: Buffer.from(signature).toString("hex"),
    publicKeyHex,
    cryptoRef: webcrypto,
  }), false);
});
