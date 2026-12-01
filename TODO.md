# GovernanceCheck frontend outcomes

## Completed outcomes

- [x] **Preserve existing application behavior.** Keep `LandingPage.jsx` and `ClearCheckPage.jsx` byte-for-byte unchanged. Do not change existing ClearCheck endpoints, CORS origins, Stripe billing, checkout, trial, or unlock logic. Reuse the existing frontend, design system, API configuration, and dependency lockfile; do not introduce a new hosting configuration or billing flow.

- [x] **Add governance navigation without editing the landing page.** Register direct `/governance` navigation and a GovernanceCheck tab in `App.jsx`, with address-bar updates and back/forward handling. Because the landing page is protected, its existing GovernanceCheck pilot link is handled by a scoped click-capture wrapper in `App.jsx`. Match only the existing recipient and `GovernanceCheck Pilot` subject; preserve all other links, landing copy, and layout. Modified clicks retain their existing native behavior. Preserve checkout-return precedence and unrelated query/hash values.

- [x] **Reuse the three-step verification UX and institutional visual system.** Add `src/pages/GovernanceCheckPage.jsx` with the existing ink/paper/signal palette, typography, form components, and dark local-redaction sidebar. Steps are **Input + redaction**, **Redacted preview**, and **Full receipt**. At the top of Step 1, include the exact prefill-only buttons `Load Defective AI Output (Triggers HOLD)` and `Load Compliant AI Output (Triggers PASS)`. Loading a sample never submits an API request.

  Both samples use model `underwriting-v1`, domain `underwriting`, proposed action `APPROVE`, minimum confidence `0.85`, maximum unsupervised amount `10000`, and synthetic subject `SAMPLE-0001`. The defective sample uses confidence `0.68`, transaction amount `45000`, and human override `false`, triggering `LOW_MODEL_CONFIDENCE` and `UNSUPERVISED_HIGH_VALUE_ACTION`. The compliant sample uses confidence `0.96`, transaction amount `5000`, and human override `true`, producing PASS.

- [x] **Validate editable inputs and redact identifiers locally.** Allow a blank model ID so the backend can evaluate missing provenance. Support editable domain strings with `underwriting`, `credit_limit`, `claims`, and `agent_action` suggestions; proposed action, confidence score, human-override checkbox, both policy thresholds, transaction amount, and subject reference. Confidence values must be finite and between `0` and `1`; amounts must be finite and nonnegative. Empty, invalid, NaN, or infinite numeric inputs must never silently become valid defaults.

  Mask the subject reference with the existing `maskAccountNumber` helper before display or transmission. The raw reference input is password-type, with a masked hint and sidebar. Do not collect names, email, or SSN fields. Label model/domain/action as operational codes, include a client-side PII notice, and reject email-like values, spaces/names, and nine-digit SSN-like values across every permitted separator variant. Do not persist form inputs in browser storage or log them. Send only the explicit request allowlist; discard unrelated form fields.

- [x] **Integrate the exact backend request and receipt contracts.** Add only two governance methods to the centralized API client, reusing `API_BASE_URL`, request handling, and the existing optional API-key header. POST `/api/governance/check` sends the flat request below. GET `/api/governance/checks/{receipt_id}` sends only the receipt identifier, never form inputs.

  Step 2 displays the gate, finding codes and plain-English reasons, and the masked submitted payload. Step 3 retrieves the same stored receipt and displays its full identifier, SHA-256 digest, architecture version, evaluation timestamp in UTC, and findings. Include a JSON receipt download. Require `receipt_id` to equal `gov_` plus the lowercase 64-hex `sha256_digest`, architecture `PLATFORM-ARCHITECTURE-2026-V1`, ISO UTC evaluation time, and exact static rule codes/reasons in unique fixed order. PASS requires no findings; HOLD requires findings. Retain only the documented response fields and reject disagreement between POST preview and GET receipt.

- [x] **Handle async states and gate semantics safely.** Include loading, error, retry, back, and restart states. Edits, preset loading, restart, navigation, and unmount invalidate pending results so stale receipts cannot replace current state. HOLD means stop and review before downstream action. PASS means only the configured rules passed: it is not legal authorization, collected human approval, or permission to execute. No action execution or invented payment/unlock behavior is added.

## Exact request contract

There are exactly eight top-level keys; only `policy_thresholds` is nested:

```json
{
  "model_id": "underwriting-v1",
  "decision_domain": "underwriting",
  "proposed_action": "APPROVE",
  "confidence_score": 0.68,
  "human_override_required": false,
  "policy_thresholds": {
    "min_confidence": 0.85,
    "max_unsupervised_amount": 10000
  },
  "transaction_amount": 45000,
  "redacted_subject_ref": "*******0001"
}
```

The compliant request uses the same fields with confidence `0.96`, human override `true`, and transaction amount `5000`. Local form fields `action`, `amount`, and `subject_reference` map to `proposed_action`, `transaction_amount`, and masked `redacted_subject_ref`; obsolete nested envelopes are not sent.

Receipt rules, in order:

1. `LOW_MODEL_CONFIDENCE`: Model confidence is below the policy minimum.
2. `UNSUPERVISED_HIGH_VALUE_ACTION`: Transaction amount exceeds the unsupervised policy maximum without required human override.
3. `MISSING_MODEL_PROVENANCE`: Model provenance is missing or unknown.

Receipt identity and consistency validation do not authenticate a digital signature or independently recompute the backend digest. The backend reuses ClearCheck's existing canonical content-addressed SHA-256 implementation.

## Final validation evidence

- `npm test`: **73 passed**, zero failed, cancelled, skipped, or TODO.
- `npm run build`: **1/1 final production build passed**, 50 modules transformed.
- Offline cross-repository integration: **2/2 cases passed** using the real frontend sample payload builder, backend TestClient POST, deterministic replay, GET lookup, and frontend receipt validation. No live URL requests were used.
- Full backend pytest suite after replay-integrity hardening: **432 passed**.
- `git diff --check` passed. Protected landing/ClearCheck/billing files and the dependency lockfile remain byte-identical to the original revision. Existing request/ClearCheck API methods and checkout/trial/portal sections are unchanged.
- Node tests exercise helpers and actual source component handlers through a minimal test-only hook adapter. Real React/JSX production compatibility is checked by Vite. No browser or screenshot testing was performed.

## Boundaries

Existing hosting must retain SPA fallback support for direct `/governance` reloads; hosting was not inspected or modified. The existing locked toolchain's audit findings (one moderate esbuild issue and one high Vite issue) remain unchanged; upgrading the toolchain is outside this feature's scope. No new dependencies were added.

## Remaining verification gates — additive implementation

- [x] Add SettlementCheck at `/settlement`, ProvenanceCheck / MusicGuard at `/provenance` and `/musicguard`, CustodyCheck / CUSTOS at `/custody` and `/custos`, and EdgeVerify at `/edge`. Show all four cleanly alongside ClearCheck and GovernanceCheck in desktop and mobile navigation, preserving existing checkout-return precedence and history behavior.
- [x] Reuse GovernanceCheck's exact three-step layout: **1 Input + redaction → 2 Redacted preview → 3 Full receipt**, including editable prefill-only `Load Defective ... (Triggers HOLD)` and `Load Compliant ... (Triggers PASS)` presets and JSON receipt download. Mask subject references locally; transmit only operational allowlisted fields and the masked reference. Do not store raw inputs or execute any downstream action.
- [x] POST `/api/settlement/check`: integer `splits_bps` sum must equal `10000` (`SPLIT_CONSERVATION_VIOLATION`); positive integer `gross_amount_cents > 0` (`INVALID_GROSS_AMOUNT`). POST `/api/provenance/check`: nonempty `isrc` and `audio_fingerprint_sha256` (`MISSING_PROVENANCE_HASH`), `rights_cleared == true` (`UNVERIFIED_RIGHTS_CHAIN`), and integer split sum `10000` (`SPLIT_CONSERVATION_VIOLATION`).
- [x] POST `/api/custody/check`: `signatures_collected >= quorum_required` (`INSUFFICIENT_QUORUM_SIGNATURES`), `policy_window_active == true` (`EXPIRED_OR_INACTIVE_CUSTODY_POLICY`), and `release_amount <= custody_limit` (`CUSTODY_LIMIT_EXCEEDED`). POST `/api/edge/check`: `node_attestation_valid == true` (`UNATTESTED_EDGE_NODE`), `telemetry_within_bounds == true` (`SENSOR_INVARIANT_BREACH`), and nonempty `offline_queue_hash` (`MISSING_LOCAL_AUDIT_HASH`).
- [x] Validate `PLATFORM-ARCHITECTURE-2026-V1` receipts with `receipt_id`, `gate` (`PASS` / `HOLD`), `findings`, `sha256`, and UTC `timestamp`; prefixes are `stl_`, `prv_`, `cst_`, and `edg_` followed by their SHA-256. Step 3 exposes the same complete receipt returned by POST, without fabricating a GET endpoint or local gate decision. Discard stale responses after edits, samples, navigation, and unmount; fail closed on invalid receipts.
- [x] Keep `LandingPage.jsx`, `ClearCheckPage.jsx`, `GovernanceCheckPage.jsx`, `public/_redirects`, CORS, and all Stripe logic byte-identical. Add browser-free automated coverage and run all 73 existing frontend tests plus new tests and `npm run build`.

