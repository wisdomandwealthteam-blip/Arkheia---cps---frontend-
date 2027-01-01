import test from "node:test";
import assert from "node:assert/strict";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";
import { PAYMENT_CASES, SIMULATION_NOTICE } from "../src/utils/paymentCases.js";

const INQUIRY_RECEIPT = { status: "received", inquiry_id: "inq_" + "a".repeat(32) };

const components = await loadComponents(`
  export { default as LandingPage } from "./src/pages/LandingPage.jsx";
  export { default as PaymentPolicyDemo, PilotInquiryForm } from "./src/components/PaymentPolicyDemo.jsx";
  export { ProofPage, PilotsPage, DocsPage } from "./src/pages/PublicPages.jsx";
  export { ProductsPage } from "./src/pages/ProductPages.jsx";
`);
const { App, API_BASE_URL } = components;
const preventDefault = () => {};
const all = (tree, predicate) => {
  const matches = [];
  walk(tree, (node) => { if (predicate(node)) matches.push(node); return false; });
  return matches;
};
const link = (tree, href) => walk(tree, (node) => node.type === "a" && node.props.href === href);
const primary = (tree) => walk(tree, (node) => node.type === "nav" && node.props["aria-label"] === "Primary navigation");
const mobile = (tree) => walk(tree, (node) => node.type === "nav" && node.props.id === "mobile-menu");
const form = (tree) => walk(tree, (node) => node.type === "form");
const field = (tree, id) => walk(tree, (node) => node.type === "input" && node.props.id === id);
const rows = (tree) => Object.fromEntries(all(tree, (node) => node.type === "dt").map((node, index) => [text(node), text(all(tree, (node) => node.type === "dd")[index])]));

// Expand inside the harness render, not afterward: nested hook components must
// share the render cursor so inquiry form state survives the next render.
function rendered(Component, props = {}) {
  return componentHarness(() => expand({ type: Component, props }));
}
function appAt(path = "/") {
  globalThis.window = mockBrowser(path);
  const harness = componentHarness(App);
  harness.render();
  return harness;
}
function click(anchor, overrides = {}) {
  let prevented = false;
  anchor.props.onClick({ button: 0, preventDefault() { prevented = true; }, ...overrides });
  return prevented;
}
function fill(harness) {
  for (const [id, value] of [
    ["pilot-inquiry-name", "Sample Buyer"],
    ["pilot-inquiry-email", "buyer@example.test"],
    ["pilot-inquiry-workflow", "Vendor payouts over $5,000"],
    ["pilot-inquiry-prevent", "Out-of-policy transfers"],
  ]) {
    field(harness.tree, id).props.onChange({ target: { value } });
    harness.render();
  }
}

test.beforeEach(() => { globalThis.window = mockBrowser("/"); });

for (const [path, componentName] of [
  ["/products", "ProductsPage"],
  ["/products/arkheia", "ArkheiaProductPage"],
  ["/products/clearcheck", "ClearCheckProductPage"],
  ["/products/musicguard", "MusicGuardProductPage"],
  ["/products/edgeverify", "EdgeVerifyProductPage"],
  ["/pilot", "PilotsPage"],
  ["/signin", null],
]) {
  test(`${path} directly loads and refreshes its dedicated buyer view, including slash normalization`, () => {
    for (const suffix of ["", "/"]) {
      const app = appAt(`${path}${suffix}?campaign=buyer#detail`);
      const assertView = (tree) => {
        if (componentName) assert.ok(walk(tree, (node) => node.type?.name === componentName));
        else assert.equal(text(walk(tree, (node) => node.type === "h1")), "Sign in / account tools");
        assert.equal(walk(tree, (node) => node.type?.name === "LandingPage"), null);
      };
      assertView(app.tree);
      assert.equal(window.location.pathname, path);
      assert.equal(window.location.search, "?campaign=buyer");
      assert.equal(window.location.hash, "#detail");
      app.unmount();
      const refresh = componentHarness(App);
      assertView(refresh.render()); refresh.unmount();
    }
  });
}

