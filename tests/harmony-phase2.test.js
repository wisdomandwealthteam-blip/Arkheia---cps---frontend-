import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { canonical, sha256 } from "../src/harmony/core.js";
import { attemptHarmonyPhase2, attemptHarmonyScreen, verifyHarmonyReceipt } from "../src/harmony/phase2.js";

globalThis.crypto ||= webcrypto;

const request = { baseline: { a: 1 }, candidate: { a: 1 } };
const baselineHash = await sha256(canonical(request.baseline));
const candidateHash = await sha256(canonical(request.candidate));
const expected = {
  ruleSet: "harmony.verify",
  digests: [baselineHash, candidateHash],
  validateResult: (value) => value.check_id === `chk_${"a".repeat(64)}` &&
    value.harmony_id === `hrm_${"b".repeat(64)}` &&
    value.baseline_sha256 === baselineHash && value.candidate_sha256 === candidateHash,
};

async function signedReceipt(payload, verdict = "VERIFIED") {
  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const key = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const fields = {
    engine_id: "harmony",
    commit_sha: "c".repeat(40),
    wrapper_domain: "provenancecheck",
    sequence: 0,
    input_digest: await sha256(canonical(payload)),
    verdict_payload: {
      verdict,
      rule_set: { id: expected.ruleSet, version: "1.0.0" },
      reason_codes: [],
      evidence_digests: expected.digests,
    },
  };
  const signature = new Uint8Array(await crypto.subtle.sign(
    { name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(canonical(fields)),
  ));
  return {
    receipt: {
      schema: "arkheia-receipt-1.0.0",
      signed_fields: fields,
      signature: { algorithm: "Ed25519", value: Buffer.from(signature).toString("base64") },
    },
    publicKey: Buffer.from(key).toString("base64"),
  };
}

const responseBody = (receipt) => ({
  status: "PASS",
  check_id: `chk_${"a".repeat(64)}`,
  harmony_id: `hrm_${"b".repeat(64)}`,
  baseline_sha256: baselineHash,
  candidate_sha256: candidateHash,
  receipt,
});
const healthy = () => ({
  ok: true,
  status: 200,
  json: async () => ({ status: "ok", api_contract_version: "1.0.1" }),
});

test("Phase 2 accepts a trusted Ed25519 receipt bound to this verification request", async () => {
  const signed = await signedReceipt(request);
  const body = responseBody(signed.receipt);
  const calls = [];
  const attempt = await attemptHarmonyPhase2("/api/harmony/verify", request, expected, {
    apiOrigin: "https://api.example.test",
    publicKey: signed.publicKey,
    fetchImpl: async (url, options) => {
      if (url.endsWith("/health")) return healthy();
      calls.push({ url, options });
      return { ok: true, json: async () => body };
    },
  });

  assert.equal(attempt.verified, true);
  assert.equal(attempt.response.receipt, signed.receipt);
  assert.equal(calls[0].url, "https://api.example.test/api/harmony/verify");
  assert.equal(calls[0].options.body, canonical(request));
  assert.equal(calls[0].options.credentials, "omit");
});

test("Phase 2 fails closed on missing key, non-2xx, HOLD, absent receipt, and bad signatures", async () => {
  const signed = await signedReceipt(request);
  const fetchWith = (body, ok = true) => async (url) => url.endsWith("/health")
    ? healthy()
    : ({ ok, status: 503, json: async () => body });
  const cases = [
    { name: "missing trusted key", options: { fetchImpl: fetchWith(responseBody(signed.receipt)) } },
    { name: "non-2xx response", options: { publicKey: signed.publicKey, fetchImpl: fetchWith({}, false) } },
    { name: "HOLD response", options: { publicKey: signed.publicKey, fetchImpl: fetchWith({ status: "HOLD" }) } },
    { name: "missing signed receipt", options: { publicKey: signed.publicKey, fetchImpl: fetchWith({ status: "PASS" }) } },
    {
      name: "invalid signature",
      options: {
        publicKey: signed.publicKey,
        fetchImpl: fetchWith(responseBody({
          ...signed.receipt,
          signature: { ...signed.receipt.signature, value: Buffer.alloc(64).toString("base64") },
        })),
      },
    },
  ];
  for (const { name, options } of cases) {
    const attempt = await attemptHarmonyPhase2("/api/harmony/verify", request, expected, options);
    assert.equal(attempt.verified, false, name);
    assert.match(attempt.notice, /Falling back to Phase 1 local SHA-256/, name);
    assert.equal("response" in attempt, false, name);
  }
});

test("Phase 2 rejects a signature with a mismatched request digest or result binding", async () => {
  const signed = await signedReceipt({ baseline: {}, candidate: {} });
  await assert.rejects(
    verifyHarmonyReceipt(signed.receipt, request, expected, signed.publicKey),
    /does not bind this Harmony operation/,
  );

  const valid = await signedReceipt(request);
  const tampered = responseBody(valid.receipt);
  tampered.candidate_sha256 = "f".repeat(64);
  const attempt = await attemptHarmonyPhase2("/api/harmony/verify", request, expected, {
    publicKey: valid.publicKey,
    fetchImpl: async (url) => url.endsWith("/health")
      ? healthy()
      : ({ ok: true, json: async () => tampered }),
  });
  assert.equal(attempt.verified, false);
  assert.match(attempt.notice, /did not match the submitted Harmony operation/);
});

test("scratchpad gateway results stay unsigned advisory and HOLD blocks promotion", async () => {
  const calls = [];
  const result = await attemptHarmonyScreen("A harmless draft.", {
    apiOrigin: "https://api.example.test",
    fetchImpl: async (url, options) => {
      if (url.endsWith("/health")) return healthy();
      calls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          status: "PASS",
          governance_id: `gov_${"d".repeat(64)}`,
          promotion_allowed: true,
          findings: [],
        }),
      };
    },
  });
  assert.deepEqual(result, { status: "PASS", findings: [] });
  assert.equal(calls[0].url, "https://api.example.test/api/harmony/scratchpad/screen");
  assert.equal(calls[0].options.body, canonical({ content: "A harmless draft." }));

  const held = await attemptHarmonyScreen("person@example.com", {
    fetchImpl: async (url) => url.endsWith("/health") ? healthy() : ({
      ok: true,
      json: async () => ({
        status: "HOLD",
        governance_id: `gov_${"e".repeat(64)}`,
        promotion_allowed: false,
        findings: ["EMAIL"],
      }),
    }),
  });
  assert.deepEqual(held, { status: "HOLD", findings: ["EMAIL"] });
  assert.equal("verified" in held, false);

  const unavailable = await attemptHarmonyScreen("A harmless draft.", {
    fetchImpl: async (url) => url.endsWith("/health") ? healthy() : ({ ok: false, status: 503 }),
  });
  assert.equal(unavailable.status, "UNAVAILABLE");
  assert.match(unavailable.notice, /HTTP 503/);
});
