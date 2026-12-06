import { useEffect, useRef, useState } from "react";
import { api } from "../utils/apiClient";
export default function OrdersPage() {
  const [state, setState] = useState({ loading: true, orders: null, error: null });
  const mounted = useRef(false);
  const active = useRef({ revision: 0, controller: null });
  useEffect(() => {
    mounted.current = true; refresh();
    return () => { mounted.current = false; active.current.revision++; active.current.controller?.abort(); };
  }, []);
  async function refresh() {
    if (!mounted.current) return;
    const request = active.current; request.controller?.abort();
    const revision = ++request.revision;
    const controller = new AbortController(); request.controller = controller;
    const current = () => mounted.current && request.revision === revision;
    setState({ loading: true, orders: null, error: null });
    try {
      const result = await api.clearCheckOrders({ signal: controller.signal });
      if (current()) setState({ loading: false, orders: result.orders, error: null });
    } catch (error) { if (current()) setState({ loading: false, orders: null, error }); }
    finally { if (current()) request.controller = null; }
  }
  return <div className="space-y-6"><header className="space-y-3"><p className="font-display text-xs uppercase tracking-[0.2em] text-signal">CLEARCHECK™ / OWNER-SCOPED PURCHASES</p><h1 className="font-display text-3xl font-semibold text-ink">Your ClearCheck Orders</h1><p className="max-w-3xl text-sm leading-relaxed text-ink/65">Only orders linked to this browser's private owner capability appear here. Stripe session/customer identifiers and consumer identity details are not shown. A pending order is not verified payment or unlocked access.</p></header><section className="space-y-4 rounded border border-ink/10 bg-white p-6" aria-busy={state.loading}>{state.loading && <p role="status" className="text-sm text-ink/55">Loading your orders… No records are assumed.</p>}{state.error && <p role="alert" className="text-sm text-risk-high">{state.error.message}</p>}{state.orders?.length === 0 && <p role="status" className="text-sm text-ink/65">No orders found for this browser. If you purchased in another browser, return there without clearing its storage.</p>}{state.orders?.map((order) => <article key={order.order_id} className="space-y-3 rounded border border-ink/10 p-4"><div className="flex flex-wrap justify-between gap-3"><h2 className="font-display text-sm font-semibold">{order.plan === "trial_7d" ? "7-Day Report Access" : "Single Report"}</h2><span className="rounded-full border border-ink/15 px-3 py-1 text-xs">{order.status.replace(/_/g, " ")}</span></div><p className="break-all font-mono text-xs text-ink/45">Order {order.order_id}</p><dl className="flex flex-wrap gap-6 text-sm"><div><dt className="text-ink/45">Amount</dt><dd>{new Intl.NumberFormat(undefined, { style: "currency", currency: order.currency }).format(order.amount_cents / 100)}</dd></div><div><dt className="text-ink/45">Created</dt><dd>{new Date(typeof order.created_at === "number" ? order.created_at * 1000 : order.created_at).toLocaleString()}</dd></div></dl>{order.check_id && <a href={`/clearcheck?check_id=${encodeURIComponent(order.check_id)}`} className="focus-ring inline-block font-display text-sm text-signal">Check report access →</a>}</article>)}<button type="button" disabled={state.loading} onClick={refresh} className="focus-ring rounded border border-ink/20 px-4 py-2.5 font-display text-sm text-ink disabled:opacity-50">{state.loading ? "Refreshing..." : "Refresh orders"}</button></section><a className="focus-ring inline-block font-display text-sm text-signal" href="/portal">Open owner-scoped billing portal →</a></div>;
}