test("header primary order is Products, Proof, Docs, Sign in summary, then the paid-pilot anchor", () => {
  const app = appAt();
  const nav = primary(app.tree);
  const entries = nav.props.children.flat().filter(Boolean);
  assert.deepEqual(entries.map((node) => node.type === "details" ? text(walk(node, (item) => item.type === "summary")) : text(node)), ["Products", "Proof", "Docs", "Sign in", "Discuss a paid pilot"]);
  assert.deepEqual(entries.filter((node) => node.type === "a").map((node) => node.props.href), ["/products", "/proof", "/docs", "/pilot"]);
  assert.ok(link(app.tree, "/"));
  const account = walk(nav, (node) => node.type === "details");
  assert.deepEqual(all(account, (node) => node.type === "a").map((node) => node.props.href), ["/signin", "/dashboard", "/billing", "/portal", "/orders"]);
  for (const href of ["/clearcheck", "/auto", "/housing", "/sandbox", "/developer", "/governance"]) assert.equal(link(nav, href), null, href);
  app.unmount();
});

test("buyer header anchors and browser back/forward restore view and aria-current without growing history", () => {
  const app = appAt("/?campaign=buyer#detail");
  for (const [href, componentName] of [["/products", "ProductsPage"], ["/proof", "ProofPage"], ["/docs", "DocsPage"], ["/pilot", "PilotsPage"]]) {
    assert.equal(click(link(primary(app.tree), href)), true);
    app.render();
    assert.equal(window.location.pathname, href);
    assert.equal(link(primary(app.tree), href).props["aria-current"], "page");
    assert.ok(walk(app.tree, (node) => node.type?.name === componentName));
  }
  assert.equal(window.history.length, 5);
  for (const [operation, href, name] of [["back", "/docs", "DocsPage"], ["back", "/proof", "ProofPage"], ["forward", "/docs", "DocsPage"], ["forward", "/pilot", "PilotsPage"]]) {
    window.history[operation](); app.render();
    assert.equal(window.location.pathname, href);
    assert.ok(walk(app.tree, (node) => node.type?.name === name));
    assert.equal(link(primary(app.tree), href).props["aria-current"], "page");
  }
  assert.equal(window.history.length, 5);
  assert.equal(window.location.search, "?campaign=buyer");
  assert.equal(window.location.hash, "#detail");
  app.unmount();
  assert.equal(window.listenerCount, 0);
});

test("mobile menu opens and closes, and ordinary navigation closes it after following a real anchor", () => {
  const app = appAt();
  let menu = button(app.tree, "Menu");
  assert.equal(menu.props["aria-expanded"], false);
  assert.equal(menu.props["aria-controls"], "mobile-menu");
  assert.equal(mobile(app.tree), null);
  menu.props.onClick(); app.render();
  assert.equal(button(app.tree, "Menu").props["aria-expanded"], true);
  assert.deepEqual(all(mobile(app.tree), (node) => node.type === "a").map((node) => [text(node), node.props.href]), [["Products", "/products"], ["Proof", "/proof"], ["Docs", "/docs"], ["Sign in", "/signin"], ["Discuss a paid pilot", "/pilot"]]);
  button(app.tree, "Menu").props.onClick(); app.render();
  assert.equal(mobile(app.tree), null);
  button(app.tree, "Menu").props.onClick(); app.render();
  assert.equal(click(link(mobile(app.tree), "/products")), true); app.render();
  assert.equal(window.location.pathname, "/products");
  assert.equal(mobile(app.tree), null);
  assert.equal(button(app.tree, "Menu").props["aria-expanded"], false);
  app.unmount();
});

test("modified, middle, and prevented header clicks preserve native navigation semantics and menu state", () => {
  const app = appAt();
  button(app.tree, "Menu").props.onClick(); app.render();
  for (const modification of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { button: 2 }, { defaultPrevented: true }]) {
    assert.equal(click(link(mobile(app.tree), "/products"), modification), false);
    app.render();
    assert.equal(window.location.pathname, "/");
    assert.equal(window.history.length, 1);
    assert.ok(mobile(app.tree));
    assert.equal(link(mobile(app.tree), "/products").props.href, "/products");
  }
  app.unmount();
});

