import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";
import { getPageMetadata } from "../src/utils/pageMetadata.js";
import { maskAccountNumber } from "../src/utils/redaction.js";

const {
  App, LandingPage, ClearCheckPage, ContinuousVerificationAccess, InstitutionalGateSelector,
  ClearCheckScopeNotice, ClearCheckReportNotice, ClearCheckFooterNotice,
  SCOPE_NOTICE, PRIVACY_NOTICE, REPORT_NOTICE, CHECK_ID_NOTICE, TERMS_NOTICE,
  API_BASE_URL,
} = await loadComponents(`
  export { default as LandingPage, InstitutionalGateSelector } from "./src/pages/LandingPage.jsx";
  export { default as ClearCheckPage, ContinuousVerificationAccess } from "./src/pages/ClearCheckPage.jsx";
  export { default as ResultPanel } from "./src/components/ResultPanel.jsx";
  export * from "./src/components/ClearCheckDisclosures.jsx";
`);

function ownerBrowser(path = "/") {
  const browser = mockBrowser(path);
  browser.localStorage.setItem("arkheia_clearcheck_owner_v1", "fixture_owner_" + "a".repeat(40));
  return browser;
}
test.beforeEach(() => { globalThis.window = ownerBrowser(); });
const checkId = `chk_${"a".repeat(64)}`;
const preview = {
  check_id: checkId, findings_count: 1, jurisdiction: "US",
  jurisdiction_metadata: {}, notice: "Informational only.",
  redacted_summary: ["Past-due amount exceeds reported balance."], unlock_required: true,
};
const report = (count = 1) => ({
  ...preview, findings_count: count, unlocked: true,
  findings: count ? [{ code: "PAST_DUE_EXCEEDS_BALANCE", severity: "high", account_ref: "********5678", field: "reported_past_due", description: "Past-due amount exceeds reported balance." }] : [],
});
const response = (data, status = 200) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: () => "application/json" }, json: async () => data,
});
const view = (harness) => { harness.render(); return expand(harness.tree); };
const formIn = (tree) => walk(tree, (node) => node.type === "form");
const fieldIn = (tree, id) => walk(tree, (node) => node.type === "input" && node.props.id === id);
const page = (props = {}) => componentHarness(ClearCheckPage, { apiKey: "fixture-key", ...props });
async function submitPreview(harness) {
  const tree = view(harness);
  await formIn(tree).props.onSubmit({ preventDefault() {} });
  return view(harness);
}

function assertScope(value) {
  assert.ok(value.includes("Aspects Media Group LLC"));
  assert.ok(value.includes("legal advice"));
  assert.ok(value.includes("legal representation"));
  assert.ok(value.includes("financial or tax advice"));
  assert.ok(value.includes("credit-repair"));
  assert.match(value, /informational/i);
}

test("shared scope excludes professional advice and credit repair", () => {
  assertScope(text(ClearCheckScopeNotice({ privacy: true })));
  assert.ok(text(ClearCheckScopeNotice({ privacy: true })).includes(PRIVACY_NOTICE));
  assertScope(SCOPE_NOTICE);
});

test("report notice describes fixed account rules and does not turn no findings into permission", () => {
  const value = text(ClearCheckReportNotice());
  assertScope(value);
  assert.ok(value.includes(REPORT_NOTICE));
  assert.ok(value.includes(CHECK_ID_NOTICE));
  assert.match(value, /not confirmation that the data is complete or correct/);
  assert.match(value, /not a cryptographic signature/);
});

test("footer terms are readable, linkable, and describe the actual account workflow", () => {
  const tree = ClearCheckFooterNotice();
  assert.equal(tree.props.id, "clearcheck-terms");
  assert.equal(tree.props["aria-labelledby"], "clearcheck-terms-heading");
  assert.ok(text(tree).includes(TERMS_NOTICE));
  assert.ok(text(tree).includes("not constitute legal advice"));
  assert.ok(text(tree).includes("financial or tax advice"));
  assert.ok(text(tree).includes("Aspects Media Group LLC"));
  assert.ok(text(tree).includes("provides legal representation or credit-repair services"));
  assert.ok(text(tree).includes(PRIVACY_NOTICE));
});

