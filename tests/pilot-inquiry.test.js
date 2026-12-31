import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNT_DATA_WARNING, containsAccountNumberPattern, validatePilotInquiry,
  submitPilotInquiry, PILOT_INQUIRY_PATH,
} from "../src/utils/pilotInquiry.js";
import { API_BASE_URL } from "../src/utils/apiOrigin.js";
import { button, componentHarness, expand, loadComponents, text, walk } from "./helpers/componentHarness.js";

const components = await loadComponents(`
  export { PaidPilotOffer, PilotInquiryForm } from "./src/components/PaymentPolicyDemo.jsx";
`);
const CONFIRMATION = "We received your pilot inquiry.";
const RECEIPT = { status: "received", inquiry_id: "inq_" + "a".repeat(32) };
const VALID = { name: "Sample Buyer", email: "buyer@example.test", workflow: "Automated vendor ACH payouts over $5,000", prevent: "AI agent releasing out-of-policy transfers before review" };
const preventDefault = () => {};
const response = (data = RECEIPT, status = 201) => ({ ok: status >= 200 && status < 300, status, redirected: false, json: async () => data });
function mockFetch(t, fetchImpl) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  t.after(() => { globalThis.fetch = originalFetch; });
}
const view = (harness) => { harness.render(); return expand(harness.tree); };
const field = (tree, id) => walk(tree, (node) => node.type === "input" && node.props.id === id);
const formOf = (tree) => walk(tree, (node) => node.type === "form");

function fillValidInquiry(harness) {
  let tree = view(harness);
  for (const [id, value] of [
    ["pilot-inquiry-name", VALID.name], ["pilot-inquiry-email", VALID.email],
    ["pilot-inquiry-workflow", VALID.workflow], ["pilot-inquiry-prevent", VALID.prevent],
  ]) {
    field(tree, id).props.onChange({ target: { value } });
    tree = view(harness);
  }
  return tree;
}

test("account/card patterns are blocked while ordinary payment amounts pass", () => {
  for (const value of ["4242 4242 4242 4242", "account 123456789012", "1234-5678-9012-3456", "(1234) 5678.9012-34"]) assert.equal(containsAccountNumberPattern(value), true);
  for (const value of [VALID.workflow, "holds above $12,500.00 daily", "routing review for 2026 Q1", "", null]) assert.equal(containsAccountNumberPattern(value), false);
  assert.equal(validatePilotInquiry(VALID), null);
  for (const key of ["name", "email", "workflow", "prevent"]) assert.match(validatePilotInquiry({ ...VALID, [key]: " " }), /required/);
  assert.match(validatePilotInquiry({ ...VALID, email: "not-an-email" }), /valid work email/);
  assert.match(validatePilotInquiry({ ...VALID, workflow: "card 4242424242424242" }), /account or card number/);
  assert.match(validatePilotInquiry({ ...VALID, name: "a".repeat(101) }), /100/);
  assert.match(validatePilotInquiry({ ...VALID, workflow: "a".repeat(301) }), /300/);
  assert.match(validatePilotInquiry({ ...VALID, name: "Buyer\u0000" }), /control characters/);
  assert.match(validatePilotInquiry({ ...VALID, name: 123 }), /required/);
});

test("form has required name/email/workflow fields and no Netlify delivery attributes", () => {
  const harness = componentHarness(components.PilotInquiryForm);
  const tree = view(harness);
  assert.equal(tree.type, "form");
  assert.equal(tree.props.name, "pilot-inquiry");
  assert.equal(tree.props["data-netlify"], undefined);
  assert.equal(tree.props["netlify-honeypot"], undefined);
  assert.equal(walk(tree, (node) => node.props?.name === "form-name"), null);
  for (const id of ["pilot-inquiry-name", "pilot-inquiry-email", "pilot-inquiry-workflow", "pilot-inquiry-prevent"]) assert.equal(field(tree, id).props.required, true);
  assert.equal(field(tree, "pilot-inquiry-name").props.maxLength, 100);
  assert.equal(field(tree, "pilot-inquiry-email").props.name, "work_email");
  assert.equal(field(tree, "pilot-inquiry-email").props.type, "email");
  assert.ok(text(tree).indexOf(ACCOUNT_DATA_WARNING) < text(tree).indexOf("Send pilot inquiry"));
  assert.match(text(tree), /sent to the CPS API and recorded/);
  harness.unmount();
});

test("invalid input and a filled local honeypot are rejected before any network request", async (t) => {
  let calls = 0;
  mockFetch(t, async () => { calls++; return response(); });
  await assert.rejects(submitPilotInquiry({ ...VALID, workflow: "ACH account 1234 5678 9012 3456" }));
  await assert.rejects(submitPilotInquiry({ ...VALID, name: "" }));
  await assert.rejects(submitPilotInquiry({ ...VALID, botField: "robot" }));
  assert.equal(calls, 0);
  const harness = componentHarness(components.PilotInquiryForm);
  const tree = view(harness);
  await formOf(tree).props.onSubmit({ preventDefault });
  assert.match(text(view(harness)), /required/);
  assert.equal(calls, 0);
  harness.unmount();
});

