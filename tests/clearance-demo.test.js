import test from "node:test";
import assert from "node:assert/strict";
import {
  CLEARANCE_API_URL, DEMO_POLICY_VERSION, DEMO_SCENARIOS, DEMO_SCHEMA,
  fetchClearanceHead, normalizeChainHead, validateDemoResponse, verifyDemoScenario,
} from "../src/utils/clearanceDemo.js";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";

test("clearance defaults to the production API origin when no Vite environment is set", () => {
  assert.equal(CLEARANCE_API_URL, "https://arkheia-cps-10.onrender.com");
});

const HASH = "b".repeat(64);
const REQUEST_HASH = "c".repeat(64);
const signature = () => ({ algorithm: "Ed25519", public_key_id: "ed25519:0123456789abcdef", value: "a".repeat(128) });
const headFixture = () => ({ policy_version: DEMO_POLICY_VERSION, lamport: 12, length: 7, head_hash: HASH });
const unavailable = () => ({ available: false, policy_version: null, lamport: null, length: null, chain_head: null });

function demoFixture(scenario = "compliant") {
  const expected = DEMO_SCENARIOS.find((item) => item.id === scenario);
  return {
    schema: DEMO_SCHEMA, demo: true, scope: "isolated-memory", execution_permitted: false,
    scenario, decision: expected.decision, verdict: expected.verdict, audited_reason_code: expected.reason,
    policy_version: DEMO_POLICY_VERSION, canonical_receipt_sha256: HASH,
    canonical_request_sha256: REQUEST_HASH, demo_engine_public_key: "d".repeat(64),
    signature_verification: { lease_valid: true, request_valid: scenario !== "tampered_sig", receipt_valid: true, permit_valid: scenario === "compliant" ? true : null },
    receipt: {
      schema: "ARKHEIA/clearance/receipt/v1", seq: 0, prev_hash: "0".repeat(64), lamport: 2,
      endpoint: "/api/mandate/verify", request_hash: REQUEST_HASH, decision: expected.decision,
      policy_version: DEMO_POLICY_VERSION, decision_core: { reason_digest: "e".repeat(64), effects: {} },
      decision_core_hash: "f".repeat(64), signature: signature(),
    },
    permit: scenario === "compliant" ? {
      schema: "ARKHEIA/mandate/permit/v1", policy_version: DEMO_POLICY_VERSION, receipt_hash: HASH,
      issued_lamport: 2, not_after_lamport: 10, expires_at: 10, lease_expires_at: 20, signature: signature(),
    } : null,
    telemetry: normalizeChainHead(headFixture()),
  };
}

const response = (data, status = 200, extra = {}) => ({ ok: status >= 200 && status < 300, status, redirected: false, json: async () => data, ...extra });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
function mockFetch(t, implementation) {
  const original = globalThis.fetch;
  globalThis.fetch = implementation;
  t.after(() => { globalThis.fetch = original; });
}
const components = await loadComponents(' export { default as LiveMandateVerifier } from "./src/components/LiveMandateVerifier.jsx";');
const renderVerifier = (t) => {
  const harness = componentHarness(components.LiveMandateVerifier);
  t.after(() => harness.unmount());
  harness.render();
  return harness;
};
const verifierText = (harness) => text(expand(harness.render()));

// Fixtures are synthetic test data only; no live requests or client crypto claims.
test("frontend constants and exact scenarios match the shared contract", () => {
  assert.equal(DEMO_SCHEMA, "ARKHEIA/clearance/demo-verify/response/v1");
  assert.equal(DEMO_POLICY_VERSION, "arkheia.mandate-aegis/1.0.1");
  assert.equal(CLEARANCE_API_URL, "https://arkheia-cps-10.onrender.com");
  assert.deepEqual(DEMO_SCENARIOS.map((item) => item.label), ["Compliant Refund ($45.00)", "Over-Cap Escalation ($2,500.00)", "Tampered Signature"]);
  assert.deepEqual(DEMO_SCENARIOS.map(({ id, decision, verdict, reason }) => ({ id, decision, verdict, reason })), [
    { id: "compliant", decision: "CLEARED", verdict: "CLEARED", reason: "OK" },
    { id: "budget_escalation", decision: "REJECTED", verdict: "BUDGET_ESCALATION", reason: "BUDGET_ESCALATION" },
    { id: "tampered_sig", decision: "REJECTED", verdict: "REQUEST_SIG", reason: "REQUEST_SIG" },
  ]);
});

