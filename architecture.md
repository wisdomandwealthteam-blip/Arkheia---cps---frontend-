# Frontend architecture

Keep React 18, Vite 6, Tailwind, and the repository's browser-history tab router. Add explicit public route IDs rather than replacing legacy routes. Reuse existing ClearCheck and other technical module components without changing API clients or owner/payment state logic. Netlify remains the production static host and Forms provider; the development preview is frontend-only.

Use shared payment sample records for the homepage and proof page, derived from the deterministic existing payment-demo logic. Keep the existing downloadable JSON receipt contract non-authorizing. Separate public product presentation from the legacy technical/reference module experiences. Reuse the Netlify form submission utility and static detection form.

Generate route-specific static HTML during the existing Vite build for searchable public content and account-page noindex metadata; update metadata on client-side navigation as well. Do not introduce a server or browser-based build prerendering.

## Visual direction

Preserve the existing ARKHEIA dark technical brand: deep navy surfaces, blue accents, legible pale text, Inter body type, and IBM Plex Mono display labels. The buyer-facing pages prioritize plain explanations and explicit evidence over decorative imagery. The EricScott.ai wordmark is the home link. Use restrained borders, roomy sections, a desktop copy/demo split, stacked mobile records, and visible focus rings. All decisions use text, not color alone; motion respects reduced-motion preferences.

## Delivery boundary

The user's GitHub repository is accessed through the enabled connector as remote `user-repo`. Work is based on its main history and pushed only to the requested feature branch. The managed Preview remote `origin` is separate and must not receive a main checkpoint or production publication for this PR-only task.
