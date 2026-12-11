Update the main homepage (`/`) of `wisdomandwealthteam-blip/Arkheia---cps---frontend-` to follow the Homepage Rewrite Guide below, while strictly preserving all existing routes, interactive demos, Stripe checkout flows, and legal/scope disclaimers.

HARD GUARDRAILS (DO NOT BREAK):
1. Do NOT modify `/edge` (`EdgeWasmPanel.jsx`), `/pilots`, `/sandbox`, `/connect`, or any backend API endpoints. Only update the homepage (`/`) components and copy.
2. Keep every existing interactive demo (including the `PAST_DUE_EXCEEDS_BALANCE` illustrative demo), ClearCheck™ free consistency preview / Stripe checkout link, and Sandbox / Pilots links functional.
3. Preserve all existing disclaimers verbatim:
   - Findings are informational only and do not replace legal, financial, or tax advice.
   - `1,861+ passing tests` is the reported engineering baseline only, not a live health metric or certification.
   - Current public ClearCheck™ checks entered account dates, balances, and statuses (not contracts or royalty rights).
   - Architecture overview does not mean every module is publicly self-serve.
   - Account-number masking language and Stripe terms note ("Review the current price and terms in Stripe before paying").
4. Keep `™` symbols on first/key uses of ARKHEIA 7™ and ClearCheck™. Never say "software for businesses" or "AI software" alone, and never imply certification or legal/financial/tax advice.

HOMEPAGE STRUCTURE & COPY TO APPLY:

1. Hero Section (above the fold)
- Headline (no technical jargon): "AI agents that act without permission cost companies real money. ARKHEIA 7™ stops them before they execute."
- Subhead: "ClearCheck™ verifies account consistency with fixed rules and returns an auditable private Check ID. ARKHEIA 7™ is the Deterministic Agent Gate that checks mandates and issues hash-chained, signed decision receipts before any action runs."
- Plain-English gloss under subhead: "Same numbers in, same findings out—every time."
- Keep the existing `PAST_DUE_EXCEEDS_BALANCE` illustrative demo visible near the hero.

2. Problem Section (immediately below the hero)
- Copy: "Your AI agent can spend, sign, or send before anyone reviews it. That creates real financial and operational risk. ARKHEIA 7™ makes the agent check with you first—like a bank teller who must get manager approval before releasing funds. ClearCheck™ does the same for account data: it compares the dates, balances, and statuses you enter against fixed rules and flags inconsistencies before they become surprises."
- Keep the informational-findings disclaimer visible nearby.

3. How It Works (above technical depth)
- Heading: "How It Works"
- Step 1: "You set the rules and limits (what the agent or account data is allowed to do)."
- Step 2: "Before anything happens, ARKHEIA 7™ or ClearCheck™ checks the proposed action or data against those rules and either allows it or stops it."
- Step 3: "You receive a permanent record: for ARKHEIA 7™ a hash-chained, signed decision receipt (a tamper-evident log you can audit later); for ClearCheck™ a private Check ID tied to the findings (an owner-bound record of exactly what was checked)."

4. Technical Depth Section (below the fold)
- Heading: "For Technical Reviewers"
- Keep all existing technical claims and add a one-line "Why this matters" translation under each:
  - Deterministic AST patching + POSIX sandbox: the agent can only edit code and run tools inside a locked-down environment. Why this matters: prevents the agent from changing its own rules or escaping the sandbox.
  - Zero-float enforcement using integer allocations 0–10,000 basis points: all limits and splits are exact integers, never floating-point. Why this matters: no rounding surprises that could let an agent overspend or misallocate.
  - Four-state swarm defense (`ALLOW` / `THROTTLE` / `QUARANTINE` / `HUMAN_RELEASE`): abnormal behavior can be slowed, isolated, or held until a human signs a release. Why this matters: stops runaway agent loops before they drain accounts or production systems.
  - Hash-chained, Ed25519-signed decision receipts (ARKHEIA 7™) and private Check ID (ClearCheck™): every decision is written to a permanent, verifiable record before the action is released. Why this matters: you can prove exactly what was allowed or denied and reproduce the state after a restart.
  - 1,861+ passing tests: reported engineering baseline only. Why this matters: shows the core logic has been exercised; it is not a certification or live health metric.
- Retain the honest scope note that the architecture overview does not mean every module is publicly self-serve.

5. Trust Signals
- Copy: "Every check produces a receipt you can audit. ClearCheck™ returns a private Check ID linked to the exact findings from the fixed rules you ran. ARKHEIA 7™ returns hash-chained, signed decision receipts. The 1,861+ tests confirm the engineering baseline that produces these consistent results—they are not a certification. All findings remain informational and do not replace legal, financial, or tax advice."

6. Dual-Audience Call to Action
- Primary (business): "See it verify a real account" -> links to the existing ClearCheck™ free consistency preview / self-serve flow (keep "Review the current price and terms in Stripe before paying" visible near the ClearCheck™ CTA).
- Secondary (engineer): "Request a technical walkthrough" -> links to the existing sandbox, live mandate verifier, or pilot intake.

VERIFICATION BEFORE FINISHING:
- Run `npm run build` to ensure zero JSX/Vite build errors.
- Summarize every file changed and confirm all 5 checklist items (jargon-free hero headline, all technical claims + "why this matters" lines preserved, dual CTAs wired to existing routes, all disclaimers intact, `™` symbols present).
