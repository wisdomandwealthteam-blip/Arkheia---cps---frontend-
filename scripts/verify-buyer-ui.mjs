// Optional browser acceptance check. Install Playwright outside the project or
// provide PLAYWRIGHT_MODULE; no live API calls or pilot inquiries are sent.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.QA_BASE_URL || "http://localhost:3000";
const output = resolve(process.env.QA_OUTPUT_DIR || "/tmp/ericscott-ui-verification");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 360, height: 800 }, acceptDownloads: true });
await context.route("**/api/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"detail":"Isolated UI verification: external API disabled."}' }));
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const checks = [];
const record = (check, detail = "passed") => checks.push({ check, detail });

try {
  const routes = ["/", "/products", "/products/arkheia", "/products/clearcheck", "/products/musicguard", "/products/edgeverify", "/proof", "/pilot", "/docs", "/signin", "/clearcheck", "/provenance", "/edge", "/sandbox", "/pilots", "/dashboard", "/billing", "/portal", "/orders", "/developer", "/auto", "/housing", "/governance", "/settlement", "/custody"];
  for (const path of routes) {
    const response = await page.goto(`${base}${path}`);
    assert.equal(response.status(), 200, path);
    await page.locator(".site-shell").waitFor();
    const dimensions = await page.evaluate(() => ({ width: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    assert.ok(dimensions.document <= dimensions.width && dimensions.body <= dimensions.width, `${path}: horizontal overflow ${JSON.stringify(dimensions)}`);
    record(`360px route ${path}`, "200, app mounted, no horizontal scroll");
  }
  for (const path of ["/connect", "/harmony.html"]) {
    const response = await page.goto(`${base}${path}`);
    assert.equal(response.status(), 200);
    record(`Preserved standalone ${path}`);
  }

  await page.goto(base);
  await page.locator(".site-shell").waitFor();
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  record("Mobile Menu keyboard open and Escape close");
  const hero = page.locator(".buyer-hero");
  const headlineBox = await hero.locator("h1").boundingBox();
  const buttonsBox = await hero.getByRole("link", { name: "Discuss a paid pilot", exact: true }).boundingBox();
  const demoBox = await page.locator("#payment-demo").boundingBox();
  assert.ok(headlineBox.y < buttonsBox.y && buttonsBox.y < demoBox.y, "mobile hero/button/demo order");
  assert.equal(await page.locator(".buyer-hero video, .buyer-hero form").count(), 0);
  record("Mobile hero copy → buttons → demo, no video or signup");
  for (const [label, decision, reason] of [
    ["$10,000 limit", "Held", "The proposed payment is $2,500 over the limit."],
    ["$13,000 limit", "Allowed (simulated)", "The proposed payment is within the limit."],
    ["Verifier unavailable", "Held", "The system couldn’t verify the payment against the rule."],
  ]) {
    const choice = page.getByRole("button", { name: label, exact: true });
    await choice.focus(); await page.keyboard.press("Enter");
    assert.equal(await choice.getAttribute("aria-pressed"), "true");
    const result = await page.locator("#payment-demo-result").innerText();
    assert.ok(result.includes(decision) && result.includes(reason));
    assert.ok((await page.locator("#payment-demo").innerText()).includes("$12,500"));
    const size = await choice.boundingBox(); assert.ok(size.height >= 44);
  }
  record("Three keyboard-selectable cases, fixed amount, explicit non-color decisions, 44px controls");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download sample proof", exact: true }).click();
  const download = await downloaded;
  const data = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(data.status, "DEMO_ONLY_NON_AUTHORIZING"); assert.equal(data.settlement_authorized, false);
  record("Sample proof download remains non-authorizing");
  await page.screenshot({ path: `${output}/homepage-360.png`, fullPage: true });

  await page.goto(`${base}/#paid-pilot`);
  await page.locator("#paid-pilot").waitFor();
  assert.equal(await page.locator("#paid-pilot a[href='/pilot']").count(), 1);
  record("Legacy /#paid-pilot anchor and /pilot CTA");
  await page.goto(`${base}/proof`);
  await page.locator("#sample-record .decision-record").first().waitFor();
  const mobileRecords = await page.locator("#sample-record .decision-record").all();
  assert.equal(mobileRecords.length, 3);
  const mobileBoxes = await Promise.all(mobileRecords.map((item) => item.boundingBox()));
  assert.ok(mobileBoxes[0].y < mobileBoxes[1].y && mobileBoxes[1].y < mobileBoxes[2].y);
  await page.screenshot({ path: `${output}/proof-360.png`, fullPage: true });
  record("Three complete proof records stacked at 360px");

  await page.goto(`${base}/pilot`);
  const form = page.getByRole("form", { name: "Pilot inquiry", exact: true });
  await form.waitFor();
  assert.equal(await page.locator("form").count(), 1);
  await page.getByLabel("Name", { exact: true }).fill("Sample Buyer");
  await page.getByLabel("Work email", { exact: true }).fill("buyer@example.test");
  await page.getByLabel("Which workflow do you want to test?", { exact: true }).fill("Synthetic vendor payment workflow");
  await page.getByLabel("What failure are you trying to prevent?", { exact: true }).fill("Over-limit proposals reaching execution");
  let calls = 0;
  let accept = false;
  await context.route("**/api/pilot/inquiries", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    calls++;
    const body = route.request().postDataJSON();
    assert.deepEqual(Object.keys(body).sort(), ["name", "work_email", "workflow_note"]);
    assert.equal(body.name, "Sample Buyer");
    assert.equal(body.work_email, "buyer@example.test");
    await new Promise((done) => setTimeout(done, 400));
    return route.fulfill({ status: accept ? 201 : 503, contentType: "application/json", body: JSON.stringify(accept ? { status: "received", inquiry_id: "inq_" + "a".repeat(32) } : { detail: "Isolated UI test only" }) });
  });
  await page.getByRole("button", { name: "Send pilot inquiry", exact: true }).click();
  assert.ok(await page.getByRole("button", { name: "Sending…", exact: true }).isDisabled());
  await page.getByRole("alert").waitFor();
  assert.equal(await page.getByLabel("Work email", { exact: true }).inputValue(), "buyer@example.test");
  assert.equal(await page.getByLabel("Which workflow do you want to test?", { exact: true }).inputValue(), "Synthetic vendor payment workflow");
  assert.ok(await page.getByRole("alert").getByRole("link", { name: "Email Eric directly", exact: true }).getAttribute("href"));
  assert.ok((await page.getByRole("alert").innerText()).includes("retry"));
  assert.equal(calls, 1);
  record("Single JSON inquiry form, disabled sending, failure preserves text and retry/mailto");
  accept = true;
  await page.getByRole("button", { name: "Send pilot inquiry", exact: true }).click();
  await page.getByText("We received your pilot inquiry.", { exact: true }).waitFor();
  assert.equal(calls, 2); assert.equal(await page.locator("form").count(), 0);
  record("Exact success confirmation only after mocked backend receipt");

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base);
  await page.locator(".site-shell").waitFor();
  const desktopCopy = await page.locator(".buyer-hero > div").boundingBox();
  const desktopDemo = await page.locator("#payment-demo").boundingBox();
  assert.ok(desktopCopy.x + desktopCopy.width <= desktopDemo.x);
  const primary = page.getByRole("navigation", { name: "Primary navigation", exact: true });
  assert.ok(await primary.isVisible());
  await page.screenshot({ path: `${output}/homepage-desktop.png`, fullPage: true });
  record("Desktop two-column hero and buyer navigation");
  await page.goto(`${base}/proof`);
  await page.locator("#sample-record .decision-record").first().waitFor();
  const desktopBoxes = await Promise.all((await page.locator("#sample-record .decision-record").all()).map((item) => item.boundingBox()));
  assert.ok(desktopBoxes.every((box) => Math.abs(box.y - desktopBoxes[0].y) < 2));
  record("Desktop three proof records side by side");
  await page.goto(`${base}/products`);
  await primary.getByRole("link", { name: "Docs", exact: true }).click();
  assert.equal(new URL(page.url()).pathname, "/docs");
  await page.goBack(); await page.waitForURL("**/products");
  await page.getByRole("heading", { name: "Products", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/products");
  await page.goForward(); await page.waitForURL("**/docs");
  await page.getByRole("heading", { name: "API & Integration Documentation", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/docs");
  record("Client navigation and browser back/forward");
  assert.deepEqual(errors, [], "No browser JavaScript errors");
  record("No browser JavaScript exceptions");
  await writeFile(`${output}/results.json`, JSON.stringify({ passed: checks.length, checks, errors }, null, 2) + "\n");
  console.log(JSON.stringify({ passed: checks.length, output, checks }, null, 2));
} finally { await browser.close(); }
