import test from "node:test";
import assert from "node:assert/strict";
import {
  EXPECTED_API_CONTRACT_VERSION,
  verifyBackendContract,
} from "../src/utils/backendContract.js";
import { request } from "../src/utils/httpClient.js";

const response = (data, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data,
});
const healthy = () => response({ status: "ok", api_contract_version: EXPECTED_API_CONTRACT_VERSION });

test("backend contract accepts only a 2xx healthy response with the expected version", async () => {
  assert.deepEqual(await verifyBackendContract({ fetchImpl: async () => healthy() }), {
    state: "available",
    api_contract_version: "1.0.1",
  });
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => response({ status: "ok", api_contract_version: "1.0.0" }),
  })).state, "mismatch");
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => response({ status: "ok" }),
  })).state, "mismatch");
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => response({ status: "starting", api_contract_version: "1.0.1" }),
  })).state, "unavailable");
});

test("backend contract fails closed for HTTP errors, malformed JSON, network errors, and timeouts", async () => {
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => response({ status: "ok", api_contract_version: "1.0.1" }, 503),
  })).reason, "http_error");
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => ({ status: 200, json: async () => { throw new Error("bad json"); } }),
  })).reason, "invalid_response");
  assert.equal((await verifyBackendContract({
    fetchImpl: async () => { throw new Error("offline"); },
  })).reason, "offline");
  assert.equal((await verifyBackendContract({
    fetchImpl: () => new Promise(() => {}),
    timeoutMs: 5,
  })).reason, "timeout");
});

test("API requests are blocked before submission when the backend contract mismatches", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    return url.endsWith("/health")
      ? response({ status: "ok", api_contract_version: "9.9.9" })
      : healthy();
  };
  await assert.rejects(request("/api/check", { method: "POST", body: {} }), {
    code: "contract_mismatch",
    message: /backend API version is incompatible/i,
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0], /\/health$/);
});