test("head normalizes both field names, accepts real zeros, and discards unrelated fields", () => {
  const expected = { available: true, policy_version: DEMO_POLICY_VERSION, lamport: 12, length: 7, chain_head: HASH };
  assert.deepEqual(normalizeChainHead({ ...headFixture(), arbitrary: "ignored" }), expected);
  assert.deepEqual(normalizeChainHead(expected), expected);
  assert.deepEqual(normalizeChainHead({ ...headFixture(), chain_head: HASH }), expected);
  assert.equal(normalizeChainHead({ ...headFixture(), lamport: 0, length: 0, head_hash: "0".repeat(64) }).length, 0);
  assert.equal(normalizeChainHead({ ...headFixture(), policy_version: "live.policy/2" }).policy_version, "live.policy/2");
});

for (const [label, change] of [
  ["missing hash", { head_hash: undefined }], ["uppercase hash", { head_hash: "B".repeat(64) }],
  ["array hash", { head_hash: [HASH] }], ["conflicting aliases", { chain_head: "a".repeat(64) }],
  ["negative length", { length: -1 }], ["string counter", { lamport: "12" }],
  ["fraction", { length: 1.2 }], ["unsafe counter", { lamport: Number.MAX_SAFE_INTEGER + 1 }],
  ["nonfinite counter", { lamport: Infinity }], ["missing policy", { policy_version: null }],
  ["blank policy", { policy_version: "" }], ["padded policy", { policy_version: " live " }],
  ["unavailable flag with values", { available: false }],
]) {
  test(`live head rejects ${label} instead of fabricating telemetry`, () => {
    assert.throws(() => normalizeChainHead({ ...headFixture(), ...change }), { code: "invalid_telemetry" });
  });
}

test("absent live telemetry cannot become an invented zero head", () => {
  for (const value of [undefined, null, [], {}, unavailable()]) assert.throws(() => normalizeChainHead(value));
});

for (const scenario of DEMO_SCENARIOS) {
  test(`accepts exact server ${scenario.verdict} and ${scenario.id} status consistency`, () => {
    const fixture = demoFixture(scenario.id);
    assert.deepEqual(validateDemoResponse({ ...fixture, arbitrary: "discard" }, scenario.id), fixture);
    fixture.telemetry = unavailable();
    assert.deepEqual(validateDemoResponse(fixture, scenario.id).telemetry, unavailable());
  });
}

for (const [field, value] of [
  ["schema", "other"], ["demo", false], ["demo", "true"], ["scope", "production"],
  ["execution_permitted", true], ["execution_permitted", undefined], ["scenario", "tampered_sig"],
  ["decision", "REJECTED"], ["verdict", "PASS"], ["audited_reason_code", "CLEARED"],
  ["policy_version", "arkheia.mandate-aegis/1.0.0"], ["canonical_receipt_sha256", "B".repeat(64)],
  ["canonical_receipt_sha256", [HASH]], ["canonical_request_sha256", "short"],
  ["demo_engine_public_key", null], ["signature_verification", null], ["receipt", null], ["permit", null],
  ["telemetry", undefined],
]) {
  test(`demo fails closed for invalid ${field}: ${JSON.stringify(value)}`, () => {
    assert.throws(() => validateDemoResponse({ ...demoFixture(), [field]: value }, "compliant"), { code: "invalid_response" });
  });
}

test("unknown or mismatched requested scenario never produces a client-derived verdict", () => {
  for (const scenario of [undefined, "unknown", "budget_escalation", "toString"]) assert.throws(() => validateDemoResponse(demoFixture(), scenario));
  for (const value of [null, undefined, [], {}]) assert.throws(() => validateDemoResponse(value, "compliant"));
});

for (const scenario of DEMO_SCENARIOS) {
  test(`${scenario.id} rejects every inconsistent signature status and denial permit`, () => {
    const fixture = demoFixture(scenario.id);
    for (const key of Object.keys(fixture.signature_verification)) {
      for (const value of [undefined, "true", 1, fixture.signature_verification[key] === null ? false : !fixture.signature_verification[key]]) {
        assert.throws(() => validateDemoResponse({ ...fixture, signature_verification: { ...fixture.signature_verification, [key]: value } }, scenario.id));
      }
    }
    if (scenario.id !== "compliant") assert.throws(() => validateDemoResponse({ ...fixture, permit: demoFixture().permit }, scenario.id));
  });
}

