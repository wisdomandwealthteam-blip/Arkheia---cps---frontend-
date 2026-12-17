import test from "node:test";
import assert from "node:assert/strict";
import { componentHarness, expand, loadComponents, text, walk } from "./helpers/componentHarness.js";
import { VERIFICATION_GATES } from "../src/utils/verificationGates.js";
import { evaluatePaymentDemo } from "../src/utils/paymentDemo.js";

const {
  ProductsPage, ArkheiaProductPage, ClearCheckProductPage, MusicGuardProductPage,
  EdgeVerifyProductPage, ClearCheckPage, InstitutionalGateSelector, PaymentPolicyDemo,
} = await loadComponents(`
  export * from "./src/pages/ProductPages.jsx";
  export { default as ClearCheckPage } from "./src/pages/ClearCheckPage.jsx";
  export { InstitutionalGateSelector } from "./src/pages/LandingPage.jsx";
  export { default as PaymentPolicyDemo } from "./src/components/PaymentPolicyDemo.jsx";
`);

const SECTION_ORDER = ["Who it’s for", "What it checks", "Example", "What it does not do", "One next step"];
const PRODUCT_PAGES = [
  [ArkheiaProductPage, "ARKHEIA 7™"],
  [ClearCheckProductPage, "ClearCheck™"],
  [MusicGuardProductPage, "MusicGuard™"],
  [EdgeVerifyProductPage, "EdgeVerify™"],
];

function all(tree, predicate) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap((node) => all(node, predicate));
  return [...(predicate(tree) ? [tree] : []), ...all(tree.props?.children, predicate)];
}

// expand executes nested hooks on the same adapter. Keep the existing intake
// opaque for public-copy assertions and inspect its identity/props in the raw tree.
function withoutIntake(tree) {
  if (Array.isArray(tree)) return tree.map(withoutIntake);
  if (!tree || typeof tree !== "object") return tree;
  if (tree.type === ClearCheckPage) return { type: "existing-clearcheck-intake", props: {} };
  return { ...tree, props: { ...tree.props, children: withoutIntake(tree.props?.children) } };
}

function publicView(Component, props = {}) {
  const page = componentHarness(Component, props);
  try { return expand(withoutIntake(page.render())); }
  finally { page.unmount(); }
}

function section(tree, title) {
  return walk(tree, (node) => node.type === "section" &&
    all(node, (child) => child.type === "h2").some((heading) => text(heading) === title));
}

function link(tree, label) {
  return walk(tree, (node) => node.type === "a" && text(node) === label);
}

