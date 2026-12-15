# ARKHEIA DVE frontend

This is the active Vite/React storefront for the external ARKHEIA API. It is not the historical backend-hosted SPA. The production API default is `https://arkheia-cps-10.onrender.com`; `VITE_API_BASE_URL` can select another validated HTTPS origin (or HTTP on an explicit loopback host for isolated local testing). No server keys, Stripe secrets, or shared development identity belong in Vite variables.

Set `VITE_API_BASE_URL` in the Render build environment before running Vite; it is embedded at build time. The same origin is used for live clearance telemetry, sandbox verification, ClearCheck requests, and pilot inquiries. Leave it unset to use the production API default. `ericscott.ai` is the separately hosted Render static storefront; the API remains API-only.

## Platform Architecture

The public Overview includes `#platform-architecture` in both the React page and readable initial HTML. It connects the Single-Loop Agent Harness runtime, ARKHEIA 7 / ClearGate verification, and ClearCheck / CreatorGuard domain modules. The 1,861+ test figure is a reported engineering baseline, not a live health metric. The contract/royalty architecture scope is distinct from the existing public account-consistency workflow.

## Harmony Portal

`/harmony.html` is a separate static entry point built alongside the storefront. It defaults to Phase 1: the browser canonicalizes JSON by recursively sorting object keys, preserves array order, and uses Web Crypto SHA-256 for local receipts. Verifier fields whose names contain `bps` or `basis_point` must be safe integer JSON numbers written without decimal or exponent notation. The vault autosaves drafts in browser localStorage; export and import move plaintext drafts and local audit entries between browsers. Import replaces the current bundle after confirmation; back it up first. Digests detect changes but do not authenticate the author, and exported bundles may contain sensitive content.

The family gate stores a salted SHA-256 PIN verifier and hashed, expiring scoped guest tokens locally. Open Family allows all modules, Quiet Focus only the vault, and Strict Lockdown hides all modules. Owners can change modes or export/import after unlocking. Guest scopes are further limited by the mode. These controls are only UI boundaries: localStorage, client-side code and short PINs cannot protect against someone with browser or device access, and the member selection is not identity verification. Guest passes cannot promote scratchpad content without vault access. The scratchpad uses heuristic local screening, not comprehensive secret or PII detection; a PASS is not a safety guarantee.

Gateway sharing is **off by default**. When explicitly enabled, submitting a verification, seal, or locally passing screen sends its canonical payload to the configured API origin at the corresponding `/api/harmony/...` endpoint; scratchpad HOLD content is never sent. Verify and seal responses must include a passing `arkheia-receipt-1.0.0` receipt whose Ed25519 signature, request digest, rule set and evidence digests validate against the build-time `VITE_HARMONY_PUBLIC_KEY`. Never put a private key in frontend configuration. Missing keys, HOLD/non-2xx responses, malformed receipts, or failed verification retain the Phase 1 local SHA-256 receipt and show a fallback notice. The scratchpad endpoint returns an unsigned advisory result, so it never switches the badge to verified Phase 2 or authorizes promotion. The server scan is not a safety guarantee.

## Routes

`/connect` (also available at `/connect.html`) is a standalone, dependency-free contact card served from `public/connect.html`, not the React app. The Render Blueprint explicitly rewrites `/connect` and `/connect/` to that file; Vite dev and preview also support the clean route. Save Contact downloads `public/eric-scott.vcf`. The local, fixed QR asset encodes exactly `https://ericscott.ai/connect`, and Web Share uses that same URL with a clipboard/manual-copy fallback.

The three Connect inquiry options are design pilots, partnerships, and speaking. The standalone card retains its existing public `admin@aspectsmediagroup.com` mailto links; an email draft is never presented as a submitted inquiry. The interactive `/pilot` form instead uses the backend API described below. Deploy the normal Render static build to publish these pages and their assets together.

The app has explicit direct routes for `/clearcheck`, `/sandbox`, `/docs`, `/proof`, `/pilots`, `/portal`, `/orders`, `/industries/ai-governance`, and `/industries/devops`, alongside the existing risk, governance, verification, dashboard, developer, billing, and legal routes. `/sandbox` contains the isolated verifier and walkthrough, not duplicated Overview content. `/portal` and `/billing` use consumer owner APIs, not legacy enterprise billing. `/musicguard` and `/custos` have explicit permanent redirects to `/provenance` and `/custody`.