test("payment hero keeps consumer intake on its dedicated product route rather than a homepage form", () => {
  const harness = componentHarness(LandingPage);
  const tree = harness.render();
  const value = text(tree);
  assert.match(value, /Verify AI-initiated payments before money moves/);
  assert.match(value, /check it against your rules/);
  assert.equal(walk(tree, (node) => node.type === ClearCheckPage), null);
  for (const [label, href] of [["ClearCheck™ self-serve intake", "/products/clearcheck"], ["ARKHEIA 7™ architecture", "/docs#architecture"]]) {
    assert.ok(walk(tree, (node) => node.type === "a" && text(node) === label && node.props.href === href));
  }
  for (const claim of ["272 / 272", "100%", "Cryptographically signed audit receipt", "Certify borrower packets", "zero mathematical or statutory defects", "signed GATE: HOLD", "Before You Sign"]) assert.equal(value.includes(claim), false, claim);
  harness.unmount();
});

test("account example controls describe actual timeline, balance, and status comparisons", () => {
  const harness = componentHarness(InstitutionalGateSelector);
  let tree = view(harness);
  for (const [label, expected] of [["1. Timeline Checks", "future dates"], ["2. Balance Checks", "past-due amount larger"], ["3. Status Checks", "paid account with an outstanding balance"]]) {
    button(tree, label).props.onClick();
    tree = view(harness);
    assert.ok(text(tree).includes(expected));
  }
  harness.unmount();
});

test("homepage keeps the payment workflow, sample proof, compact pilot, and other tools in buyer order", () => {
  const harness = componentHarness(LandingPage);
  harness.render();
  const sections = harness.tree.props.children;
  assert.equal(sections[0].props["aria-labelledby"], "payment-hero-heading");
  assert.equal(sections[1].props["aria-labelledby"], "how-it-fits-heading");
  assert.equal(sections[2].props["aria-labelledby"], "sample-proof-heading");
  assert.equal(sections[3].type.name, "PaidPilotOffer");
  assert.equal(sections[3].props.inquiry, false);
  assert.equal(sections[4].props["aria-label"], "Other verification tools");
  const value = text(harness.tree);
  assert.match(value, /Your workflow proposes/);
  assert.match(value, /ARKHEIA checks the rule/);
  assert.match(value, /Your system decides what happens next/);
  for (const href of ["/proof", "/pilot", "/products", "/products/clearcheck", "/docs#architecture"]) assert.ok(walk(harness.tree, (node) => node.type === "a" && node.props.href === href), href);
  for (const name of ["ClearCheckPage", "LiveMandateVerifier", "PlatformArchitecture"]) assert.equal(walk(harness.tree, (node) => node.type?.name === name), null, name);
  for (const obsolete of ["3 founding slots", "Zero Unauthorized Execution", "PILOT CONVERSION", "Request ARKHEIA 7™ Pilot", "Apply for Founding Pilot"]) assert.equal(value.includes(obsolete), false, obsolete);
  harness.unmount();
});

test("input disclosure is above submit and includes honest identity transmission boundaries", () => {
  const harness = page();
  const tree = view(harness);
  const value = text(tree);
  assert.ok(value.indexOf(SCOPE_NOTICE) < value.indexOf("Run Free Consistency Preview →"));
  assert.ok(value.includes(PRIVACY_NOTICE));
  assert.match(value, /display formatting only/);
  assert.equal(walk(tree, (node) => node.type === "input" && node.props.type === "file"), null);
  harness.unmount();
});

