import { useEffect, useRef, useState } from "react";
import { DEMO_SCENARIOS, fetchClearanceHead, verifyDemoScenario } from "../utils/clearanceDemo";

const BUTTON = "focus-ring rounded border border-ink/20 px-4 py-2.5 font-display text-xs font-medium text-ink transition hover:bg-ink/5 disabled:cursor-wait disabled:opacity-50";

export default function LiveMandateVerifier() {
  const [head, setHead] = useState({ status: "loading", data: null, error: null });
  const [demo, setDemo] = useState({ status: "idle", data: null, error: null });
  const mounted = useRef(false);
  const headRequest = useRef({ revision: 0, controller: null });
  const demoRequest = useRef({ revision: 0, controller: null });

  useEffect(() => {
    mounted.current = true;
    refreshTelemetry();
    return () => {
      mounted.current = false;
      for (const request of [headRequest.current, demoRequest.current]) {
        request.revision += 1;
        request.controller?.abort();
        request.controller = null;
      }
    };
  }, []);

  async function refreshTelemetry() {
    if (!mounted.current) return;
    const request = headRequest.current;
    request.controller?.abort();
    const revision = ++request.revision;
    const controller = new AbortController();
    request.controller = controller;
    const isCurrent = () => mounted.current && request.revision === revision;
    // Do not present a previous snapshot as current while refreshing or offline.
    setHead({ status: "loading", data: null, error: null });
    try {
      const data = await fetchClearanceHead({ signal: controller.signal });
      if (isCurrent()) setHead({ status: "ready", data, error: null });
    } catch (error) {
      if (isCurrent()) setHead({ status: "error", data: null, error });
    } finally {
      if (isCurrent()) request.controller = null;
    }
  }

  async function runScenario(scenario) {
    const request = demoRequest.current;
    // Ref guard also blocks repeated clicks before React re-renders disabled buttons.
    if (!mounted.current || request.controller) return;
    const revision = ++request.revision;
    const controller = new AbortController();
    request.controller = controller;
    const isCurrent = () => mounted.current && request.revision === revision;
    setDemo({ status: "loading", data: null, error: null });
    try {
      const data = await verifyDemoScenario(scenario, { signal: controller.signal });
      if (isCurrent()) setDemo({ status: "ready", data, error: null });
    } catch (error) {
      if (isCurrent()) setDemo({ status: "error", data: null, error });
    } finally {
      if (isCurrent()) request.controller = null;
    }
  }

  return (
    <section aria-labelledby="live-mandate-heading" className="mt-12 space-y-6 border-t border-ink/10 pt-10">
      <header className="space-y-3">
        <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">ARKHEIA 7™ / MANDATE VERIFICATION</p>
        <h2 id="live-mandate-heading" className="font-display text-2xl font-semibold text-ink sm:text-3xl">Live ARKHEIA 7™ Mandate Verifier</h2>
        <p className="max-w-3xl text-sm leading-relaxed text-ink/65">Read the live clearance ledger head, then send an explicit synthetic scenario to the real engine in an isolated sandbox. These are separate sources: a sandbox receipt never updates or represents the live ledger below.</p>
      </header>
      <section
        aria-labelledby="walkthrough-video-heading"
        className="space-y-3 rounded border border-ink/10 bg-paper p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="walkthrough-video-heading" className="font-display text-sm font-semibold text-ink">
            Architecture &amp; Sandbox Walkthrough
          </h3>
          <span className="font-display text-xs text-ink/50">Silent Demo · 60s Visual Flow</span>
        </div>
        <video
          src="/screen-20261205-132146.mp4"
          controls
          muted
          playsInline
          preload="metadata"
          className="w-full rounded border border-ink/15 bg-black"
        />
        <ol className="grid gap-2 border-t border-ink/10 pt-3 text-xs leading-relaxed text-ink/65 sm:grid-cols-3">
          <li><strong className="font-display text-ink">1. Live Ledger Head:</strong> Reads current policy version, Lamport tick, and SHA-256 chain head.</li>
          <li><strong className="font-display text-ink">2. Policy Scenarios:</strong> Tests compliant ($45), over-cap ($2,500), and tampered signatures in memory.</li>
          <li><strong className="font-display text-ink">3. Signed Receipts:</strong> Returns deterministic reason codes and Ed25519 verification checks before execution.</li>
        </ol>
      </section>
      
      <section aria-labelledby="clearance-telemetry-heading" aria-busy={head.status === "loading"} className="space-y-4 rounded border border-ink/10 bg-paper p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="clearance-telemetry-heading" className="font-display text-sm font-semibold text-ink">Live clearance telemetry / read-only snapshot</h3>
          <button type="button" onClick={refreshTelemetry} disabled={head.status === "loading"} className={BUTTON}>{head.status === "error" ? "Retry live telemetry" : "Refresh live telemetry"}</button>
        </div>
        <div aria-live="polite">
          {head.status === "loading" && <p role="status" className="text-sm text-ink/60">Loading live telemetry… No ledger values are assumed.</p>}
          {head.status === "error" && <p role="alert" className="text-sm leading-relaxed text-risk-high">{head.error.message}</p>}
          {head.status === "ready" && (
            <dl className="flex flex-wrap gap-x-8 gap-y-4">
              <TelemetryField label="policy_version" value={head.data.policy_version} />
              <TelemetryField label="lamport" value={head.data.lamport} />
              <TelemetryField label="Receipt count (length)" value={head.data.length} />
              <TelemetryField label="chain_head" value={`${head.data.chain_head.slice(0, 12)}…${head.data.chain_head.slice(-8)}`} title={head.data.chain_head} />
            </dl>
          )}
        </div>
        <p className="text-xs leading-relaxed text-ink/55">Fetched on mount and manual refresh only; no polling. If telemetry is unavailable, the sandbox scenarios can still run independently.</p>
      </section>

      <section aria-labelledby="clearance-sandbox-heading" aria-busy={demo.status === "loading"} className="space-y-5 rounded border border-ink/10 bg-white p-5 sm:p-6">
        <div className="space-y-2">
          <h3 id="clearance-sandbox-heading" className="font-display text-base font-semibold text-ink">Real engine / isolated sandbox</h3>
          <p className="text-sm leading-relaxed text-ink/65">Each click requests a fresh isolated in-memory demo ledger. Synthetic refund amounts are examples only: no refund, payment, or downstream action is executed. Even CLEARED grants no execution permission.</p>
          <p className="rounded border border-signal/20 bg-signal/5 px-3 py-2 text-xs leading-relaxed text-ink/75">Demo only · isolated-memory · execution_permitted: false. No API key or credentials are sent. Signature checks are server-reported; this browser checks response shape and consistency, not cryptographic signatures or canonical hashes.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {DEMO_SCENARIOS.map((scenario) => (
            <button key={scenario.id} type="button" onClick={() => runScenario(scenario.id)} disabled={demo.status === "loading"} className={`${BUTTON} ${scenario.id === "compliant" ? "border-signal/30 text-signal" : ""}`}>{scenario.label}</button>
          ))}
        </div>
        <div aria-live="polite">
          {demo.status === "idle" && <p className="text-xs text-ink/55">Choose a scenario to request a sandbox verdict. Nothing is submitted automatically.</p>}
          {demo.status === "loading" && <p role="status" className="text-sm text-ink/60">Requesting an isolated sandbox verdict… No verdict is assumed.</p>}
          {demo.status === "error" && <p role="alert" className="text-sm leading-relaxed text-risk-high">{demo.error.message} Use a scenario button to retry.</p>}
          {demo.status === "ready" && <SandboxResult result={demo.data} />}
        </div>
      </section>
    </section>
  );
}

