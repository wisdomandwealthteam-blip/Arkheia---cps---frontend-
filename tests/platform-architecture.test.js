import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { componentHarness, expand, loadComponents, text, walk } from "./helpers/componentHarness.js";

const { PlatformArchitecture, LandingPage, DocsPage } = await loadComponents(
  'export { default as PlatformArchitecture } from "./src/components/PlatformArchitecture.jsx";' +
  'export { default as LandingPage } from "./src/pages/LandingPage.jsx"; export { DocsPage } from "./src/pages/PublicPages.jsx";'
);

test("Docs mounts the architecture section at #architecture while the homepage links to it", () => {
  const page = componentHarness(DocsPage);
  const tree = page.render();
  const section = walk(tree, (node) => node.props?.id === "architecture");
  assert.ok(section);
  assert.ok(walk(section, (node) => node.type === PlatformArchitecture));
  const home = componentHarness(LandingPage);
  assert.equal(walk(home.render(), (node) => node.type === PlatformArchitecture), null);
  assert.ok(walk(home.tree, (node) => node.type === "a" && node.props.href === "/docs#architecture"));
  home.unmount(); page.unmount();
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

test("relocated architecture remains readable within the real Docs component", () => {
  const page = componentHarness(DocsPage);
  const section = walk(expand(page.render()), (node) => node.props?.id === "architecture");
  assert.ok(walk(section, (node) => node.props?.id === "platform-architecture"));
  for (const phrase of ["Single-Loop Agent Harness", "ARKHEIA 7", "ClearGate", "CreatorGuard", "does not review contracts", "royalty rights"]) assert.ok(text(section).includes(phrase), phrase);
  page.unmount();
});
