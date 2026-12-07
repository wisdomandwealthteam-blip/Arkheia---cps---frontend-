import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { componentHarness, loadComponents, text, walk } from "./helpers/componentHarness.js";

const { PlatformArchitecture, LandingPage } = await loadComponents(
  'export { default as PlatformArchitecture } from "./src/components/PlatformArchitecture.jsx";' +
  'export { default as LandingPage } from "./src/pages/LandingPage.jsx";'
);

test("the public overview mounts the architecture section", () => {
  const page = componentHarness(LandingPage, { onEnter() {} });
  assert.ok(walk(page.render(), (node) => node.type === PlatformArchitecture));
  page.unmount();
});

test("architecture connects five systems in three ordered layers with explicit scope", () => {
  const tree = PlatformArchitecture();
  for (const phrase of [
    "Execution Runtime", "Single-Loop Agent Harness", "AST patching", "POSIX sandbox",
    "Verification & Invariant Gate", "ARKHEIA 7", "ClearGate", "0–10,000 bps",
    "1,861+ passing tests", "not a live health metric", "Domain Modules",
    "ClearCheck", "royalty-split", "CreatorGuard", "Rust-based",
    "does not review contracts", "not a claim that every module is available",
  ]) assert.ok(text(tree).includes(phrase), phrase);
  assert.equal(walk(tree, (node) => node.type === "ol").props.children.length, 3);
  assert.equal(walk(tree, (node) => node.type === "h2").props.id, "platform-architecture-heading");
});

test("architecture also exists in readable initial public HTML", async () => {
  const html = await readFile("index.html", "utf8");
  assert.match(html, /<section id="platform-architecture"/);
  assert.match(html, /Single-Loop Agent Harness/);
  assert.match(html, /ARKHEIA 7™ \/ ClearGate/);
  assert.match(html, /CreatorGuard/);
  assert.match(html, /not contracts or royalty rights/);
});