test("Escape closes the mobile menu and any open account disclosure", () => {
  const app = appAt();
  button(app.tree, "Menu").props.onClick(); app.render();
  const focused = [];
  const account = { open: true, querySelector(selector) { assert.equal(selector, "summary"); return { focus() { focused.push("account"); } }; } };
  const header = walk(app.tree, (node) => node.type === "header");
  header.props.onKeyDown({ key: "Tab", currentTarget: { querySelectorAll() { throw new Error("unrelated key must not close disclosures"); } } });
  app.render(); assert.ok(mobile(app.tree));
  header.props.onKeyDown({ key: "Escape", currentTarget: {
    querySelector(selector) { assert.equal(selector, '[aria-controls="mobile-menu"]'); return { focus() { focused.push("menu"); } }; },
    querySelectorAll(selector) { assert.equal(selector, "details[open]"); return [account]; },
  } });
  app.render();
  assert.equal(account.open, false);
  assert.deepEqual(focused, ["menu", "account"]);
  assert.equal(mobile(app.tree), null);
  app.unmount();
});

test("Products and Docs group legacy tools behind real, correctly labeled destination anchors", () => {
  for (const [Component, expected] of [
    [components.ProductsPage, [
      ["/products/arkheia", /Explore ARKHEIA/], ["/products/clearcheck", /ClearCheck/], ["/products/musicguard", /MusicGuard/], ["/products/edgeverify", /EdgeVerify/],
      ["/sandbox", /Sandbox demo \/ reference/], ["/settlement", /SettlementCheck reference/], ["/governance", /GovernanceCheck reference/], ["/custody", /CustodyCheck reference/], ["/auto", /illustrative/], ["/housing", /illustrative/],
    ]],
    [components.DocsPage, [["/developer", /Developer/], ["/sandbox", /Sandbox/], ["/settlement", /reference/], ["/governance", /reference/], ["/custody", /reference/], ["/provenance", /technical/], ["/edge", /experimental/], ["/auto", /Illustrative/], ["/housing", /Illustrative/]]],
  ]) {
    const page = rendered(Component); page.render();
    for (const [href, label] of expected) assert.ok(all(page.tree, (node) => node.type === "a" && node.props.href === href).some((node) => label.test(text(node))), href);
    page.unmount();
  }
});

test("shared footer keeps contact, legal, docs, account and industry destinations on every buyer route", () => {
  for (const path of ["/", "/products", "/proof", "/pilot", "/docs", "/signin"]) {
    const app = appAt(path);
    const footer = walk(app.tree, (node) => node.type === "footer");
    const nav = walk(footer, (node) => node.type === "nav" && node.props["aria-label"] === "Contact and legal");
    assert.deepEqual(all(nav, (node) => node.type === "a").map((node) => [text(node), node.props.href]), [["Contact", "/connect"], ["Privacy", "/privacy"], ["Terms", "/terms"], ["Docs", "/docs"], ["Sign in", "/signin"]]);
    assert.ok(link(footer, "/industries/ai-governance"));
    assert.ok(link(footer, "/industries/devops"));
    assert.match(text(footer), /not legal, financial, tax, or credit-repair advice/);
    app.unmount();
  }
});

test("homepage uses a responsive two-column hero then workflow, proof, compact pilot, and other tools", () => {
  const page = rendered(components.LandingPage); page.render();
  const sections = page.tree.props.children;
  assert.equal(sections.length, 5);
  assert.match(sections[0].props.className, /buyer-hero/);
  assert.ok(sections[0].props.className.includes("lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"));
  assert.match(sections[0].props.className, /min-w-0/);
  assert.equal(text(walk(sections[0], (node) => node.type === "h1")), "Verify AI-initiated payments before money moves.");
  assert.ok(walk(sections[0], (node) => node.props?.id === "payment-demo"));
  const actions = all(sections[0], (node) => node.type === "a");
  assert.deepEqual(actions.slice(0, 2).map((node) => [text(node), node.props.href]), [["Try the payment demo", "/#payment-demo"], ["Discuss a paid pilot", "/pilot"]]);
  assert.match(actions[0].props.className, /buyer-primary/);
  assert.match(actions[1].props.className, /buyer-secondary/);
  assert.equal(sections[1].props["aria-labelledby"], "how-it-fits-heading");
  assert.deepEqual(all(sections[1], (node) => node.type === "h3").map(text), ["Your workflow proposes", "ARKHEIA checks the rule", "Your system decides what happens next."]);
  assert.equal(sections[2].props["aria-labelledby"], "sample-proof-heading");
  assert.equal(sections[3].props.id, "paid-pilot");
  assert.ok(link(sections[3], "/pilot"));
  assert.equal(form(sections[3]), null);
  assert.equal(sections[4].props["aria-label"], "Other verification tools");
  assert.ok(link(sections[4], "/products"));
  assert.equal(form(page.tree), null);
  page.unmount();
});

