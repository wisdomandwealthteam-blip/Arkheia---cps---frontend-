// Consumer landing copy describes the implemented account-data workflow.
import { useState } from "react";
import ClearCheckPage from "./ClearCheckPage";
import { ClearCheckScopeNotice, CHECK_ID_NOTICE } from "../components/ClearCheckDisclosures";

const PILOT_MAILTO =
  "mailto:admin@aspectsmediagroup.com?subject=ARKHEIA%20DVE%20Pilot%20Request";

const CONTRACT_STAGES = ["Account Entry", "Fixed Checks", "Findings", "Check ID", "Full Report"];

// Illustrative determinism demo (original ClearGate hero element). Values mirror
// the PAST_DUE_EXCEEDS_BALANCE example below — not a customer result.
const DEMO_INPUT = { reported_balance: 500, reported_past_due: 700, account_status: "open" };
const DEMO_CHECKS = [
  { label: "timeline_checks", value: "0 findings" },
  { label: "balance_checks", value: "1 finding" },
  { label: "status_checks", value: "0 findings" },
];
const DEMO_FINDINGS_COUNT = 1;

// ARKHEIA 7™ — Deterministic Agent Gate v1.0.1 architecture summary,
// from wisdomandwealthteam-blip/ARKHEIA--CPS-- arkheia_clearance/README.md.
const ARKHEIA7_PILLARS = [
  {
    title: "Mandate Verification",
    code: "POST /api/mandate/verify",
    body: "Deterministic pre-execution verification for agent tool calls. The wire format is strict canonical JSON — duplicate keys, floats, and NaN are rejected — and every agent-to-agent delegation hop must stay inside its parent's scope, amount, and authority window.",
  },
  {
    title: "Aegis Swarm Defense",
    code: "POST /api/aegis/evaluate",
    body: "A four-state machine — ALLOW, THROTTLE, QUARANTINE X* (absorbing), HUMAN_RELEASE — driven by integer drift thresholds in basis points. The only exit from quarantine is a quorum-signed Release bound to the exact quarantine receipt hash.",
  },
  {
    title: "Receipt Before Effect",
    code: "ARKHEIA/clearance/receipt/v1",
    body: "Every decision is committed to a hash-chained, Ed25519-signed receipt ledger before a response or permit is released. Engine state is a fold over the verified chain, so a restart reproduces state exactly.",
  },
  {
    title: "Bounded Authority & Conservation",
    code: "Lamport ticks · Σbps = 10000",
    body: "Permits expire on exclusive Lamport ticks bounded by the verified CUSTOS lease, and split allocations must conserve exactly 10,000 basis points under Hamilton largest-remainder rounding.",
  },
];

const BUYER_ROI_CARDS = [
  {
    title: "Zero Unauthorized Execution",
    body: "Cryptographic Ed25519 mandate verification blocks out-of-policy payouts, deployments, and API mutations before state or funds move.",
    metric: "PRE-EXECUTION",
  },
  {
    title: "Tamper-Evident Audit Receipts",
    body: "Every verification returns a deterministic SHA-256 receipt (chk_... or signed mandate) for instant compliance proof—eliminating manual post-incident log reconstruction.",
    metric: "INSTANT PROOF",
  },
  {
    title: "Bounded Blast Radius",
    body: "Hard cap enforcement and Aegis four-state containment stop runaway agent loops before a single misconfigured action drains a treasury or production quota.",
    metric: "HARD LIMITS",
  },
];

