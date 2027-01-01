import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { getPageMetadata } from "../src/utils/pageMetadata.js";
import { ROUTES, syncTabHistory, tabFromLocation, tabUrl } from "../src/utils/navigation.js";
import { button, componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";
const { App, SandboxPage, DocsPage, ProofPage, PilotsPage, IndustryPage, NotFoundPage } = await loadComponents('export * from "./src/pages/PublicPages.jsx";');
const paths = {
  "/sandbox": ["sandbox", "SandboxPage", "Mandate Verification Sandbox"],
  "/docs": ["docs", "DocsPage", "API & Integration Documentation"],
  "/proof": ["proof", "ProofPage", "Proof & Verification"],
  "/pilots": ["pilots", "PilotsPage", "Design Pilots"],
  "/portal": ["portal", "BillingPage", "Customer Billing Portal"],
  "/orders": ["orders", "OrdersPage", "Your ClearCheck Orders"],
  "/industries/ai-governance": ["ai-governance", "IndustryPage", "AI Governance & Model-Output Review"],
  "/industries/devops": ["devops", "IndustryPage", "DevOps Execution Governance"],
};
for (const [path, [tab, componentName]] of Object.entries(paths)) {
  test(`${path} is a distinct deep link on direct load and refresh, not Overview`, () => {
    for (const suffix of ["", "/"]) {
      const browser = mockBrowser(`${path}${suffix}?campaign=one#detail`); globalThis.window = browser;
      assert.equal(tabFromLocation(browser.location), tab);
      assert.equal(tabUrl(browser.location, tab), `${path}?campaign=one#detail`);
      const app = componentHarness(App); app.render();
      const page = walk(app.tree, (node) => node.type?.name === componentName);
      assert.ok(page); assert.equal(walk(app.tree, (node) => node.type?.name === "LandingPage"), null);
      if (tab === "portal") assert.equal(page.props.portalOnly, true);
      if (tab === "ai-governance" || tab === "devops") assert.equal(page.props.industry, tab);
      assert.equal(window.location.pathname, path); app.unmount();
      const refreshed = componentHarness(App); refreshed.render();
      assert.ok(walk(refreshed.tree, (node) => node.type?.name === componentName)); refreshed.unmount();
    }
  });
}
test("all canonical route mappings round-trip and retain unrelated query/hash", () => {
  for (const [tab, path] of Object.entries(ROUTES)) {
    const location = new URL("https://frontend.test/unknown?campaign=x&session_id=cs_removed#detail");
    const result = tabUrl(location, tab); assert.equal(result, `${path}?campaign=x#detail`);
    assert.equal(tabFromLocation(new URL(result, location)), tab);
  }
});
test("unmatched paths including wildcard industries deliberately render Not Found, even with forged tab query", () => {
  for (const path of ["/industries/unknown", "/industries", "/docs/missing", "/missing", "/__proto__", "/constructor"]) {
    globalThis.window = mockBrowser(`${path}?tab=home`);
    assert.equal(tabFromLocation(window.location), "notfound");
    const app = componentHarness(App); app.render();
    assert.ok(walk(app.tree, (node) => node.type === NotFoundPage));
    assert.equal(window.location.pathname, path); app.unmount();
  }
});
test("public resource tab clicks and back/forward restore exact routes without growing history", () => {
  const browser = mockBrowser("/sandbox?campaign=one#detail"); globalThis.window = browser;
  const app = componentHarness(App); app.render();
  for (const [label, path] of [["Docs", "/docs"], ["Proof", "/proof"], ["Discuss a paid pilot", "/pilot"], ["Portal", "/portal"], ["Orders", "/orders"]]) {
    const anchor = walk(app.tree, (node) => node.type === "a" && text(node) === label && node.props.href === path && node.props.onClick);
    assert.ok(anchor, label); anchor.props.onClick({ button: 0, preventDefault() {} }); app.render(); assert.equal(window.location.pathname, path);
  }
  assert.equal(browser.history.length, 6);
  browser.history.back(); app.render(); assert.equal(window.location.pathname, "/portal");
  browser.history.forward(); app.render(); assert.equal(window.location.pathname, "/orders");
  assert.equal(browser.history.length, 6); assert.equal(window.location.search, "?campaign=one"); app.unmount();
});
test("docs, proof, pilots and industry pages have substantive distinct content and real actions", () => {
  for (const [Component, props, heading, expected] of [
    [DocsPage, {}, paths["/docs"][2], ["POST /api/clearcheck/session", "GET /api/clearcheck/orders", "Authorization Bearer", "15 seconds", "Production mandate requests"]],
    [ProofPage, {}, paths["/proof"][2], ["independent verification", "does not independently", "ClearCheck evidence is different", "univ_engine", "7e5e084", "Rust CI passing on 1.85.0 and stable", "seven adversarial red-team scenario proofs", "in-memory proof validation"]],
    [PilotsPage, {}, paths["/pilots"][2], ["30-day design-pilot plan", "scope sign-off", "Send pilot inquiry"]],
    [IndustryPage, { industry: "ai-governance" }, paths["/industries/ai-governance"][2], ["two-layer governance", "PASS means", "Open GovernanceCheck"]],
    [IndustryPage, { industry: "devops" }, paths["/industries/devops"][2], ["bounded deployment workflow", "wrong environment", "Try mandate scenarios"]],
  ]) {
    const page = componentHarness(Component, props); const content = expand(page.render());
    assert.ok(walk(content, (node) => node.type === "h1" && text(node) === heading));
    if (Component === ProofPage) assert.ok(walk(content, (node) => node.props.id === "grid-harness"));
    for (const phrase of expected) assert.ok(text(content).includes(phrase), phrase);
    assert.equal(text(content).includes("Catch Inconsistent Account Dates, Balances"), false);
    assert.ok(walk(content, (node) => node.type === "a" && typeof node.props.href === "string")); page.unmount();
  }
});
test("sandbox contains only the intended verifier experience, not duplicated consumer overview", () => {
  const page = componentHarness(SandboxPage); const tree = page.render();
  assert.equal(tree.props.title, paths["/sandbox"][2]);
  assert.ok(walk(tree, (node) => node.type?.name === "LiveMandateVerifier"));
  assert.equal(walk(tree, (node) => node.type?.name === "LandingPage"), null); page.unmount();
});
test("pilot page has one reused inquiry form and a real backup mailto, without the old preparation form", () => {
  const page = componentHarness(PilotsPage); const tree = expand(page.render());
  const forms = []; walk(tree, (node) => { if (node.type === "form") forms.push(node); return false; });
  assert.equal(forms.length, 1);
  assert.equal(forms[0].props.name, "pilot-inquiry");
  assert.equal(walk(tree, (node) => node.props?.id === "pilot-lane"), null);
  assert.equal(walk(tree, (node) => node.props?.id === "pilot-scope"), null);
  const backup = walk(tree, (node) => node.type === "a" && text(node) === "Discuss a paid pilot");
  assert.equal(new URL(backup.props.href).protocol, "mailto:");
  assert.ok(text(tree).includes("does not reserve a slot or charge a payment"));
  assert.equal(text(tree).includes("We received your pilot inquiry."), false); page.unmount();
});
test("deployed rewrites are exact supported routes, legacy aliases explicit 301 and unknown paths true 404", async () => {
  const redirects = (await readFile("public/_redirects", "utf8")).trim().split("\n").filter((line) => !line.startsWith("#")).map((line) => line.trim().split(/\s+/));
  // /connect deliberately serves the standalone no-JavaScript contact card, not the SPA shell.
  assert.ok(redirects.some(([from, to, code]) => from === "/connect" && to === "/connect.html" && code === "200!"));
  for (const path of Object.values(ROUTES)) {
    if (path === "/connect") continue;
    const metadata = getPageMetadata(path);
    assert.equal(metadata.path, path, path);
    const destination = `/pages/${path === "/" ? "home" : path.slice(1).replaceAll("/", "-")}.html`;
    assert.ok(redirects.some(([from, to, code]) => from === path && to === destination && code === (path === "/" ? "200" : "200!")), path);
  }
  const normalize = (path) => path === "/" ? path : path.replace(/\/$/, "");
  assert.equal(new Set(redirects.map(([from]) => normalize(from))).size, redirects.length, "one rule per normalized path");
  for (const [from, to, code] of redirects) {
    if (code.startsWith("3")) assert.notEqual(normalize(from), normalize(to), "Netlify normalizes slashes before matching");
  }
  assert.ok(redirects.some(([from, to, code]) => from === "/musicguard" && to === "/provenance" && code === "301"));
  assert.ok(redirects.some(([from, to, code]) => from === "/custos" && to === "/custody" && code === "301"));
  assert.deepEqual(redirects.at(-1), ["/*", "/404.html", "404"]);
  assert.equal(redirects.filter(([from]) => from.includes("*")).length, 1, "only missing paths reach the unforced 404");
  assert.ok(redirects.some(([from, to, code]) => from === "/*" && to === "/404.html" && code === "404"));
  assert.equal(redirects.some(([from, to, code]) => from.includes("*") && to === "/index.html" && code === "200"), false);
  assert.match(await readFile("public/404.html", "utf8"), /<h1>Page Not Found<\/h1>/);
});
test("video label is 48s and worker bypasses Range/media/API/auth/query requests and rejects cached 206", async () => {
  const video = await readFile("src/components/LiveMandateVerifier.jsx", "utf8");
  assert.match(video, /Silent Demo · 48s Visual Flow/); assert.doesNotMatch(video, /60s Visual Flow/);
  const worker = await readFile("public/sw.js", "utf8"); const handlers = {};
  const cachePuts = []; const cache = { put: async (...args) => cachePuts.push(args), addAll: async () => {} };
  vm.runInNewContext(worker, { URL, self: { location: { origin: "https://frontend.test" }, addEventListener: (name, fn) => { handlers[name] = fn; } }, caches: { match: async () => null, open: async () => cache }, fetch: async () => ({ status: 206, type: "basic", headers: { has: () => true }, clone() { return this; } }) });
  for (const extra of [{ headers: { has: (name) => name === "Range" } }, { destination: "video" }, { destination: "audio" }, { headers: { has: (name) => name === "Authorization" } }, { url: "https://frontend.test/api/clearcheck/orders" }, { url: "https://frontend.test/assets/media.js?session_id=cs_synthetic" }]) {
    let intercepted = false;
    handlers.fetch({ request: { method: "GET", url: "https://frontend.test/assets/test.js", mode: "cors", headers: { has: () => false }, ...extra }, respondWith() { intercepted = true; } });
    assert.equal(intercepted, false);
  }
  let response;
  handlers.fetch({ request: { method: "GET", url: "https://frontend.test/assets/test.js", mode: "cors", headers: { has: () => false } }, respondWith(promise) { response = promise; }, waitUntil() {} });
  await response; assert.equal(cachePuts.length, 0);
});

test("legacy tab query aliases cannot change direct documentation or industry page meaning", () => {
  for (const [path, tab] of [["/docs", "docs"], ["/industries/ai-governance", "ai-governance"], ["/industries/devops", "devops"]]) {
    assert.equal(tabFromLocation(new URL(`${path}?tab=home`, "https://frontend.test")), tab);
  }
  assert.equal(tabFromLocation(new URL("/?tab=docs", "https://frontend.test")), "docs");
});