test("demo displays all three exact decisions and reasons with stable amount and accessible selection status", () => {
  const page = rendered(components.PaymentPolicyDemo); page.render();
  for (const record of PAYMENT_CASES) {
    button(page.tree, record.rule).props.onClick(); page.render();
    const result = walk(page.tree, (node) => node.props?.id === "payment-demo-result");
    assert.deepEqual(rows(result), { Rule: record.rule, Decision: record.decision, Reason: record.reason });
    assert.equal(result.props.role, "status");
    assert.equal(result.props["aria-live"], "polite");
    assert.equal(result.props["aria-atomic"], "true");
    for (const candidate of PAYMENT_CASES) assert.equal(button(page.tree, candidate.rule).props["aria-pressed"], candidate.ruleId === record.ruleId);
    assert.equal(button(page.tree, record.rule).props["aria-controls"], "payment-demo-result");
    assert.equal(all(page.tree, (node) => node.type === "p" && text(node) === "$12,500").length, 1);
    assert.ok(link(page.tree, "/proof#sample-record"));
    assert.ok(button(page.tree, "Download sample proof"));
    assert.equal(all(page.tree, (node) => node.type === "a" && node.props.href.startsWith("mailto:")).length, 0);
    assert.ok(text(page.tree).includes(SIMULATION_NOTICE));
  }
  page.unmount();
});

test("homepage, Proof, and Docs present the same three shared non-authorizing payment records", () => {
  const home = rendered(components.LandingPage); home.render();
  const proof = rendered(components.ProofPage); proof.render();
  const docs = rendered(components.DocsPage); docs.render();
  const sample = walk(proof.tree, (node) => node.props?.id === "sample-record");
  const records = all(sample, (node) => node.type === "article");
  assert.equal(records.length, 3);
  for (const [index, record] of PAYMENT_CASES.entries()) {
    const actual = rows(records[index]);
    assert.deepEqual(actual, { "Proposed amount": record.proposedAmount, Rule: record.rule, Policy: record.policy, "Check status": record.checkStatus, Decision: record.decision, Reason: record.reason });
    assert.ok(text(records[index]).includes(record.caseId));
    assert.ok(text(records[index]).includes("Demo Only"));
    assert.ok(text(records[index]).includes(SIMULATION_NOTICE));
  }
  const homeRecord = walk(home.tree, (node) => node.type === "article" && node.props["aria-label"] === "CASE-01 sample decision record");
  assert.deepEqual(rows(homeRecord), rows(records[0]));
  assert.ok(link(home.tree, "/proof"));
  assert.ok(link(sample, "/#payment-demo"));
  const response = walk(docs.tree, (node) => node.props?.id === "sample-responses");
  const payload = JSON.parse(text(walk(response, (node) => node.type === "pre")));
  assert.deepEqual(payload.sample_cases, PAYMENT_CASES);
  assert.equal(payload.settlement_authorized, false);
  assert.equal(payload.status, "DEMO_ONLY_NON_AUTHORIZING");
  for (const page of [home, proof, docs]) page.unmount();
});