for (const [Component, title] of PRODUCT_PAGES) {
  test(`${title} has the exact five ordered, named public sections`, () => {
    const tree = publicView(Component);
    assert.deepEqual(all(tree, (node) => node.type === "h1").map(text), [title]);
    assert.deepEqual(all(tree, (node) => node.type === "h2").map(text), SECTION_ORDER);
    assert.equal(link(tree, "All products").props.href, "/products");
    for (const heading of SECTION_ORDER) {
      const region = section(tree, heading);
      assert.ok(region, heading);
      assert.ok(text(region).length > heading.length + 30, `${heading} has substantive content`);
      const headingId = region.props["aria-labelledby"];
      assert.ok(walk(region, (node) => node.type === "h2" && node.props.id === headingId));
    }
    const ids = all(tree, (node) => typeof node.props?.id === "string").map((node) => node.props.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const action of all(tree, (node) => node.type === "a")) {
      assert.ok(text(action).trim());
      assert.match(action.props.href, /^(?:\/|#[a-z])/);
      assert.match(action.props.className, /focus-ring/);
      if (action.props.href.startsWith("#")) {
        assert.equal(all(tree, (node) => node.props.id === action.props.href.slice(1)).length, 1);
      }
    }
  });
}

test("directory leads with ARKHEIA 7, then names all tools and links to their intended pages", () => {
  const tree = publicView(ProductsPage);
  assert.deepEqual(all(tree, (node) => node.type === "h1").map(text), ["Products"]);
  assert.deepEqual(all(tree, (node) => node.type === "h2").map(text), ["ARKHEIA 7™", "More verification tools"]);
  const anchors = all(tree, (node) => node.type === "a");
  assert.equal(anchors[0].props.href, "/products/arkheia");
  const more = section(tree, "More verification tools");
  const cards = all(more, (node) => node.type === "article");
  assert.deepEqual(cards.map((card) => text(walk(card, (node) => node.type === "h3"))), [
    "ClearCheck™", "MusicGuard™", "EdgeVerify™", "Sandbox", "SettlementCheck™",
    "GovernanceCheck™", "CustodyCheck™", "ARKHEIA Grid Harness (v1.0)", "Auto", "Housing",
  ]);
  assert.deepEqual(cards.map((card) => walk(card, (node) => node.type === "a").props.href), [
    "/products/clearcheck", "/products/musicguard", "/products/edgeverify", "/sandbox",
    "/settlement", "/governance", "/custody",
    "https://github.com/wisdomandwealthteam-blip/ARKHEIA--CPS--/blob/main/VERSION.md", "/auto", "/housing",
  ]);
  assert.match(text(cards[1]), /technical name: ProvenanceCheck/);
  for (const card of cards.slice(3, 7)) assert.match(text(card), /(?:[Dd]emo|[Tt]echnical) \/ reference/);
  const harnessCard = cards[7];
  assert.equal(text(walk(harnessCard, (node) => node.type === "p")), "TECHNICAL / REFERENCE");
  assert.ok(text(harnessCard).includes("Hardened checkpoint verification with authenticated audit checkpoints, signature-to-lineage binding, monotonic lease/replay guards, and seven adversarial red-team scenario proofs. Merged to univ_engine main (7e5e084) with passing Rust CI on 1.85.0 and stable. (In-memory proof validation.)"));
  const milestone = link(harnessCard, "View verification milestone");
  assert.equal(milestone.props.target, "_blank");
  assert.equal(milestone.props.rel, "noopener noreferrer");
  for (const card of cards.slice(8)) assert.match(text(card), /Illustrative evaluator/);
  assert.match(text(section(tree, "ARKHEIA 7™")), /not a ready-made guarantee across all systems/);
});

test("ARKHEIA describes a proposed integration and the real synthetic payment sample, not universal enforcement", () => {
  const tree = publicView(ArkheiaProductPage);
  assert.match(text(tree), /proposed integration/);
  const checks = text(section(tree, "What it checks"));
  assert.match(checks, /separately scoped integration/);
  assert.match(checks, /identity and signing trust/);
  assert.match(checks, /denial, timeout, and receipt handling/);
  const sample = evaluatePaymentDemo("limit-10000");
  const example = text(section(tree, "Example"));
  for (const value of [sample.proposedAction, sample.activeRule, sample.reason, "HELD (Simulated)"]) {
    assert.ok(example.includes(value), value);
  }
  assert.match(example, /no live money moves/);
  assert.match(example, /does not authorize settlement/);
  const limits = text(section(tree, "What it does not do"));
  assert.match(limits, /does not execute payments/);
  assert.match(limits, /not a ready-made all-system guarantee/);
  const next = section(tree, "One next step");
  assert.equal(link(next, "Try the payment demo").props.href, "/#payment-demo");
  for (const href of ["/proof", "/docs", "/pilot"]) assert.ok(walk(next, (node) => node.type === "a" && node.props.href === href));
  const demo = componentHarness(PaymentPolicyDemo);
  try { assert.ok(walk(demo.render(), (node) => node.props.id === "payment-demo")); }
  finally { demo.unmount(); }
});

test("ClearCheck mounts the exact existing component inside Example and forwards report-return props unchanged", () => {
  const initialCheckId = "chk_product_return_fixture";
  const onReportVerified = () => {};
  const page = componentHarness(ClearCheckProductPage, { initialCheckId, onReportVerified });
  try {
    const raw = page.render();
    const example = walk(raw, (node) => node.props.title === "Example");
    const intake = walk(example, (node) => node.props.id === "clearcheck-intake");
    assert.ok(intake);
    const components = all(raw, (node) => node.type === ClearCheckPage);
    assert.equal(components.length, 1);
    assert.equal(walk(intake, (node) => node.type === ClearCheckPage), components[0]);
    assert.equal(components[0].props.initialCheckId, initialCheckId);
    assert.equal(components[0].props.onReportVerified, onReportVerified);
    assert.equal(components[0].props.inputContext.type, InstitutionalGateSelector);
    assert.equal(components[0].props.inputContext.props.children, undefined);
    assert.equal(walk(raw, (node) => node.type === "form"), null, "wrapper does not recreate intake");
  } finally { page.unmount(); }
});

test("ClearCheck supports a fresh intake and keeps preview, privacy, and record-ID claims scoped", () => {
  const raw = componentHarness(ClearCheckProductPage);
  try {
    const child = walk(raw.render(), (node) => node.type === ClearCheckPage);
    assert.equal(child.props.initialCheckId, undefined);
    assert.equal(child.props.onReportVerified, undefined);
  } finally { raw.unmount(); }
  const tree = publicView(ClearCheckProductPage);
  const checks = text(section(tree, "What it checks"));
  assert.match(checks, /Account numbers are masked locally before submission/);
  assert.match(checks, /other entered consumer and account details are sent to the service/);
  const example = text(section(tree, "Example"));
  assert.match(example, /PAST_DUE_EXCEEDS_BALANCE/);
  assert.match(example, /not a customer outcome or legal conclusion/);
  const limits = text(section(tree, "What it does not do"));
  assert.match(limits, /does not prove creditor accuracy or account ownership/);
  assert.match(limits, /No findings does not establish/);
  assert.match(limits, /not a cryptographic signature or signed audit receipt/);
  assert.equal(link(section(tree, "One next step"), "Run a consistency preview").props.href, "#clearcheck-intake");
});

test("MusicGuard sample uses the exact supplied recording fields and integer splits, not fingerprint matching", () => {
  const tree = publicView(MusicGuardProductPage);
  const checks = section(tree, "What it checks");
  assert.deepEqual(all(checks, (node) => node.type === "code").map(text), VERIFICATION_GATES.provenance.fields.map(({ key }) => key));
  assert.match(text(checks), /Presence of the supplied/);
  assert.match(text(checks), /declaration must be true/);
  assert.match(text(checks), /does not collect or perform rights clearance/);
  assert.match(text(checks), /Integer splits_bps values must total exactly 10000/);
  const example = section(tree, "Example");
  const sample = JSON.parse(text(walk(example, (node) => node.type === "pre")));
  assert.deepEqual(Object.keys(sample), VERIFICATION_GATES.provenance.fields.map(({ key }) => key));
  assert.equal(typeof sample.isrc, "string");
  assert.match(sample.audio_fingerprint_sha256, /^[a-f0-9]{64}$/);
  assert.equal(sample.rights_cleared, true);
  assert.ok(sample.splits_bps.every(Number.isInteger));
  assert.equal(sample.splits_bps.reduce((sum, split) => sum + split, 0), 10000);
  assert.match(text(example), /illustrative PASS/);
  assert.match(text(example), /false rights declaration.*would produce HOLD/);
  const limits = text(section(tree, "What it does not do"));
  assert.match(limits, /does not establish ownership, clear rights, license music, or independently match audio fingerprints/);
  assert.match(limits, /not permission to distribute/);
  const next = section(tree, "One next step");
  assert.equal(link(next, "See a sample recording check").props.href, "#recording-example");
  assert.equal(link(next, "Open ProvenanceCheck — technical / reference tool").props.href, "/provenance");
});

test("EdgeVerify sample uses exact configured boolean keys and queue-hash presence with no physical guarantee", () => {
  const tree = publicView(EdgeVerifyProductPage);
  const checks = section(tree, "What it checks");
  assert.deepEqual(all(checks, (node) => node.type === "code").map(text), VERIFICATION_GATES.edge.fields.map(({ key }) => key));
  assert.match(text(checks), /boolean node_attestation_valid must be true/);
  assert.match(text(checks), /boolean telemetry_within_bounds must be true/);
  assert.match(text(checks), /offline_queue_hash field must be present/);
  const example = section(tree, "Example");
  const sample = JSON.parse(text(walk(example, (node) => node.type === "pre")));
  assert.deepEqual(Object.keys(sample), VERIFICATION_GATES.edge.fields.map(({ key }) => key));
  assert.equal(sample.node_attestation_valid, true);
  assert.equal(sample.telemetry_within_bounds, true);
  assert.match(sample.offline_queue_hash, /^[a-f0-9]{64}$/);
  assert.equal(Object.hasOwn(sample, "node_attested"), false);
  assert.match(text(example), /false flag or missing queue hash would produce HOLD/);
  const limits = text(section(tree, "What it does not do"));
  assert.match(limits, /does not independently authenticate physical hardware, sensors, or a site/);
  assert.match(limits, /not independent physical authentication or a physical or site-wide guarantee/);
  assert.match(limits, /PASS is limited to the configured supplied-field checks/);
  assert.doesNotMatch(text(tree), /sequence[- ]analysis|sequence verification|site-wide protection/i);
  const next = section(tree, "One next step");
  assert.equal(link(next, "See a sample edge verification").props.href, "#edge-example");
  assert.equal(link(next, "Open EdgeVerify — technical / reference tool").props.href, "/edge");
});

test("MusicGuard and EdgeVerify render static samples without automatic API requests or interactive technical panels", async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (...args) => { calls.push(args); throw new Error("Static product pages must not fetch"); };
  try {
    for (const Component of [MusicGuardProductPage, EdgeVerifyProductPage]) {
      const tree = publicView(Component);
      assert.match(text(section(tree, "Example")), /static sample makes no API request and generates no live receipt/);
      assert.equal(walk(tree, (node) => ["form", "button", "input", "audio"].includes(node.type)), null);
      assert.equal(all(tree, (node) => node.type === "pre").length, 1);
    }
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(calls, []);
  } finally { globalThis.fetch = previousFetch; }
});
