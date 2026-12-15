# Deploy EricScott.ai on Render

This frontend targets the existing Render static site serving `https://ericscott.ai`. The repository supplies route-specific HTML and a static-site Blueprint in `render.yaml`. It does not deploy resources, configure DNS, or change the live service by itself.

## Confirm the existing frontend before import

The Blueprint uses `name: arkheia-cps-web`, matching the frontend name referenced by the backend's existing CORS configuration. **Verify the exact existing frontend service name and service ID in Render before importing or syncing the Blueprint.** A CORS hostname is not proof of the current service's identity.

Confirm that the selected service owns the `ericscott.ai` custom domain and points to this frontend repository. Inspect Render's proposed changes before applying them. Stop if the plan would create an unintended second frontend or target a backend. If the actual frontend name differs, update the name in `renderRenderBlueprint()` and regenerate `render.yaml` together before continuing.

The supported static-site settings are:

| Setting | Value |
| --- | --- |
| Blueprint service type | `web` |
| Runtime | `static` |
| Production branch | `main` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Public build-time API origin | `VITE_API_BASE_URL=https://arkheia-cps-10.onrender.com` |

`VITE_API_BASE_URL` is bundled into the browser at build time. Changing it requires a new frontend build. It contains only a public HTTPS origin; never put API secrets, signing keys, database credentials, or private tokens in a `VITE_*` variable. Keep backend credentials on the backend. The existing backend supports the exact frontend origin `https://ericscott.ai` in CORS; preserve that exact origin rather than introducing wildcard access.

## Deploy in this order

1. Confirm the existing frontend identity and custom domain as described above. Record its current configuration so an operator can restore it if needed.
2. Merge and deploy the separate backend change exposing `POST /api/pilot/inquiries` at the configured API origin. Confirm deployment and endpoint availability from backend configuration, logs, and the backend's own tests before releasing the frontend. A static-site rewrite is not an API implementation.
3. Merge the frontend change to `main` only after the backend endpoint is available. Run the local validation below and verify the public build-time API origin in the existing Render service.
4. In the existing frontend's Dashboard **Redirects/Rewrites**, manually remove `/* -> /index.html` and every other blanket rewrite that turns unknown paths into `200` responses. This includes `/* -> /404.html` and broad rules such as `/products/* -> /index.html` or `/products/* -> /products/index.html`. Check for stale rules that match unsupported paths or shadow the exact rules. Do this before production signoff.
5. Review and apply the Blueprint or its equivalent settings to the confirmed existing static site. Ensure the production branch is `main`, the publish directory is `dist`, and the build uses `npm ci && npm run build`. No server, proxy, or edge worker is introduced here.
6. After the deploy, perform operator-controlled, read-only document checks on the custom domain. Check route-specific HTML, static resources, private headers, aliases, and unknown-path status. Do not submit live pilot inquiries or other forms merely to validate frontend routing.

Render's [Blueprint specification](https://render.com/docs/blueprint-spec) says route entries add or update rules; routes omitted from YAML remain configured. **Adding `render.yaml` does not remove an existing Dashboard catchall.** Inspect the effective Dashboard rules after syncing, not just the checked-in file.

## Exact route entries and file shadowing

`STATIC_PAGE_PATHS` in `scripts/generate-public-pages.mjs` derives from the metadata registry and currently contains 29 paths. Every path has its own generated physical HTML entry. Examples:

| URL | Generated file |
| --- | --- |
| `/` | `dist/index.html` |
| `/products` and `/products/` | `dist/products/index.html` |
| `/products/arkheia` and `/products/arkheia/` | `dist/products/arkheia/index.html` |
| `/proof` and `/proof/` | `dist/proof/index.html` |
| `/pilot` and `/pilot/` | `dist/pilot/index.html` |
| `/docs` and `/docs/` | `dist/docs/index.html` |
| `/industries/devops` and `/industries/devops/` | `dist/industries/devops/index.html` |