test("pilot route has one reused inquiry form with name after scope and no old mailto preparation controls", () => {
  const app = appAt("/pilot");
  const route = walk(app.tree, (node) => node.type?.name === "PilotsPage");
  const page = rendered(route.type, route.props); page.render();
  assert.equal(all(page.tree, (node) => node.type === "form").length, 1);
  assert.equal(form(page.tree).props["aria-label"], "Pilot inquiry");
  assert.deepEqual(all(page.tree, (node) => node.type === "label" && node.props.htmlFor).map((node) => [node.props.htmlFor, text(node)]), [
    ["pilot-inquiry-name", "Name"],
    ["pilot-inquiry-email", "Work email"],
    ["pilot-inquiry-workflow", "Which workflow do you want to test?"],
    ["pilot-inquiry-prevent", "What failure are you trying to prevent?"],
  ]);
  const value = text(page.tree);
  assert.ok(value.indexOf("30-day design-pilot plan") < value.indexOf("Work email"));
  assert.ok(value.indexOf("Don’t include account numbers or client data.") < value.indexOf("Send pilot inquiry"));
  assert.equal(walk(page.tree, (node) => node.props?.id === "pilot-lane" || node.props?.id === "pilot-scope"), null);
  assert.ok(all(page.tree, (node) => node.type === "a").some((node) => node.props.href.startsWith("mailto:admin@aspectsmediagroup.com?subject=")));
  page.unmount(); app.unmount();
});

test("pending pilot submission disables all buyer fields and submit, rejects duplicates, then confirms without email echo", async () => {
  const originalFetch = globalThis.fetch;
  let resolve;
  let calls = 0;
  globalThis.fetch = () => { calls++; return new Promise((done) => { resolve = done; }); };
  const page = rendered(components.PilotsPage); page.render(); fill(page);
  try {
    assert.equal(text(page.tree).includes("We received your pilot inquiry."), false);
    const pending = form(page.tree).props.onSubmit({ preventDefault }); page.render();
    assert.equal(form(page.tree).props["aria-busy"], true);
    assert.equal(button(page.tree, "Sending…").props.disabled, true);
    for (const id of ["pilot-inquiry-name", "pilot-inquiry-email", "pilot-inquiry-workflow", "pilot-inquiry-prevent"]) assert.equal(field(page.tree, id).props.disabled, true, id);
    await new Promise((resolve) => setImmediate(resolve));
    await form(page.tree).props.onSubmit({ preventDefault });
    assert.equal(calls, 1);
    assert.equal(text(page.tree).includes("We received your pilot inquiry."), false);
    resolve({ ok: true, status: 201, json: async () => INQUIRY_RECEIPT }); await pending; page.render();
    assert.equal(form(page.tree), null);
    assert.equal(text(walk(page.tree, (node) => node.props?.role === "status")), "We received your pilot inquiry.");
    assert.equal(text(page.tree).includes("buyer@example.test"), false);
  } finally { page.unmount(); globalThis.fetch = originalFetch; }
});

for (const failure of ["http", "network"]) {
  test(`${failure} inquiry failure retains field values and direct email, then a real retry can succeed`, async () => {
    const originalFetch = globalThis.fetch;
    const calls = [];
    let succeed = false;
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      if (!succeed && failure === "network") throw new Error("offline");
      return { ok: succeed, status: succeed ? 201 : 503, json: async () => succeed ? INQUIRY_RECEIPT : { detail: "Unavailable" } };
    };
    const page = rendered(components.PilotsPage); page.render(); fill(page);
    try {
      await form(page.tree).props.onSubmit({ preventDefault }); page.render();
      assert.equal(text(page.tree).includes("We received your pilot inquiry."), false);
      assert.equal(form(page.tree).props["aria-busy"], false);
      assert.equal(button(page.tree, "Send pilot inquiry").props.disabled, false);
      const alert = walk(page.tree, (node) => node.props?.role === "alert");
      assert.match(text(alert), /Delivery could not be confirmed/);
      const directEmail = walk(alert, (node) => node.type === "a" && text(node) === "Email Eric directly");
      assert.match(directEmail.props.href, /^mailto:admin@aspectsmediagroup\.com\?subject=/);
      for (const [id, value] of [["pilot-inquiry-name", "Sample Buyer"], ["pilot-inquiry-email", "buyer@example.test"], ["pilot-inquiry-workflow", "Vendor payouts over $5,000"], ["pilot-inquiry-prevent", "Out-of-policy transfers"]]) {
        assert.equal(field(page.tree, id).props.value, value);
        assert.equal(field(page.tree, id).props.disabled, false);
      }
      succeed = true;
      await form(page.tree).props.onSubmit({ preventDefault }); page.render();
      assert.equal(calls.length, 2);
      assert.equal(calls[0].options.body, calls[1].options.body);
      assert.equal(calls[1].url, `${API_BASE_URL}/api/pilot/inquiries`);
      assert.equal(calls[1].options.method, "POST");
      assert.equal(JSON.parse(calls[1].options.body).work_email, "buyer@example.test");
      assert.equal(form(page.tree), null);
      assert.equal(text(walk(page.tree, (node) => node.props?.role === "status")), "We received your pilot inquiry.");
    } finally { page.unmount(); globalThis.fetch = originalFetch; }
  });
}