const COMMERCIAL_LANES = [
  {
    name: "ClearCheck™ Self-Serve",
    commercialModel: "Live Stripe Checkout",
    body: "Instant browser-masked timeline, balance, and status verification with per-report unlock wired to the existing Stripe checkout button.",
    detail: "Start with a free consistency preview, then unlock the full report.",
    action: { label: "Start ClearCheck →", onClick: scrollToClearCheck },
  },
  {
    name: "30-Day Founding Design Pilot",
    commercialModel: "$25,000",
    body: "Dedicated ARKHEIA 7™ gate integration, custom mandate policy rules, and direct engineering onboarding for fintech and AI infrastructure teams.",
    detail: "3 founding slots. The pilot fee credits directly toward an annual enterprise license upon sign-off.",
    featured: true,
    action: { label: "Request Founding Pilot →", href: pilotMailto("Founding Design") },
  },
  {
    name: "Metered Verification API",
    commercialModel: "Usage-Based",
    body: "Pay-per-verification and cryptographic clearance via REST API (ARKHEIA DVE™ & Ed25519 mandate clearing) with volume tiers and webhook receipts.",
    detail: "Scale from evaluation traffic to production verification.",
    action: { label: "Discuss API Access →", href: pilotMailto("Metered Verification API") },
  },
  {
    name: "Enterprise Governance License",
    commercialModel: "Custom Annual Contract",
    body: "Full ARKHEIA 7™ execution authority layer, Aegis swarm containment, custom key custody, and dedicated SLA for security architects and DevOps teams.",
    detail: "Annual terms, deployment scope, custody model, and SLA are defined during intake.",
    action: { label: "Start Enterprise Intake →", href: pilotMailto("Enterprise Governance License") },
  },
];

function scrollToClearCheck() {
  const el = document.getElementById("clearcheck-module");
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => {
    el.querySelector("input, select, textarea, button")?.focus({ preventScroll: true });
  }, 600);
}

function pilotMailto(product) {
  return `mailto:admin@aspectsmediagroup.com?subject=${encodeURIComponent(product)}%20Pilot`;
}

const BADGE_STYLES = {
  "ACCOUNT CHECKS": "border-risk-low/30 bg-risk-low/10 text-risk-low",
  "API MODULE": "border-signal/30 bg-signal/10 text-signal",
  "REFERENCE MODULE": "border-risk-moderate/30 bg-risk-moderate/10 text-risk-moderate",
};

const GATE_MODES = [
  {
    label: "1. Timeline Checks",
    context: "Compare entered account opening, closing, and activity dates with the report date. The implemented rules flag inconsistent date ordering and future dates.",
    output: "Output: timeline findings from the dates you submit.",
  },
  {
    label: "2. Balance Checks",
    context: "Compare reported balances, past-due amounts, and an optional credit limit. For example, a past-due amount larger than the reported balance is flagged.",
    output: "Output: balance-consistency findings, not payment or APR recalculation.",
  },
  {
    label: "3. Status Checks",
    context: "Compare account status with the dates and balances supplied. A paid account with an outstanding balance or an open account with a closing date can produce a finding.",
    output: "Output: account-status findings, not legal clearance or credit-repair advice.",
  },
];

const VALUE_CARDS = [
  {
    title: "Account Numbers Masked Before Submission",
    body: "Your browser masks account numbers before the preview request. For longer numbers, the final four characters remain visible. This feature does not redact your entire identity or a document.",
  },
  {
    title: "Fixed Rules for Dates, Balances & Statuses",
    body: "Enter account dates, balances, and statuses. ClearCheck compares those values using the implemented timeline, balance, and status-consistency rules; it does not generate a legal opinion.",
  },
  {
    title: "A SHA-256-Derived Check ID",
    body: "Each submission receives a content-derived Check ID and a finding summary. Unlock access to view the full rule findings. The ID is a hash-based identifier, not a cryptographic signature.",
  },
];

