import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ACCOUNT_DATA_WARNING,
  containsAccountNumberPattern,
  validatePilotInquiry,
} from "../src/utils/pilotInquiry.js";
import { button, componentHarness, expand, loadComponents, text, walk } from "./helpers/componentHarness.js";

const components = await loadComponents(`
  export { PaidPilotOffer, PilotInquiryForm } from "./src/components/PaymentPolicyDemo.jsx";
`);

const CONFIRMATION = "We received your pilot inquiry.";
const preventDefault = () => {};
const view = (harness) => { harness.render(); return expand(harness.tree); };
const field = (tree, id) => walk(tree, (node) => node.type === "input" && node.props.id === id);
const formOf = (tree) => walk(tree, (node) => node.type === "form");

function fillValidInquiry(harness) {
  let tree = view(harness);
  for (const [id, value] of [
    ["pilot-inquiry-email", "buyer@example.test"],
    ["pilot-inquiry-workflow", "Automated vendor ACH payouts over $5,000"],
    ["pilot-inquiry-prevent", "AI agent releasing out-of-policy transfers before review"],
  ]) {
    field(tree, id).props.onChange({ target: { value } });
    tree = view(harness);
  }
  return tree;
}

test("account/card number patterns are blocked while ordinary amounts pass", () => {
  for (const flagged of [
    "4242 4242 4242 4242",
    "account 123456789012",
    "1234-5678-9012-3456",
    "(1234) 5678.9012-34",
  ]) assert.equal(containsAccountNumberPattern(flagged), true, flagged);
  for (const allowed of [
    "Automated vendor ACH payouts over $5,000",
    "holds above $12,500.00 daily",
    "routing review for 2026 Q1",
    "",
    null,
  ]) assert.equal(containsAccountNumberPattern(allowed), false, String(allowed));

  assert.equal(validatePilotInquiry({ email: "a@b.co", workflow: "x", prevent: "y" }), null);
  assert.match(validatePilotInquiry({ email: "", workflow: "x", prevent: "y" }), /required/);
  assert.match(validatePilotInquiry({ email: "not-an-email", workflow: "x", prevent: "y" }), /valid work email/);
  assert.match(
    validatePilotInquiry({ email: "a@b.co", workflow: "card 4242424242424242", prevent: "y" }),
    /account or card number/
  );
});

test("form renders the three required fields, the client-data warning above submit, and Netlify wiring", async () => {
  const harness = componentHarness(components.PilotInquiryForm);
  const tree = view(harness);
  assert.equal(tree.type, "form");
  assert.equal(tree.props.name, "pilot-inquiry");
  assert.equal(tree.props["data-netlify"], "true");
  assert.equal(tree.props["netlify-honeypot"], "bot-field");

  const email = field(tree, "pilot-inquiry-email");
  assert.equal(email.props.type, "email");
  assert.equal(email.props.required, true);
  for (const id of ["pilot-inquiry-workflow", "pilot-inquiry-prevent"]) {
    assert.equal(field(tree, id).props.required, true, id);
  }
  const value = text(tree);
  assert.ok(value.includes("Work email"));
  assert.ok(value.includes("Which workflow do you want to test?"));
  assert.ok(value.includes("What failure are you trying to prevent?"));
  assert.ok(value.indexOf(ACCOUNT_DATA_WARNING) < value.indexOf("Send pilot inquiry"));
  assert.ok(button(tree, "Send pilot inquiry"));
  assert.ok(walk(tree, (node) => node.type === "input" && node.props.name === "form-name" && node.props.value === "pilot-inquiry"));

  const statics = await readFile("public/pilot-inquiry-form.html", "utf8");
  assert.match(statics, /name="pilot-inquiry"/);
  assert.match(statics, /data-netlify="true"/);
  assert.match(statics, /netlify-honeypot="bot-field"/);
  for (const name of ["email", "workflow", "prevent", "bot-field"]) assert.ok(statics.includes(`name="${name}"`), name);
  harness.unmount();
});

