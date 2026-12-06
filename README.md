# ARKHEIA DVE frontend

This is the active Vite/React storefront for the external ARKHEIA API. It is not the historical backend-hosted SPA. The production API default is `https://arkheia-cps-10.onrender.com`; `VITE_API_BASE_URL` can select another validated HTTPS origin (or HTTP on an explicit loopback host for isolated local testing). No server keys, Stripe secrets, or shared development identity belong in Vite variables.

Set `VITE_API_BASE_URL` in the build environment before running Vite; it is embedded at build time. The same origin is used for live clearance telemetry, sandbox verification, and all ClearCheck requests. Leave it unset to use the production default, including on Netlify.

## Routes

The app has explicit direct routes for `/clearcheck`, `/sandbox`, `/docs`, `/proof`, `/pilots`, `/portal`, `/orders`, `/industries/ai-governance`, and `/industries/devops`, alongside the existing risk, governance, verification, dashboard, developer, billing, and legal routes. `/sandbox` contains the isolated verifier and walkthrough, not duplicated Overview content. `/portal` and `/billing` use consumer owner APIs, not legacy enterprise billing. `/musicguard` and `/custos` have explicit permanent redirects to `/provenance` and `/custody`.

The Overview hero links to the ClearCheck self-serve flow and the ARKHEIA 7 infrastructure track. The ClearCheck report unlock remains inside the report flow after a preview; enterprise tiers follow the live telemetry and isolated sandbox.

`public/_redirects` and `netlify.toml` define supported-path rewrites, canonical trailing-slash redirects and static 404 behavior for Netlify deployments. The active ericscott.ai storefront is a Render static site: those files do not configure Render. Apply the corresponding exact supported-path Rewrite rules and 301 Redirect rules in its Dashboard, remove the blanket `/* -> /index.html` rewrite, and leave unsupported paths unmatched for HTTP 404. Do not translate Netlify's final `/* /404.html 404` line into a Render rewrite, which would instead serve HTTP 200. See https://render.com/docs/redirects-rewrites.

The React app independently has a deliberate Not Found view for in-app history/navigation. Query-style `/?tab=...` navigation is retained only as legacy root navigation; it cannot change an explicit industry's content or rescue an unmatched path. Direct route content is implemented even while a hosting-level blanket rewrite remains, but genuine HTTP 404 and permanent redirects require the Dashboard configuration above.

## Private consumer ownership

`POST /api/clearcheck/session` with `{}` creates a server-issued anonymous owner capability for a new preview or trial checkout. The browser persists it in the dedicated `arkheia_clearcheck_owner_v1` localStorage key, separate from account input. Report retrieval, report checkout, trial exchange/status/portal and orders require the existing owner and never bootstrap a replacement. All consumer requests use `Authorization: Bearer ...`, omit cookies, reject API redirects, bypass caches, validate responses and have a bounded 15-second request lifecycle. Concurrent requests share bootstrap; Web Locks coordinates bootstrap across tabs where available. A failed authorization does not silently rotate identity. Responses are rejected if the owner changes or storage becomes unavailable during the request.

This is capability ownership, not an account-login system. Anyone with access to the browser profile has its report access. Clearing storage, using another profile/device, or switching storefront origins does not transfer ownership. Do not send owner capabilities to analytics, logs, URLs, support messages, or React props. Browser storage must be available and the saved capability must read back successfully before protected/purchase requests proceed. Legacy trial storage is preserved as possible evidence, never used to authorize access; its presence without an owner prevents automatic owner creation. Lost storage cannot be detected after all evidence is erased. There is no self-service legacy claim: use the original browser or a privately reviewed support process, never claim ownership using a session ID alone.

ClearCheck still masks account numbers before transmission and uses the same account payload. Name, optional email/SSN last four, and other entered account details are transmitted as disclosed. Public `chk_...` IDs now identify random owner-bound records; SHA-256 content digests are internal owner-scoped deduplication, not public auth or signed receipts.

## Checkout and portal

A synchronous script at the start of `index.html` removes known Stripe return and sensitive query parameters, including duplicate/case variants, before external resources or application modules load. It also scrubs history navigation. The page and API fetches use `no-referrer`; Netlify declares the same response header. Trial sessions from older returns are exchanged via owner-authorized `POST /api/clearcheck/trial/exchange`, never saved as ongoing auth or appended to API queries. Current backend trial returns may omit the session entirely and are checked using owner status. Legacy storage is left untouched for reviewed recovery and never grants payment. The initial navigation and any host redirect occur before this script: configure `Referrer-Policy: no-referrer` and query-free/redacted access logs on the active Render/CDN deployment; JavaScript cannot erase those requests or prior browser history entries.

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
