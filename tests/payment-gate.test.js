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
  export { ProductsPage } from "./src/pages/ProductPages.jsx";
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

test("demo component toggles three presentation cases with a proof link, download, and simulation boundaries", () => {
  const harness = componentHarness(components.PaymentPolicyDemo);
  let tree = view(harness);
  for (const [label, decision, reason] of [
    ["$10,000 limit", "Held", "The proposed payment is $2,500 over the limit."],
    ["$13,000 limit", "Allowed (simulated)", "The proposed payment is within the limit."],
    ["Verifier unavailable", "Held", "The system couldn’t verify the payment against the rule."],
  ]) {
    button(tree, label).props.onClick();
    tree = view(harness);
    const result = walk(tree, (node) => node.props?.id === "payment-demo-result");
    const rows = result.props.children;
    assert.deepEqual(rows.map((row) => text(row.props.children[0])), ["Rule", "Decision", "Reason"]);
    assert.equal(text(rows[0].props.children[1]), label);
    assert.equal(text(rows[1].props.children[1]), decision);
    assert.equal(text(rows[2].props.children[1]), reason);
    assert.ok(text(tree).includes("$12,500"));
    assert.ok(button(tree, "Download sample proof"));
    assert.ok(walk(tree, (node) => node.type === "a" && node.props.href === "/proof#sample-record"));
    assert.equal(walk(tree, (node) => node.type === "a" && node.props.href?.startsWith("mailto:")), null);
  }
  assert.ok(text(tree).includes("Simulation. No invoice is scanned and no money moves."));
  assert.ok(text(tree).includes(DEMO_DISCLOSURE));
  assert.ok(text(tree).includes('"status": "DEMO_ONLY_NON_AUTHORIZING"'));
  harness.unmount();
});

test("homepage pairs the payment headline and demo in the hero, with the compact pilot offer below proof", () => {
  const harness = componentHarness(components.LandingPage);
  harness.render();
  const sections = harness.tree.props.children;
  const hero = sections[0];
  assert.equal(text(walk(hero, (node) => node.type === "h1")), "Verify AI-initiated payments before money moves.");
  assert.ok(walk(hero, (node) => node.type?.name === "PaymentPolicyDemo"));
  assert.equal(walk(hero, (node) => node.type?.name === "PaidPilotOffer"), null);
  const heroLinks = [];
  walk(hero, (node) => { if (node.type === "a") heroLinks.push(node); return false; });
  assert.deepEqual(heroLinks.map(text), ["Try the payment demo", "Discuss a paid pilot"]);
  assert.deepEqual(heroLinks.map((node) => node.props.href), ["/#payment-demo", "/pilot"]);
  assert.equal(sections[3].type.name, "PaidPilotOffer");
  assert.equal(sections[3].props.inquiry, false);
  const offer = componentHarness(components.PaidPilotOffer, sections[3].props);
  const offerTree = view(offer);
  assert.ok(text(offerTree).includes(PILOT_CONTROL_SENTENCE));
  assert.equal(walk(offerTree, (node) => node.type === "form"), null);
  assert.ok(walk(offerTree, (node) => node.type === "a" && node.props.href === "/pilot"));
  offer.unmount(); harness.unmount();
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

test("grouped Docs tools label Auto and Housing explicitly as Illustrative, outside primary navigation", () => {
  const harness = componentHarness(components.App);
  harness.render();
  const primary = walk(harness.tree, (node) => node.type === "nav" && node.props["aria-label"] === "Primary navigation");
  assert.equal(walk(primary, (node) => node.type === "a" && node.props.href === "/auto"), null);
  const docsLink = walk(primary, (node) => node.type === "a" && node.props.href === "/docs");
  docsLink.props.onClick({ button: 0, preventDefault() {} }); harness.render();
  const docs = walk(harness.tree, (node) => node.type?.name === "DocsPage");
  const docsHarness = componentHarness(docs.type, docs.props);
  const tree = expand(docsHarness.render());
  for (const [label, href] of [["Auto (Illustrative)", "/auto"], ["Housing (Illustrative)", "/housing"]]) {
    assert.ok(walk(tree, (node) => node.type === "a" && text(node) === label && node.props.href === href));
  }
  docsHarness.unmount(); harness.unmount();
});
