import test from "node:test";
import assert from "node:assert/strict";
import { componentHarness, expand, loadComponents, mockBrowser, text, walk } from "./helpers/componentHarness.js";

const { api, AutoRiskPage, HousingRiskPage } = await loadComponents(`
  export { default as AutoRiskPage } from "./src/pages/AutoRiskPage.jsx";
  export { default as HousingRiskPage } from "./src/pages/HousingRiskPage.jsx";
`);

const RESULT = { type: "AUTO", raw: { factor: 1 }, risk_score: 10, risk_tier: "LOW", model_version: "test" };

for (const { name, Page, method, path, field, typed, rest } of [
  { name: "Auto", Page: AutoRiskPage, method: "evaluateAuto", path: "/risk/auto", field: "vin", typed: "SAMPLE-VIN-0001",
    rest: { driver_age: 30, vehicle_value: 15000, incident_history: 0, region_risk_tier: 2 } },
  { name: "Housing", Page: HousingRiskPage, method: "evaluateHousing", path: "/risk/housing", field: "address", typed: "1 Sample Street",
    rest: { home_value: 250000, year_built: 1998, location_risk_tier: 2, structural_score: 70 } },
]) {
  test(`${name} sends a placeholder instead of the typed ${field} and leaves the scored fields unchanged`, async () => {
    globalThis.window = mockBrowser(`/${name.toLowerCase()}`);
    const calls = [];
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options });
      return { ok: true, status: 200, redirected: false, json: async () => RESULT };
    };
    const contract = { ...rest, [field]: typed };
    await api[method](contract);
    const sent = calls.filter((call) => call.url.endsWith(path));
    assert.equal(sent.length, 1);
    assert.deepEqual(JSON.parse(sent[0].options.body), { ...rest, [field]: "REDACTED" });
    assert.equal(JSON.stringify(calls).includes(typed), false);
    assert.equal(contract[field], typed);
  });

  test(`${name} form says the ${field} is not sent, and session history records only the placeholder`, async () => {
    globalThis.window = mockBrowser(`/${name.toLowerCase()}`);
    const bodies = [];
    globalThis.fetch = async (url, options) => {
      bodies.push(options.body);
      return { ok: true, status: 200, redirected: false, json: async () => RESULT };
    };
    const history = [];
    const page = componentHarness(() => expand({ type: Page, props: { onResult: (entry) => history.push(entry) } }));
    page.render();
    assert.match(text(page.tree), /stays in your browser: it is not sent and does not affect the score/);
    walk(page.tree, (node) => node.type === "input" && node.props.id === field).props.onChange({ target: { value: typed } });
    page.render();
    await walk(page.tree, (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
    assert.deepEqual(bodies.map((body) => JSON.parse(body)), [{ ...rest, [field]: "REDACTED" }]);
    assert.deepEqual(history.map((entry) => entry.input), [{ ...rest, [field]: "REDACTED" }]);
    page.unmount();
  });
}