function bubbleLink(app, href, overrides = {}) {
  let prevented = false;
  const anchor = { getAttribute: () => href, hasAttribute: () => false, target: "" };
  app.tree.props.onClick({
    button: 0, defaultPrevented: false,
    target: { closest: () => anchor }, currentTarget: { contains: () => true },
    preventDefault() { prevented = true; }, ...overrides,
  });
  return prevented;
}

test("directory tool links preserve the dashboard's existing in-memory evaluation history", () => {
  const app = appAt("/auto?campaign=buyer");
  const entry = { type: "auto", input: { synthetic: true }, output: { risk_tier: "low", risk_score: 10 } };
  walk(app.tree, (node) => node.type?.name === "AutoRiskPage").props.onResult(entry);
  app.render();
  click(link(primary(app.tree), "/products")); app.render();
  const products = rendered(components.ProductsPage); products.render();
  assert.ok(link(products.tree, "/housing"));
  assert.equal(bubbleLink(app, link(products.tree, "/housing").props.href), true);
  app.render();
  assert.equal(window.location.pathname, "/housing");
  assert.ok(walk(app.tree, (node) => node.type?.name === "HousingRiskPage"));
  click(link(primary(app.tree), "/dashboard")); app.render();
  assert.deepEqual(walk(app.tree, (node) => node.type?.name === "DashboardPage").props.history, [entry]);
  assert.equal(window.location.search, "?campaign=buyer");
  window.history.back(); app.render();
  assert.equal(window.location.pathname, "/housing");
  window.history.forward(); app.render();
  assert.deepEqual(walk(app.tree, (node) => node.type?.name === "DashboardPage").props.history, [entry]);
  products.unmount(); app.unmount();
});

test("delegated internal links leave fragments, standalone pages, downloads and modified clicks native", () => {
  const app = appAt("/products");
  for (const href of ["#recording-example", "/#payment-demo", "/docs#architecture", "/connect", "/harmony.html", "https://example.test/", "mailto:admin@aspectsmediagroup.com", "//example.test", "/missing", "/auto?custom=true"]) {
    assert.equal(bubbleLink(app, href), false, href);
  }
  for (const override of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) assert.equal(bubbleLink(app, "/housing", override), false);
  for (const anchor of [{ getAttribute: () => "/housing", hasAttribute: () => true, target: "" }, { getAttribute: () => "/housing", hasAttribute: () => false, target: "_blank" }]) assert.equal(bubbleLink(app, "/housing", { target: { closest: () => anchor } }), false);
  assert.equal(window.location.pathname, "/products");
  assert.equal(window.history.length, 1);
  app.unmount();
});

test("a direct link to a page section scrolls there once the page has rendered", () => {
  const scrolled = [];
  const open = (path) => {
    globalThis.window = mockBrowser(path);
    window.document = { getElementById: (id) => id === "grid-harness" ? { scrollIntoView: () => scrolled.push(id) } : null };
    const app = componentHarness(App);
    app.render(); app.render(); app.unmount();
  };
  open("/proof#grid-harness");
  assert.deepEqual(scrolled, ["grid-harness"]);
  open("/proof"); open("/proof#missing");
  assert.deepEqual(scrolled, ["grid-harness"]);
});