export default function LandingPage({ onEnter, apiKey, trialSessionId }) {
  const products = [
    {
      name: "ClearCheck™",
      useCase: "Account timeline, balance, and status consistency checks over the values you enter.",
      badge: "ACCOUNT CHECKS",
      body: "Enter account data, preview the finding count and summary, then unlock full findings. Account numbers are masked before submission; other entered consumer and account details are sent to the service.",
      action: { label: "Run ClearCheck →", onClick: scrollToClearCheck },
    },
    {
      name: "RiskCheck™",
      useCase: "Auto and housing risk evaluators for structured inputs.",
      badge: "API MODULE",
      body: "The existing Auto and Housing forms submit their fields to the corresponding risk endpoints and display the returned score and factors. A score is informational, not approval to transact.",
      action: { label: "Open RiskCheck evaluator →", onClick: () => onEnter("auto") },
    },
    {
      name: "SettlementCheck™",
      useCase: "Declared split-total and gross-amount consistency checks.",
      badge: "REFERENCE MODULE",
      body: "Compare the declared split total against 10,000 basis points and check for a positive gross amount. These checks do not transfer funds or independently verify an agreement.",
      action: { label: "Request Pilot →", href: pilotMailto("SettlementCheck") },
    },
    {
      name: "ProvenanceCheck™",
      useCase: "Checks of supplied media identifiers, fingerprint, rights flag, and split total.",
      badge: "REFERENCE MODULE",
      body: "The form can hash selected audio bytes locally. The endpoint checks supplied fields and declarations; it does not independently establish ownership or licensing rights.",
      action: { label: "Request Pilot →", href: pilotMailto("ProvenanceCheck") },
    },
    {
      name: "GovernanceCheck™",
      useCase: "Configured confidence and amount thresholds for structured model-output declarations.",
      badge: "REFERENCE MODULE",
      body: "Compare submitted confidence, transaction amount, override flag, and model provenance with the configured rules. PASS is not a collected approval, legal authorization, or permission to execute.",
      action: { label: "Request Pilot →", href: pilotMailto("GovernanceCheck") },
    },
    {
      name: "EdgeVerify™",
      useCase: "Checks of supplied attestation, telemetry, and queue-hash fields.",
      badge: "REFERENCE MODULE",
      body: "Evaluate the declared node-attestation flag, telemetry-within-bounds flag, and presence of a queue hash. These checks do not independently authenticate a physical device or sensor.",
      action: { label: "Request Pilot →", href: pilotMailto("EdgeVerify") },
    },
  ];

  return (
    <div className="space-y-16">
      <div className="space-y-4">
        <section className="grid gap-10 md:grid-cols-2 md:items-center">
          <div>
            <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">
              DETERMINISTIC ACCOUNT CONSISTENCY CHECKS • BROWSER-SIDE ACCOUNT MASKING
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
              Catch Inconsistent Account Dates, Balances, and Statuses.
            </h1>
            <p className="mt-4 font-display text-lg font-semibold leading-snug text-signal sm:text-xl">
              ClearCheck™ — Account Consistency Verification
            </p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/70">
              Enter account dates, balances, and statuses. ClearCheck™ masks account numbers in your browser before submission, runs fixed timeline, balance, and status-consistency checks, and returns findings with a SHA-256-derived Check ID.
            </p>
            <div className="mt-6 text-left">
              <ClearCheckScopeNotice privacy />
            </div>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={scrollToClearCheck}
                className="focus-ring rounded bg-ink px-6 py-3 font-display text-sm font-medium text-paper transition hover:bg-ink/85"
              >
                Run Free Consistency Preview
              </button>
              <a
                href={PILOT_MAILTO}
                className="focus-ring rounded border border-ink/20 px-6 py-3 text-center font-display text-sm font-medium text-ink transition hover:bg-ink/5"
              >
                Request Pilot
              </a>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-ink/60">
              Preview the finding count and summary first. Full findings require unlocked access. Review the current price and terms in Stripe before paying.
            </p>
          </div>
          <HeroDeterminismDemo />
        </section>

        <section aria-label="What ClearCheck actually checks" className="rounded-lg border border-ink/10 bg-white">
          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg bg-ink/10 lg:grid-cols-3">
            {VALUE_CARDS.map((card) => (
              <div key={card.title} className="flex flex-col bg-white p-5">
                <dt className="font-display text-base font-semibold text-ink">{card.title}</dt>
                <dd className="mt-3 text-sm leading-relaxed text-ink/65">{card.body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section aria-label="How the engine behaves" className="grid gap-6 border-t border-ink/10 pt-10 sm:grid-cols-3">
        <Feature
          title="No hidden state"
          body="Every evaluation is a pure function of its input. Nothing is remembered between requests that could change the answer."
        />
        <Feature
          title="Auditable factors"
          body="Every result is decomposed into the individual checks and findings that produced it — never a black box."
        />
        <Feature
          title="Built to extend"
          body="Rules, thresholds, and tiers are centralized and versioned, so the model can evolve without breaking the API contract."
        />
      </section>

      <section aria-label="Account consistency workflow" className="border-t border-ink/10 pt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-xs uppercase tracking-[0.2em] text-ink/50">
            Account Consistency Workflow
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-signal/30 bg-signal/10 px-3 py-1 font-display text-[11px] font-medium uppercase tracking-wide text-signal">
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            Fixed Rules. Informational Findings.
          </span>
        </div>
        <ol className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-4 sm:gap-x-4">
          {CONTRACT_STAGES.map((stage, i) => (
            <li key={stage} className="flex items-center gap-x-3 sm:gap-x-4">
              <span className="inline-flex items-center gap-2 rounded border border-ink/15 bg-white px-3 py-2 font-display text-xs font-semibold text-ink sm:px-4 sm:text-sm">
                <span className="font-normal text-signal">{String(i + 1).padStart(2, "0")}</span>
                {stage}
              </span>
              {i < CONTRACT_STAGES.length - 1 && <span aria-hidden="true" className="text-ink/25">→</span>}
            </li>
          ))}
        </ol>
        <p className="mt-5 max-w-2xl text-xs leading-relaxed text-ink/60">{CHECK_ID_NOTICE}</p>
      </section>

      <section aria-labelledby="solutions-heading" className="border-t border-ink/10 pt-10">
        <h2 id="solutions-heading" className="font-display text-xl font-semibold text-ink">
          Explore the Existing Verification Modules
        </h2>
        <p className="mt-2 max-w-xl text-sm text-ink/55">
          Each module checks its own supplied fields and declarations. Their findings do not execute payments, change records, or provide professional advice.
        </p>
        <ProductAccordion products={products} />
      </section>

      <section aria-labelledby="verification-scenario-heading" className="rounded-lg border border-signal/25 bg-white p-6 shadow-sm sm:p-8">
        <p className="font-display text-xs uppercase tracking-[0.15em] text-signal">
          ILLUSTRATIVE ACCOUNT-CONSISTENCY EXAMPLE
        </p>
        <h2 id="verification-scenario-heading" className="mt-3 font-display text-xl font-semibold leading-snug text-ink">
          Spot a Past-Due Amount That Exceeds the Reported Balance
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-ink/70">
          If an entered account has a reported balance of $500 and a past-due amount of $700, the implemented balance comparison flags that inconsistency. This is an example of a rule, not a customer result or a legal conclusion.
        </p>
        <p className="mt-5 rounded border border-signal/20 bg-signal/5 p-4 text-sm leading-relaxed text-ink/80">
          The finding code is <code className="break-all font-semibold text-signal">PAST_DUE_EXCEEDS_BALANCE</code>. The check returns a finding summary and a hash-derived <code>chk_...</code> Check ID; it does not issue a cryptographic signature or block a financial transaction.
        </p>
      </section>

      <section id="clearcheck-module" aria-labelledby="clearcheck-heading" className="scroll-mt-24 border-t border-ink/10 pt-10">
        <p className="mb-3 font-display text-xs uppercase tracking-[0.2em] text-signal">
          CLEARCHECK™ · ACCOUNT TIMELINE, BALANCE &amp; STATUS CHECKS
        </p>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h2 id="clearcheck-heading" className="font-display text-xl font-semibold text-ink">
            Enter Your Account Data for a Consistency Preview
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-risk-low/30 bg-risk-low/10 px-3 py-1 font-display text-xs font-medium uppercase tracking-wide text-risk-low">
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            Informational Only
          </span>
        </div>
        <p className="mb-6 max-w-xl text-sm text-ink/55">
          Three steps: enter account details, review the consistency preview, and retrieve the full findings when access is unlocked. Browser-side masking applies to account numbers, not every field.
        </p>
        <ClearCheckPage apiKey={apiKey} trialSessionId={trialSessionId} inputContext={<InstitutionalGateSelector />} />
      </section>

      <section
        aria-labelledby="buyer-value-heading"
        className="overflow-hidden rounded-xl border border-[#263249] bg-[#0F1420]"
      >
        <div className="border-b border-[#263249] px-6 py-8 sm:px-8">
          <p className="font-display text-xs uppercase tracking-[0.2em] text-[#4F8CFF]">
            BUYER VALUE
          </p>
          <h2 id="buyer-value-heading" className="mt-3 font-display text-2xl font-semibold text-ink sm:text-3xl">
            Quantified Buyer ROI
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
            ARKHEIA 7™ places policy enforcement before execution so unauthorized actions are blocked, evidence is retained, and impact is bounded.
          </p>
          <div className="mt-7 grid gap-4 lg:grid-cols-3">
            {BUYER_ROI_CARDS.map((card, index) => (
              <article key={card.title} className="rounded-lg border border-[#263249] bg-[#1A2232] p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-display text-xs text-[#4F8CFF]">0{index + 1}</span>
                  <span className="rounded-full border border-[#4F8CFF]/30 bg-[#4F8CFF]/10 px-2.5 py-1 font-display text-[10px] font-semibold tracking-wide text-[#4F8CFF]">
                    {card.metric}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-ink">{card.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{card.body}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="bg-[#0F1420] px-6 py-10 sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-display text-xs uppercase tracking-[0.2em] text-[#4F8CFF]">
                COMMERCIAL TIERS
              </p>
              <h2 className="mt-3 font-display text-2xl font-semibold text-ink sm:text-3xl">
                Four Commercial Lanes &amp; Clear Pilot-to-Paid Path
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-muted">
              Founding pilot fees are applied to the annual enterprise license after successful scope sign-off.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {COMMERCIAL_LANES.map((lane) => (
              <article
                key={lane.name}
                className={`flex flex-col rounded-lg border p-6 ${
                  lane.featured
                    ? "border-[#4F8CFF] bg-[#1A2232] shadow-[0_0_0_1px_rgba(79,140,255,0.12)]"
                    : "border-[#263249] bg-[#1A2232]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold text-ink">{lane.name}</h3>
                  {lane.featured && (
                    <span className="rounded-full bg-[#4F8CFF] px-2.5 py-1 font-display text-[10px] font-semibold uppercase tracking-wide text-white">
                      3 Founding Slots
                    </span>
                  )}
                </div>
                <p className="mt-3 font-display text-sm font-semibold text-[#4F8CFF]">{lane.commercialModel}</p>
                <p className="mt-4 text-sm leading-relaxed text-muted">{lane.body}</p>
                <p className="mt-3 text-xs leading-relaxed text-ink/60">{lane.detail}</p>
                <div className="mt-auto pt-6">
                  {lane.action.href ? (
                    <a
                      href={lane.action.href}
                      className="focus-ring inline-flex rounded border border-[#4F8CFF]/50 bg-[#4F8CFF]/10 px-4 py-2.5 font-display text-xs font-medium text-[#4F8CFF] transition hover:border-[#4F8CFF] hover:bg-[#4F8CFF]/15"
                    >
                      {lane.action.label}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={lane.action.onClick}
                      className="focus-ring inline-flex rounded bg-[#4F8CFF] px-4 py-2.5 font-display text-xs font-medium text-white transition hover:bg-[#3A6FD8]"
                    >
                      {lane.action.label}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="mt-8 rounded-lg border border-[#263249] bg-[#1A2232] p-6 sm:p-8">
            <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <p className="font-display text-xs uppercase tracking-[0.18em] text-[#4F8CFF]">
                  PILOT CONVERSION
                </p>
                <h3 className="mt-3 font-display text-xl font-semibold text-ink">
                  Move from a 30-Day Design Pilot to Enterprise
                </h3>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
                  The $25,000 founding fee covers dedicated gate integration and engineering onboarding. Upon scope sign-off, the full fee credits toward the annual enterprise license; pilot scope, acceptance criteria, and contract timing are confirmed during intake.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                <a
                  href={pilotMailto("Founding Design")}
                  className="focus-ring rounded bg-[#4F8CFF] px-5 py-3 text-center font-display text-sm font-medium text-white transition hover:bg-[#3A6FD8]"
                >
                  Apply for Founding Pilot
                </a>
                <a
                  href={pilotMailto("Enterprise Governance License")}
                  className="focus-ring rounded border border-[#263249] px-5 py-3 text-center font-display text-sm font-medium text-ink transition hover:border-[#4F8CFF] hover:bg-[#4F8CFF]/10"
                >
                  Contact Enterprise Sales
                </a>
              </div>
            </div>
          </div>
          <p className="mt-5 text-xs leading-relaxed text-muted">
            Receipt and mandate-verification claims describe ARKHEIA 7™ execution-governance workflows. ClearCheck™ account-consistency checks remain informational and do not authorize payments or record changes.
          </p>
        </div>
      </section>

      <section aria-labelledby="arkheia7-heading" className="border-t border-ink/10 pt-10">
        <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">
          ARKHEIA 7™ · DETERMINISTIC AGENT GATE v1.0.1
        </p>
        <h2 id="arkheia7-heading" className="mt-3 font-display text-xl font-semibold text-ink">
          The ARKHEIA 7™ Architecture
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/55">
          ARKHEIA 7™ is the clearance engine behind the Live ClearGate™ Mandate Verifier below. It implements the ARKHEIA Mandate Standalone Product Architecture v1.0 and the ARKHEIA Aegis Swarm Defense Specification v1.0 under policy <code className="text-signal">arkheia.mandate-aegis/1.0.1</code>. Verdicts and permits are engine outputs, not legal authorization or professional advice.
        </p>
        <div className="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-ink/10 sm:grid-cols-2">
          {ARKHEIA7_PILLARS.map((pillar) => (
            <div key={pillar.title} className="flex flex-col bg-card p-5">
              <h3 className="font-display text-sm font-semibold text-ink">{pillar.title}</h3>
              <code className="mt-1 font-display text-[11px] text-signal">{pillar.code}</code>
              <p className="mt-3 text-sm leading-relaxed text-ink/65">{pillar.body}</p>
            </div>
          ))}
        </div>
        <a
          href={pilotMailto("ARKHEIA 7")}
          className="focus-ring mt-5 inline-block rounded border border-ink/20 px-5 py-2.5 font-display text-sm font-medium text-ink transition hover:bg-ink/5"
        >
          Request ARKHEIA 7™ Pilot
        </a>
      </section>
    </div>
  );
}

// Signature element from the original ClearGate hero: a small, live,
// re-runnable determinism demo, restyled around the ClearCheck rules.
function HeroDeterminismDemo() {
  const [runs, setRuns] = useState(0);
  const [pulsing, setPulsing] = useState(false);

  function rerun() {
    setPulsing(true);
    setRuns((r) => r + 1);
    setTimeout(() => setPulsing(false), 600);
  }

  return (
    <div className="rounded border border-line bg-card p-6 font-display text-ink">
      <div className="flex items-center justify-between text-xs text-ink/50">
        <span>ILLUSTRATIVE DEMO — run #{runs + 1}</span>
        <button
          onClick={rerun}
          className="focus-ring rounded border border-ink/20 px-2 py-1 text-ink/80 transition hover:bg-ink/10"
        >
          re-run same input →
        </button>
      </div>
      <div className="mt-4 text-xs text-ink/40">input</div>
      <pre className="mt-1 overflow-x-auto text-xs text-ink/80">
{JSON.stringify(DEMO_INPUT, null, 2)}
      </pre>
      <div className="mt-4 space-y-1">
        {DEMO_CHECKS.map((c) => (
          <div key={c.label} className="flex items-center justify-between text-xs">
            <span className="text-ink/50">{c.label}</span>
            <span className={`transition-opacity duration-300 ${pulsing ? "opacity-40" : "opacity-100"}`}>
              {c.value}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between text-xs">
          <span className="text-ink/50">finding_code</span>
          <span className={`transition-opacity duration-300 ${pulsing ? "opacity-40" : "opacity-100"}`}>
            PAST_DUE_EXCEEDS_BALANCE
          </span>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-ink/10 pt-4">
        <span className="text-xs text-ink/50">findings_count</span>
        <span
          className={`text-2xl font-semibold transition-transform duration-300 ${pulsing ? "scale-110 text-signal" : "text-ink"}`}
        >
          {DEMO_FINDINGS_COUNT}
        </span>
      </div>
      <p className="mt-3 text-[11px] text-ink/40">
        Identical findings on every run — fixed rules, no randomness. Illustrative example, not a customer result.
      </p>
    </div>
  );
}

function Feature({ title, body }) {
  return (
    <div>
      <h3 className="font-display text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 text-sm text-ink/55">{body}</p>
    </div>
  );
}

export function InstitutionalGateSelector() {
  const [activeMode, setActiveMode] = useState(0);

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Account check examples" className="flex flex-wrap gap-2 rounded border border-ink/10 bg-white p-2">
        {GATE_MODES.map((mode, index) => (
          <button
            key={mode.label}
            type="button"
            aria-pressed={activeMode === index}
            aria-controls="gate-mode-context"
            onClick={() => setActiveMode(index)}
            className={`focus-ring flex-1 rounded px-3 py-2 text-left font-display text-xs font-medium transition ${
              activeMode === index ? "bg-ink text-paper" : "text-ink/60 hover:bg-ink/5 hover:text-ink"
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>
      <div id="gate-mode-context" role="status" aria-live="polite" className="rounded border border-signal/25 bg-signal/5 p-4">
        <p className="text-sm leading-relaxed text-ink/75">{GATE_MODES[activeMode].context}</p>
        <p className="mt-3 font-display text-xs font-semibold text-signal">{GATE_MODES[activeMode].output}</p>
      </div>
    </div>
  );
}

function ProductAccordion({ products }) {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <div className="mt-6 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white">
      {products.map((p, i) => {
        const open = openIndex === i;
        const panelId = `product-panel-${i}`;
        const buttonId = `product-button-${i}`;
        return (
          <div key={p.name}>
            <h3>
              <button
                id={buttonId}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenIndex(open ? -1 : i)}
                className="focus-ring flex w-full items-center justify-between gap-3 px-4 py-4 text-left sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <span className="font-display text-sm font-semibold text-ink sm:text-base">{p.name}</span>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-[11px] font-medium uppercase tracking-wide ${BADGE_STYLES[p.badge]}`}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                    {p.badge}
                  </span>
                </span>
                <span aria-hidden="true" className={`text-ink/40 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
              </button>
            </h3>
            <p className="px-4 pb-4 text-sm text-ink/55 sm:px-5">{p.useCase}</p>
            <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!open} className="px-4 pb-5 sm:px-5">
              <p className="text-sm text-ink/55">{p.body}</p>
              {p.action.href ? (
                <a href={p.action.href} className="focus-ring mt-3 inline-block font-display text-sm font-medium text-signal transition hover:text-signal/80">{p.action.label}</a>
              ) : (
                <button onClick={p.action.onClick} className="focus-ring mt-3 font-display text-sm font-medium text-signal transition hover:text-signal/80">{p.action.label}</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