test("actual ClearCheck handler still sends masked accounts and unchanged consumer fields to the existing preview method", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return response(preview); };
  const harness = page();
  for (const [id, value] of [["consumer_name", "Sample Consumer"], ["consumer_email", "sample@example.test"], ["ssn_last4", "1234"], ["report_date", "2026-11-30"]]) {
    fieldIn(view(harness), id).props.onChange({ target: { value } });
  }
  const accountInput = walk(view(harness), (node) => node.type === "input" && node.props.maxLength === 64);
  accountInput.props.onChange({ target: { value: "123456785678" } });
  const tree = await submitPreview(harness);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${API_BASE_URL}/api/clearcheck/preview`);
  assert.equal(calls[0].options.method, "POST");
  const payload = JSON.parse(calls[0].options.body);
  assert.equal(payload.accounts[0].account_number, "********5678");
  assert.equal(calls[0].options.body.includes("123456785678"), false);
  assert.equal(payload.consumer_name, "Sample Consumer");
  assert.equal(payload.consumer_email, "sample@example.test");
  assert.equal(payload.ssn_last4, "1234");
  assert.equal(payload.report_date, "2026-11-30");
  assert.ok(text(tree).includes(PRIVACY_NOTICE) === false);
  assert.ok(text(tree).includes("Private Check ID:"));
  assertScope(text(tree));
  harness.unmount();
});

test("existing account masking preserves the expected long and short input behavior", () => {
  assert.equal(maskAccountNumber("12345678"), "****5678");
  assert.equal(maskAccountNumber("1234"), "****");
  assert.equal(maskAccountNumber("12"), "**");
  assert.equal(maskAccountNumber(""), "");
  assert.equal(maskAccountNumber("12 34 56 78"), "****5678");
});

test("preview contains the report limits and original backend summary", async () => {
  globalThis.fetch = async () => response(preview);
  const harness = page();
  const tree = await submitPreview(harness);
  assert.ok(text(tree).includes(REPORT_NOTICE));
  assert.ok(text(tree).includes(CHECK_ID_NOTICE));
  assert.ok(text(tree).includes(preview.redacted_summary[0]));
  assert.ok(text(tree).includes(checkId));
  assert.ok(button(tree, "View full report →"));
  harness.unmount();
});

for (const status of [402, 403]) {
  test(`report HTTP ${status} stays locked and preserves the existing single-report Stripe checkout action`, async () => {
    globalThis.window = ownerBrowser("/");
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (url.endsWith("/preview")) return response(preview);
      if (url.includes("/report/")) return response({ detail: "Unlock required." }, status);
      return response({ checkout_url: "https://checkout.stripe.com/c/pay/fixture" });
    };
    const harness = page();
    button(await submitPreview(harness), "View full report →").props.onClick();
    await new Promise((done) => setImmediate(done));
    const tree = view(harness);
    assertScope(text(tree));
    assert.match(text(tree), /Report locked/);
    assert.equal(text(tree).includes("Configured Consistency Checks Passed"), false);
    await button(tree, "Unlock full report").props.onClick();
    assert.equal(calls.at(-1).url, `${API_BASE_URL}/api/clearcheck/checkout`);
    assert.deepEqual(JSON.parse(calls.at(-1).options.body), { check_id: checkId, customer_email: null });
    assert.equal(window.location.href, "https://checkout.stripe.com/c/pay/fixture");
    assert.match(calls.at(-1).options.headers.Authorization, /^Bearer /);
    assert.equal(calls.at(-1).options.headers["X-API-Key"], undefined);
    harness.unmount();
  });
}

for (const count of [0, 1]) {
  test(`unlocked report with ${count} findings uses scoped semantics, not signing or funding advice`, async () => {
    globalThis.fetch = async (url) => response(url.endsWith("/preview") ? preview : report(count));
    const harness = page();
    button(await submitPreview(harness), "View full report →").props.onClick();
    await new Promise((done) => setImmediate(done));
    const value = text(view(harness));
    assert.ok(value.includes(REPORT_NOTICE));
    assertScope(value);
    assert.match(value, count ? /HOLD — Account Discrepancies Flagged/ : /NO FINDINGS — Configured Consistency Checks Passed/);
    assert.equal(value.includes("CLEAN FILE"), false);
    assert.equal(value.includes("Safe to Sign"), false);
    assert.ok(value.includes("Private Check ID:"));
    harness.unmount();
  });
}

test("trial checkout sends trial_7d without a dummy preview, owner Bearer and exact Stripe origin", async () => {
  globalThis.window = ownerBrowser();
  let assigned;
  window.location.assign = (url) => { assigned = url; };
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return response({ url: "https://checkout.stripe.com/c/pay/trial-fixture" }); };
  const harness = componentHarness(ContinuousVerificationAccess);
  let tree = view(harness);
  assert.ok(text(tree).indexOf(SCOPE_NOTICE) < text(tree).indexOf("Open 7-Day Access Checkout →"));
  await button(tree, "Open 7-Day Access Checkout →").props.onClick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${API_BASE_URL}/api/clearcheck/checkout`);
  assert.deepEqual(JSON.parse(calls[0].options.body), { plan: "trial_7d" });
  assert.match(calls[0].options.headers.Authorization, /^Bearer /);
  assert.equal(calls[0].options.headers["X-API-Key"], undefined);
  assert.equal(assigned, "https://checkout.stripe.com/c/pay/trial-fixture");
  globalThis.fetch = async () => response({ url: "https://example.test/not-stripe" });
  assigned = undefined;
  await button(view(harness), "Open 7-Day Access Checkout →").props.onClick();
  assert.equal(assigned, undefined);
  assert.match(text(view(harness)), /valid Stripe checkout link was not returned/);
  harness.unmount();
});