function TelemetryField({ label, value, title }) {
  return <div className="min-w-0"><dt className="font-display text-xs text-ink/50">{label}</dt><dd title={title} className="mt-1 break-all font-mono text-xs leading-relaxed text-ink">{value}</dd></div>;
}

function SandboxResult({ result }) {
  const checks = result.signature_verification;
  const cleared = result.verdict === "CLEARED";
  return (
    <div className="space-y-4 border-t border-ink/10 pt-5">
      <div role="status" className={`inline-flex rounded-full border px-3 py-1 font-display text-sm font-semibold ${cleared ? "border-risk-low/30 bg-risk-low/5 text-risk-low" : "border-risk-high/30 bg-risk-high/5 text-risk-high"}`}>{result.verdict}</div>
      <dl className="space-y-3">
        <TelemetryField label="Sandbox scenario" value={result.scenario} />
        <TelemetryField label="Server decision" value={result.decision} />
        <TelemetryField label="Audited reason (audited_reason_code)" value={result.audited_reason_code} />
        <TelemetryField label="Sandbox policy_version" value={result.policy_version} />
        <TelemetryField label="canonical_receipt_sha256 (server-reported)" value={result.canonical_receipt_sha256} />
      </dl>
      <div className="space-y-3 rounded bg-paper p-4">
        <h4 className="font-display text-xs font-semibold text-ink">signature_verification / server-reported</h4>
        <dl className="flex flex-wrap gap-x-6 gap-y-3">
          {Object.entries(checks).map(([key, value]) => <TelemetryField key={key} label={key} value={value === null ? "null — not issued for a denied scenario" : String(value)} />)}
        </dl>
        <p className="text-xs leading-relaxed text-ink/55">A false request_valid is expected only for Tampered Signature. A denied scenario still returns a signed sandbox receipt; no permit is issued. This browser does not independently verify Ed25519 or recompute SHA-256.</p>
      </div>
      <p className="text-xs leading-relaxed text-ink/65">Sandbox result only. The isolated ledger is independent of live telemetry; no refund or execution is permitted. {result.telemetry.available ? "The server also reported an available live snapshot; the separate read-only panel above is refreshed only on request." : "The server reported live telemetry unavailable; no production ledger values are substituted."}</p>
    </div>
  );
}