test("JSON submission uses the configured CPS origin, only the three contract fields and no credentials", async (t) => {
  const calls = [];
  mockFetch(t, async (url, options) => { calls.push({ url, options }); return response(); });
  assert.deepEqual(await submitPilotInquiry({ ...VALID, name: "  Sample Buyer  " }), RECEIPT);
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url, `${API_BASE_URL}${PILOT_INQUIRY_PATH}`);
  assert.equal(options.method, "POST");
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(options.body), {
    name: VALID.name, work_email: VALID.email,
    workflow_note: `Workflow: ${VALID.workflow}\nFailure to prevent: ${VALID.prevent}`,
  });
  assert.equal(options.credentials, "omit");
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.headers.Authorization, undefined);
  assert.equal(options.headers["X-API-Key"], undefined);
});

test("confirmation appears only after a valid backend receipt without echoing buyer details", async (t) => {
  mockFetch(t, async () => response());
  const harness = componentHarness(components.PilotInquiryForm);
  await formOf(fillValidInquiry(harness)).props.onSubmit({ preventDefault });
  const after = view(harness);
  assert.equal(text(walk(after, (node) => node.props?.role === "status")), CONFIRMATION);
  assert.equal(text(after).includes(VALID.email), false);
  assert.equal(text(after).includes(VALID.name), false);
  assert.equal(formOf(after), null);
  harness.unmount();
});

test("contract mismatch blocks pilot submission and explains the incompatibility", async (t) => {
  let submissions = 0;
  mockFetch(t, async () => { submissions += 1; return response(); });
  globalThis.__backendHealthFetchOverride = async () => response({
    status: "ok",
    api_contract_version: "0.9.0",
  });
  const harness = componentHarness(components.PilotInquiryForm);
  try {
    await formOf(fillValidInquiry(harness)).props.onSubmit({ preventDefault });
    const alert = walk(view(harness), (node) => node.props?.role === "alert");
    assert.match(text(alert), /backend API version is incompatible/i);
    assert.equal(submissions, 0);
    assert.equal(formOf(view(harness)) !== null, true);
  } finally {
    delete globalThis.__backendHealthFetchOverride;
    harness.unmount();
  }
});

for (const [label, failingFetch] of [
  ["non-2xx", async () => response({ detail: "Unavailable" }, 503)],
  ["network failure", async () => { throw new Error("offline"); }],
  ["homepage HTML 200", async () => ({ ok: true, status: 200, json: async () => { throw new Error("HTML, not JSON"); } })],
  ["empty 2xx", async () => response(null)],
  ["unrecognized JSON 200", async () => response({ ok: true }, 200)],
  ["malformed receipt", async () => response({ status: "received", inquiry_id: "invalid" })],
  ["PII-bearing receipt", async () => response({ ...RECEIPT, work_email: VALID.email })],
  ["redirected response", async () => ({ ...response(), redirected: true })],
]) {
  test(`${label} never confirms and keeps all text for retry plus the mailto backup`, async (t) => {
    mockFetch(t, failingFetch);
    const harness = componentHarness(components.PilotInquiryForm);
    await formOf(fillValidInquiry(harness)).props.onSubmit({ preventDefault });
    const after = view(harness);
    assert.equal(text(after).includes(CONFIRMATION), false);
    const alert = walk(after, (node) => node.props?.role === "alert");
    assert.match(text(alert), /Delivery could not be confirmed/);
    assert.match(text(alert), /retry.*backup email link/);
    assert.equal(field(after, "pilot-inquiry-name").props.value, VALID.name);
    assert.equal(field(after, "pilot-inquiry-email").props.value, VALID.email);
    assert.ok(button(after, "Send pilot inquiry"));
    harness.unmount();
  });
}

test("timeout and cancellation fail closed rather than leaving Sending indefinitely", async (t) => {
  mockFetch(t, () => new Promise(() => {}));
  await assert.rejects(submitPilotInquiry(VALID, { timeoutMs: 10 }), { code: "timeout" });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(submitPilotInquiry(VALID, { signal: controller.signal }), { code: "aborted" });
});

test("paid offer keeps the inline inquiry form with its mailto backup directly beneath", () => {
  const harness = componentHarness(components.PaidPilotOffer);
  const tree = view(harness);
  assert.equal(harness.tree.props.id, "paid-pilot");
  assert.ok(formOf(tree));
  const mailto = walk(tree, (node) => node.type === "a" && text(node) === "Discuss a paid pilot");
  assert.match(mailto.props.href, /^mailto:admin@aspectsmediagroup\.com\?subject=/);
  assert.ok(text(tree).indexOf("Send pilot inquiry") < text(tree).indexOf("Backup: email directly instead"));
  assert.ok(text(tree).includes("The customer's workflow stays in control; no live money moves during the pilot."));
  harness.unmount();
});
