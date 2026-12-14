import { useState } from "react";
import {
  DEMO_DISCLOSURE,
  PAYMENT_DEMO_RULES,
  downloadDemoProof,
  evaluatePaymentDemo,
} from "../utils/paymentDemo";

export const PILOT_MAILTO =
  "mailto:admin@aspectsmediagroup.com?subject=Paid%20Pilot%20%E2%80%94%20Payment%20Verification";

const RESULT_CELLS = [
  ["Proposed Action", "proposedAction"],
  ["Active Rule", "activeRule"],
  ["Decision", "decision"],
  ["Reason", "reason"],
];

export default function PaymentPolicyDemo() {
  const [ruleId, setRuleId] = useState(PAYMENT_DEMO_RULES[0].id);
  const result = evaluatePaymentDemo(ruleId);
  const held = result.decision !== "ALLOWED (Simulated)";

  return (
    <section
      id="payment-demo"
      aria-labelledby="payment-demo-heading"
      className="min-w-0 scroll-mt-24 rounded-lg border border-ink/15 bg-white p-4 sm:p-6"
    >
      <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">
        INTERACTIVE PAYMENT POLICY DEMO · SYNTHETIC DATA
      </p>
      <h2 id="payment-demo-heading" className="mt-2 font-display text-lg font-semibold text-ink">
        Test a proposed $12,500.00 payment against a policy ceiling
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/60">
        Pick a policy case. The demo evaluates the same synthetic proposal every time and
        shows the decision a finance reviewer would see — a bad payment held, a valid one
        allowed — before any payout rail is touched.
      </p>

      <div role="group" aria-label="Payment policy cases" className="mt-4 flex flex-wrap gap-2">
        {PAYMENT_DEMO_RULES.map((rule) => (
          <button
            key={rule.id}
            type="button"
            aria-pressed={ruleId === rule.id}
            onClick={() => setRuleId(rule.id)}
            className={`focus-ring rounded px-3 py-2 font-display text-xs font-medium transition ${
              ruleId === rule.id ? "bg-ink text-paper" : "border border-ink/20 text-ink/65 hover:bg-ink/5"
            }`}
          >
            {rule.label}
          </button>
        ))}
      </div>

      <dl
        role="status"
        aria-live="polite"
        className="mt-5 grid min-w-0 grid-cols-1 gap-px overflow-hidden rounded-lg border border-ink/10 bg-ink/10 sm:grid-cols-2 lg:grid-cols-4"
      >
        {RESULT_CELLS.map(([label, key]) => (
          <div key={label} className="min-w-0 bg-white p-4">
            <dt className="font-display text-[11px] uppercase tracking-wide text-ink/45">{label}</dt>
            <dd
              className={`mt-2 break-words text-sm leading-relaxed ${
                key === "decision"
                  ? `font-display font-semibold ${held ? "text-risk-high" : "text-risk-low"}`
                  : "text-ink/75"
              }`}
            >
              {result[key]}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => downloadDemoProof(ruleId)}
          className="focus-ring rounded border border-ink/20 px-4 py-2.5 font-display text-sm font-medium text-ink transition hover:bg-ink/5"
        >
          Download sample proof
        </button>
        <a
          href={PILOT_MAILTO}
          className="focus-ring rounded bg-ink px-4 py-2.5 font-display text-sm font-medium text-paper transition hover:bg-ink/85"
        >
          Discuss a paid pilot
        </a>
      </div>

      <p className="mt-4 rounded border border-ink/10 bg-paper p-3 text-xs leading-relaxed text-ink/60">
        {DEMO_DISCLOSURE} Every downloaded sample proof is marked{" "}
        <code className="break-all font-mono">"status": "DEMO_ONLY_NON_AUTHORIZING"</code>.
      </p>
    </section>
  );
}

export function PaidPilotOffer({ headingId = "paid-pilot-heading" }) {
  return (
    <section
      id="paid-pilot"
      aria-labelledby={headingId}
      className="min-w-0 scroll-mt-24 rounded-lg border border-signal/30 bg-white p-4 sm:p-6"
    >
      <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">PAID PILOT</p>
      <h2 id={headingId} className="mt-2 font-display text-lg font-semibold text-ink">
        What a paid pilot includes
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink/70">
        <li>One workflow tested against cases you agree on before kickoff.</li>
        <li>Pre-kickoff success metrics defined before Day 1.</li>
        <li>
          30 days of parallel testing ($25,000 enterprise pilot) with sample decision
          receipts.
        </li>
        <li>
          A clear written report and go-no-go recommendation on what would pass or get
          held, and what to fix before going live.
        </li>
      </ul>
      <p className="mt-4 rounded border border-signal/20 bg-signal/5 p-3 text-sm font-medium leading-relaxed text-ink/80">
        The customer's workflow stays in control; no live money moves during the pilot.
      </p>
      <a
        href={PILOT_MAILTO}
        className="focus-ring mt-4 inline-flex rounded bg-ink px-4 py-2.5 font-display text-sm font-medium text-paper transition hover:bg-ink/85"
      >
        Discuss a paid pilot
      </a>
      <p className="mt-3 text-xs leading-relaxed text-ink/50">
        Pilot intake is an email conversation. Scope, acceptance cases, and terms are
        confirmed before any fee; this page does not charge a payment.
      </p>
    </section>
  );
}