`/edge` also offers an independent, in-browser Rust verification chain. Before building, copy `verification_wasm_bg.wasm`, `verification_wasm.js`, `verification_wasm.d.ts`, and `SHA256SUMS.txt` from the same `verification-wasm-pkg` artifact of the `Single-loop-harness-` WASM build into `public/wasm/verification/`. A build without these files succeeds; the local panel reports an actionable loading error until they are deployed. The browser checks the WASM bytes against the checksum file before initialization, then performs transitions locally. Quarantine at or below 100 bps is absorbing until a new chain is initialized. The checksum detects mismatched artifacts, not a malicious replacement of both the binary and checksum; trust requires a separately authenticated artifact/deployment. The local digest is not a signed receipt or a substitute for the existing server-backed gate.

The Overview hero links to the ClearCheck self-serve flow and the ARKHEIA 7 infrastructure track. The ClearCheck report unlock remains inside the report flow after a preview; enterprise tiers follow the live telemetry and isolated sandbox.

## Payment verification lead

The Overview leads with "Verify AI-initiated payments before money moves." followed by an interactive payment policy demo. The demo evaluates one synthetic $12,500.00 proposal against a $10,000 limit (held), a $13,000 limit (allowed, simulated), and a verifier-unavailable case (held/blocked, fail-closed). Every state offers a "Download sample proof" JSON receipt marked `"status": "DEMO_ONLY_NON_AUTHORIZING"`. The demo is a simulation of the payment policy check only: it does not read or parse invoices, no live money moves, and a demo receipt does not authorize settlement. The paid pilot offer (one agreed workflow, pre-kickoff success metrics, 30 days of parallel testing as a $25,000 enterprise pilot, and a written go-no-go report) sits beside the demo and on `/pilots`; the customer's workflow stays in control and no live money moves during the pilot. `/proof` separates publicly demonstrable evidence, documented-but-not-independently-verified material, and integration-required capabilities. `/provenance` and `/edge` retain their technical reference tools, and Auto and Housing remain illustrative evaluators.

### Pilot inquiry API

The reused `/pilot` and `/pilots` form collects name, work email, workflow and failure to prevent. It sends JSON to `${VITE_API_BASE_URL}/api/pilot/inquiries`, using the production API default when the variable is unset. The only payload keys are `name`, `work_email`, and `workflow_note`; the latter combines the two workflow fields. Name is limited to 100 characters, email to 254, and each workflow input to 300. Client and server validation reject blank values and long account/card-number patterns; this is not comprehensive redaction. Do not submit client data, credentials or account numbers.

```json
{
  "name": "Sample Buyer",
  "work_email": "buyer@example.test",
  "workflow_note": "Workflow: Synthetic vendor payments\nFailure to prevent: Over-limit proposals"
}
```

The backend in `wisdomandwealthteam-blip/ARKHEIA--CPS--` durably records the inquiry and returns HTTP 201 with `{"status":"received","inquiry_id":"inq_<32 lowercase hex characters>"}`. Only a valid receipt on a successful response shows "We received your pilot inquiry." A homepage HTML 200, malformed JSON, timeout, network failure or non-success response never confirms. Sending disables all fields and submit; Error keeps the text for Retry and the existing mailto backup. A lost response can leave delivery uncertain, so retries may create another record. A receipt means the inquiry was recorded, not emailed, booked, paid or approved. No Netlify Forms definition, POST `/`, browser API key, owner capability or Stripe call is used.

Deploy the backend endpoint before the frontend. Configure `CPS_PILOT_INQUIRY_STORE_PATH` on the backend's persistent disk and restrict operator access to these contact records. The backend defaults already allow the exact `https://ericscott.ai` and `https://www.ericscott.ai` CORS origins; separately allow any approved preview origin when testing. The API's bounded admission can return 429/503, which remain retryable errors rather than confirmations.

### Render static routing

The build emits route-specific directory indexes, such as `dist/products/arkheia/index.html`, `dist/proof/index.html`, and `dist/pilot/index.html`, plus the generated root `dist/index.html`. `render.yaml` maps every supported route to its own index without a broad `/products/*` or `/*` fallback. Unknown paths have no matching file or rule, so Render returns its native HTTP 404. Do not rewrite `/*` to `/404.html`: that would serve an error-looking page with HTTP 200. The existing clean `404.html` remains available for local/Netlify handling; a custom Render 404 body is not promised by the static Blueprint.

**Remove the existing Dashboard `/* -> /index.html` rule before sign-off.** Render preserves existing routing rules omitted from a Blueprint, so adding this file alone does not remove that old catch-all. Verify the existing frontend service name before syncing the Blueprint to avoid creating a duplicate service. See [Render deployment and verification](docs/render-deployment.md) for the build, explicit rules, deployment order and raw GET/HEAD checks. No live Dashboard, DNS or service changes are performed by this PR.