test("signed receipt shape, binding, decision, and policy must agree with the envelope", () => {
  const fixture = demoFixture();
  for (const [key, value] of [
    ["schema", "unsigned"], ["endpoint", "/api/aegis/evaluate"], ["decision", "REJECTED"],
    ["policy_version", "other"], ["request_hash", "a".repeat(64)], ["seq", -1], ["lamport", "2"],
    ["prev_hash", "bad"], ["decision_core_hash", "bad"], ["decision_core", []], ["signature", undefined],
  ]) assert.throws(() => validateDemoResponse({ ...fixture, receipt: { ...fixture.receipt, [key]: value } }, "compliant"));
  for (const [key, value] of [["algorithm", "none"], ["public_key_id", "private-seed"], ["value", ""], ["value", "A".repeat(128)]]) {
    assert.throws(() => validateDemoResponse({ ...fixture, receipt: { ...fixture.receipt, signature: { ...signature(), [key]: value } } }, "compliant"));
  }
});

test("compliant permit must be signed, bound to receipt, and have consistent signed lease bounds", () => {
  const fixture = demoFixture();
  for (const [key, value] of [
    ["signature", null], ["policy_version", "other"], ["receipt_hash", "a".repeat(64)],
    ["issued_lamport", 3], ["expires_at", 2], ["lease_expires_at", 9], ["not_after_lamport", 11],
    ["expires_at", "10"], ["lease_expires_at", Number.MAX_SAFE_INTEGER + 1],
  ]) assert.throws(() => validateDemoResponse({ ...fixture, permit: { ...fixture.permit, [key]: value } }, "compliant"));
  assert.throws(() => validateDemoResponse({ ...fixture, permit: { ...fixture.permit, signature: { ...signature(), public_key_id: "ed25519:abcdef0123456789" } } }, "compliant"));
});

test("demo telemetry must be a real valid snapshot or entirely null when unavailable", () => {
  const fixture = demoFixture();
  for (const key of ["policy_version", "lamport", "length", "chain_head"]) {
    assert.throws(() => validateDemoResponse({ ...fixture, telemetry: { ...unavailable(), [key]: key === "chain_head" ? HASH : 0 } }, "compliant"));
    assert.throws(() => validateDemoResponse({ ...fixture, telemetry: { ...fixture.telemetry, [key]: null } }, "compliant"));
  }
  for (const value of [null, "true", undefined]) assert.throws(() => validateDemoResponse({ ...fixture, telemetry: { ...fixture.telemetry, available: value } }, "compliant"));
  assert.throws(() => validateDemoResponse({ ...fixture, telemetry: { ...fixture.telemetry, chain_head: undefined, head_hash: HASH } }, "compliant"));
});

test("GET uses the fixed live endpoint without credentials, redirects, payload, or API key", async (t) => {
  let call;
  mockFetch(t, async (...args) => { call = args; return response(headFixture()); });
  assert.deepEqual(await fetchClearanceHead({ scenario: "compliant", apiKey: "must-not-send", credentials: "include" }), normalizeChainHead(headFixture()));
  assert.equal(call[0], `${CLEARANCE_API_URL}/api/clearance/head`);
  assert.equal(call[1].method, "GET");
  assert.equal(call[1].credentials, "omit");
  assert.equal(call[1].redirect, "error");
  assert.equal(call[1].cache, "no-store");
  assert.equal(call[1].body, undefined);
  assert.deepEqual(call[1].headers, { Accept: "application/json" });
  assert.ok(call[1].signal instanceof AbortSignal);
});

for (const scenario of DEMO_SCENARIOS) {
  test(`POST ${scenario.id} sends scenario alone with no private material or API key`, async (t) => {
    let call;
    mockFetch(t, async (...args) => { call = args; return response(demoFixture(scenario.id)); });
    assert.equal((await verifyDemoScenario(scenario.id, { apiKey: "must-not-send", credentials: "include", amount: 4500 })).verdict, scenario.verdict);
    assert.equal(call[0], `${CLEARANCE_API_URL}/api/clearance/demo-verify`);
    assert.equal(call[1].method, "POST");
    assert.equal(call[1].body, JSON.stringify({ scenario: scenario.id }));
    assert.deepEqual(call[1].headers, { Accept: "application/json", "Content-Type": "application/json" });
    assert.equal(call[1].credentials, "omit");
    assert.equal(call[1].redirect, "error");
  });
}

