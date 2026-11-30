# Consumer ClearCheck copy and disclosures — November 30, 2026

Update only `wisdomandwealthteam-blip/Arkheia---cps---frontend-`. The separate ClearGate workspace, domains, payment routes, and hosting are not part of this change. Keep the current consumer frontend layout, palette, typography, navigation, and backend request behavior.

Describe ClearCheck as a fixed-rule timeline, balance, and account-status consistency checker over manually entered account data. Explain that account numbers are masked in the browser before submission; name, email, and optional SSN last four are submitted to the service. Describe `chk_...` as a SHA-256-derived Check ID, not a digital signature, document receipt, or proof of legal compliance. Do not advertise document upload, APR/amortization calculations, fee/clause analysis, page references, legal certification, or credit repair.

Use shared disclosure components above the primary check CTA and form submit control, on preview/full-report states, above paid-access controls, and in a readable footer terms disclosure. Name Aspects Media Group LLC, state informational-only use, and exclude legal advice/representation, financial/tax advice, and credit repair. The absence of detected findings is not advice to sign, fund, or approve anything.

Replace misleading ClearCheck landing examples, proof counters, institutional mode descriptions, and paid-access promotional copy with source-supported behavior. Preserve all request methods, endpoints, payload assembly, masking functions, locks, Stripe redirects, trial verification, and checkout query handling. Keep other product modules and backend source unchanged.

## Project structure

- `src/pages/LandingPage.jsx`: consumer hero, value strip, example, and embedded account-check form.
- `src/pages/ClearCheckPage.jsx`: account entry, masked-account submission, preview, report access, and existing Stripe actions.
- `src/components/ClearCheckDisclosures.jsx`: consistent scope and report notices plus footer/terms text.
- `src/components/ResultPanel.jsx`: unlocked account-check findings.
- `src/App.jsx`: application shell and footer; payment/session logic remains unchanged.
- `index.html`: consumer title and description, with existing icons and fonts retained.
- `src/utils/`: existing API clients, navigation, and redaction, intentionally untouched.
- `tests/`: existing browser-free handler tests plus focused consumer copy/privacy/payment regressions.

This is an existing external GitHub repository, not the bound Manus ClearGate project. Do not migrate it or change infrastructure. Build and tests use the checked-in npm lockfile. A GitHub source update is not proof of successful Netlify publication; report a live consumer deployment only when its URL and revision can be verified.
