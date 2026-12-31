import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { API_BASE_URL as defaultApiOrigin, normalizeApiOrigin } from "../src/utils/apiOrigin.js";
import { fetchClearanceHead as fetchDefaultHead, verifyDemoScenario as verifyDefaultDemo } from "../src/utils/clearanceDemo.js";
import { request } from "../src/utils/httpClient.js";
import { stripeRedirect } from "../src/utils/ownerSession.js";
import { validatePreview, validateReport, validateTrial, validateOrders } from "../src/utils/clearCheckContracts.js";
import { capturePaymentReturn, readPaymentReturn } from "../src/utils/paymentReturn.js";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";
const components = await loadComponents(`
  export { ensureOwnerSession, OWNER_STORAGE_KEY } from "./src/utils/ownerSession.js";
  export { default as ClearCheckPage, ContinuousVerificationAccess } from "./src/pages/ClearCheckPage.jsx";
  export { default as BillingPage } from "./src/pages/BillingPage.jsx";
  export { default as OrdersPage } from "./src/pages/OrdersPage.jsx";
  export { fetchClearanceHead, verifyDemoScenario } from "./src/utils/clearanceDemo.js";
`, "https://alternate-api.test");
const { api, API_BASE_URL, OWNER_STORAGE_KEY, ensureOwnerSession, App, ClearCheckPage, BillingPage, OrdersPage } = components;
const OWNER = "synthetic_owner_" + "a".repeat(40);
const CHECK = "chk_" + "b".repeat(32);
const json = (data, status = 200, extra = {}) => ({ ok: status >= 200 && status < 300, status, redirected: false, headers: { get: () => "application/json" }, json: async () => data, ...extra });
const preview = () => ({ check_id: CHECK, findings_count: 0, redacted_summary: [], unlock_required: true, jurisdiction: "US", jurisdiction_metadata: {}, notice: "Informational only." });
const report = () => ({ ...preview(), unlocked: true, findings: [] });
const trial = (active = false) => ({ trial_active: active, trial_expires_at: active ? Date.now() / 1000 + 3600 : null, has_recurring_subscription: false });
const order = () => ({ order_id: "ord_" + "c".repeat(32), check_id: CHECK, plan: "single_report", status: "pending", amount_cents: 100, currency: "usd", created_at: "2026-12-01T12:00:00Z" });
const flush = () => new Promise((resolve) => setImmediate(resolve));
function browser(path = "/", owned = true) {
  const result = mockBrowser(path);
  if (owned) result.localStorage.setItem(OWNER_STORAGE_KEY, OWNER);
  return result;
}
test.beforeEach(() => { globalThis.window = browser(); });