test("invalid scenarios are rejected before fetch", async (t) => {
  let calls = 0;
  mockFetch(t, async () => { calls += 1; return response({}); });
  for (const scenario of [undefined, null, "unknown", "toString", { scenario: "compliant" }]) await assert.rejects(verifyDemoScenario(scenario));
  assert.equal(calls, 0);
});

for (const [status, code] of [[404, "not_deployed"], [429, "rate_limited"], [403, "service_error"], [500, "service_error"], [302, "service_error"]]) {
  test(`HTTP ${status} is graceful and never treated as a verdict or fabricated telemetry`, async (t) => {
    mockFetch(t, async () => response(demoFixture(), status));
    await assert.rejects(verifyDemoScenario("compliant"), { code });
    await assert.rejects(fetchClearanceHead(), { code });
  });
}

test("redirected responses, invalid JSON, network failures, and malformed contracts fail closed", async (t) => {
  mockFetch(t, async () => response(demoFixture(), 200, { redirected: true }));
  await assert.rejects(verifyDemoScenario("compliant"), { code: "redirect" });
  globalThis.fetch = async () => response(null, 200, { json: async () => { throw new SyntaxError("private server detail"); } });
  await assert.rejects(verifyDemoScenario("compliant"), { code: "invalid_response" });
  globalThis.fetch = async () => { throw new Error("private network detail"); };
  await assert.rejects(fetchClearanceHead(), { code: "offline" });
  globalThis.fetch = async () => response({});
  await assert.rejects(verifyDemoScenario("compliant"), { code: "invalid_response" });
});

test("bounded timeout covers fetch and body reads even if a transport ignores abort", async (t) => {
  let signal;
  mockFetch(t, async (url, options) => { signal = options.signal; return new Promise(() => {}); });
  await assert.rejects(fetchClearanceHead({ timeoutMs: 5 }), { code: "timeout" });
  assert.equal(signal.aborted, true);
  globalThis.fetch = async () => response(null, 200, { json: () => new Promise(() => {}) });
  await assert.rejects(verifyDemoScenario("compliant", { timeoutMs: 5 }), { code: "timeout" });
});

test("caller abort cancels and invalidates ignored-transport requests, including pre-aborted signals", async (t) => {
  let transportSignal;
  let calls = 0;
  mockFetch(t, async (url, options) => { calls += 1; transportSignal = options.signal; return new Promise(() => {}); });
  const controller = new AbortController();
  const promise = fetchClearanceHead({ signal: controller.signal });
  await flush();
  controller.abort();
  await assert.rejects(promise, { code: "aborted" });
  assert.equal(transportSignal.aborted, true);
  await assert.rejects(fetchClearanceHead({ signal: controller.signal }), { code: "aborted" });
  assert.equal(calls, 1);
});

test("home mounts only a credential-free GET with exact controls and truthful disclosures", async (t) => {
  const calls = [];
  mockFetch(t, async (...args) => { calls.push(args); return response(headFixture()); });
  const harness = renderVerifier(t);
  assert.match(verifierText(harness), /Loading live telemetry/);
  assert.doesNotMatch(verifierText(harness), /Receipt count/);
  await flush();
  const content = verifierText(harness);
  assert.match(content, /Live ARKHEIA 7™ Mandate Verifier/);
  assert.match(content, /Real engine \/ isolated sandbox/);
  assert.match(content, /no refund, payment, or downstream action is executed/i);
  assert.match(content, /CLEARED grants no execution permission/);
  assert.match(content, /Signature checks are server-reported/);
  assert.match(content, /not cryptographic signatures or canonical hashes/);
  assert.match(content, /policy_version.*lamport12.*Receipt count \(length\)7/);
  for (const item of DEMO_SCENARIOS) assert.equal(button(harness.tree, item.label).props.disabled, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].method, "GET");
  const hashField = walk(expand(harness.tree), (node) => node.type === "dd" && node.props?.title === HASH);
  assert.ok(hashField);
  assert.equal(text(hashField), `${HASH.slice(0, 12)}…${HASH.slice(-8)}`);
  await flush();
  assert.equal(calls.length, 1, "no polling or automatic POST");
});

