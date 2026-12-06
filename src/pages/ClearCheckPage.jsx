// src/pages/ClearCheckPage.jsx
// Three-step ClearCheck consumer flow:
//   1. Enter account data; account numbers are masked before submission.
//      Name, email, and optional SSN last four are sent to the service.
//   2. Redacted preview via POST /api/clearcheck/preview
//   3. Locked/unlocked report via GET /api/clearcheck/report/{check_id},
//      with 402/403 handled as an explicit Locked state and a Stripe
//      checkout trigger via POST /api/clearcheck/checkout.
import { useCallback, useEffect, useRef, useState } from "react";
import FormField from "../components/FormField";
import ResultPanel from "../components/ResultPanel";
import JurisdictionMeta from "../components/JurisdictionMeta";
import { api } from "../utils/apiClient";
import { maskAccountNumber, maskEmail, maskSsnLast4 } from "../utils/redaction";
import { ClearCheckScopeNotice, ClearCheckReportNotice, PRIVACY_NOTICE } from "../components/ClearCheckDisclosures";

const ACCOUNT_STATUSES = [
  "open",
  "closed",
  "paid",
  "charged_off",
  "in_collection",
  "disputed",
];

const JURISDICTION_SUGGESTIONS = ["US", "US-CA", "US-NY", "US-TX", "US-FL"];

const STEPS = [
  { n: 1, label: "Account entry + masking" },
  { n: 2, label: "Consistency preview" },
  { n: 3, label: "Full report" },
];

const emptyAccount = () => ({
  account_number: "",
  creditor_name: "",
  status: "open",
  date_opened: "",
  date_closed: "",
  date_of_last_activity: "",
  reported_balance: 0,
  reported_past_due: 0,
  credit_limit: "",
});

const initialForm = () => ({
  consumer_name: "",
  consumer_email: "",
  ssn_last4: "",
  jurisdiction: "US",
  report_date: new Date().toISOString().slice(0, 10),
});