test("submission with an account-number pattern is blocked before any request", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, status: 200 }; };
  const harness = componentHarness(components.PilotInquiryForm);
  let tree = fillValidInquiry(harness);
  field(tree, "pilot-inquiry-workflow").props.onChange({ target: { value: "ACH from account 1234 5678 9012 3456" } });
  tree = view(harness);
  await formOf(tree).props.onSubmit({ preventDefault });
  tree = view(harness);
  assert.equal(calls, 0);
  const alert = walk(tree, (node) => node.props?.role === "alert");
  assert.ok(alert);
  assert.ok(text(alert).includes(ACCOUNT_DATA_WARNING));
  assert.equal(text(tree).includes(CONFIRMATION), false);
  harness.unmount();
});

test("empty fields are blocked client-side without a request", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, status: 200 }; };
  const harness = componentHarness(components.PilotInquiryForm);
  const tree = view(harness);
  await formOf(tree).props.onSubmit({ preventDefault });
  harness.render();
  assert.equal(calls, 0);
  assert.match(text(expand(harness.tree)), /required/);
  harness.unmount();
});

test("confirmation appears only after an actual 2xx response without echoing the work email", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, status: 200 }; };
  const harness = componentHarness(components.PilotInquiryForm);
  const tree = fillValidInquiry(harness);
  await formOf(tree).props.onSubmit({ preventDefault });
  const after = view(harness);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers["Content-Type"], "application/x-www-form-urlencoded");
  const body = new URLSearchParams(calls[0].options.body);
  assert.equal(body.get("form-name"), "pilot-inquiry");
  assert.equal(body.get("email"), "buyer@example.test");
  assert.equal(body.get("workflow"), "Automated vendor ACH payouts over $5,000");
  assert.equal(body.get("prevent"), "AI agent releasing out-of-policy transfers before review");

  const value = text(after);
  assert.equal(text(walk(after, (node) => node.props?.role === "status")), CONFIRMATION);
  assert.equal(value.includes("buyer@example.test"), false);
  assert.equal(formOf(after), null);
  harness.unmount();
});

for (const [label, failingFetch] of [
  ["non-2xx response", async () => ({ ok: false, status: 500 })],
  ["network failure", async () => { throw new Error("offline"); }],
]) {
  test(`${label} never shows confirmation and points to the backup email link`, async () => {
    globalThis.fetch = failingFetch;
    const harness = componentHarness(components.PilotInquiryForm);
    const tree = fillValidInquiry(harness);
    await formOf(tree).props.onSubmit({ preventDefault });
    const after = view(harness);
    const value = text(after);
    assert.equal(value.includes(CONFIRMATION), false);
    const alert = walk(after, (node) => node.props?.role === "alert");
    assert.ok(alert);
    assert.match(text(alert), /Delivery did not go through/);
    assert.match(text(alert), /backup email link/);
    assert.ok(formOf(after), "form stays available for retry");
    assert.ok(button(after, "Send pilot inquiry"));
    harness.unmount();
  });
}

test("paid pilot offer keeps the inline form inside #paid-pilot with the mailto backup directly beneath", () => {
  const harness = componentHarness(components.PaidPilotOffer);
  const tree = view(harness);
  assert.equal(harness.tree.props.id, "paid-pilot");
  assert.ok(formOf(tree));
  const value = text(tree);
  const mailto = walk(tree, (node) => node.type === "a" && text(node) === "Discuss a paid pilot");
  assert.ok(mailto);
  assert.match(mailto.props.href, /^mailto:admin@aspectsmediagroup\.com\?subject=/);
  assert.ok(value.indexOf("Send pilot inquiry") < value.indexOf("Backup: email directly instead"));
  assert.ok(value.includes("The customer's workflow stays in control; no live money moves during the pilot."));
  harness.unmount();
});