for (const item of DEMO_SCENARIOS) {
  test(`scenario button displays exact server ${item.verdict}, audited reason, digest, and reported statuses`, async (t) => {
    const calls = [];
    mockFetch(t, async (url, options) => {
      calls.push([url, options]);
      return response(options.method === "GET" ? headFixture() : demoFixture(item.id));
    });
    const harness = renderVerifier(t);
    await flush();
    harness.render();
    await button(harness.tree, item.label).props.onClick();
    const content = verifierText(harness);
    assert.ok(walk(expand(harness.tree), (node) => node.props?.role === "status" && text(node) === item.verdict));
    assert.match(content, new RegExp(`Audited reason \\(audited_reason_code\\)${item.reason}`));
    assert.match(content, new RegExp(`canonical_receipt_sha256 \\(server-reported\\)${HASH}`));
    assert.match(content, /signature_verification \/ server-reported/);
    assert.match(content, new RegExp(`request_valid${item.id === "tampered_sig" ? "false" : "true"}`));
    assert.match(content, item.id === "compliant" ? /permit_validtrue/ : /permit_validnull — not issued/);
    assert.match(content, /does not independently verify Ed25519 or recompute SHA-256/);
    assert.equal(calls.length, 2);
    assert.equal(calls[1][1].body, JSON.stringify({ scenario: item.id }));
  });
}

test("all scenario buttons disable in flight and a ref prevents duplicate stale-handler clicks", async (t) => {
  const pending = deferred();
  let posts = 0;
  mockFetch(t, async (url, options) => {
    if (options.method === "GET") return response(headFixture());
    posts += 1;
    return pending.promise;
  });
  const harness = renderVerifier(t);
  await flush();
  harness.render();
  const staleClick = button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick;
  const first = staleClick();
  await flush();
  await staleClick();
  harness.render();
  for (const item of DEMO_SCENARIOS) assert.equal(button(harness.tree, item.label).props.disabled, true);
  assert.match(verifierText(harness), /No verdict is assumed/);
  assert.equal(posts, 1);
  pending.resolve(response(demoFixture()));
  await first;
  harness.render();
  for (const item of DEMO_SCENARIOS) assert.equal(button(harness.tree, item.label).props.disabled, false);
});

test("unavailable live head remains honest while isolated sandbox can work without production telemetry", async (t) => {
  mockFetch(t, async (url, options) => response(options.method === "GET" ? null : { ...demoFixture(), telemetry: unavailable() }, options.method === "GET" ? 404 : 200));
  const harness = renderVerifier(t);
  await flush();
  assert.match(verifierText(harness), /not deployed/);
  assert.doesNotMatch(verifierText(harness), /Receipt count/);
  assert.ok(button(harness.tree, "Retry live telemetry"));
  await button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick();
  assert.match(verifierText(harness), /CLEARED/);
  assert.match(verifierText(harness), /no production ledger values are substituted/);
  assert.doesNotMatch(verifierText(harness), /Receipt count/);
});

test("manual refresh has loading/retry states and never retains stale values after failure", async (t) => {
  let calls = 0;
  mockFetch(t, async () => {
    calls += 1;
    if (calls === 2) throw new Error("offline");
    return response({ ...headFixture(), length: calls === 3 ? 9 : 7 });
  });
  const harness = renderVerifier(t);
  await flush();
  assert.match(verifierText(harness), /Receipt count \(length\)7/);
  const refresh = button(harness.tree, "Refresh live telemetry").props.onClick();
  assert.match(verifierText(harness), /Loading live telemetry/);
  assert.doesNotMatch(verifierText(harness), /Receipt count/);
  await refresh;
  assert.match(verifierText(harness), /may be offline/);
  await button(harness.tree, "Retry live telemetry").props.onClick();
  assert.match(verifierText(harness), /Receipt count \(length\)9/);
  assert.equal(calls, 3);
});

test("later telemetry refresh invalidates an earlier response even when fetch ignores abort", async (t) => {
  const first = deferred();
  let calls = 0;
  let firstSignal;
  mockFetch(t, async (url, options) => {
    calls += 1;
    if (calls === 1) { firstSignal = options.signal; return first.promise; }
    return response({ ...headFixture(), length: 99 });
  });
  const harness = renderVerifier(t);
  await flush();
  await button(harness.tree, "Refresh live telemetry").props.onClick();
  assert.equal(firstSignal.aborted, true);
  assert.match(verifierText(harness), /Receipt count \(length\)99/);
  first.resolve(response({ ...headFixture(), length: 1 }));
  await flush();
  assert.match(verifierText(harness), /Receipt count \(length\)99/);
});

