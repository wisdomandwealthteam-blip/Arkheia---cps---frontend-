import { useEffect, useRef, useState } from "react";
import { api } from "../utils/apiClient";
const BUTTON = "focus-ring rounded border border-ink/20 px-4 py-2.5 font-display text-sm text-ink transition hover:bg-ink/5 disabled:opacity-50";
export default function BillingPage({ portalOnly = false, refreshRevision = 0, onVerified, pendingReturn = false }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const mounted = useRef(false);
  const active = useRef({ revision: 0, controller: null, action: null });
  const verified = useRef(onVerified); verified.current = onVerified;
  useEffect(() => {
    mounted.current = true;
    refresh();
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false; active.current.revision++; active.current.controller?.abort(); active.current.action?.abort();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshRevision]);
  useEffect(() => {
    if (!status?.trial_active || !status.trial_expires_at) return;
    const timer = setTimeout(() => refresh(), Math.min(2147483647, Math.max(0, status.trial_expires_at * 1000 - Date.now())));
    return () => clearTimeout(timer);
  }, [status]);
  async function refresh() {
    if (!mounted.current) return;
    const state = active.current;
    state.controller?.abort();
    const revision = ++state.revision;
    const controller = new AbortController(); state.controller = controller;
    const current = () => mounted.current && state.revision === revision;
    setLoading(true); setStatus(null); setError(null);
    try {
      const result = await api.clearCheckTrialStatus({ signal: controller.signal });
      if (current()) { setStatus(result); verified.current?.(result); }
    } catch (err) { if (current()) setError(err); }
    finally { if (current()) { setLoading(false); state.controller = null; } }
  }
  async function perform(kind) {
    if (!mounted.current || active.current.action) return;
    const controller = new AbortController(); active.current.action = controller;
    setActionLoading(kind); setError(null);
    try {
      const result = kind === "portal" ? await api.clearCheckPortal({ signal: controller.signal }) : await api.clearCheckTrialCheckout({ signal: controller.signal });
      if (mounted.current && !controller.signal.aborted) window.location.assign(kind === "portal" ? result.portal_url : result.checkout_url);
    } catch (err) { if (mounted.current && !controller.signal.aborted) setError(err); }
    finally { if (mounted.current && active.current.action === controller) { active.current.action = null; setActionLoading(null); } }
  }
  return <div className="space-y-6"><header className="space-y-3"><p className="font-display text-xs uppercase tracking-[0.2em] text-signal">CLEARCHECK™ / PRIVATE BROWSER ACCESS</p><h1 className="font-display text-3xl font-semibold text-ink">{portalOnly ? "Customer Billing Portal" : "ClearCheck Billing & Access"}</h1><p className="max-w-3xl text-sm leading-relaxed text-ink/65">Only the owner session saved in this browser can request its report access and billing portal. This is not a shared development account. Keep browser storage intact; switching browsers does not transfer purchases.</p></header>
    <section aria-busy={loading} className="space-y-4 rounded border border-ink/10 bg-white p-6"><h2 className="font-display text-lg font-semibold">Verified access status</h2>{loading && <p role="status" className="text-sm text-ink/55">Checking owner-scoped access… No payment is assumed.</p>}{status && <><p role="status" className={`font-display text-sm ${status.trial_active ? "text-risk-low" : "text-ink/65"}`}>{status.trial_active ? "7-Day Report Access Active — confirmed by the service" : "No active 7-day report access confirmed"}</p>{status.trial_active && <p className="text-sm text-ink/55">Access ends {new Date(status.trial_expires_at * 1000).toLocaleString()}.</p>}<p className="text-sm text-ink/65">{status.has_recurring_subscription ? "A recurring subscription is associated with this owner. Review renewal or cancellation in Stripe." : "No recurring subscription was reported. One-time access expires; it does not require cancellation."}</p></>}{pendingReturn && !status?.trial_active && <p className="text-sm text-ink/65">Checkout return pending: a signed payment notification may arrive later. Check access again; this page does not claim payment received.</p>}<button type="button" onClick={refresh} disabled={loading} className={BUTTON}>{loading ? "Checking access..." : "Check access status"}</button></section>
    {error && <div role="alert" className="rounded border border-risk-high/30 bg-risk-high/5 p-4 text-sm text-risk-high">{error.message}</div>}
    <section className="space-y-4 rounded border border-ink/10 bg-white p-6"><h2 className="font-display text-lg font-semibold">{portalOnly ? "Open your secure Stripe portal" : "Report access & billing actions"}</h2><p className="text-sm leading-relaxed text-ink/65">The service only opens a portal for your own linked Stripe customer/subscription. If your purchase is payment-only, there may be no subscription to manage; the service explains that state instead of opening another customer's portal.</p><div className="flex flex-wrap gap-3"><button type="button" onClick={() => perform("portal")} disabled={Boolean(actionLoading)} className={BUTTON}>{actionLoading === "portal" ? "Opening billing..." : "Open customer billing portal →"}</button>{!portalOnly && <button type="button" onClick={() => perform("trial")} disabled={Boolean(actionLoading)} className={BUTTON}>{actionLoading === "trial" ? "Opening checkout..." : "Open 7-Day Access Checkout →"}</button>}<a className={BUTTON} href="/orders">View your orders →</a><a className={BUTTON} href="/clearcheck">Open ClearCheck →</a></div>{!portalOnly && <p className="text-xs text-ink/55">Review the current price, payment mode and terms in Stripe before paying. No recurring renewal or cancellation capability is promised unless the service confirms a subscription.</p>}</section>
  </div>;
}