export default function ClearCheckPage({ initialCheckId, inputContext, onReportVerified }) {
  const [step, setStep] = useState(initialCheckId ? 3 : 1);
  const [form, setForm] = useState(initialForm);
  const [accounts, setAccounts] = useState([emptyAccount()]);

  // step 2 state
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // step 3 state
  const [checkId, setCheckId] = useState(initialCheckId || null);
  const [report, setReport] = useState(null);
  const [locked, setLocked] = useState(null); // { unlock_required, message }
  const [reportError, setReportError] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState(null);
  const mounted = useRef(false);
  const requests = useRef({ preview: null, report: null, checkout: null });
  const verified = useRef(onReportVerified); verified.current = onReportVerified;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; invalidate(); };
  }, []);
  function invalidate() {
    for (const key of Object.keys(requests.current)) {
      requests.current[key]?.abort(); requests.current[key] = null;
    }
    if (mounted.current) { setPreviewLoading(false); setReportLoading(false); setUnlockLoading(false); }
  }
  function begin(kind) {
    requests.current[kind]?.abort();
    const controller = new AbortController(); requests.current[kind] = controller;
    return { controller, current: () => mounted.current && requests.current[kind] === controller && !controller.signal.aborted };
  }
  function edit() { invalidate(); setPreviewError(null); setCheckoutError(null); }
  function changeStep(next) { invalidate(); setStep(next); }


  const setField = (field) => (value) => { edit(); setForm((f) => ({ ...f, [field]: value })); };
  const setAccount = (index, field, value) => {
    edit(); setAccounts((list) => list.map((a, i) => i === index ? { ...a, [field]: value } : a));
  };
  const fetchReport = useCallback(async (id) => {
    if (!mounted.current) return;
    const { controller, current } = begin("report");
    setReportLoading(true); setReport(null); setReportError(null); setLocked(null);
    try {
      const result = await api.clearCheckReport(id, { signal: controller.signal });
      if (current()) { setReport(result); verified.current?.(result); }
    } catch (err) {
      if (current()) {
        if (err.status === 402 || err.status === 403) setLocked({ unlock_required: true, message: err.message });
        else setReportError(err);
      }
    } finally { if (current()) { setReportLoading(false); requests.current.report = null; } }
  }, []);
  // Keep the keyed return remount: a Stripe check_id opens the matching report step.
  useEffect(() => { if (initialCheckId) fetchReport(initialCheckId); }, [initialCheckId, fetchReport]);

  function buildPayload() {
    return {
      consumer_name: form.consumer_name.trim(),
      consumer_email: form.consumer_email.trim() || null,
      ssn_last4: form.ssn_last4.length === 4 ? form.ssn_last4 : null,
      jurisdiction: form.jurisdiction.trim().toUpperCase() || "US",
      report_date: form.report_date,
      accounts: accounts.map((a) => ({
        // local redaction: only the masked account number is transmitted
        account_number: maskAccountNumber(a.account_number),
        creditor_name: a.creditor_name.trim(),
        status: a.status,
        date_opened: a.date_opened,
        date_closed: a.date_closed || null,
        date_of_last_activity: a.date_of_last_activity || null,
        reported_balance: a.reported_balance === "" ? NaN : Number(a.reported_balance),
        reported_past_due: a.reported_past_due === "" ? 0 : Number(a.reported_past_due),
        credit_limit: a.credit_limit === "" ? null : Number(a.credit_limit),
      })),
    };
  }

  async function handlePreviewSubmit(e) {
    e.preventDefault();
    if (!mounted.current || requests.current.preview) return;
    const { controller, current } = begin("preview");
    setPreviewLoading(true); setPreviewError(null);
    try {
      const payload = buildPayload();
      if (!/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/.test(payload.jurisdiction) || payload.accounts.length > 100 ||
          payload.accounts.some((a) => !Number.isFinite(a.reported_balance) || a.reported_balance < 0 || !Number.isFinite(a.reported_past_due) || a.reported_past_due < 0 || (a.credit_limit !== null && (!Number.isFinite(a.credit_limit) || a.credit_limit < 0)))) {
        throw new Error("Use a valid jurisdiction code and finite, non-negative account amounts (up to 100 accounts).");
      }
      const result = await api.clearCheckPreview(payload, { signal: controller.signal });
      if (current()) {
        setPreview(result); setCheckId(result.check_id); setReport(null); setLocked(null); setCheckoutError(null); setStep(2);
      }
    } catch (err) { if (current()) setPreviewError(err); }
    finally { if (current()) { setPreviewLoading(false); requests.current.preview = null; } }
  }
  function handleViewReport() { changeStep(3); return fetchReport(checkId); }
  async function handleUnlock() {
    if (!mounted.current || requests.current.checkout) return;
    const { controller, current } = begin("checkout");
    setUnlockLoading(true); setCheckoutError(null);
    try {
      const { checkout_url } = await api.clearCheckCheckout(checkId, form.consumer_email.trim() || null, { signal: controller.signal });
      if (current()) window.location.assign(checkout_url);
    } catch (err) { if (current()) setCheckoutError(err); }
    finally { if (current()) { setUnlockLoading(false); requests.current.checkout = null; } }
  }

  return (
    <div className="space-y-8">
      <h1 className="font-display text-2xl font-semibold text-ink">ClearCheck™ Account Consistency</h1>
      <Stepper current={step} onNavigate={(n) => n < step && changeStep(n)} />

      {step === 1 && inputContext}

      {step === 1 && (
        <StepInput
          form={form}
          setField={setField}
          accounts={accounts}
          setAccount={setAccount}
          addAccount={() => { if (accounts.length < 100) { edit(); setAccounts((l) => [...l, emptyAccount()]); } }}
          removeAccount={(i) => { edit(); setAccounts((l) => l.filter((_, idx) => idx !== i)); }}
          onSubmit={handlePreviewSubmit}
          loading={previewLoading}
          error={previewError}
        />
      )}

      {step === 2 && preview && (
        <StepPreview
          preview={preview}
          form={form}
          onBack={() => changeStep(1)}
          onViewReport={handleViewReport}
        />
      )}

      {step === 3 && (
        <StepReport
          checkId={checkId}
          report={report}
          locked={locked}
          error={reportError}
          checkoutError={checkoutError}
          loading={reportLoading}
          unlockLoading={unlockLoading}
          onUnlock={handleUnlock}
          onRefresh={() => checkId && fetchReport(checkId)}
          onRestart={() => {
            changeStep(1);
            setCheckoutError(null);
            setPreview(null);
            setReport(null);
            setLocked(null);
            setReportError(null);
          }}
          hasPreview={Boolean(preview)}
          onBackToPreview={() => changeStep(2)}
        />
      )}
    </div>
  );
}

/* ---------- stepper ---------- */