test("API origin is normalized and only HTTPS or explicit loopback HTTP is accepted", () => {
  assert.equal(defaultApiOrigin, "https://arkheia-cps-10.onrender.com");
  assert.equal(normalizeApiOrigin(" https://alternate-api.test/ "), "https://alternate-api.test");
  assert.equal(normalizeApiOrigin("http://127.0.0.1:8001"), "http://127.0.0.1:8001");
  assert.equal(normalizeApiOrigin("http://localhost:8001/"), "http://localhost:8001");
  for (const value of ["", "https://a.test/path", "https://a.test?key=hidden", "https://a.test#x", "http://a.test", "javascript:alert(1)", "//a.test", "https://user:pass@a.test", "https://a.test\\other", "https://a.test space"]) assert.throws(() => normalizeApiOrigin(value));
});
test("single-flight anonymous bootstrap stores a separate owner capability and does not send a shared key", async () => {
  globalThis.window = browser("/", false);
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return json({ owner_token: OWNER }); };
  const results = await Promise.all([ensureOwnerSession(), ensureOwnerSession(), ensureOwnerSession()]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${API_BASE_URL}/api/clearcheck/session`);
  assert.equal(calls[0].options.body, "{}");
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.equal(calls[0].options.headers["X-API-Key"], undefined);
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.redirect, "error");
  assert.ok(results.every((value) => value === OWNER));
  assert.equal(window.localStorage.getItem(OWNER_STORAGE_KEY), OWNER);
  await ensureOwnerSession();
  assert.equal(calls.length, 1);
});
for (const token of ["", "public-shared-key", "cs_checkout", "x".repeat(513), { token: "invalid" }]) {
  test(`invalid owner bootstrap shape (${typeof token}, length ${typeof token === "string" ? token.length : 0}) cannot authorize requests`, async () => {
    globalThis.window = browser("/", false);
    let calls = 0;
    globalThis.fetch = async () => { calls++; return json({ owner_token: token }); };
    await assert.rejects(api.clearCheckPreview({}), { code: "invalid_response" });
    assert.equal(calls, 1);
    assert.equal(window.localStorage.getItem(OWNER_STORAGE_KEY), null);
  });
}
test("storage unavailable fails visibly before paid requests; invalid saved capability is not silently rotated", async () => {
  let calls = 0; globalThis.fetch = async () => { calls++; return json({ owner_token: OWNER }); };
  window.localStorage = { getItem() { throw new Error("denied"); } };
  await assert.rejects(api.clearCheckTrialCheckout(), { code: "storage_unavailable" });
  assert.equal(calls, 0);
  globalThis.window = browser(); window.localStorage.setItem(OWNER_STORAGE_KEY, "invalid");
  await assert.rejects(api.clearCheckTrialStatus(), { code: "invalid_owner" });
  assert.equal(calls, 0);
});
test("all consumer routes use the alternate origin and owner Bearer; session appears only in POST exchange body", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/preview")) return json(preview());
    if (url.includes("/report/")) return json(report());
    if (url.endsWith("/checkout")) return json({ checkout_url: "https://checkout.stripe.com/c/pay/synthetic" });
    if (url.endsWith("/portal")) return json({ portal_url: "https://billing.stripe.com/p/session/synthetic" });
    if (url.endsWith("/orders")) return json({ orders: [order()] });
    return json(trial());
  };
  await api.clearCheckPreview({}); await api.clearCheckReport(CHECK); await api.clearCheckCheckout(CHECK, null);
  await api.clearCheckTrialCheckout(); await api.clearCheckTrialExchange("cs_test_syntheticexchange0001");
  await api.clearCheckTrialStatus(); await api.clearCheckPortal(); await api.clearCheckOrders();
  assert.equal(API_BASE_URL, "https://alternate-api.test");
  assert.deepEqual(calls.map(({ url, options }) => [options.method, url]), [
    ["POST", `${API_BASE_URL}/api/clearcheck/preview`],
    ["GET", `${API_BASE_URL}/api/clearcheck/report/${CHECK}`],
    ["POST", `${API_BASE_URL}/api/clearcheck/checkout`],
    ["POST", `${API_BASE_URL}/api/clearcheck/checkout`],
    ["POST", `${API_BASE_URL}/api/clearcheck/trial/exchange`],
    ["GET", `${API_BASE_URL}/api/clearcheck/trial/status`],
    ["POST", `${API_BASE_URL}/api/clearcheck/trial/portal`],
    ["GET", `${API_BASE_URL}/api/clearcheck/orders`],
  ]);
  for (const call of calls) {
    assert.ok(call.url.startsWith(API_BASE_URL));
    assert.equal(call.url.includes("?"), false);
    assert.equal(call.options.headers.Authorization, `Bearer ${OWNER}`);
    assert.equal(call.options.headers["X-API-Key"], undefined);
    assert.equal(call.options.credentials, "omit"); assert.equal(call.options.redirect, "error"); assert.equal(call.options.cache, "no-store");
    assert.equal(call.options.referrerPolicy, "no-referrer");
    assert.equal(call.url.includes("cs_synthetic"), false);
  }
  assert.deepEqual(JSON.parse(calls[4].options.body), { session_id: "cs_test_syntheticexchange0001" });
  assert.deepEqual(JSON.parse(calls[6].options.body), {});
});
test("401 owner failure never creates a replacement identity to hide lost purchase ownership", async () => {
  const calls = []; globalThis.fetch = async (url) => { calls.push(url); return json({ detail: OWNER }, 401); };
  await assert.rejects(api.clearCheckTrialStatus(), { status: 401 });
  assert.equal(calls.length, 1); assert.equal(window.localStorage.getItem(OWNER_STORAGE_KEY), OWNER);
});
test("recovery and existing purchase calls require the original owner without bootstrapping", async () => {
  globalThis.window = browser("/", false);
  let calls = 0; globalThis.fetch = async () => { calls++; return json({ owner_token: OWNER }); };
  for (const action of [
    () => api.clearCheckReport(CHECK), () => api.clearCheckCheckout(CHECK, null),
    () => api.clearCheckTrialExchange("cs_test_syntheticexchange0001"),
    () => api.clearCheckTrialStatus({ createOwner: true }), () => api.clearCheckPortal(), () => api.clearCheckOrders(),
  ]) await assert.rejects(action(), { code: "owner_missing" });
  assert.equal(calls, 0);
  assert.equal(window.localStorage.getItem(OWNER_STORAGE_KEY), null);
});
test("legacy evidence is retained and cannot bootstrap or authorize a payment recovery", async () => {
  globalThis.window = browser("/", false);
  const evidence = { clearcheck_trial_session_id: "cs_test_legacyevidence000000", trial_active: "true", clearcheck_trial_expires_at: "9999999999" };
  for (const [key, value] of Object.entries(evidence)) window.localStorage.setItem(key, value);
  let calls = 0; globalThis.fetch = async () => { calls++; return json({ owner_token: OWNER }); };
  for (const action of [() => api.clearCheckPreview({}), () => api.clearCheckTrialCheckout(), () => api.clearCheckTrialStatus()])
    await assert.rejects(action(), { code: "owner_missing" });
  for (const [key, value] of Object.entries(evidence)) assert.equal(window.localStorage.getItem(key), value);
  assert.equal(calls, 0);
});
test("lost-owner checkout return cannot silently create a fresh owner", async () => {
  globalThis.window = browser("/?trial=active&session_id=cs_test_syntheticreturn0001", false);
  capturePaymentReturn(window);
  let calls = 0; globalThis.fetch = async () => { calls++; return json({ owner_token: OWNER }); };
  await assert.rejects(api.clearCheckTrialExchange("cs_test_syntheticreturn0001"), { code: "owner_missing" });
  await assert.rejects(api.clearCheckTrialCheckout(), { code: "owner_missing" });
  assert.equal(calls, 0);
});
for (const mutation of ["replace", "remove", "unavailable"]) {
  test(`in-flight owner ${mutation} rejects paid report and checkout responses`, async () => {
    for (const [action, response] of [
      [() => api.clearCheckReport(CHECK), report()],
      [() => api.clearCheckCheckout(CHECK, null), { checkout_url: "https://checkout.stripe.com/c/pay" }],
    ]) {
      globalThis.window = browser();
      let resolve;
      globalThis.fetch = () => new Promise((done) => { resolve = done; });
      const pending = action(); await flush();
      if (mutation === "replace") window.localStorage.setItem(OWNER_STORAGE_KEY, "synthetic_other_owner_" + "d".repeat(40));
      if (mutation === "remove") window.localStorage.removeItem(OWNER_STORAGE_KEY);
      if (mutation === "unavailable") window.localStorage.getItem = () => { throw new Error("denied"); };
      resolve(json(response));
      await assert.rejects(pending, { code: mutation === "unavailable" ? "storage_unavailable" : "owner_changed" });
    }
  });
}
  test("cross-tab owner changes invalidate a pending response even if the old token returns", async () => {
    let listener, resolve;
    const originalAdd = window.addEventListener;
    window.addEventListener = (name, fn) => { if (name === "storage") listener = fn; else originalAdd(name, fn); };
    globalThis.fetch = () => new Promise((done) => { resolve = done; });
    const pending = api.clearCheckReport(CHECK); await flush();
    listener({ key: OWNER_STORAGE_KEY, storageArea: window.localStorage });
    resolve(json(report()));
    await assert.rejects(pending, { code: "owner_changed" });
  });
  test("owner removal while response body is pending cannot release a paid result", async () => {
    let resolve;
    globalThis.fetch = async () => json(null, 200, { json: () => new Promise((done) => { resolve = done; }) });
    const pending = api.clearCheckReport(CHECK); await flush();
    window.localStorage.removeItem(OWNER_STORAGE_KEY);
    resolve(report());
    await assert.rejects(pending, { code: "owner_changed" });
  });
test("different browser owners remain different headers and copied report IDs cannot become a client entitlement", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push(options.headers.Authorization); return options.headers.Authorization === `Bearer ${OWNER}` ? json(report()) : json({ detail: "not owned" }, 404); };
  await api.clearCheckReport(CHECK);
  globalThis.window = browser(); window.localStorage.setItem(OWNER_STORAGE_KEY, "synthetic_other_owner_" + "d".repeat(40));
  await assert.rejects(api.clearCheckReport(CHECK), { status: 404 });
  assert.notEqual(calls[0], calls[1]);
});
for (const [kind, origin] of [["checkout", "https://checkout.stripe.com"], ["portal", "https://billing.stripe.com"]]) {
  test(`${kind} redirect accepts only exact Stripe origin and rejects credentials, alternate ports and alias disagreement`, () => {
    const key = kind === "portal" ? "portal_url" : "checkout_url";
    assert.equal(stripeRedirect({ [key]: `${origin}/valid`, url: `${origin}/valid` }, kind), `${origin}/valid`);
    for (const value of ["https://example.test", `${origin}.attacker.test/path`, `${origin}:444/path`, origin.replace("https:", "http:") + "/path", origin.replace("://", "://user@") + "/path", "//checkout.stripe.com/path", `${origin}./path`, `${origin}/bad\\path`, `${origin}/bad path`, null, {}]) {
      assert.throws(() => stripeRedirect({ [key]: value }, kind), { code: "invalid_redirect" });
    }
    assert.throws(() => stripeRedirect({ [key]: `${origin}/one`, url: `${origin}/two` }, kind));
  });
}
for (const [name, change] of [["count", { findings_count: "0" }], ["summary", { redacted_summary: {} }], ["metadata", { jurisdiction_metadata: [] }], ["ID", { check_id: "chk_short" }], ["jurisdiction", { jurisdiction: "US\n" }], ["notice", { notice: {} }], ["lock flag", { unlock_required: "false" }]]) {
  test(`preview rejects malformed ${name} without rendering a fabricated result`, () => assert.throws(() => validatePreview({ ...preview(), ...change }), { code: "invalid_response" }));
}
test("report requires expected random ID, explicit unlocked true, consistent finding count and safe finding shape", () => {
  assert.deepEqual(validateReport(report(), CHECK), report());
  for (const change of [{ check_id: "chk_" + "e".repeat(32) }, { unlocked: false }, { unlocked: "true" }, { findings_count: 1 }, { findings: {} }, { jurisdiction_metadata: { name: {} } }]) assert.throws(() => validateReport({ ...report(), ...change }, CHECK));
  const finding = { code: "PAST_DUE_EXCEEDS_BALANCE", severity: "high", account_ref: "****1234", field: "reported_past_due", description: "A fixed-rule finding." };
  assert.equal(validateReport({ ...report(), findings_count: 1, findings: [finding] }, CHECK).findings.length, 1);
  for (const change of [{ field: {} }, { account_ref: "12345678" }, { severity: "unknown" }, { description: {} }]) assert.throws(() => validateReport({ ...report(), findings_count: 1, findings: [{ ...finding, ...change }] }, CHECK));
});
test("trial status ignores stored/query claims, rejects strings and nonfinite expiries, and expires locally", () => {
  for (const data of [{ trial_active: "true", trial_expires_at: 9e9 }, { trial_active: true, trial_expires_at: null }, { trial_active: true, trial_expires_at: Infinity }, { trial_active: false }, { ...trial(), has_recurring_subscription: "yes" }]) assert.throws(() => validateTrial(data));
  assert.equal(validateTrial({ trial_active: true, trial_expires_at: 1 }).trial_active, false);
});
test("orders validates shapes, duplicate IDs and strips extra Stripe/customer/PII fields", () => {
  const safe = validateOrders({ orders: [{ ...order(), session_id: "cs_synthetic", consumer_name: "not displayed", customer_id: "cus_synthetic" }] }).orders[0];
  assert.deepEqual(Object.keys(safe).sort(), Object.keys(order()).sort());
  for (const data of [{ orders: null }, { orders: [order(), order()] }, { orders: [{ ...order(), amount_cents: -1 }] }, { orders: [{ ...order(), amount_cents: Infinity }] }, { orders: [{ ...order(), created_at: "not a date" }] }, { orders: [{ ...order(), order_id: "cs_" + "f".repeat(32) }] }]) assert.throws(() => validateOrders(data));
});
test("bounded timeout covers fetch and response body even when transport ignores AbortSignal", async () => {
  globalThis.fetch = async () => new Promise(() => {});
  await assert.rejects(request("/test-endpoint", { timeoutMs: 5 }), { code: "timeout" });
  globalThis.fetch = async () => json(null, 200, { json: () => new Promise(() => {}) });
  await assert.rejects(request("/test-endpoint", { timeoutMs: 5 }), { code: "timeout" });
});
test("pre-aborted and in-flight caller cancellation is bounded and rejects ignored transports", async () => {
  let calls = 0; globalThis.fetch = async () => { calls++; return new Promise(() => {}); };
  const controller = new AbortController(); controller.abort();
  await assert.rejects(request("/test-endpoint", { signal: controller.signal }), { code: "aborted" }); assert.equal(calls, 0);
  const active = new AbortController(); const pending = request("/test-endpoint", { signal: active.signal }); active.abort();
  await assert.rejects(pending, { code: "aborted" });
});
test("unexpected JSON, redirects, echoed tokens and private network details never become success or visible capability text", async () => {
  globalThis.fetch = async () => json({}, 200, { redirected: true }); await assert.rejects(request("/test-endpoint"), { code: "invalid_response" });
  globalThis.fetch = async () => json(null); await assert.rejects(request("/test-endpoint"), { code: "invalid_response" });
  globalThis.fetch = async () => json({ detail: `failed ${OWNER} cs_synthetic` }, 503);
  await assert.rejects(request("/test-endpoint"), (error) => !error.message.includes(OWNER) && !error.message.includes("cs_synthetic") && error.detail === undefined);
  globalThis.fetch = async () => { throw new Error(`private ${OWNER}`); };
  await assert.rejects(request("/test-endpoint"), (error) => !error.message.includes(OWNER) && error.code === "offline");
});
test("clearance head and demo share alternate origin but stay strictly credential-free", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return json({}); };
  await assert.rejects(components.fetchClearanceHead()); await assert.rejects(components.verifyDemoScenario("compliant"));
  assert.deepEqual(calls.map((c) => c.url), [`${API_BASE_URL}/api/clearance/head`, `${API_BASE_URL}/api/clearance/demo-verify`]);
  for (const call of calls) { assert.equal(call.options.headers.Authorization, undefined); assert.equal(call.options.headers["X-API-Key"], undefined); assert.equal(call.options.credentials, "omit"); }
});
test("unset API origin uses the production default for clearance and ClearCheck", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return json({}); };
  await assert.rejects(fetchDefaultHead());
  await assert.rejects(verifyDefaultDemo("compliant"));
  await request("/api/clearcheck/orders");
  assert.deepEqual(calls.map(({ url, options }) => [options.method, url]), [
    ["GET", "https://arkheia-cps-10.onrender.com/api/clearance/head"],
    ["POST", "https://arkheia-cps-10.onrender.com/api/clearance/demo-verify"],
    ["GET", "https://arkheia-cps-10.onrender.com/api/clearcheck/orders"],
  ]);
});
test("head inline scrub runs before resources, preserves unrelated parameters and legacy evidence", async () => {
  const html = await readFile("index.html", "utf8");
  const script = html.match(/<script id="payment-return-scrub">([\s\S]*?)<\/script>/)[1];
  assert.ok(html.indexOf('id="payment-return-scrub"') < html.indexOf('<link'));
  assert.ok(html.indexOf('id="payment-return-scrub"') < html.indexOf('type="module"'));
  const win = browser("/?trial=active&session_id=cs_test_syntheticreturn0001&checkout=success&campaign=one#return");
  win.localStorage.setItem("clearcheck_trial_session_id", "cs_retired"); win.localStorage.setItem("trial_active", "true");
  vm.runInNewContext(script, { window: win, URLSearchParams });
  assert.equal(win.location.search, "?campaign=one"); assert.equal(win.location.hash, "#return");
  assert.equal(win.history.state.session_id, undefined);
  assert.equal(win.localStorage.getItem("clearcheck_trial_session_id"), "cs_retired");
  assert.equal(win.localStorage.getItem("trial_active"), "true");
  const result = readPaymentReturn(win);
  assert.equal(result.sessionId, "cs_test_syntheticreturn0001"); assert.equal(win.__arkheiaPaymentReturn, undefined);
});
test("orphan session_id is scrubbed synchronously even without trial/checkout flags", () => {
  const win = browser("/docs?session_id=cs_synthetic_orphan&campaign=one"); capturePaymentReturn(win);
  assert.equal(win.location.search, "?campaign=one");
});
test("inline and fallback scrub all supported sensitive keys and duplicate variants before rendering", async () => {
  const html = await readFile("index.html", "utf8");
  const script = html.match(/<script id="payment-return-scrub">([\s\S]*?)<\/script>/)[1];
  const search = "?SESSION_ID=first&session_id=second&checkout_session_id=cs_test_secret&payment_intent=pi_secret&payment_intent_client_secret=secret&setup_intent=seti_secret&setup_intent_client_secret=secret&client_secret=secret&redirect_status=succeeded&token=secret&clearcheck=success&campaign=one";
  for (const inline of [true, false]) {
    const win = browser(`/docs${search}#detail`, false);
    if (inline) vm.runInNewContext(script, { window: win, URLSearchParams, Set });
    else capturePaymentReturn(win);
    assert.equal(win.location.search, "?campaign=one");
    assert.equal(win.location.hash, "#detail");
    assert.equal(win.history.length, 1);
    assert.equal(win.__arkheiaRecoveryPending, true);
  }
});
test("inline scrub also cleans payment parameters on back or forward navigation", async () => {
  const html = await readFile("index.html", "utf8");
  const script = html.match(/<script id="payment-return-scrub">([\s\S]*?)<\/script>/)[1];
  const win = browser("/docs");
  vm.runInNewContext(script, { window: win, URLSearchParams, Set });
  win.history.pushState({}, "", "/proof?payment_intent_client_secret=private&campaign=x");
  win.history.back();
  win.history.forward();
  assert.equal(win.location.search, "?campaign=x");
  assert.equal(win.location.pathname, "/proof");
});
test("crafted checkout return remains pending and retains keyed report step until valid service report confirms access", async () => {
  globalThis.window = browser(`/?checkout=success&check_id=${CHECK}`);
  const app = componentHarness(App); app.render();
  assert.match(text(app.tree), /pending verification/); assert.doesNotMatch(text(app.tree), /Payment received|report is unlocked/);
  const child = walk(app.tree, (node) => node.type === ClearCheckPage);
  assert.equal(child.key, CHECK); assert.equal(child.props.initialCheckId, CHECK);
  globalThis.fetch = async () => json({ detail: "locked" }, 402);
  const page = componentHarness(ClearCheckPage, child.props); page.render(); await flush();
  assert.match(text(expand(page.render())), /Report locked/); app.render(); assert.match(text(app.tree), /pending verification/);
  globalThis.fetch = async () => json(report());
  await button(expand(page.render()), "I've paid — check again").props.onClick();
  app.render(); assert.match(text(app.tree), /service confirmed access/);
  page.unmount(); app.unmount();
});
test("trial return is scrubbed before first fetch, exchanged in POST, never persisted as auth, and verified access comes only from service", async () => {
  globalThis.window = browser("/?trial=active&session_id=cs_test_syntheticreturn0001&campaign=one");
  const calls = [];
  globalThis.fetch = async (url, options) => { assert.equal(window.location.search.includes("session_id"), false); calls.push({ url, options }); return json(trial(true)); };
  const app = componentHarness(App); app.render(); assert.match(text(app.tree), /pending verification/); await flush(); app.render();
  assert.equal(calls.length, 1); assert.ok(calls[0].url.endsWith("/trial/exchange")); assert.equal(calls[0].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].options.body), { session_id: "cs_test_syntheticreturn0001" });
  assert.match(text(app.tree), /service confirmed/); assert.equal(window.localStorage.getItem("clearcheck_trial_session_id"), null);
  assert.equal(window.history.state.session_id, undefined); app.unmount();
});
for (const status of [502, 503, 0]) {
  test(`locked Checkout failure (${status || "network"}) is visibly actionable without claiming payment`, async () => {
    globalThis.fetch = async (url) => url.includes("/report/") ? json({ detail: "locked" }, 402) : status ? json({ detail: "Checkout temporarily unavailable" }, status) : Promise.reject(new Error("offline"));
    const page = componentHarness(ClearCheckPage, { initialCheckId: CHECK }); page.render(); await flush();
    await button(expand(page.render()), "Unlock full report").props.onClick();
    const content = expand(page.render()); assert.match(text(content), /Report locked/);
    assert.ok(walk(content, (node) => node.props.role === "alert" && /Retry checkout/.test(text(node))));
    assert.doesNotMatch(text(content), /Payment received|● UNLOCKED/); page.unmount();
  });
}
test("late preview is ignored after input edits and late report is ignored after restart", async () => {
  let resolve; globalThis.fetch = () => new Promise((done) => { resolve = done; });
  const page = componentHarness(ClearCheckPage); page.render();
  const form = walk(expand(page.tree), (node) => node.type === "form"); const pending = form.props.onSubmit({ preventDefault() {} }); await flush();
  walk(expand(page.render()), (node) => node.props.id === "consumer_name").props.onChange({ target: { value: "Changed" } });
  resolve(json(preview())); await pending; assert.ok(walk(expand(page.render()), (node) => node.type === "form")); page.unmount();
  const returning = componentHarness(ClearCheckPage, { initialCheckId: CHECK }); returning.render(); await flush();
  button(expand(returning.render()), "Start a new check").props.onClick(); resolve(json(report())); await flush();
  assert.doesNotMatch(text(expand(returning.render())), /● UNLOCKED/); returning.unmount();
});
test("owner billing handles one-time-only portal 409 honestly and orders use safe backend list without dummy data", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return url.endsWith("/portal") ? json({ detail: "no subscription" }, 409) : url.endsWith("/orders") ? json({ orders: [] }) : json(trial()); };
  const portal = componentHarness(BillingPage, { portalOnly: true }); portal.render(); await flush();
  assert.match(text(portal.render()), /No recurring subscription/);
  await button(portal.tree, "Open customer billing portal →").props.onClick();
  assert.match(text(portal.render()), /One-time report access does not require cancellation/); portal.unmount();
  const orders = componentHarness(OrdersPage); orders.render(); await flush();
  assert.match(text(orders.render()), /No orders found/); assert.ok(calls.some((c) => c.url.endsWith("/orders"))); orders.unmount();
});

