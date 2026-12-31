import { useState } from "react";
import { DEMO_DISCLOSURE, PAYMENT_DEMO_RULES, downloadDemoProof } from "../utils/paymentDemo";
import { paymentCase, SIMULATION_NOTICE } from "../utils/paymentCases.js";
import { ACCOUNT_DATA_WARNING, PILOT_INQUIRY_FORM_NAME, submitPilotInquiry, validatePilotInquiry } from "../utils/pilotInquiry";

export const PILOT_MAILTO = "mailto:admin@aspectsmediagroup.com?subject=Paid%20Pilot%20%E2%80%94%20Payment%20Verification";

export default function PaymentPolicyDemo() {
  const [ruleId, setRuleId] = useState(PAYMENT_DEMO_RULES[0].id);
  const result = paymentCase(ruleId);
  const held = result.decision === "Held";
  return (
    <section id="payment-demo" aria-labelledby="payment-demo-heading" className="min-w-0 scroll-mt-24 rounded-xl border border-signal/30 bg-white p-4 sm:p-6">
      <p className="font-display text-xs uppercase tracking-[0.15em] text-signal">INTERACTIVE PAYMENT DEMO</p>
      <h2 id="payment-demo-heading" className="mt-3 text-xl font-semibold text-ink">One proposed payment. Three outcomes.</h2>
      <p className="mt-5 font-display text-xs text-ink/65">Proposed amount · synthetic vendor payment</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight text-ink">$12,500</p>
      <div role="group" aria-label="Payment policy cases" className="mt-6 grid gap-2">
        {PAYMENT_DEMO_RULES.map((rule) => (
          <button key={rule.id} type="button" aria-pressed={ruleId === rule.id} aria-controls="payment-demo-result" onClick={() => setRuleId(rule.id)} className={`focus-ring min-h-[44px] rounded border px-3 py-2.5 text-left text-sm font-medium ${ruleId === rule.id ? "border-signal bg-signal/15 text-ink" : "border-ink/20 text-ink/75 hover:bg-ink/5"}`}>{rule.label}</button>
        ))}
      </div>
      <dl id="payment-demo-result" role="status" aria-live="polite" aria-atomic="true" className="mt-5 min-w-0 space-y-4 rounded-lg border border-ink/15 bg-paper p-4">
        {[["Rule", result.rule], ["Decision", result.decision], ["Reason", result.reason]].map(([label, value]) => (
          <div key={label}><dt className="font-display text-xs text-ink/65">{label}</dt><dd className={`mt-1 break-words text-sm leading-relaxed ${label === "Decision" ? `text-lg font-semibold ${held ? "text-risk-high" : "text-risk-low"}` : "text-ink"}`}>{value}</dd></div>
        ))}
      </dl>
      <a href="/proof#sample-record" className="focus-ring mt-4 inline-flex min-h-[44px] items-center text-sm font-medium text-signal underline underline-offset-4">See the sample decision record</a>
      <button type="button" onClick={() => downloadDemoProof(ruleId)} className="focus-ring mt-2 block min-h-[44px] rounded border border-ink/25 px-4 py-2.5 text-sm font-medium text-ink hover:bg-ink/5">Download sample proof</button>
      <p className="mt-4 text-xs leading-relaxed text-ink/70">{SIMULATION_NOTICE}</p>
      <details className="mt-3 text-xs leading-relaxed text-ink/60"><summary className="focus-ring cursor-pointer py-2">Sample proof boundaries</summary><p className="mt-2">{DEMO_DISCLOSURE} Every downloaded sample proof is marked <code className="break-all">"status": "DEMO_ONLY_NON_AUTHORIZING"</code>.</p></details>
    </section>
  );
}

export function PaidPilotOffer({ headingId = "paid-pilot-heading", inquiry = true }) {
  return (
    <section id="paid-pilot" aria-labelledby={headingId} className="min-w-0 scroll-mt-24 rounded-xl border border-signal/30 bg-white p-5 sm:p-8">
      <p className="font-display text-xs uppercase tracking-[0.15em] text-signal">30-DAY DESIGN PILOT</p>
      <h2 id={headingId} className="mt-3 text-2xl font-semibold text-ink sm:text-3xl">Test one workflow before you go live.</h2>
      <p className="mt-4 max-w-3xl text-base leading-relaxed text-ink/75">In a 30-day design pilot, we agree on the test cases, run them alongside your workflow, and report what passes, what gets held, and what to fix. No live money moves during testing.</p>
      <p className="mt-4 text-sm font-medium leading-relaxed text-ink">The customer's workflow stays in control; no live money moves during the pilot.</p>
      {inquiry ? <>
        <ul className="mt-5 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink/70">
          <li>One workflow tested against cases you agree on before kickoff.</li>
          <li>Pre-kickoff success metrics defined before Day 1.</li>
          <li>30 days of parallel testing ($25,000 enterprise pilot) with sample decision receipts.</li>
          <li>A clear written report and go-no-go recommendation on what would pass or get held, and what to fix before going live.</li>
        </ul>
        <PilotInquiryForm />
        <p className="mt-4 text-sm leading-relaxed text-ink/70">Backup: email directly instead — <a href={PILOT_MAILTO} className="focus-ring inline-flex min-h-[44px] items-center font-medium text-signal underline">Discuss a paid pilot</a></p>
        <p className="mt-3 text-xs leading-relaxed text-ink/65">Pilot intake is a conversation. Scope, acceptance cases, and terms are confirmed before any fee; this page does not charge a payment. The $25,000 price applies to the enterprise design pilot, not every inquiry.</p>
      </> : <a href="/pilot" className="focus-ring mt-6 inline-flex min-h-[44px] items-center justify-center rounded bg-signal px-5 py-3 text-sm font-semibold text-white hover:bg-signal/90">Discuss a paid pilot</a>}
    </section>
  );
}

