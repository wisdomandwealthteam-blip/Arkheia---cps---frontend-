import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonical, localReceipt, parseVerifierJson, screenText } from "../src/harmony/core.js";

globalThis.crypto ||= webcrypto;

test("canonical receipts are deterministic across key order and preserve array order", async () => {
  const first = { z: [{ b: 2, a: 1 }], a: true };
  const second = { a: true, z: [{ a: 1, b: 2 }] };
  assert.equal(canonical(first), '{"a":true,"z":[{"a":1,"b":2}]}');
  assert.deepEqual(await localReceipt("chk_", first), await localReceipt("chk_", second));
  assert.notEqual((await localReceipt("chk_", [1, 2])).sha256_digest, (await localReceipt("chk_", [2, 1])).sha256_digest);
  assert.throws(() => canonical({ n: 9007199254740992 }), /unsafe integer/);
});

test("basis points reject non-integers and floating-point notation immediately", () => {
  assert.deepEqual(parseVerifierJson('{"nested":{"rate_bps":100},"other":1.5}'), { nested: { rate_bps: 100 }, other: 1.5 });
  for (const json of ['{"bps":1.5}', '{"bps":1.0}', '{"basis_points":1e2}', '{"bps":"100"}', '{"bps":9007199254740992}']) {
    assert.throws(() => parseVerifierJson(json), /Basis-point/);
  }
  assert.doesNotThrow(() => parseVerifierJson('{"note":"\\"bps\\": 1.0","bps":1}'));
});

test("scratchpad identifies common secret, PII and loopback patterns without returning values", () => {
  for (const [text, finding] of [
    ["api_key=abcdefgh12345678", "API key or token"],
    ["-----BEGIN PRIVATE KEY-----", "Private key"],
    ["person@example.com", "Email address"],
    ["123-45-6789", "Social Security number"],
    ["(555) 555-1234", "Phone number"],
    ["http://localhost:3000/api", "Localhost URL"],
    ["http://127.0.0.1/", "Localhost URL"],
  ]) assert.ok(screenText(text).includes(finding), finding);
  assert.deepEqual(screenText("A fictional design for a quiet room."), []);
});
