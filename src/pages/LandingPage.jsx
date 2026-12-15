import { useState } from "react";
import PaymentPolicyDemo, { PaidPilotOffer } from "../components/PaymentPolicyDemo";
import PaymentDecisionRecord from "../components/PaymentDecisionRecord";
import { PAYMENT_CASES, SIMULATION_NOTICE } from "../utils/paymentCases.js";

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

export default function LandingPage() {
  return (
    <div className="space-y-16">
      <section aria-labelledby="payment-hero-heading" className="buyer-hero grid min-w-0 items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6 lg:py-6">
          <p className="font-display text-xs uppercase leading-relaxed tracking-[0.16em] text-signal">PAYMENT VERIFICATION FOR FINANCE TEAMS</p>
          <h1 id="payment-hero-heading" className="font-body text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">Verify AI-initiated payments before money moves.</h1>
          <p className="max-w-xl text-base leading-relaxed text-ink/75">When AI proposes a vendor payment, check it against your rules before money moves. Try a sample payment and see why it passes or gets held.</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a href="/#payment-demo" className="buyer-primary focus-ring rounded bg-signal px-5 py-3 text-center text-sm font-semibold text-white hover:bg-signal/90">Try the payment demo</a>
            <a href="/pilot" className="buyer-secondary focus-ring rounded border border-ink/25 px-5 py-3 text-center text-sm font-medium text-ink hover:bg-ink/5">Discuss a paid pilot</a>
          </div>
        </div>
        <PaymentPolicyDemo />
      </section>

      <section aria-labelledby="how-it-fits-heading" className="border-t border-ink/15 pt-10">
        <p className="font-display text-xs uppercase tracking-[0.15em] text-signal">HOW IT FITS · PROPOSED PILOT SETUP</p>
        <h2 id="how-it-fits-heading" className="mt-3 text-2xl font-semibold text-ink sm:text-3xl">Keep your existing approval process.</h2>
        <ol className="mt-7 grid gap-5 md:grid-cols-3">
          {["Your workflow proposes", "ARKHEIA checks the rule", "Your system decides what happens next."].map((step, index) => (
            <li key={step} className="rounded-lg border border-ink/15 p-5"><span className="font-display text-xs text-signal">0{index + 1}</span><h3 className="mt-4 text-base font-semibold text-ink">{step}</h3></li>
          ))}
        </ol>
        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink/65">This is the proposed pilot setup, not a ready-made integration with every payment system. We agree on the rule, the test environment, and how your existing workflow handles a held or unavailable check.</p>
      </section>

      <section aria-labelledby="sample-proof-heading" className="grid min-w-0 gap-8 md:grid-cols-2 md:items-center">
        <div className="space-y-4">
          <p className="font-display text-xs uppercase tracking-[0.15em] text-signal">PROOF YOU CAN REVIEW</p>
          <h2 id="sample-proof-heading" className="text-2xl font-semibold text-ink sm:text-3xl">See exactly why a payment was held.</h2>
          <p className="text-sm leading-relaxed text-ink/70">A sample decision record keeps the proposed amount, configured rule, check status, decision, and reason together. This example is not a customer transaction or a signed production receipt.</p>
          <a href="/proof" className="focus-ring inline-flex min-h-[44px] items-center font-medium text-signal underline underline-offset-4">See all three cases</a>
          <p className="text-xs leading-relaxed text-ink/65">{SIMULATION_NOTICE}</p>
        </div>
        <PaymentDecisionRecord record={PAYMENT_CASES[0]} compact />
      </section>

      <PaidPilotOffer inquiry={false} />

      <section aria-label="Other verification tools" className="border-t border-ink/15 pt-8">
        <a href="/products" className="focus-ring inline-flex min-h-[44px] items-center text-base font-medium text-signal underline underline-offset-4">Looking for our other verification tools?</a>
        <div className="mt-3 flex flex-wrap gap-x-6 text-sm text-ink/70">
          <a id="clearcheck-module" href="/products/clearcheck" className="focus-ring inline-flex min-h-[44px] items-center">ClearCheck™ self-serve intake</a>
          <a id="arkheia7" href="/docs#architecture" className="focus-ring inline-flex min-h-[44px] items-center">ARKHEIA 7™ architecture</a>
        </div>
      </section>
    </div>
  );
}

export function InstitutionalGateSelector() {
  const [activeMode, setActiveMode] = useState(0);
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Account check examples" className="flex flex-wrap gap-2 rounded border border-ink/10 bg-white p-2">
        {GATE_MODES.map((mode, index) => (
          <button key={mode.label} type="button" aria-pressed={activeMode === index} aria-controls="gate-mode-context" onClick={() => setActiveMode(index)} className={`focus-ring flex-1 rounded px-3 py-2 text-left font-display text-xs font-medium transition ${activeMode === index ? "bg-ink text-paper" : "text-ink/60 hover:bg-ink/5 hover:text-ink"}`}>{mode.label}</button>
        ))}
      </div>
      <div id="gate-mode-context" role="status" aria-live="polite" className="rounded border border-signal/25 bg-signal/5 p-4">
        <p className="text-sm leading-relaxed text-ink/75">{GATE_MODES[activeMode].context}</p>
        <p className="mt-3 font-display text-xs font-semibold text-signal">{GATE_MODES[activeMode].output}</p>
      </div>
    </div>
  );
}