### Remaining gates validation evidence

`npm test`: **123 passed** (73 existing + 50 additive tests), no failures, skips, or cancellations. `npm run build`: passed, 56 modules transformed. Real offline frontend-builder → backend TestClient POST → frontend-validator integration: **8/8 PASS/HOLD cases passed**, with stable receipt identities on replay and no live requests. Backend application suite: **797 passed** (449 existing, including the original 432, + 348 additive tests). SHA-256 comparisons confirm all four protected frontend files are byte-identical; existing billing helpers and dependency lockfile are also unchanged. A read-only review found no actionable wiring defects. No browser was launched, no hosting/CORS changes were made, and no new dependencies were added to the frontend.

Delivery uses the user's existing GitHub remotes and authorized direct commits/pushes to `main`, not a new Manus deployment or hosting configuration.

## Consumer ClearCheck accurate copy and disclosures — November 30, 2026

The user's latest instruction explicitly authorizes changes to the consumer landing page and ClearCheck copy. Earlier byte-identical requirements for those two UI files describe previous feature deliveries, not this update. Preserve their request/payment behavior and all separate ClearGate source/configuration. Skip Netlify access; deliver by authorized commit and push to this repository's main branch.

- [x] Landing/input copy accurately describes entering account dates, balances, and statuses; browser-side account-number masking before submission; and deterministic timeline/status/balance checks with a SHA-256-derived Check ID, not a cryptographic signature. Do not claim document upload, page numbers, verbatim document quotes, APR recalculation, fee/clause audits, legal certification, or credit repair. Remove unsupported ClearCheck proof counters and examples while preserving the current visual language.
- [x] Clearly visible Aspects Media Group LLC disclosures exclude legal advice/representation, credit repair, and financial/tax advice above the check CTA and form submit control, on report preview/full report, and in the footer/terms. No-findings results must not imply legal clearance or advice to sign.
- [x] Preserve the existing account-number masking implementation, exact API payload construction and backend calls to https://arkheia-cps-10.onrender.com, Stripe checkout/trial/return handling, and report access locks. Leave ClearGate and its configuration/source untouched. No secrets are printed, committed, or exposed, and the prohibited branding adjective is absent from new copy, comments, and metadata.
- [x] Run the available frontend build/test checks, report every modified file and errors encountered, verify Render /health and known live domain responses, and distinguish the GitHub source update from independently confirmed deployment. No Stripe Live Mode or DNS settings are changed.

### Consumer validation evidence

The pre-edit frontend baseline passed 141 tests. The updated suite passed 158/158, including 17 new browser-free consumer copy, disclosure, masking, preview, locked/unlocked-report, and single-report/trial-checkout cases. After adding the review-requested explicit footer representation/credit-repair exclusions, all 17 affected tests passed again. Final `npm run build` passed (57 modules); `git diff --check` passed. The repository does not define a lint command. Its unchanged locked dependency audit reports one moderate and one high finding; no dependency upgrade is included in this copy-only change.

Byte comparisons against b0d4ca5877099c74ea27d8dcabdb1c3e530256b4 confirm unchanged API client, masking helper, navigation, billing helpers/page, other gate pages, styles, package/lockfile, SPA redirects, ClearCheck request/payload and Stripe handlers, and App trial/checkout/navigation logic. The separate ClearGate worktree remains clean at ba5a11372128775115bfcbcb3ddc68654994905f. A masked scan of 56 source/public text files found no prohibited adjective or credential-pattern matches; this is a bounded scan, not a universal secret-exposure certification.

Read-only live API schema inspection confirmed the structured ClearCheck account inputs and unsigned report/preview fields. Render health returned HTTP 200 with `status: ok` at 18:50:50 UTC on November 30. An initial generic-client domain recheck returned 403; the subsequent identified-client recheck at approximately 18:51:17 UTC returned HTTP 200 for both https://ericscott.ai/ and https://www.ericscott.ai/, with www redirecting to the root. Read-only domain bindings remain active. These are the unchanged ClearGate URLs, not proof that the consumer update is deployed there. No live check submissions, payment/session creation, database writes, DNS edits, or Netlify access were performed. The user states Netlify auto-deploys from this GitHub main branch; the consumer site URL and completed deployment are not independently verified in this task.