const FIELD_CLASS = "focus-ring w-full min-w-0 min-h-[44px] rounded border border-ink/25 bg-white px-3 py-2 text-base text-ink";
const LABEL_CLASS = "block text-sm font-medium text-ink";

export function PilotInquiryForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [workflow, setWorkflow] = useState("");
  const [prevent, setPrevent] = useState("");
  const [botField, setBotField] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const [sentTo, setSentTo] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    setSentTo(null);
    const problem = validatePilotInquiry({ name, email, workflow, prevent });
    if (problem) { setNotice(problem); return; }
    setNotice(null);
    setSending(true);
    try {
      await submitPilotInquiry({ name, email, workflow, prevent, botField });
      setSentTo(email.trim());
    } catch (error) {
      const detail = typeof error?.message === "string" ? ` ${error.message}` : "";
      setNotice(`Delivery could not be confirmed. Your text is still here; please retry, or use the backup email link below.${detail}`);
    } finally { setSending(false); }
  }

  if (sentTo) return <p role="status" className="mt-5 rounded border border-risk-low/30 bg-risk-low/5 p-4 text-sm font-medium leading-relaxed text-risk-low">We received your pilot inquiry.</p>;

  return (
    <form name={PILOT_INQUIRY_FORM_NAME} onSubmit={handleSubmit} aria-label="Pilot inquiry" aria-busy={sending} className="mt-6 min-w-0 space-y-5 rounded-lg border border-ink/15 bg-paper p-4 sm:p-5">
      <p className="hidden" aria-hidden="true"><label>Leave this field empty: <input name="bot-field" tabIndex={-1} autoComplete="off" value={botField} onChange={(event) => setBotField(event.target.value)} /></label></p>
      <div className="space-y-2"><label htmlFor="pilot-inquiry-name" className={LABEL_CLASS}>Name</label><input id="pilot-inquiry-name" name="name" type="text" required maxLength={100} autoComplete="name" disabled={sending} value={name} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} /></div>
      <div className="space-y-2"><label htmlFor="pilot-inquiry-email" className={LABEL_CLASS}>Work email</label><input id="pilot-inquiry-email" name="work_email" type="email" required maxLength={254} autoComplete="email" disabled={sending} value={email} onChange={(event) => setEmail(event.target.value)} className={FIELD_CLASS} /></div>
      <div className="space-y-2"><label htmlFor="pilot-inquiry-workflow" className={LABEL_CLASS}>Which workflow do you want to test?</label><input id="pilot-inquiry-workflow" name="workflow" type="text" required maxLength={300} disabled={sending} placeholder="e.g., Automated vendor ACH payouts" value={workflow} onChange={(event) => setWorkflow(event.target.value)} className={FIELD_CLASS} /></div>
      <div className="space-y-2"><label htmlFor="pilot-inquiry-prevent" className={LABEL_CLASS}>What failure are you trying to prevent?</label><input id="pilot-inquiry-prevent" name="prevent" type="text" required maxLength={300} disabled={sending} aria-describedby="pilot-data-warning" placeholder="e.g., Out-of-policy transfers before review" value={prevent} onChange={(event) => setPrevent(event.target.value)} className={FIELD_CLASS} /></div>
      {notice && <p role="alert" className="rounded border border-risk-high/30 bg-risk-high/5 p-3 text-sm leading-relaxed text-risk-high">{notice} <a href={PILOT_MAILTO} className="focus-ring inline-flex min-h-[44px] items-center underline">Email Eric directly</a></p>}
      <p id="pilot-data-warning" className="text-sm font-medium text-ink">Don’t include account numbers or client data.</p>
      <p className="text-xs leading-relaxed text-ink/65">{ACCOUNT_DATA_WARNING} This warning and number-pattern check do not redact every sensitive value.</p>
      <p className="text-xs leading-relaxed text-ink/65">Your name, work email, and workflow note are sent to the CPS API and recorded for pilot follow-up. A receipt confirms recording, not an email delivery or a booked pilot.</p>
      <button type="submit" disabled={sending} className="focus-ring min-h-[44px] w-full rounded bg-signal px-5 py-3 text-sm font-semibold text-white hover:bg-signal/90 disabled:opacity-50 sm:w-auto">{sending ? "Sending…" : "Send pilot inquiry"}</button>
    </form>
  );
}