The same scheme covers all existing client routes, including private dashboard, billing, portal, orders, and sign-in shells. Each directory entry is byte-identical to its retained `dist/pages/*.html` counterpart. Both copies preserve route-specific metadata, initial content, built resources, and the original early payment-return scrub. The root entry is the generated homepage, not a generic fallback shell.

The Blueprint contains explicit clean and trailing-slash rewrites for every non-root route to its own `/<route>/index.html`. Render does not apply rewrite rules to the domain root; `/` serves the generated physical `dist/index.html` directly. `/connect` and `/connect/` instead rewrite to `/connect.html`, preserving the standalone contact card. `/musicguard` and `/musicguard/` redirect to `/provenance`; `/custos` and `/custos/` redirect to `/custody`. These aliases do not match nested paths or `/products/musicguard`. The built physical `harmony.html` entry remains available unchanged.

According to Render's [redirect and rewrite documentation](https://render.com/docs/redirects-rewrites), an existing resource takes precedence over rewrite rules. Render then uses the first matching rule. With no file and no matching rule, Render returns a native `404`. Physical directory entries therefore provide the correct content even before exact rewrites are considered. Do not add a broad `/products/*` fallback or a `/*` homepage rewrite.

## Unknown paths and the 404 body

`/missing`, `/products/unknown`, `/docs/missing`, and `/industries/unknown` have neither generated resources nor rules. They must reach Render's native `404`, including trailing-slash variants. Unknown paths must not return homepage HTML or a `200` response containing an error message.

A rewrite to `/404.html` does not establish a `404` status; it serves a resource with a `200` response. This Blueprint contains no catchall and no invented status field. Render's static-site documentation does not document a supported custom-404-status configuration. If a custom response body with guaranteed `404` status requires a server or edge layer, evaluate that separately; it is outside this static-site change.

The existing clean `public/404.html` remains for Netlify and local Vite handling. It is also a physical file in `dist`; requesting `/404.html` itself is a normal resource request, not an unknown-route status test.

## Headers and Netlify portability

The Blueprint sets `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and the existing camera, microphone, and geolocation restrictions. Service-worker and verification assets retain `no-cache`, and verification WASM uses `application/wasm`.

Private shells receive `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow` on clean URLs, slash URLs, physical directory index URLs, and legacy `pages/*.html` URLs. Their initial HTML contains no owner capability or account records. During production signoff, inspect headers on all these URL forms to confirm the effective Render configuration.

`netlify.toml`, `public/_redirects`, generated `dist/_redirects`, and `dist/pages/*.html` remain for backward-compatible Netlify and local previews. `_redirects` is Netlify configuration; Render does not use it. Its Netlify-only `/* /404.html 404` rule does not set Render's status behavior.

## Local validation and snapshot maintenance

Run from the repository root:

```sh
node --test tests/render-routing.test.js
npm run build
```

`tests/render-routing.test.js` checks the Blueprint snapshot against the pure renderer and route registry, all client routes including Connect, exact aliases, private headers, and every generated directory index. The fixture verifies retained `pages/*.html` output, metadata, built-resource links, and byte-for-byte scrub preservation.

The test's small routing model exercises documented file-shadowing, first-match, and no-match semantics. It is explicitly a local model, not a live Render smoke test. The fixture's JavaScript and CSS stand in for built resources; the separate production build verifies actual output. These checks do not prove that existing Dashboard routes were removed or that backend inquiry delivery is deployed.

When route definitions or Blueprint settings change, regenerate the checked-in snapshot without deploying:

```sh
node --input-type=module -e 'import { writeFile } from "node:fs/promises"; import { renderRenderBlueprint } from "./scripts/generate-public-pages.mjs"; await writeFile("render.yaml", renderRenderBlueprint());'
```

For post-deployment signoff, request the homepage, product directory and each product, proof, pilot, docs, industry pages, every other registered route, and Connect. Verify that each response has its own expected title and initial heading. Check aliases with redirect-following disabled. Check unknown paths for an actual `404`, and check `harmony.html`, the built JavaScript/CSS, and verification assets as physical resources. Keep these checks read-only; do not POST to the live backend or submit a form during routing validation.
