import { SIMULATION_NOTICE } from "../utils/paymentCases.js";

export default function PaymentDecisionRecord({ record, compact = false }) {
  const held = record.decision === "Held";
  return (
    <article className="decision-record min-w-0 rounded-lg border border-ink/15 bg-white p-5" aria-label={`${record.caseId} sample decision record`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-xs font-medium text-signal">{record.caseId}</p>
        <span className="rounded border border-ink/20 px-2.5 py-1 font-display text-xs text-ink/70">Demo Only</span>
      </header>
      <dl className="mt-5 space-y-4 text-sm">
        {[
          ["Proposed amount", record.proposedAmount],
          ["Rule", record.rule],
          ["Policy", record.policy],
          ["Check status", record.checkStatus],
          ["Decision", record.decision],
          ["Reason", record.reason],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="font-display text-xs text-ink/60">{label}</dt>
            <dd className={`mt-1 break-words leading-relaxed ${label === "Decision" ? `font-semibold ${held ? "text-risk-high" : "text-risk-low"}` : "text-ink"}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {!compact && <p className="mt-5 border-t border-ink/10 pt-4 text-xs leading-relaxed text-ink/65">{SIMULATION_NOTICE}</p>}
    </article>
  );
}
