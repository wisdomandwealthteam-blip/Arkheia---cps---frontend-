# Buyer frontend requirements

Implement the supplied buyer funnel in the existing EricScott.ai React/Vite frontend, starting from `main` at `dac01c2`. The optional `feat/pr1-homepage-pilot-funnel` branch did not exist on initial inspection. The initial suite passes all 344 tests.

Preserve API origin configuration (`VITE_API_BASE_URL`), endpoint names, request/response contracts, ClearCheck intake and privacy disclosures, owner capabilities, checkout/portal/orders behavior, `/connect`, `/harmony.html`, `/sandbox`, and the Netlify `pilot-inquiry` handler and static detection form. No backend, Render, or production deployment changes are authorized. Keep existing direct URLs and query return behavior.

The header presents EricScott.ai, Products, Proof, Docs, Sign in, and Discuss a paid pilot. Mobile presents logo and an accessible Menu; no floating CTA. Group account tools under Sign in and Developer under Docs. Footer includes Contact, Privacy, Terms, Docs, Sign in, and relevant legacy industry links.

Homepage: exact payment-verification hero copy, desktop copy/demo columns, mobile copy/buttons/demo order, a fixed $12,500 three-case simulation with explicit rule/decision/reason, sample proof download, proposed pilot workflow steps, inline sample record, 30-day design pilot summary, `/products` link, and `#paid-pilot` compatibility. No invoice scanning, real payment execution, fake customer outcomes, patent claims, or broad guarantees.

Public product directory and four product pages: ARKHEIA first; other verification tools and demo/reference/illustrative modules clearly identified. Consistent five-section product structure. ClearCheck reuses the existing intake unchanged. MusicGuard publicly labels ProvenanceCheck and explicitly does not establish ownership or clear rights. EdgeVerify describes only the supplied fields checked, without physical-site guarantees.

Proof shows all three complete simulated records and separates simulation from live technical evidence. Docs begins with Quickstart, Integration, API reference, Sample responses, Sandbox and retains architecture, technical walkthrough, supported API contracts, and experimental boundaries. `/pilot` combines scope and one inquiry form; `/pilots` remains working. On 2xx acceptance show “We received your pilot inquiry.” Keep entered text on failure, retry guidance, and a direct mailto backup. Disable submit while sending; warn against account numbers and client data. $25,000 is specific to the enterprise design pilot, not every inquiry.

SEO: unique public-route titles/descriptions/canonical URLs and useful initial HTML; private account pages noindex, nofollow. Extend Netlify exact routes without breaking legacy redirects or true 404 handling.

Verification: preserve regression coverage, update obsolete copy/layout expectations only where explicitly superseded, add new route/nav/layout/form tests, run `npm test && npm run build`, and verify 360px layout, touch targets, keyboard access, and non-color decision text. Deliver a clean GitHub PR branch with file-by-file and verification summaries. Do not merge into main or deploy production.
