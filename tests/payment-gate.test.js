import test from "node:test";
import assert from "node:assert/strict";
import {
  DEMO_DISCLOSURE,
  PAYMENT_DEMO_RULES,
  buildDemoProof,
  downloadDemoProof,
  evaluatePaymentDemo,
} from "../src/utils/paymentDemo.js";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";

const components = await loadComponents(`
  export { default as LandingPage } from "./src/pages/LandingPage.jsx";
  export { default as ProvenanceCheckPage } from "./src/pages/ProvenanceCheckPage.jsx";
  export { default as EdgeVerifyPage } from "./src/pages/EdgeVerifyPage.jsx";
  export { PilotsPage, ProofPage } from "./src/pages/PublicPages.jsx";
  export { default as PaymentPolicyDemo, PaidPilotOffer } from "./src/components/PaymentPolicyDemo.jsx";
`);

const PILOT_CONTROL_SENTENCE =
  "The customer's workflow stays in control; no live money moves during the pilot.";

function ownerBrowser(path = "/") {
  const browser = mockBrowser(path);
  browser.localStorage.setItem("arkheia_clearcheck_owner_v1", "fixture_owner_" + "a".repeat(40));
  return browser;
}
test.beforeEach(() => { globalThis.window = ownerBrowser(); });

const view = (harness) => { harness.render(); return expand(harness.tree); };

test("payment demo evaluates the exact $12,500 proposal against each policy case", () => {
  assert.deepEqual(PAYMENT_DEMO_RULES.map((rule) => rule.label), ["$10,000 limit", "$13,000 limit", "Verifier unavailable"]);

  const held = evaluatePaymentDemo("limit-10000");
  assert.equal(held.decision, "HELD");
  assert.equal(held.reason, "Proposed $12,500.00 exceeds the $10,000.00 autonomous limit by $2,500.00 before the payout rail.");
  assert.match(held.proposedAction, /\$12,500\.00/);
  assert.match(held.proposedAction, /synthetic/i);

  const allowed = evaluatePaymentDemo("limit-13000");
  assert.equal(allowed.decision, "ALLOWED (Simulated)");
  assert.match(allowed.reason, /Proposed \$12,500\.00 is within the \$13,000\.00 limit\./);

  const failClosed = evaluatePaymentDemo("verifier-unavailable");
  assert.equal(failClosed.decision, "HELD / BLOCKED");
  assert.match(failClosed.reason, /fail-closed gate prevents execution when verification is unavailable/i);

  assert.throws(() => evaluatePaymentDemo("unknown-rule"));
});