## Live ClearGate™ Mandate Verifier — December 1, 2026

This latest approved request permits additive ClearGate frontend source on feat/live-mandate-verifier-20261201; historical protection and main-delivery notes above remain evidence of earlier tasks, not current instructions. The parent owns commit/push/PR. No backend changes, deployment, merge, hosting changes, new managed project, browser, or screenshots.

- [x] **Add a home verifier section without altering consumer flows.** Render “Live ClearGate™ Mandate Verifier” through an App.jsx wrapper next to LandingPage. Preserve LandingPage.jsx, ClearCheckPage.jsx, billing/payment/API-key consumers, existing APIs, styles, dependencies, and lockfile. Reuse paper/ink/signal, fonts, and Tailwind; no new image assets.
- [x] **Display honest independent live telemetry.** On mount GET https://arkheia-cps-10.onrender.com/api/clearance/head without API key or credentials. Show policy_version, lamport, receipt count length, and truncated chain_head, normalizing existing head_hash or chain_head, with full hash accessible. Supply manual refresh/retry, no polling, and loading/offline/error states without fabricated zeros or sandbox-as-production telemetry.
- [x] **Run explicit isolated scenarios and validate server responses.** Exact buttons: Compliant Refund ($45.00), Over-Cap Escalation ($2,500.00), Tampered Signature. Clicks POST /api/clearance/demo-verify with JSON scenario only; no automatic POST. Display exact CLEARED/BUDGET_ESCALATION/REQUEST_SIG verdict, audited_reason_code, canonical_receipt_sha256, and signature_verification statuses. Validate shared ../contract.json schema/disclaimers/scenario/decision/reason/status/hash/policy consistency. Clearly label real engine in isolated sandbox, no refund or execution permission, sandbox ledger independent from live telemetry, and server-reported signature checks rather than clientverified cryptography.
- [x] **Bound async behavior and verify offline.** Use bounded fetch timeouts, redirects forbidden, credentials omit, stale-response and unmount invalidation, and disabled scenario controls during requests. Handle 404 feature-not-deployed, 429, network/offline, malformed response, and other errors gracefully. Add dedicated src/utils/clearanceDemo.js, src/components/LiveMandateVerifier.jsx, and tests/clearance-demo.test.js using existing componentHarness/loadComponents extraExports. Run npm ci with the existing lockfile, native node tests, and Vite build; keep full install/test/build logs outside the repo in ../artifacts and report results and any contract deviations.

### Live verifier validation evidence

Final `npm test`: **230/230 passed**, zero failures, cancellations, skips, or TODO (158 existing tests plus 72 new verifier tests). Final `npm run build`: passed, 59 modules transformed; no build warnings. `npm ci` used the unchanged lockfile and reported the existing two audit findings (one moderate, one high); no upgrade or new dependency was introduced. The repo does not define a lint script; managed post-edit diagnostics were unavailable, so native syntax/tests and the production JSX build supplied diagnostics.

Protected landing/ClearCheck/billing pages, existing API/billing/redaction/navigation utilities, styles, dependency manifests/lockfile, Tailwind configuration, and SPA redirects remain byte-identical to HEAD. The landing-only click-capture wrapper was preserved inside the new home wrapper after an initial regression identified its single-child invariant. Two initial new test-harness assertions (unexpanded helper text and cleanup ordering) were corrected; final tests pass without modifying existing tests. Full install, test, and build logs are outside the repo in `../artifacts/frontend-install.log`, `../artifacts/frontend-test.log`, and `../artifacts/frontend-build.log`.

No shared-contract deviations are known. The frontend performs response-shape and consistency validation, including signed artifact shape/binding, but does not independently perform Ed25519 verification, JCS canonicalization, or hash recomputation; the UI explicitly labels cryptographic results and hashes server-reported. Direct real backend TestClient responses through the actual frontend fetch/validation utilities passed **8/8 cross-repository checks**: all three scenarios with available and unavailable telemetry, plus head normalization and unavailable-head rejection. Demo receipt signatures and full signed-receipt JCS hashes were independently checked, and the disposable production-fixture head and records remained unchanged. A bounded read-only integration review found no material issues. GitHub delivery uses separate feature branches and review PRs; no live demo POST, production backend write, browser/screenshot, hosting change, merge, or deployment is included.