test("report network failure does not invent a cleared result and retains the disclosure", async () => {
  globalThis.fetch = async (url) => {
    if (url.endsWith("/preview")) return response(preview);
    throw new Error("offline");
  };
  const harness = page();
  button(await submitPreview(harness), "View full report →").props.onClick();
  await new Promise((done) => setImmediate(done));
  const value = text(view(harness));
  assert.match(value, /Report unavailable/);
  assertScope(value);
  assert.equal(value.includes("Configured Consistency Checks Passed"), false);
  harness.unmount();
});

test("App renders the concise legal footer across product and legal views", () => {
  for (const url of ["/", "/?tab=clearcheck", "/?tab=billing", "/privacy", "/terms"]) {
    globalThis.window = ownerBrowser(url);
    const harness = componentHarness(App);
    const tree = view(harness);
    const footer = walk(tree, (node) => node.type === "footer");
    assert.ok(text(footer).includes("© 2026 Aspects Media Group LLC"));
    assert.ok(text(footer).includes("not legal, financial, tax, or credit-repair advice"));
    assert.ok(walk(footer, (node) => node.type === "a" && node.props?.href === "/privacy"));
    assert.ok(walk(footer, (node) => node.type === "a" && node.props?.href === "/terms"));
    harness.unmount();
  }
});

test("metadata and modified consumer copy contain neither the forbidden adjective nor old signed-Check-ID claims", async () => {
  const files = ["index.html", "public/manifest.webmanifest", "src/App.jsx", "src/pages/LandingPage.jsx", "src/pages/ClearCheckPage.jsx", "src/components/ResultPanel.jsx", "src/components/ClearCheckDisclosures.jsx"];
  for (const file of files) {
    const source = await readFile(file, "utf8");
    assert.equal(source.toLowerCase().includes(["sov", "ereign"].join("")), false, file);
    assert.equal(source.includes("Cryptographically signed audit receipt"), false, file);
    assert.equal(source.includes("Only your SHA-256 verification digest"), false, file);
  }
  const home = getPageMetadata("/");
  assert.equal(home.title, "Verify AI-Initiated Payments | EricScott.ai");
  assert.match(home.description, /synthetic payment-policy demo/);
  assert.match(getPageMetadata("/products/clearcheck").description, /fixed rules/);
});
