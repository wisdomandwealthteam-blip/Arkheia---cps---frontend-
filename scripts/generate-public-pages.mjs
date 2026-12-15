import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE_METADATA, SITE_NAME, SOCIAL_IMAGE, getPageMetadata, normalizePagePath, structuredDataForPage } from "../src/utils/pageMetadata.js";
import { buildDemoProof } from "../src/utils/paymentDemo.js";
import { PAYMENT_CASES, SIMULATION_NOTICE } from "../src/utils/paymentCases.js";

export const STATIC_PAGE_PATHS = Object.freeze(Object.keys(PAGE_METADATA));
export const LEGACY_REDIRECTS = Object.freeze({ "/musicguard": "/provenance", "/custos": "/custody" });
export const pageSlug = (pathname) => pathname === "/" ? "home" : pathname.slice(1).replaceAll("/", "-");
export const pageFile = (pathname) => `pages/${pageSlug(pathname)}.html`;
export const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const a = (href, label) => `<a class="focus-ring inline-flex rounded border border-ink/20 px-4 py-3 text-sm" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
const paragraph = (text) => `<p class="mt-4 max-w-3xl text-sm leading-relaxed">${escapeHtml(text)}</p>`;
const section = (heading, content, id) => `<section${id ? ` id="${escapeHtml(id)}"` : ""} class="mt-8"><h2 class="font-display text-xl font-semibold">${escapeHtml(heading)}</h2>${content}</section>`;
const links = (items) => `<nav class="mt-4 flex flex-wrap gap-3" aria-label="Related pages">${items.map(([href, label]) => a(href, label)).join("")}</nav>`;

function downloadProofLink(ruleId) {
  const href = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(buildDemoProof(ruleId), null, 2) + "\n")}`;
  return `<a class="focus-ring inline-flex rounded border border-ink/20 px-4 py-3 text-sm" href="${escapeHtml(href)}" download="payment-demo-proof-${ruleId}.json">Download sample proof</a>`;
}

