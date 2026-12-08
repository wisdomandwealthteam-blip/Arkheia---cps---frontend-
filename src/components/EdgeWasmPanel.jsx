import { useEffect, useRef, useState } from "react";
import { loadEdgeVerifier } from "../lib/edgeVerifyWasm";

const PRESETS = [
  { name: "SettlementCheck™", detail: "AI Treasury & Vendor Payout", bps: 9850, pass: "9,850 bps passes", fail: "95 bps quarantines" },
  { name: "ClearCheck™", detail: "HIPAA Clinical Intake", bps: 7400, pass: "7,400 bps", fail: "Redacted receipt" },
  { name: "ProvenanceCheck™", detail: "Media & AI Audio", bps: 10000, pass: "10,000 bps", fail: "Split check" },
];

async function sha256(value) {
  if (!globalThis.crypto?.subtle) throw new Error("Web Crypto is unavailable.");
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function EdgeWasmPanel() {
  const [input, setInput] = useState("9850");
  const [state, setState] = useState(null);
  const [checksum, setChecksum] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [kernelState, setKernelState] = useState("loading");
  const [receiptLog, setReceiptLog] = useState([]);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);
  const verifier = useRef(null);

  useEffect(() => {
    let active = true;
    loadEdgeVerifier().then((kernel) => {
      if (!active) return;
      verifier.current = kernel;
      setChecksum(kernel.checksum);
      setKernelState("verified");
    }).catch((err) => {
      if (!active) return;
      setKernelState("unavailable");
      setError(typeof err?.message === "string" ? err.message : String(err));
    });
    return () => { active = false; };
  }, []);

  async function appendReceipt(nextState, presetName) {
    setReceiptLog((entries) => {
      const prevDigest = entries.at(-1)?.current_digest || "0".repeat(64);
      const payload = JSON.stringify({
        architecture: "ARKHEIA-EDGEVERIFY-RUNTIME-GATE-V1",
        prev_digest: prevDigest,
        state: nextState,
        preset: presetName || "Manual integrity observation",
      });
      sha256(`${prevDigest}:${payload}`).then((currentDigest) => {
        setReceiptLog((currentEntries) => {
          const expectedPrev = currentEntries.at(-1)?.current_digest || "0".repeat(64);
          if (expectedPrev !== prevDigest) return currentEntries;
          return [...currentEntries, {
            prev_digest: prevDigest,
            current_digest: currentDigest,
            step: nextState.step,
            integrity_bps: nextState.integrity_bps,
            region: nextState.region,
            preset: presetName || "Manual integrity observation",
          }].slice(-20);
        });
      }).catch(() => {});
      return entries;
    });
  }

  async function run(genesis) {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      if (!/^\d+$/.test(input) || Number(input) > 10000) throw new Error("Enter a whole number from 0 to 10,000 bps.");
      const kernel = verifier.current || await loadEdgeVerifier();
      verifier.current = kernel;
      setChecksum(kernel.checksum);
      setKernelState("verified");
      const next = genesis ? kernel.initGenesis(Number(input)) : kernel.stepVerify(state, Number(input)).state;
      setState(next);
      await appendReceipt(next, "Manual integrity observation");
    } catch (err) {
      setKernelState("unavailable");
      setError(typeof err?.message === "string" ? err.message : String(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  async function activatePreset(preset) {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    setInput(String(preset.bps));
    try {
      const kernel = verifier.current || await loadEdgeVerifier();
      verifier.current = kernel;
      setChecksum(kernel.checksum);
      setKernelState("verified");
      const next = kernel.initGenesis(preset.bps);
      setState(next);
      setReceiptLog([]);
      await appendReceipt(next, preset.name);
    } catch (err) {
      setKernelState("unavailable");
      setError(typeof err?.message === "string" ? err.message : String(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  function resetConsole() {
    setInput("9850");
    setState(null);
    setReceiptLog([]);
    setError(null);
  }

  async function copyDigest() {
    const digest = receiptLog.at(-1)?.current_digest;
    if (!digest) return;
    try {
      await navigator.clipboard.writeText(digest);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  function downloadReceipt() {
    const receipt = {
      architecture: "ARKHEIA-EDGEVERIFY-RUNTIME-GATE-V1",
      kernel_sha256: checksum,
      state,
      receipt_log: receiptLog,
    };
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "arkheia-edgeverify-verifiable-receipt.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const bps = state?.integrity_bps ?? (Number.isInteger(Number(input)) ? Math.min(10000, Math.max(0, Number(input))) : 0);
  const quarantined = state?.region === "QUARANTINED";
  const gaugeDegrees = Math.round(bps / 10000 * 280);
  const gaugeStyle = { background: `conic-gradient(from 220deg, ${quarantined ? "#b42318" : "#15803d"} 0deg ${gaugeDegrees}deg, #e7e2d8 ${gaugeDegrees}deg 280deg, transparent 280deg 360deg)` };

  return (
    <div>
      <section className="overflow-hidden rounded-2xl border border-ink/10 bg-[#f6f3ec] text-slate-950">
        <div className="border-b border-ink/10 px-6 py-12 md:px-10 md:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-slate-700">ARKHEIA DVE™ • EDGEVERIFY™ RUNTIME GATE</p>
          <div className="mt-5 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h1 className="max-w-3xl font-display text-4xl font-semibold leading-[1.02] tracking-tight text-slate-950 md:text-6xl">Deterministic Guardrails for Autonomous AI Agents.</h1>
            <div className="max-w-sm space-y-4 lg:text-right">
              <div className={`inline-flex rounded-full border px-4 py-2 text-left text-xs ${kernelState === "verified" ? "border-risk-low/30 bg-risk-low/5" : "border-ink/15 bg-slate-50"}`}>
                <div>
                  <span className="block font-mono text-slate-700">{checksum ? `sha256:${checksum.slice(0, 8)}...` : "sha256:477b38af..."}</span>
                  <span className="mt-1 block font-bold tracking-wide text-slate-700">{kernelState === "verified" ? "VERIFIED LOCAL WASM KERNEL" : kernelState === "loading" ? "VERIFYING LOCAL WASM KERNEL" : "LOCAL WASM KERNEL UNAVAILABLE"}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                <a href="/connect" className="focus-ring rounded bg-signal px-5 py-3 text-sm font-semibold text-white">Book 30-Day Shadow-Mode Pilot</a>
                <button type="button" onClick={() => setSchemaOpen((open) => !open)} className="focus-ring rounded border border-ink/20 bg-white px-5 py-3 text-sm font-semibold text-ink">Inspect Canonical Schema</button>
              </div>
            </div>
          </div>
          {schemaOpen && (
            <pre className="mt-6 overflow-x-auto rounded-lg border border-ink/10 bg-ink p-4 text-xs text-paper">{`{\n  "integrity_bps": 9850,\n  "valid_range": [0, 10000],\n  "quarantine_threshold_bps": 100,\n  "receipt": "prev_digest -> current_digest"\n}`}</pre>
          )}
        </div>

        <div className="grid lg:grid-cols-[0.9fr_1.15fr_1.25fr]">
          <aside className="border-b border-ink/10 p-5 lg:border-b-0 lg:border-r">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-700">One-click referee presets</p>
            <div className="mt-4 space-y-3">
              {PRESETS.map((preset) => (
                <button key={preset.name} type="button" onClick={() => activatePreset(preset)} disabled={loading} className="focus-ring w-full rounded-lg border border-ink/10 bg-white p-4 text-left transition hover:border-signal/40 disabled:opacity-50">
                  <span className="font-display text-sm font-semibold text-white">{preset.name}</span>
<span className="mt-1 block text-xs text-white/75">{preset.detail}</span>
                  
                  
                  <span className="mt-3 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-risk-low">{preset.pass}</span>
                    <span className="text-risk-high">{preset.fail}</span>
                  </span>
                </button>
              ))}
            </div>
            <label htmlFor="edge-local-bps" className="mt-5 block text-xs font-bold uppercase tracking-[0.18em] text-slate-700">Manual integrity</label>
            <div className="mt-3 flex items-center gap-2">
              <button type="button" onClick={() => setInput(String(Math.max(0, (Number(input) || 0) - 1)))} className="h-10 w-10 rounded border border-ink/15 bg-white font-semibold text-ink">−</button>
              <input id="edge-local-bps" type="number" min="0" max="10000" step="1" value={input} onChange={(event) => setInput(event.target.value)} className="focus-ring h-10 min-w-0 flex-1 rounded border border-ink/15 bg-white px-3 text-center font-mono text-sm text-ink" />
              <button type="button" onClick={() => setInput(String(Math.min(10000, (Number(input) || 0) + 1)))} className="h-10 w-10 rounded border border-ink/15 bg-white font-semibold text-ink">+</button>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => run(state ? false : true)} disabled={loading} className="focus-ring flex-1 rounded bg-signal px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Verifying..." : "Run Check"}</button>
              <button type="button" onClick={resetConsole} className="focus-ring rounded border border-ink/15 px-3 py-2 text-sm">Reset</button>
            </div>
          </aside>

          <section className="border-b border-ink/10 p-5 lg:border-b-0 lg:border-r">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-700">Local referee console</p>
            <div className="mx-auto mt-5 flex h-52 w-52 items-center justify-center rounded-full p-[16px]" style={gaugeStyle}>
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full border border-ink/10 bg-[#f6f3ec]">
                <span className="font-mono text-3xl font-semibold text-slate-950">{bps.toLocaleString()}</span>
                <span className="text-xs font-bold uppercase tracking-widest text-slate-700">bps</span>
              </div>
            </div>
            <div className="mt-3 text-center text-xs font-semibold text-red-700">red ≤ 100 bps threshold</div>
            <div className="mt-5 grid grid-cols-2 gap-2 text-ink">
              <div className="rounded-lg border border-ink/10 bg-white p-3"><span className="block text-xs text-ink/50">Step</span><strong className="font-mono text-lg">{state?.step ?? 0}</strong></div>
              <div className="rounded-lg border border-ink/10 bg-white p-3"><span className="block text-xs text-ink/50">Quarantine</span><strong className={`text-sm ${quarantined ? "text-risk-high" : "text-risk-low"}`}>{quarantined ? "ACTIVE" : "INACTIVE"}</strong></div>
              <div className="rounded-lg border border-ink/10 bg-white p-3"><span className="block text-xs text-ink/50">Latency</span><strong className="text-sm">&lt; 1 ms local</strong></div>
              <div className="rounded-lg border border-ink/10 bg-white p-3"><span className="block text-xs text-ink/50">Network</span><strong className="text-sm">0 External Network Calls</strong></div>
            </div>
            {error && <p role="alert" className="mt-4 text-xs text-red-700">{error}</p>}
          </section>

          <section className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-700">Live SHA-256 receipt log</p>
              <span className="rounded-full bg-risk-low/10 px-2 py-1 text-[10px] font-bold text-slate-700">HASH CHAIN</span>
            <p className="py-16 text-center text-xs text-slate-400">Run a preset or manual check to begin the receipt chain.</p>
              
            <div className="mt-4 h-72 overflow-y-auto rounded-lg border border-ink/10 bg-[#11110f] p-3" aria-live="polite">
              {receiptLog.length === 0 ? (
                <p className="py-16 text-center text-xs text-paper/50">Run a preset or manual check to begin the receipt chain.</p>
              ) : receiptLog.map((entry, index) => (
                <div key={`${entry.current_digest}-${index}`} className="mb-3 border-b border-paper/10 pb-3 last:border-0">
                  <p className="text-[10px] uppercase tracking-wider text-paper/50">{entry.preset} · step {entry.step}</p>
                  <p className="mt-2 break-all font-mono text-[10px] text-paper/70"><span className="text-risk-low">prev_digest</span> {entry.prev_digest}</p>
                  <p className="mt-1 break-all font-mono text-[10px] text-paper"><span className="text-risk-high">→</span> <span className="text-paper/70">current_digest</span> {entry.current_digest}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-ink">
              <button type="button" onClick={downloadReceipt} disabled={!receiptLog.length} className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40">Download Verifiable Receipt (.json)</button>
              <button type="button" onClick={copyDigest} disabled={!receiptLog.length} className="focus-ring rounded border border-ink/15 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40">{copied ? "SHA-256 Copied" : "Copy SHA-256 Digest"}</button>
            </div>
          </section>
        </div>
      </section>

      <section aria-label="Enterprise compliance" className="grid gap-3 md:grid-cols-3">
        {[
          ["Deterministic", "Fail-closed local policy enforcement"],
          ["Offline-first", "No external network dependency"],
          ["Verifiable", "Hash-chained, downloadable evidence"],
        ].map(([title, detail]) => (
          <div key={title} className="rounded-xl border border-ink/10 bg-white p-5">
            <p className="font-display font-semibold text-ink">{title}</p>
            <p className="mt-1 text-sm text-ink/60">{detail}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-ink px-6 py-8 text-paper md:flex-row md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-risk-low">Shadow-Mode Pilot</p>
          <h2 className="mt-2 font-display text-2xl font-semibold">Validate agent behavior before it reaches production.</h2>
        </div>
        <a href="/connect" className="focus-ring shrink-0 rounded bg-signal px-5 py-3 text-sm font-semibold text-white">Book 30-Day Shadow-Mode Pilot</a>
      </section>
    </div>
  );
}