function Stepper({ current, onNavigate }) {
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {STEPS.map((s, i) => (
        <li key={s.n} className="flex items-center gap-2">
          <button
            onClick={() => onNavigate(s.n)}
            disabled={s.n >= current}
            className={`focus-ring flex items-center gap-2 rounded px-2 py-1 font-display text-xs ${
              s.n === current
                ? "text-ink"
                : s.n < current
                ? "text-ink/50 hover:text-ink"
                : "cursor-default text-ink/30"
            }`}
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] ${
                s.n === current
                  ? "border-signal bg-signal text-white"
                  : s.n < current
                  ? "border-ink/30 text-ink/60"
                  : "border-ink/15 text-ink/30"
              }`}
            >
              {s.n}
            </span>
            {s.label}
          </button>
          {i < STEPS.length - 1 && (
            <span aria-hidden="true" className="text-ink/20">
              →
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ---------- step 1: input + local redaction ---------- */

function StepInput({
  form,
  setField,
  accounts,
  setAccount,
  addAccount,
  removeAccount,
  onSubmit,
  loading,
  error,
}) {
  return (
    <form onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div className="space-y-4 rounded border border-ink/10 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-ink">
            Consumer details
          </h2>
          <FormField
            label="Full name"
            id="consumer_name"
            type="text"
            value={form.consumer_name}
            onChange={setField("consumer_name")}
            maxLength={128}
            autoComplete="name"
          />
          <FormField
            label="Email (optional)"
            id="consumer_email"
            type="email"
            value={form.consumer_email}
            onChange={setField("consumer_email")}
            required={false}
            maxLength={254}
            autoComplete="email"
            hint="Sent to the service if provided; shortened only in the on-screen preview"
          />
          <FormField
            label="SSN last 4 (optional)"
            id="ssn_last4"
            type="text"
            value={form.ssn_last4}
            onChange={(v) => setField("ssn_last4")(v.replace(/\D/g, "").slice(0, 4))}
            required={false}
            maxLength={4}
            pattern="[0-9]{4}"
            autoComplete="off"
            hint="The four digits you enter are sent to the service; do not enter your full SSN"
          />
          <div className="flex flex-col gap-1">
            <label
              htmlFor="jurisdiction"
              className="font-display text-sm font-medium text-ink"
            >
              Jurisdiction
            </label>
            <input
              id="jurisdiction"
              type="text"
              list="jurisdiction-options"
              value={form.jurisdiction}
              onChange={(e) => setField("jurisdiction")(e.target.value)}
              required
              maxLength={6}
              pattern="[A-Z]{2}(-[A-Z0-9]{1,3})?"
              className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
            />
            <datalist id="jurisdiction-options">
              {JURISDICTION_SUGGESTIONS.map((j) => (
                <option key={j} value={j} />
              ))}
            </datalist>
            <p className="text-xs text-ink/45">e.g. US, US-CA, US-NY</p>
          </div>
          <FormField
            label="Report date"
            id="report_date"
            type="date"
            value={form.report_date}
            onChange={setField("report_date")}
          />
        </div>

        <div className="space-y-4 rounded border border-ink/10 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-ink">
              Reported accounts
            </h2>
            <button
              type="button"
              onClick={addAccount}
              className="focus-ring rounded border border-ink/20 px-3 py-1.5 font-display text-xs font-medium text-ink transition hover:bg-ink/5"
            >
              + Add account
            </button>
          </div>
          {accounts.map((a, i) => (
            <AccountEditor
              key={i}
              index={i}
              account={a}
              onChange={setAccount}
              onRemove={accounts.length > 1 ? () => removeAccount(i) : null}
            />
          ))}
        </div>

        {error && (
          <div className="rounded border border-risk-high/30 bg-risk-high/5 p-4">
            <p className="text-sm text-risk-high">{error.message}</p>
          </div>
        )}

        <ClearCheckScopeNotice privacy />
        <button
          type="submit"
          disabled={loading}
          className="focus-ring w-full rounded bg-signal py-2.5 font-display text-sm font-medium text-white transition hover:bg-signal/90 disabled:opacity-50"
        >
          {loading ? "Generating preview..." : "Run Free Consistency Preview →"}
        </button>
      </div>

      <RedactionPreview form={form} accounts={accounts} />
    </form>
  );
}

function AccountEditor({ index, account, onChange, onRemove }) {
  const set = (field) => (e) => onChange(index, field, e.target.value);
  const setNum = (field) => (e) =>
    onChange(
      index,
      field,
      Number.isNaN(e.target.valueAsNumber) ? "" : e.target.valueAsNumber
    );

  return (
    <div className="rounded border border-ink/10 p-4">
      <div className="flex items-center justify-between">
        <p className="font-display text-xs uppercase tracking-wide text-ink/40">
          Account #{index + 1}
        </p>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="focus-ring rounded px-2 py-0.5 font-display text-xs text-risk-high hover:bg-risk-high/5"
          >
            Remove
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field id={`account-${index}-number`} label="Account number" hint={`masked locally as ${maskAccountNumber(account.account_number) || "—"}`}>
          <input
            id={`account-${index}-number`}
            type="text"
            value={account.account_number}
            onChange={set("account_number")}
            maxLength={64}
            required
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-creditor`} label="Creditor name">
          <input
            id={`account-${index}-creditor`}
            type="text"
            value={account.creditor_name}
            onChange={set("creditor_name")}
            maxLength={128}
            required
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-status`} label="Status">
          <select
            id={`account-${index}-status`}
            value={account.status}
            onChange={set("status")}
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          >
            {ACCOUNT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`account-${index}-date-opened`} label="Date opened">
          <input
            id={`account-${index}-date-opened`}
            type="date"
            value={account.date_opened}
            onChange={set("date_opened")}
            required
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-date-closed`} label="Date closed (optional)">
          <input
            id={`account-${index}-date-closed`}
            type="date"
            value={account.date_closed}
            onChange={set("date_closed")}
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-last-activity`} label="Last activity (optional)">
          <input
            id={`account-${index}-last-activity`}
            type="date"
            value={account.date_of_last_activity}
            onChange={set("date_of_last_activity")}
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-balance`} label="Reported balance (USD)">
          <input
            id={`account-${index}-balance`}
            type="number"
            min={0}
            step="0.01"
            value={account.reported_balance}
            onChange={setNum("reported_balance")}
            required
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-past-due`} label="Past due (USD)">
          <input
            id={`account-${index}-past-due`}
            type="number"
            min={0}
            step="0.01"
            value={account.reported_past_due}
            onChange={setNum("reported_past_due")}
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field id={`account-${index}-credit-limit`} label="Credit limit (optional)">
          <input
            id={`account-${index}-credit-limit`}
            type="number"
            min={0}
            step="0.01"
            value={account.credit_limit}
            onChange={setNum("credit_limit")}
            className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>
    </div>
  );
}

function Field({ id, label, hint, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-display text-sm font-medium text-ink">{label}</label>
      {children}
      {hint && <p className="text-xs text-ink/45">{hint}</p>}
    </div>
  );
}

function RedactionPreview({ form, accounts }) {
  return (
    <aside className="h-fit rounded border border-ink/10 bg-ink p-5 font-display text-paper lg:sticky lg:top-6">
      <p className="text-xs uppercase tracking-wide text-paper/50">
        Account masking &amp; display preview
      </p>
      <div className="mt-3 space-y-1.5 text-xs">
        <RedactRow label="name" value={form.consumer_name || "—"} />
        <RedactRow
          label="email"
          value={form.consumer_email ? maskEmail(form.consumer_email) : "—"}
        />
        <RedactRow
          label="ssn"
          value={form.ssn_last4 ? maskSsnLast4(form.ssn_last4) : "—"}
        />
        <RedactRow label="jurisdiction" value={form.jurisdiction || "—"} />
        {accounts.map((a, i) => (
          <RedactRow
            key={i}
            label={`account #${i + 1}`}
            value={maskAccountNumber(a.account_number) || "—"}
          />
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-paper/75">
        {PRIVACY_NOTICE}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-paper/65">
        Email shortening and the SSN prefix above are display formatting only, not additional masking of the submitted values.
      </p>
    </aside>
  );
}

function RedactRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-paper/50">{label}</span>
      <span className="truncate text-paper/90">{value}</span>
    </div>
  );
}

/* ---------- step 2: redacted preview ---------- */

function StepPreview({ preview, form, onBack, onViewReport }) {
  return (
    <div className="space-y-6">
      <ClearCheckReportNotice />
      <div className="rounded border border-ink/10 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-display text-xs uppercase tracking-wide text-ink/50">
              Account Consistency Preview
            </p>
            <p className="mt-0.5 break-all font-display text-[11px] text-ink/35">
              Private Check ID: {preview.check_id}
            </p>
          </div>
          {preview.unlock_required && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-risk-moderate/30 bg-risk-moderate/10 px-3 py-1 font-display text-xs font-medium uppercase tracking-wide text-risk-moderate">
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              Full report locked
            </span>
          )}
        </div>

        <div className="mt-4 grid gap-4 border-t border-ink/10 pt-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-ink/45">Consumer</p>
            <p className="font-display text-ink">{form.consumer_name}</p>
          </div>
          <div>
            <p className="text-ink/45">Email</p>
            <p className="font-display text-ink">
              {form.consumer_email ? maskEmail(form.consumer_email) : "—"}
            </p>
          </div>
          <div>
            <p className="text-ink/45">SSN</p>
            <p className="font-display text-ink">
              {form.ssn_last4 ? maskSsnLast4(form.ssn_last4) : "—"}
            </p>
          </div>
        </div>

        <p className="mt-5 font-display text-4xl font-semibold text-ink">
          {preview.findings_count}
          <span className="ml-2 text-lg font-normal text-ink/40">
            finding{preview.findings_count === 1 ? "" : "s"} detected
          </span>
        </p>

        {preview.redacted_summary.length > 0 ? (
          <ul className="mt-4 space-y-2 border-t border-ink/10 pt-4">
            {preview.redacted_summary.map((line, i) => (
              <li key={i} className="flex gap-2 text-sm text-ink/75">
                <span aria-hidden="true" className="text-ink/30">
                  •
                </span>
                <span className="font-display">{line}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 border-t border-ink/10 pt-4 text-sm text-ink/55">
            No inconsistencies detected by the configured account-data checks.
          </p>
        )}
      </div>

      <JurisdictionMeta
        jurisdiction={preview.jurisdiction}
        metadata={preview.jurisdiction_metadata}
      />

      <p className="rounded border border-ink/10 bg-ink/[0.02] p-4 text-xs leading-relaxed text-ink/50">
        {preview.notice}
      </p>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={onBack}
          className="focus-ring rounded border border-ink/20 px-5 py-2.5 font-display text-sm font-medium text-ink transition hover:bg-ink/5"
        >
          ← Edit inputs
        </button>
        <button
          onClick={onViewReport}
          className="focus-ring rounded bg-signal px-5 py-2.5 font-display text-sm font-medium text-white transition hover:bg-signal/90"
        >
          View full report →
        </button>
      </div>
    </div>
  );
}

/* ---------- step 3: locked / unlocked report ---------- */

function StepReport({
  checkId,
  report,
  locked,
  error,
  loading,
  unlockLoading,
  checkoutError,
  onUnlock,
  onRefresh,
  onRestart,
  hasPreview,
  onBackToPreview,
}) {
  const findingsCount = report && (
    Array.isArray(report.findings) ? report.findings.length : report.findings_count
  );

  return (
    <div className="space-y-6">
      <ClearCheckReportNotice />
      {report && !loading && !locked && Number.isInteger(findingsCount) && findingsCount >= 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-risk-low/30 bg-risk-low/10 px-3 py-1 font-display text-xs font-medium text-risk-low">
            ● UNLOCKED
          </span>
          <span className={`rounded-full border px-3 py-1 font-display text-xs font-medium ${
            findingsCount > 0
              ? "border-risk-high/30 bg-risk-high/5 text-risk-high"
              : "border-risk-low/30 bg-risk-low/10 text-risk-low"
          }`}>
            {findingsCount > 0 ? "HOLD — Account Discrepancies Flagged" : "NO FINDINGS — Configured Consistency Checks Passed"}
          </span>
        </div>
      )}

      {locked && !loading ? (
        <div className="rounded border border-risk-moderate/30 bg-risk-moderate/5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-display text-sm font-semibold text-ink">
                Report locked
              </p>
              <p className="mt-0.5 break-all font-display text-[11px] text-ink/35">
                {checkId}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-risk-moderate/30 bg-risk-moderate/10 px-3 py-1 font-display text-xs font-medium uppercase tracking-wide text-risk-moderate">
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              unlock_required
            </span>
          </div>
          <p className="mt-3 text-sm text-ink/70">{locked.message}</p>
          <p className="mt-1 text-xs text-ink/45">
            A one-time payment unlocks the full deterministic findings
            breakdown for this check.
          </p>
          {checkoutError && <p role="alert" className="mt-4 rounded border border-risk-high/30 bg-risk-high/5 p-3 text-sm text-risk-high">{checkoutError.message} Retry checkout or check access again.</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              onClick={onUnlock}
              disabled={unlockLoading}
              className="focus-ring rounded bg-ink px-5 py-2.5 font-display text-sm font-medium text-paper transition hover:bg-ink/85 disabled:opacity-50"
            >
              {unlockLoading ? "Redirecting to checkout..." : "Unlock full report"}
            </button>
            <button
              onClick={onRefresh}
              className="focus-ring rounded border border-ink/20 px-5 py-2.5 font-display text-sm font-medium text-ink transition hover:bg-ink/5"
            >
              I've paid — check again
            </button>
          </div>
        </div>
      ) : (
        <ResultPanel
          variant="clearcheck"
          result={report}
          error={error}
          loading={loading}
        />
      )}

      <ContinuousVerificationAccess />

      <div className="flex flex-wrap gap-3">
        {hasPreview && (
          <button
            onClick={onBackToPreview}
            className="focus-ring rounded border border-ink/20 px-4 py-2 font-display text-xs font-medium text-ink transition hover:bg-ink/5"
          >
            ← Back to preview
          </button>
        )}
        <button
          onClick={onRestart}
          className="focus-ring rounded border border-ink/20 px-4 py-2 font-display text-xs font-medium text-ink transition hover:bg-ink/5"
        >
          Start a new check
        </button>
      </div>
    </div>
  );
}

export function ContinuousVerificationAccess() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const mounted = useRef(false);
  const active = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; active.current?.abort(); }; }, []);
  async function activateTrial() {
    if (!mounted.current || active.current) return;
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setError(null);
    try {
      const { checkout_url } = await api.clearCheckTrialCheckout({ signal: controller.signal });
      if (mounted.current && !controller.signal.aborted) window.location.assign(checkout_url);
    } catch (err) { if (mounted.current && !controller.signal.aborted) setError(err.message); }
    finally { if (mounted.current && active.current === controller) { active.current = null; setLoading(false); } }
  }

  return (
    <section aria-labelledby="continuous-verification-heading" className="space-y-4 rounded-lg border border-signal/30 bg-white p-6">
      <p className="font-display text-xs uppercase tracking-wide text-signal">
        CLEARCHECK™ · ACCOUNT CONSISTENCY REPORT ACCESS
      </p>
      <h3 id="continuous-verification-heading" className="font-display text-xl font-semibold text-ink">
        ClearCheck™ 7-Day Report Access
      </h3>
      <p className="text-sm leading-relaxed text-ink/65">
        Use the existing trial checkout to request time-limited access to full account-consistency reports. Access is confirmed by the service after payment; this is not continuous monitoring or permission to execute actions.
      </p>
      <div className="rounded border border-ink/10 bg-ink/[0.02] p-4">
        <h4 className="font-display text-sm font-semibold text-ink">What This Account Check Does</h4>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-xs leading-relaxed text-ink/65">
          <li><strong className="text-ink">Browser-Side Account Masking:</strong> The account-number value is masked before submission. Other entered consumer and account details are sent to the service.</li>
          <li><strong className="text-ink">Fixed Consistency Rules:</strong> Dates, balances, and account statuses are compared using the implemented rules, not a legal opinion or credit-repair assessment.</li>
          <li><strong className="text-ink">Preview &amp; Report:</strong> Preview the finding count and summary, then retrieve the full findings when access is unlocked.</li>
          <li><strong className="text-ink">Private Check ID:</strong> The random <code>chk_...</code> record identifier is owner-bound, not a digital signature or signed receipt. A content digest is used only for internal owner-scoped deduplication.</li>
        </ol>
      </div>
      {error && <p role="alert" className="text-sm text-risk-high">{error}</p>}
      <ClearCheckScopeNotice />
      <button type="button" onClick={activateTrial} disabled={loading} className="focus-ring w-full rounded bg-signal px-5 py-3 font-display text-sm font-medium text-white transition hover:bg-signal/90 disabled:opacity-50 sm:w-auto">
        {loading ? "Redirecting to checkout..." : "Open 7-Day Access Checkout →"}
      </button>
      <p className="text-xs leading-relaxed text-ink/50">
        Review the current price and terms in Stripe before paying. Use Billing to check access or open the customer billing portal.
      </p>
    </section>
  );
}