test("owner lifecycle timeout and caller abort cover bootstrap without sending protected payloads", async () => {
  globalThis.window = browser("/", false);
  let resolve; const calls = [];
  globalThis.fetch = (url) => { calls.push(url); return new Promise((done) => { resolve = done; }); };
  await assert.rejects(api.clearCheckPreview({}, { timeoutMs: 5 }), { code: "timeout" });
  assert.equal(calls.length, 1); assert.ok(calls[0].endsWith("/session"));
  resolve(json({ owner_token: OWNER })); await flush();
  globalThis.window = browser("/", false);
  const controller = new AbortController();
  const pending = api.clearCheckPreview({}, { signal: controller.signal }); await flush(); controller.abort();
  await assert.rejects(pending, { code: "aborted" });
  resolve(json({ owner_token: OWNER })); await flush();
  assert.equal(calls.filter((url) => url.endsWith("/trial/status")).length, 0);
});
test("malformed Stripe session inputs are scrubbed but never sent to trial exchange", () => {
  for (const value of ["cs_short", "cs_test_short", "cs_live_" + "a".repeat(250), "cs_unknown_" + "a".repeat(32), "cs_test_" + "a_b".repeat(12)]) {
    const win = browser(`/?trial=active&session_id=${encodeURIComponent(value)}`);
    assert.equal(capturePaymentReturn(win).sessionId, null);
    assert.equal(win.location.search, "");
    assert.throws(() => api.clearCheckTrialExchange(value), { code: "invalid_input" });
  }
});
test("verified trial banner is downgraded when access expires and removed when navigating to fresh forms", () => {
  globalThis.window = browser("/?trial=active");
  const app = componentHarness(App); app.render();
  let billing = walk(app.tree, (node) => node.type === BillingPage);
  billing.props.onVerified(trial(true)); app.render(); assert.match(text(app.tree), /service confirmed/);
  billing = walk(app.tree, (node) => node.type === BillingPage);
  billing.props.onVerified(trial(false)); app.render(); assert.match(text(app.tree), /Current 7-day report access is not active/);
  const productsLink = walk(app.tree, (node) => node.type === "a" && node.props.href === "/products" && node.props.onClick);
  productsLink.props.onClick({ button: 0, preventDefault() {} }); app.render();
  const products = walk(app.tree, (node) => node.type?.name === "ProductsPage");
  const productPage = componentHarness(products.type, products.props);
  const intakeLink = walk(expand(productPage.render()), (node) => node.type === "a" && node.props.href === "/products/clearcheck");
  assert.ok(intakeLink); productPage.unmount();
  window.history.pushState({}, "", intakeLink.props.href);
  window.history.back(); window.history.forward(); app.render();
  const intake = walk(app.tree, (node) => node.type?.name === "ClearCheckProductPage");
  assert.ok(intake); assert.equal(intake.props.initialCheckId, null);
  assert.equal(intake.props.apiKey, undefined);
  assert.doesNotMatch(text(app.tree), /service confirmed|access is active|Checkout returned/); app.unmount();
});

test("a concurrently saved owner is preserved rather than overwritten after bootstrap returns", async () => {
  globalThis.window = browser("/", false);
  const other = "synthetic_concurrent_owner_" + "e".repeat(40);
  globalThis.fetch = async () => {
    window.localStorage.setItem(OWNER_STORAGE_KEY, other);
    return json({ owner_token: OWNER });
  };
  assert.equal(await ensureOwnerSession(), other);
  assert.equal(window.localStorage.getItem(OWNER_STORAGE_KEY), other);
});