function simulationRecords(records = PAYMENT_CASES, downloads = false) {
  return records.map((record) => {
    const fields = [["Proposed amount", record.proposedAmount], ["Rule", record.rule], ["Policy", record.policy], ["Check status", record.checkStatus], ["Decision", record.decision], ["Reason", record.reason]];
    return `<article class="mt-5 rounded border border-ink/10 p-4"><h3 class="font-display font-semibold">${record.caseId}</h3>${paragraph(record.status)}<dl class="mt-4 text-sm">${fields.map(([label, value]) => `<dt class="mt-3">${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl>${downloads ? downloadProofLink(record.ruleId) : ""}</article>`;
  }).join("");
}

const ARCHITECTURE = section("Platform architecture", paragraph("Execution Runtime: Single-Loop Agent Harness — deterministic AST patching and a POSIX sandbox.") + paragraph("Verification & Invariant Gate: ARKHEIA 7™ / ClearGate — zero-float enforcement using integer allocations from 0–10,000 bps. 1,861+ passing tests is the reported engineering baseline, not a live health metric or certification.") + paragraph("Domain Modules: ClearCheck™ for contracts and royalty splits, and CreatorGuard for Rust-based IP and creator protection. This architecture overview does not mean every module is publicly self-serve. The current public ClearCheck workflow checks entered account dates, balances, and statuses, not contracts or royalty rights."), "architecture");

const PRODUCT_CONTENT = {
  "/products/arkheia": [
    ["Who it’s for", "Finance, treasury, and engineering teams evaluating AI-initiated payments who need an explicit policy decision before their executor acts."],
    ["What it checks", "The public payment demo compares a proposed amount with a configured autonomous payment ceiling and illustrates fail-closed behavior when verification is unavailable. Production design requires a separately scoped integration: identify the executor, provision authorized identity and signing trust, configure policy, and validate denial, timeout, and receipt handling before enabling effects."],
    ["Example", "Synthetic payment / simulation only: a proposed $12,500 payment exceeds the $10,000 limit by $2,500 and is Held. No invoice is read or parsed, no live money moves, and the sample proof does not authorize settlement."],
    ["What it does not do", "This public simulation does not execute payments, connect your ERP or payout rail, independently verify your production integration, or provide legal authorization. ARKHEIA 7 is not a ready-made all-system guarantee: enforcement depends on the agreed policy, trust setup, executor integration, and acceptance testing."],
    ["One next step", "Try the payment demo. After the sample, review evidence and integration requirements before discussing a bounded pilot."],
  ],
  "/products/clearcheck": [
    ["Who it’s for", "People reviewing structured account information who want to identify inconsistent supplied values before deciding what to investigate further."],
    ["What it checks", "Fixed timeline rules compare opening, closing, and activity dates with the report date. Balance rules compare reported balances, past-due amounts, and an optional credit limit. Status rules compare the entered status with those dates and balances. Account numbers are masked locally before submission; other entered consumer and account details are sent to the service."],
    ["Example", "Illustrative rule: a $700 past-due amount against a $500 reported balance produces a PAST_DUE_EXCEEDS_BALANCE finding. It is not a customer outcome or legal conclusion. The interactive intake retains its privacy notice and existing owner-bound preview, report, and checkout behavior."],
    ["What it does not do", "ClearCheck does not prove creditor accuracy or account ownership, repair credit, provide legal, financial, or tax advice, or authorize payments or record changes. No findings does not establish that submitted data is complete or correct. Its random owner-bound Check ID is not a cryptographic signature or signed audit receipt. Do not enter a full SSN or upload a full credit report."],
    ["One next step", "Run a consistency preview through the existing intake. Full findings require service-confirmed unlocked access; review the current price and terms in Stripe before paying. A checkout-return URL alone does not unlock access."],
  ],
  "/products/musicguard": [
    ["Who it’s for", "Labels, distributors, and music operations teams reviewing structured recording information before a separate rights and distribution decision. MusicGuard is the buyer-facing name for the existing ProvenanceCheck technical tool."],
    ["What it checks", "Presence of the supplied isrc and audio_fingerprint_sha256 fields. The boolean rights_cleared declaration must be true; this form does not collect or perform rights clearance. Integer splits_bps values must total exactly 10000 basis points."],
    ["Example", "Static / synthetic recording sample: isrc USAAA2600001, a supplied 64-character audio_fingerprint_sha256, rights_cleared true, and splits_bps [7000, 3000]. Both identifier fields are present, the rights declaration is true, and 7000 + 3000 = 10000: illustrative PASS. A missing identifier, false rights declaration, or split-total violation produces HOLD. This sample makes no API request and generates no live receipt."],
    ["What it does not do", "MusicGuard does not establish ownership, clear rights, license music, or independently match audio fingerprints against recordings or a registry. A supplied hash is not evidence that rights are valid. PASS applies only to configured input checks, not permission to distribute."],
    ["One next step", "See a sample recording check. For an editable field-check form, open ProvenanceCheck — technical / reference tool. It is separate from this static buyer sample."],
  ],
  "/products/edgeverify": [
    ["Who it’s for", "Edge software and operations teams reviewing structured evidence supplied by their own telemetry and attestation processes."],
    ["What it checks", "The configured boolean node_attestation_valid must be true; it is a supplied attestation declaration. The boolean telemetry_within_bounds must be true; it declares that telemetry meets your configured bounds. The offline_queue_hash field must be present as local queue audit evidence."],
    ["Example", "Static / synthetic edge sample: node_attestation_valid true, telemetry_within_bounds true, and a supplied 64-character offline_queue_hash. Both declared booleans are true and the queue-hash field is present: illustrative PASS. A false flag or missing queue hash produces HOLD. This sample makes no API request and generates no live receipt."],
    ["What it does not do", "EdgeVerify does not independently authenticate physical hardware, sensors, or a site; attest hardware; measure telemetry; verify queue contents; or execute queued actions. A supplied boolean or hash is not independent physical authentication or a physical or site-wide guarantee. PASS is limited to configured supplied-field checks."],
    ["One next step", "See a sample edge verification. For an editable field-check form, open EdgeVerify — technical / reference tool. Its separate technical features are not guarantees made by this buyer sample."],
  ],
};

function routeContent(path) {
  if (path === "/") return paragraph("When AI proposes a vendor payment, check it against your rules before money moves. Try a sample payment and see why it passes or gets held.")
    + links([["/#payment-demo", "Try the payment demo"], ["/pilot", "Discuss a paid pilot"]])
    + section("Try a $12,500 sample payment", paragraph(SIMULATION_NOTICE) + simulationRecords(PAYMENT_CASES, true) + paragraph("Every downloaded sample proof is marked DEMO_ONLY_NON_AUTHORIZING. The sample does not authorize settlement."), "payment-demo")
    + section("Keep your existing approval process.", "<ol class=\"mt-4 list-decimal space-y-3 pl-5 text-sm\"><li>Your workflow proposes</li><li>ARKHEIA checks the rule</li><li>Your system decides what happens next.</li></ol>" + paragraph("This is the proposed pilot setup, not a ready-made integration with every payment system. We agree on the rule, the test environment, and how your existing workflow handles a held or unavailable check."))
    + section("See exactly why a payment was held.", paragraph("A sample decision record keeps the proposed amount, configured rule, check status, decision, and reason together. This example is not a customer transaction or a signed production receipt.") + simulationRecords([PAYMENT_CASES[0]]) + links([["/proof#sample-record", "See all three cases"]]) + paragraph(SIMULATION_NOTICE), "sample-record")
    + section("Test one workflow before you go live.", paragraph("In a 30-day design pilot, we agree on the test cases, run them alongside your workflow, and report what passes, what gets held, and what to fix. No live money moves during testing.") + paragraph("The customer’s workflow stays in control; no live money moves during the pilot.") + links([["/pilot", "Discuss a paid pilot"]]), "paid-pilot")
    + section("Looking for our other verification tools?", links([["/products", "Explore all verification products"], ["/products/clearcheck", "ClearCheck™ self-serve intake"], ["/docs#architecture", "ARKHEIA 7™ architecture"]]));
  if (path === "/products") return paragraph("Start with one proposed payment workflow, or explore a tool for the specific fields you need to check. Product explanations are separate from technical demos and reference forms.")
    + section("ARKHEIA 7™", paragraph("PROPOSED INTEGRATION / PAYMENT VERIFICATION") + paragraph("Evaluate a proposed payment against a configured policy before the payout rail. Start with a synthetic demo, then scope one integration with agreed acceptance cases; this is not a ready-made guarantee across all systems.") + links([["/products/arkheia", "Explore ARKHEIA 7"]]))
    + section("More verification tools", Object.entries(PRODUCT_CONTENT).filter(([productPath]) => productPath !== "/products/arkheia").map(([productPath, sections]) => `<article class="mt-5"><h3 class="font-display font-semibold">${escapeHtml(PAGE_METADATA[productPath].heading)}</h3>${paragraph(sections[1][1])}${links([[productPath, "View product scope"]])}</article>`).join("")
      + links([["/sandbox", "Sandbox — demo / reference"], ["/settlement", "SettlementCheck — technical / reference"], ["/governance", "GovernanceCheck — technical / reference"], ["/custody", "CustodyCheck — technical / reference"], ["/auto", "Auto — illustrative evaluator"], ["/housing", "Housing — illustrative evaluator"]]));
  if (Object.hasOwn(PRODUCT_CONTENT, path)) {
    const recording = path.endsWith("musicguard"), edge = path.endsWith("edgeverify"), clearcheck = path.endsWith("clearcheck");
    const exampleId = recording ? "recording-example" : edge ? "edge-example" : clearcheck ? "clearcheck-example" : "arkheia-example";
    const sample = recording ? { isrc: "USAAA2600001", audio_fingerprint_sha256: "a".repeat(64), rights_cleared: true, splits_bps: [7000, 3000] } : edge ? { node_attestation_valid: true, telemetry_within_bounds: true, offline_queue_hash: "b".repeat(64) } : null;
    const actions = clearcheck ? [["/clearcheck", "Run a consistency preview"]] : recording ? [["#recording-example", "See a sample recording check"], ["/provenance", "Open ProvenanceCheck — technical / reference tool"]] : edge ? [["#edge-example", "See a sample edge verification"], ["/edge", "Open EdgeVerify — technical / reference tool"]] : [["/#payment-demo", "Try the payment demo"], ["/proof", "Inspect proof"], ["/docs", "Read integration docs"], ["/pilot", "Discuss a paid pilot"]];
    return PRODUCT_CONTENT[path].map(([heading, text], index) => section(heading, paragraph(text)
      + (index === 2 && sample ? `<pre class="mt-4 max-w-full overflow-x-auto rounded border border-ink/10 p-4 text-xs">${escapeHtml(JSON.stringify(sample, null, 2))}</pre>` : "")
      + (index === 4 ? links(actions) : ""), index === 2 ? exampleId : undefined)).join("");
  }
  if (path === "/proof") return paragraph("Review what the configured payment check can hold: a proposal over the agreed limit, or a proposal that cannot be verified. Your workflow must integrate and enforce that decision; a public simulation does not control a payment rail.")
    + section("Three sample payment decision records", paragraph("All three cases use the same proposed amount: $12,500. These are browser simulations, not live technical evidence or customer transactions.") + simulationRecords() + paragraph(SIMULATION_NOTICE) + links([["/#payment-demo", "Try the payment demo and download sample proof"]]), "sample-record")
    + section("Simulation and technical evidence are different", paragraph("Publicly demonstrable — simulation: synthetic test cases, deterministic rule evaluation on sample inputs, and sample downloadable receipt formats. All payment records above are Demo Only and non-authorizing.") + paragraph("Live technical evidence: an explicitly requested isolated verifier run and a separate read-only live chain-head snapshot. Telemetry is not a customer result, audit certification, or proof that this $12,500 payment was cleared.") + paragraph("Documented, not independently verified: architectural specifications and internal system invariants that have not been independently audited. Live ERP/treasury/payout-rail hooks and customer-specific policies require integration.") + links([["/docs#architecture", "Architecture"], ["/sandbox", "Technical walkthrough, live telemetry & Sandbox"]]))
    + section("Inspect a sandbox decision", paragraph("Explicitly run Compliant Refund, Over-Cap Escalation, or Tampered Signature. No request is submitted automatically. The browser validates response shape and cross-field consistency; it does not independently recompute canonical hashes or verify Ed25519. A synthetic permit never authorizes downstream execution."))
    + section("What independent verification requires", paragraph("Obtain authorized public keys, verify canonical bytes and Ed25519 signatures, validate receipt-chain links and policy version, then check permit binding and exclusive lease/clock bounds. A displayed hash is not independent verification or legal authorization."))
    + section("ClearCheck evidence is different", paragraph("Fixed comparisons of entered account dates, balances and statuses are informational. A random owner-bound record ID is not a signed audit receipt or proof of creditor accuracy, ownership, or permission to move funds.") + links([["/products/clearcheck", "Run an account-consistency preview"]]));
  if (path === "/pilot" || path === "/pilots") return paragraph("Plan a bounded 30-day design pilot with one executor, an explicit payment-policy boundary, and agreed acceptance criteria. Public examples are simulations, not completed customer deployments.") + section("Scope, integrate, challenge, review", "<ol class=\"mt-4 list-decimal space-y-3 pl-5 text-sm\"><li>Scope one workflow and document trust, key custody, and rollback ownership.</li><li>Integrate verification before execution in an isolated or staging environment.</li><li>Challenge excess amounts, expired authority, malformed receipts, replay, and verifier outage.</li><li>Review evidence and sign off operating limits before any separate production approval.</li></ol>") + section("Commercial & inquiry boundaries", paragraph("The $25,000 enterprise design pilot is a specific scoped offer, not a universal inquiry fee. Availability, scope, commercial terms, and acceptance criteria are confirmed during intake. An inquiry does not reserve a slot, charge a payment, or authorize production.")) + section("Discuss a non-sensitive scope", paragraph("Use the interactive pilot inquiry when JavaScript loads, or contact us directly by email. Do not send credentials, signing keys, account numbers, or client data. Describe only the executor, policy boundary, and intended acceptance cases.") + links([["mailto:admin@aspectsmediagroup.com?subject=Payment%20verification%20pilot", "Email the pilot team"], ["/docs", "Read integration requirements"], ...(path === "/pilots" ? [["/pilot", "Open pilot inquiry"]] : [])]));
  if (path === "/docs") return section("Quickstart", paragraph("Start with the synthetic payment-policy demo and sample records. For an isolated technical verifier scenario, open Sandbox and explicitly select a scenario; no payment or deployment is executed.") + links([["/#payment-demo", "Payment simulation"], ["/proof", "Sample responses & proof"], ["/sandbox", "Sandbox"]])) + section("Integration", paragraph("Put verification before the executor. Production mandate requests require provisioned ingress identity and approved signing trust. Keep server API keys and private signing material out of Vite and the public browser. A denial, malformed response, timeout, or unavailable verifier must not be treated as permission.")) + section("API reference", "<ul class=\"mt-4 list-disc space-y-3 pl-5 text-sm\"><li><code>POST /api/mandate/verify</code> verifies bounded signed authority; check receipt binding and expiry before effect.</li><li><code>POST /api/aegis/evaluate</code> evaluates state transitions; human release requires the configured quorum.</li><li><code>GET /api/clearance/head</code> is a read-only snapshot, not proof that a proposed action was cleared.</li><li><code>POST /api/clearance/demo-verify</code> is an isolated credential-free demonstration; execution remains forbidden.</li><li><code>POST /api/clearcheck/session</code> creates a private browser owner capability. Subsequent requests use Authorization Bearer, never a URL token.</li><li><code>GET /api/clearcheck/orders</code> retrieves owner-scoped orders. Checkout and trial access are confirmed by the service.</li></ul>" + paragraph("Requests use the configured API origin, omit cookies, reject redirects, bypass caches, and time out after 15 seconds. This static documentation never exposes account credentials or private reports.")) + section("Sample responses & technical walkthrough", paragraph("Payment-policy sample records are DEMO_ONLY_NON_AUTHORIZING with settlement_authorized set to false. Sandbox server-reported signatures are not independently verified in this browser. Production verification requires authorized keys, canonical-byte signature verification, chain-link validation, policy version, permit binding, and exclusive expiry checks.")) + ARCHITECTURE + links([["/developer", "Developer reference"], ["/pilot", "Discuss integration scope"]]);
  const metadata = PAGE_METADATA[path];
  if (metadata.private) return paragraph(metadata.description) + section("Private access boundaries", paragraph("No owner token, customer identity, report, order, or billing record is embedded in this initial HTML. The interactive application must verify the original browser owner capability before returning private data. A checkout-return URL alone does not prove payment or unlock access. No cross-device account login is promised.")) + links([["/dashboard", "Dashboard"], ["/billing", "Billing & access"], ["/portal", "Billing portal"], ["/orders", "ClearCheck orders"], ["/docs", "Access documentation"], ["/", "Return home"]]);
  if (path === "/privacy" || path === "/terms") return paragraph(metadata.description) + section("ClearCheck & service boundaries", paragraph(path === "/privacy" ? "The interactive ClearCheck workflow transmits entered account information to the service. Account numbers are masked locally; do not enter a full SSN or upload a full credit report. Private reports use the original browser owner capability. Review the full privacy policy in the application before submitting data." : "Verification findings are informational and do not replace legal, financial, tax, or credit-repair advice. Public demonstrations do not authorize settlement. Paid report and trial access require service confirmation; review the full service terms and checkout terms before purchase.")) + links([["/connect", "Contact"], [path === "/privacy" ? "/terms" : "/privacy", path === "/privacy" ? "Terms" : "Privacy"], ["/docs", "Service documentation"]]);
  const specific = {
    "/sandbox": "Use the interactive sandbox to explicitly run compliant, over-cap, or tampered-signature scenarios. It uses an isolated in-memory ledger; the live head is read-only. A synthetic sandbox permit never authorizes downstream execution.",
    "/industries/ai-governance": "Use GovernanceCheck for supplied-field policy review, and separately integrate the mandate verifier for authority before effects. A PASS is not a collected human approval or permission to act. Test missing provenance, low confidence, and human-review cases.",
    "/industries/devops": "Place a signed-authority check before a named deployment executor. Exercise wrong environment, expanded scope, expired permit, replay, and unavailable verification. Public forms do not provision production connectors or keys.",
    "/developer": "Use the integration documentation to separate account-consistency reports from signed mandate verification. Do not put service keys or private signing material in a public client. Validate denial paths, transport failures, ownership, and receipt binding.",
    "/clearcheck": PRODUCT_CONTENT["/products/clearcheck"][2][1],
    "/provenance": PRODUCT_CONTENT["/products/musicguard"][4][1],
    "/edge": PRODUCT_CONTENT["/products/edgeverify"][4][1],
  };
  return paragraph(metadata.description) + section("Workflow & boundaries", paragraph(specific[path] || "This existing module evaluates supported supplied inputs against configured rules. Results are informational and must not be treated as independent evidence, professional advice, or authority to execute. The interactive workflow retains its own scope and disclosures.")) + links([["/products", "Product directory"], ["/docs", "Documentation"], ["/proof", "Evidence boundaries"], ["/pilot", "Discuss a scoped pilot"]]);
}

export function renderPublicBody(pathname) {
  const path = normalizePagePath(pathname);
  if (!Object.hasOwn(PAGE_METADATA, path)) throw new Error(`Unsupported static page: ${path}`);
  const metadata = PAGE_METADATA[path];
  return `<header class="border-b border-ink/10 px-6 py-4"><nav class="mx-auto flex max-w-5xl flex-wrap items-center gap-3" aria-label="Main navigation">${a("/", SITE_NAME)}${a("/products", "Products")}${a("/proof", "Proof")}${a("/docs", "Docs")}${a("/signin", "Sign in")}${a("/pilot", "Discuss a paid pilot")}</nav></header><main class="mx-auto max-w-5xl px-6 py-10"><p class="font-display text-xs uppercase tracking-[0.2em] text-signal">${path === "/" ? "PAYMENT VERIFICATION FOR FINANCE TEAMS" : "ERICSCOTT.AI / VERIFICATION"}</p><h1 class="mt-4 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">${escapeHtml(metadata.heading)}</h1>${routeContent(path)}</main><footer class="border-t border-ink/10 px-6 py-8"><nav class="mx-auto flex max-w-5xl flex-wrap gap-3" aria-label="Contact and legal">${a("/connect", "Contact")}${a("/privacy", "Privacy")}${a("/terms", "Terms")}${a("/docs", "Docs")}${a("/signin", "Sign in")}</nav>${paragraph("© 2026 Aspects Media Group LLC. Informational outputs are not legal, financial, tax, or credit-repair advice.")}</footer>`;
}

export function renderMetadata(pathname) {
  const metadata = getPageMetadata(pathname);
  const tags = [
    `<title>${escapeHtml(metadata.title)}</title>`,
    `<meta name="description" content="${escapeHtml(metadata.description)}" />`,
    `<meta name="robots" content="${metadata.robots}" />`,
    ...(metadata.canonical ? [`<link rel="canonical" href="${metadata.canonical}" />`, `<meta property="og:url" content="${metadata.canonical}" />`] : []),
    `<meta property="og:title" content="${escapeHtml(metadata.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(metadata.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:image" content="${SOCIAL_IMAGE}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapeHtml(metadata.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(metadata.description)}" />`,
    `<meta name="twitter:image" content="${SOCIAL_IMAGE}" />`,
  ];
  const data = structuredDataForPage(metadata);
  if (data) tags.push(`<script id="page-structured-data" type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`);
  return tags.join("\n    ");
}

export function renderPageHtml(template, pathname) {
  const path = normalizePagePath(pathname);
  if (!Object.hasOwn(PAGE_METADATA, path)) throw new Error(`Unsupported static page: ${path}`);
  // Operate only on metadata and the mount; the early scrub and resources are
  // copied byte-for-byte from the source/built template, never re-created.
  let html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
    .replace(/<meta\b[^>]*(?:name=["'](?:description|robots|twitter:[^"']+)["']|property=["']og:[^"']+["'])[^>]*>/gi, "")
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, "");
  const scrubStart = html.indexOf('<script id="payment-return-scrub">');
  const scrubEnd = html.indexOf("</script>", scrubStart);
  if (scrubStart < 0 || scrubEnd < 0) throw new Error("Missing required early payment-return scrub.");
  const insertAt = scrubEnd + "</script>".length;
  html = html.slice(0, insertAt) + `\n    ${renderMetadata(path)}` + html.slice(insertAt).replace(/\n[ \t]*\n(?:[ \t]*\n)*/g, "\n");
  const mount = /<div\b[^>]*id=["']root["'][^>]*>/.exec(html);
  const bodyEnd = html.indexOf("</body>");
  const mountEnd = html.lastIndexOf("</div>", bodyEnd);
  if (!mount || mountEnd < mount.index) throw new Error("Missing root mount in page template.");
  const body = renderPublicBody(path).replace(/<\/(header|nav|main|section|article|footer|h[1-6]|p|dl|dt|dd|ol|li|ul|pre)>/g, "$&\n      ");
  return html.slice(0, mount.index + mount[0].length) + `\n      ${body.trimEnd()}\n    ` + html.slice(mountEnd);
}

export async function generatePublicPages({ outDir = "dist", template } = {}) {
  const output = resolve(outDir);
  const html = template ?? await readFile(resolve(output, "index.html"), "utf8");
  await mkdir(resolve(output, "pages"), { recursive: true });
  await Promise.all(STATIC_PAGE_PATHS.map((path) => writeFile(resolve(output, pageFile(path)), renderPageHtml(html, path), "utf8")));
  return STATIC_PAGE_PATHS.map((path) => ({ path, file: pageFile(path) }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
  const pages = await generatePublicPages({ outDir });
  console.log(`Generated ${pages.length} route-specific HTML pages in ${resolve(outDir, "pages")}.`);
}
