import { PaidPilotOffer } from "../components/PaymentPolicyDemo";
import PaymentDecisionRecord from "../components/PaymentDecisionRecord";
import { PAYMENT_CASES, SIMULATION_NOTICE } from "../utils/paymentCases.js";

const PANEL = "min-w-0 space-y-4 rounded-lg border border-ink/15 bg-white p-5 sm:p-6";
const ACTION = "focus-ring inline-flex min-h-[44px] items-center rounded border border-ink/25 px-4 py-2 text-sm font-medium text-ink hover:bg-ink/5";

export function ProofPage() {
  return (
    <div className="space-y-10">
      <header className="space-y-4"><p className="font-display text-xs uppercase tracking-[0.15em] text-signal">EVIDENCE FOR BUYERS & REVIEWERS</p><h1 className="text-3xl font-semibold text-ink sm:text-4xl">Proof &amp; Verification</h1><p className="max-w-3xl text-base leading-relaxed text-ink/75">Review what the configured payment check can hold: a proposal over the agreed limit, or a proposal that cannot be verified. Your workflow must integrate and enforce that decision; a public simulation does not control a payment rail.</p></header>

      <section id="sample-record" aria-labelledby="sample-record-heading" className="scroll-mt-8 space-y-5">
        <h2 id="sample-record-heading" className="text-2xl font-semibold text-ink">Three sample payment decision records</h2>
        <p className="text-sm leading-relaxed text-ink/70">All three cases use the same proposed amount: $12,500. These are browser simulations, not live technical evidence or customer transactions.</p>
        <div className="grid min-w-0 gap-4 lg:grid-cols-3">{PAYMENT_CASES.map((record) => <PaymentDecisionRecord key={record.caseId} record={record} />)}</div>
        <p className="text-sm text-ink/70">{SIMULATION_NOTICE}</p>
        <a className={ACTION} href="/#payment-demo">Try the payment demo and download sample proof</a>
      </section>

      <section id="grid-harness" aria-labelledby="grid-harness-heading" className={`${PANEL} scroll-mt-8`}>
        <h2 id="grid-harness-heading" className="text-xl font-semibold text-ink">ARKHEIA Grid Harness (v1.0) verification milestone</h2>
        <p className="text-sm leading-relaxed text-ink/70">Merged to <code>univ_engine</code> main at <code>7e5e084</code>, with Rust CI passing on 1.85.0 and stable. The milestone includes seven adversarial red-team scenario proofs and in-memory proof validation.</p>
      </section>

      <section className={PANEL} aria-labelledby="ip-boundaries-heading">
        <h2 id="ip-boundaries-heading" className="text-xl font-semibold">Simulation and technical evidence are different</h2>
        <dl className="space-y-5 text-sm leading-relaxed text-ink/70">
          <div><dt className="font-semibold text-ink">Publicly demonstrable — simulation</dt><dd>Interactive web flows, synthetic test cases, deterministic rule evaluation on sample inputs, and sample downloadable receipt formats on ericscott.ai. All payment records above are Demo Only and non-authorizing.</dd></div>
          <div><dt className="font-semibold text-ink">Live technical evidence</dt><dd>The sandbox exposes an explicitly requested isolated verifier run and a separate read-only live chain-head snapshot. Telemetry is a technical snapshot, not a customer result, audit certification, or proof that this $12,500 payment was cleared.</dd></div>
          <div><dt className="font-semibold text-ink">Documented, not independently verified</dt><dd>Architectural specifications and internal system invariants that have not been audited by an independent third party.</dd></div>
          <div><dt className="font-semibold text-ink">Requires integration</dt><dd>Live ERP/treasury/payout rail hooks, customer-specific policy rules, and production telemetry require a scoped integration. None of those customer workflows are exercised by the public site.</dd></div>
        </dl>
        <div className="flex flex-wrap gap-3"><a className={ACTION} href="/docs#architecture">Architecture</a><a className={ACTION} href="/sandbox">Technical walkthrough, live telemetry &amp; Sandbox</a></div>
      </section>

      <section className={PANEL}><h2 className="text-xl font-semibold">Inspect a sandbox decision</h2><ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-ink/70"><li>Open the sandbox and explicitly run Compliant Refund, Over-Cap Escalation, or Tampered Signature. No request is submitted automatically.</li><li>Inspect the policy version, verdict, reason, and isolated receipt. execution_permitted stays false for the demonstration.</li><li>The browser validates response shape and cross-field consistency; it does not independently recompute canonical hashes or verify Ed25519.</li><li>Keep the isolated receipt separate from the live chain-head snapshot. A synthetic permit never authorizes downstream execution.</li></ol><a className={ACTION} href="/sandbox">Run the three scenarios →</a></section>

      <section className={PANEL}><h2 className="text-xl font-semibold">What independent verification requires</h2><p className="text-sm leading-relaxed text-ink/70">A production verifier must obtain authorized public keys through its trust process, verify canonical bytes and Ed25519 signatures, validate receipt-chain links and policy version, then check permit binding and exclusive lease/clock bounds. A hash displayed in a browser is not independent verification and not legal authorization.</p></section>

      <section className={PANEL}><h2 className="text-xl font-semibold">ClearCheck evidence is different</h2><p className="text-sm leading-relaxed text-ink/70">ClearCheck runs fixed comparisons of entered account dates, balances and statuses. Its random owner-bound record ID is not a signed audit receipt. Full findings describe the submitted data; they do not prove creditor accuracy, ownership, professional advice, or permission to move funds.</p><a className={ACTION} href="/products/clearcheck">Run an account-consistency preview →</a></section>
    </div>
  );
}

export function PilotsPage() {
  return (
    <div className="space-y-10">
      <header className="space-y-4"><p className="font-display text-xs uppercase tracking-[0.15em] text-signal">ONE WORKFLOW · AGREED TEST CASES</p><h1 className="text-3xl font-semibold text-ink sm:text-4xl">Design Pilots</h1><p className="max-w-3xl text-base leading-relaxed text-ink/75">Scope a paid pilot before production. Agree on the failure cases and success criteria, test alongside your existing workflow, and review the evidence before separately approving any live integration.</p></header>
      <section className={PANEL}><h2 className="text-2xl font-semibold">30-day design-pilot plan</h2><ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-ink/70"><li><strong>Scope:</strong> identify one proposed workflow, configured rule, test environment, and reviewer. Confirm the failure you want to prevent.</li><li><strong>Integrate in testing:</strong> agree how the proposed pilot checks a payment before execution, and how a denial or unavailable verifier routes to a held or human-review state.</li><li><strong>Challenge:</strong> run agreed allowed, over-limit, and unavailable-verifier cases alongside your workflow. No live money moves during testing.</li><li><strong>Report:</strong> review what passes, what gets held, and what to fix. Production trust, key custody, operating boundaries, and sign-off are separate decisions.</li></ol><p className="text-sm leading-relaxed text-ink/70">The $25,000 price is for the enterprise design pilot, not every inquiry. Availability, scope sign-off, acceptance criteria, and commercial terms are confirmed before any fee. An inquiry does not reserve a slot or charge a payment.</p></section>
      <PaidPilotOffer headingId="pilots-paid-pilot-heading" />
      <a className={ACTION} href="/docs">Review integration requirements →</a>
    </div>
  );
}