test("unmount aborts both resources and discarded late success cannot render a verdict", async (t) => {
  const headPending = deferred();
  const demoPending = deferred();
  const signals = [];
  mockFetch(t, async (url, options) => {
    signals.push(options.signal);
    return options.method === "GET" ? headPending.promise : demoPending.promise;
  });
  const harness = renderVerifier(t);
  const click = button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick;
  const pendingClick = click();
  await flush();
  harness.unmount();
  assert.ok(signals.every((signal) => signal.aborted));
  headPending.resolve(response(headFixture()));
  demoPending.resolve(response(demoFixture()));
  await pendingClick;
  await flush();
  const content = verifierText(harness);
  assert.doesNotMatch(content, /Server decision|Receipt count/);
  await click();
  assert.equal(signals.length, 2, "unmounted handlers cannot start requests");
});

for (const [status, phrase] of [[404, /not deployed/], [429, /rate-limited/], [500, /returned an error/]]) {
  test(`scenario HTTP ${status} clears the previous verdict and leaves retry controls enabled`, async (t) => {
    let fail = false;
    mockFetch(t, async (url, options) => response(options.method === "GET" ? headFixture() : demoFixture(), options.method === "POST" && fail ? status : 200));
    const harness = renderVerifier(t);
    await flush();
    harness.render();
    await button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick();
    assert.match(verifierText(harness), /Server decisionCLEARED/);
    fail = true;
    await button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick();
    const content = verifierText(harness);
    assert.match(content, phrase);
    assert.doesNotMatch(content, /Server decisionCLEARED|canonical_receipt_sha256/);
    for (const item of DEMO_SCENARIOS) assert.equal(button(harness.tree, item.label).props.disabled, false);
  });
}

test("invalid server statuses never render a forged verdict, then an explicit retry can succeed", async (t) => {
  let valid = false;
  mockFetch(t, async (url, options) => response(options.method === "GET" ? headFixture() : { ...demoFixture(), execution_permitted: !valid }));
  const harness = renderVerifier(t);
  await flush();
  harness.render();
  await button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick();
  assert.match(verifierText(harness), /did not match the expected clearance contract/);
  assert.doesNotMatch(verifierText(harness), /Server decision/);
  valid = true;
  await button(harness.tree, DEMO_SCENARIOS[0].label).props.onClick();
  assert.match(verifierText(harness), /Server decisionCLEARED/);
});

test("App wires one verifier on Sandbox, not the homepage, without consumer credentials", (t) => {
  const original = globalThis.window;
  globalThis.window = mockBrowser("/sandbox");
  const harness = componentHarness(components.App);
  t.after(() => { harness.unmount(); globalThis.window = original; });
  harness.render();
  const sandbox = walk(harness.tree, (node) => node.type?.name === "SandboxPage");
  assert.ok(sandbox);
  const page = componentHarness(sandbox.type, sandbox.props);
  t.after(() => page.unmount()); page.render();
  const verifier = walk(page.tree, (node) => node.type === components.LiveMandateVerifier);
  assert.ok(verifier);
  assert.deepEqual(verifier.props, {});
  assert.equal(walk(harness.tree, (node) => node.type === components.LiveMandateVerifier), null);
  walk(harness.tree, (node) => node.type === "a" && node.props.href === "/").props.onClick({ button: 0, preventDefault() {} });
  harness.render();
  const wrapper = walk(harness.tree, (node) => node.type === "div" && typeof node.props?.onClickCapture === "function");
  assert.equal(wrapper.props.children.type.name, "LandingPage");
  const landing = componentHarness(wrapper.props.children.type, wrapper.props.children.props);
  t.after(() => landing.unmount()); landing.render();
  assert.equal(walk(landing.tree, (node) => node.type === components.LiveMandateVerifier), null);
  window.history.pushState({}, "", "/products/clearcheck");
  window.history.back(); window.history.forward(); harness.render();
  assert.ok(walk(harness.tree, (node) => node.type?.name === "ClearCheckProductPage"));
  assert.equal(walk(harness.tree, (node) => node.type === components.LiveMandateVerifier), null);
});
