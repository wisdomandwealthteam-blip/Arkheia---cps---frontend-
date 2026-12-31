import test from "node:test";
import assert from "node:assert/strict";
import { componentHarness, loadComponents, text, walk } from "./helpers/componentHarness.js";

const components = await loadComponents('export { default as SystemStatus } from "./src/components/SystemStatus.jsx";');
const flush = () => new Promise((resolve) => setImmediate(resolve));
const response = (data) => ({ status: 200, json: async () => data });

test("SystemStatus distinguishes a contract mismatch from an offline backend", async () => {
  const mismatchHarness = componentHarness(components.SystemStatus);
  let unavailableHarness;
  try {
    globalThis.__backendHealthFetchOverride = async () => response({
      status: "ok",
      api_contract_version: "0.9.0",
    });
    mismatchHarness.render();
    await flush();
    let status = walk(mismatchHarness.render(), (node) => node.props?.role === "status");
    assert.ok(text(status).endsWith("Version mismatch"));
    assert.match(status.props["aria-label"], /API version is incompatible/);

    globalThis.__backendHealthFetchOverride = async () => { throw new Error("offline"); };
    unavailableHarness = componentHarness(components.SystemStatus);
    unavailableHarness.render();
    await flush();
    status = walk(unavailableHarness.render(), (node) => node.props?.role === "status");
    assert.ok(text(status).endsWith("Offline"));
    assert.match(status.props["aria-label"], /backend is unavailable/);
  } finally {
    delete globalThis.__backendHealthFetchOverride;
    mismatchHarness.unmount();
    unavailableHarness?.unmount();
  }
});