The existing `pages/*.html`, `public/_redirects`, and `netlify.toml` remain for Netlify/local portability. Their rules do not configure Render and are not part of inquiry delivery. All existing client routes, Connect, Harmony, ClearCheck intake and payment/portal/orders flows are retained.

The React app independently has a deliberate Not Found view for in-app history/navigation. Query-style `/?tab=...` navigation is retained only as legacy root navigation; it cannot change an explicit industry's content or rescue an unmatched path. Client rendering alone cannot establish HTTP status: genuine 404s and permanent redirects require the generated deployment rules to be honored by the serving host.

## Private consumer ownership

`POST /api/clearcheck/session` with `{}` creates a server-issued anonymous owner capability for a new preview or trial checkout. The browser persists it in the dedicated `arkheia_clearcheck_owner_v1` localStorage key, separate from account input. Report retrieval, report checkout, trial exchange/status/portal and orders require the existing owner and never bootstrap a replacement. All consumer requests use `Authorization: Bearer ...`, omit cookies, reject API redirects, bypass caches, validate responses and have a bounded 15-second request lifecycle. Concurrent requests share bootstrap; Web Locks coordinates bootstrap across tabs where available. A failed authorization does not silently rotate identity. Responses are rejected if the owner changes or storage becomes unavailable during the request.

This is capability ownership, not an account-login system. Anyone with access to the browser profile has its report access. Clearing storage, using another profile/device, or switching storefront origins does not transfer ownership. Do not send owner capabilities to analytics, logs, URLs, support messages, or React props. Browser storage must be available and the saved capability must read back successfully before protected/purchase requests proceed. Legacy trial storage is preserved as possible evidence, never used to authorize access; its presence without an owner prevents automatic owner creation. Lost storage cannot be detected after all evidence is erased. There is no self-service legacy claim: use the original browser or a privately reviewed support process, never claim ownership using a session ID alone.

ClearCheck still masks account numbers before transmission and uses the same account payload. Name, optional email/SSN last four, and other entered account details are transmitted as disclosed. Public `chk_...` IDs now identify random owner-bound records; SHA-256 content digests are internal owner-scoped deduplication, not public auth or signed receipts.

## Checkout and portal

A synchronous script at the start of `index.html` removes known Stripe return and sensitive query parameters, including duplicate/case variants, before external resources or application modules load. It also scrubs history navigation. The page and API fetches use `no-referrer`; the Render Blueprint and Netlify compatibility configuration declare the same response header. Trial sessions from older returns are exchanged via owner-authorized `POST /api/clearcheck/trial/exchange`, never saved as ongoing auth or appended to API queries. Current backend trial returns may omit the session entirely and are checked using owner status. Legacy storage is left untouched for reviewed recovery and never grants payment. The initial navigation and any host redirect occur before this script: configure `Referrer-Policy: no-referrer` and query-free/redacted access logs on the storefront/CDN deployment; JavaScript cannot erase those requests or prior browser history entries.

A return URL alone never means payment received or report unlocked. A single-report return preserves the keyed report remount and remains pending until a valid owner-scoped report response confirms `unlocked: true`. Locked reports expose actionable checkout errors and an explicit retry. Trial access is confirmed through owner status. One-time access is not represented as a recurring subscription; portal 409 explains why nothing requires cancellation.

Redirects require exact `https://checkout.stripe.com` or `https://billing.stripe.com` origins, no userinfo/alternate ports, and agreement between URL aliases. `/orders` displays only the backend's safe owner order fields, with no invented purchases, Stripe IDs, customer IDs, or consumer PII.

Legacy `billingApi` remains an explicit enterprise integration client and fails closed without a separately provisioned key; the public app does not embed or supply one. Production identity provisioning belongs on a backend or controlled integration, not the public browser bundle.

## Validation

```sh
npm ci
npm test
npm run build
```

Tests preserve masking/disclosure and independent governance/receipt/gate coverage and add direct-route/history, owner bootstrap, stale-request, timeout, malformed-response, exact-redirect, URL-scrub, pending-return, locked-error, portal, orders, and service-worker Range/206 regressions. All API tests are synthetic and stubbed; they do not create payments or call production.

The static-only service worker bypasses API, billing, readiness, authenticated/query, audio/video, and Range requests, and never caches partial responses or navigation returns. Its cache version changes to retire the old media behavior.

Local tests and a successful frontend build are not production paid-fulfillment sign-off. Deployment, durable backend ownership/purchase binding, real signed webhook fulfillment, approved return origins, log controls, and authorized payment verification must be checked separately.