test("every demo proof is marked non-authorizing and the download writes only that JSON", async () => {
  for (const rule of PAYMENT_DEMO_RULES) {
    const proof = buildDemoProof(rule.id);
    assert.equal(proof.status, "DEMO_ONLY_NON_AUTHORIZING");
    assert.equal(proof.settlement_authorized, false);
    assert.equal(proof.data_classification, "synthetic-sample");
  }

  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const createObjectURL = URL.createObjectURL;
  const revokeObjectURL = URL.revokeObjectURL;
  let blob;
  let clicked = false;
  let revoked;
  const anchor = { click() { clicked = true; } };
  globalThis.window = { setTimeout(fn) { fn(); } };
  globalThis.document = { createElement(tag) { assert.equal(tag, "a"); return anchor; } };
  URL.createObjectURL = (value) => { blob = value; return "blob:payment-demo"; };
  URL.revokeObjectURL = (value) => { revoked = value; };
  try {
    downloadDemoProof("limit-10000");
    assert.equal(clicked, true);
    assert.equal(anchor.download, "payment-demo-proof-limit-10000.json");
    assert.equal(blob.type, "application/json");
    const parsed = JSON.parse(await blob.text());
    assert.equal(parsed.status, "DEMO_ONLY_NON_AUTHORIZING");
    assert.equal(revoked, "blob:payment-demo");
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
});

test("demo component toggles all three cases, keeps the proof download and pilot link in every state, and discloses the simulation", () => {
  const harness = componentHarness(components.PaymentPolicyDemo);
  let tree = view(harness);
  const states = [
    ["$10,000 limit", "HELD"],
    ["$13,000 limit", "ALLOWED (Simulated)"],
    ["Verifier unavailable", "HELD / BLOCKED"],
  ];
  for (const [label, decision] of states) {
    button(tree, label).props.onClick();
    tree = view(harness);
    const value = text(tree);
    assert.ok(value.includes(decision), decision);
    assert.ok(button(tree, "Download sample proof"), label);
    const pilot = walk(tree, (node) => node.type === "a" && text(node) === "Discuss a paid pilot");
    assert.ok(pilot, label);
    assert.match(pilot.props.href, /^mailto:admin@aspectsmediagroup\.com\?subject=/);
    for (const cell of ["Proposed Action", "Active Rule", "Decision", "Reason"]) assert.ok(value.includes(cell), cell);
  }
  const value = text(tree);
  assert.ok(value.includes(DEMO_DISCLOSURE));
  assert.ok(value.includes("does not claim to read or parse invoices"));
  assert.ok(value.includes("no live money moves"));
  assert.ok(value.includes("does not authorize real-world settlement"));
  harness.unmount();
});

test("homepage leads with the payment headline, then the demo, with Try the demo as the first CTA", () => {
  const harness = componentHarness(components.LandingPage, { onEnter() {} });
  harness.render();
  const sections = harness.tree.props.children;
  const hero = sections[0];
  const headline = walk(hero, (node) => node.type === "h1");
  assert.equal(text(headline), "Verify AI-initiated payments before money moves.");
  const demoSection = sections[1];
  assert.ok(walk(demoSection, (node) => node.type?.name === "PaymentPolicyDemo"));
  assert.ok(walk(demoSection, (node) => node.type?.name === "PaidPilotOffer"));

  const heroLinks = [];
  walk(hero, (node) => { if (node.type === "a") heroLinks.push(node); return false; });
  assert.deepEqual(heroLinks.map(text), ["Try the demo", "Discuss a paid pilot"]);
  assert.equal(heroLinks[0].props.href, "#payment-demo");

  const value = text(expand(harness.tree));
  assert.ok(value.indexOf("Verify AI-initiated payments before money moves.") < value.indexOf("Test a proposed $12,500.00 payment"));
  assert.ok(value.indexOf("Try the demo") < value.indexOf("Discuss a paid pilot"));
  assert.ok(value.includes(PILOT_CONTROL_SENTENCE));
  harness.unmount();
});

for (const [name, Component] of [["landing", null], ["pilots page", "PilotsPage"]]) {
  test(`paid pilot offer on the ${name} states the agreed cases, metrics, parallel run, and report`, () => {
    const harness = Component
      ? componentHarness(components[Component])
      : componentHarness(components.PaidPilotOffer);
    const value = text(view(harness));
    assert.ok(value.includes("One workflow tested against cases you agree on before kickoff."));
    assert.ok(value.includes("Pre-kickoff success metrics defined before Day 1."));
    assert.ok(value.includes("30 days of parallel testing ($25,000 enterprise pilot)"));
    assert.ok(value.includes("sample decision"));
    assert.match(value, /go-no-go recommendation/);
    assert.ok(value.includes(PILOT_CONTROL_SENTENCE));
    harness.unmount();
  });
}

test("proof page separates demonstrable, documented, and integration-required evidence", () => {
  const harness = componentHarness(components.ProofPage);
  const value = text(view(harness));
  assert.ok(value.includes("Publicly demonstrable"));
  assert.ok(value.includes("Documented, not independently verified"));
  assert.ok(value.includes("Requires integration"));
  assert.ok(value.includes("sample downloadable receipt formats on ericscott.ai"));
  assert.ok(value.includes("not been audited by an independent third party"));
  assert.ok(value.includes("Live ERP/treasury/payout rail hooks"));
  harness.unmount();
});

test("MusicGuard page tells the verify-before-distribution story with both fictional tracks and a catalog pilot", () => {
  const harness = componentHarness(components.ProvenanceCheckPage);
  harness.render();
  const story = walk(harness.tree, (node) => node.type?.name === "MusicGuardDistributionStory");
  assert.ok(story);
  const value = text(expand(story));
  assert.ok(value.includes("Verify before distribution"));
  assert.ok(value.includes("Track-104 (Fictional)"));
  assert.ok(value.includes("100% verified splits"));
  assert.ok(value.includes("Track-209 (Fictional)"));
  assert.ok(value.includes("112%"));
  assert.match(value, /conflicting fingerprint/i);
  assert.ok(value.includes("30-day parallel catalog pilot"));
  harness.unmount();
});

test("EdgeVerify page tells the verify-before-sync story with both fictional nodes and an edge-sync pilot", () => {
  const page = components.EdgeVerifyPage({ apiKey: "key" });
  const story = walk(page, (node) => node.type?.name === "EdgeSyncStory");
  assert.ok(story);
  const value = text(expand(story));
  assert.ok(value.includes("Verify before sync"));
  assert.ok(value.includes("Node-07 (Fictional)"));
  assert.ok(value.includes("within-bounds telemetry"));
  assert.ok(value.includes("Node-19 (Fictional)"));
  assert.match(value, /broken state sequence/i);
  assert.match(value, /out-of-range delta/i);
  assert.ok(value.includes("30-day parallel edge-sync pilot"));
  assert.match(value, /quarantined/i);
});

test("navigation labels Auto and Housing explicitly as Illustrative", () => {
  const harness = componentHarness(components.App);
  harness.render();
  assert.ok(button(harness.tree, "Auto (Illustrative)"));
  assert.ok(button(harness.tree, "Housing (Illustrative)"));
  assert.equal(button(harness.tree, "Auto"), null);
  assert.equal(button(harness.tree, "Housing"), null);
  harness.unmount();
});
