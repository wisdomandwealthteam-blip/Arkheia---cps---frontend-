import { useRef, useState } from "react";
import { loadEdgeVerifier } from "../lib/edgeVerifyWasm";

export default function EdgeWasmPanel() {
  const [input, setInput] = useState("10000");
  const [state, setState] = useState(null);
  const [checksum, setChecksum] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const verifier = useRef(null);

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
      setState(genesis ? kernel.initGenesis(Number(input)) : kernel.stepVerify(state, Number(input)).state);
    } catch (err) {
      setError(typeof err?.message === "string" ? err.message : String(err));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="edge-local-heading" className="space-y-4 rounded border border-ink/10 bg-white p-6">
      <div>
        <h2 id="edge-local-heading" className="font-display text-lg font-semibold text-ink">Local WASM verification</h2>
        <p className="mt-1 text-sm text-ink/60">After the kernel loads, transitions run entirely in your browser. This local chain is separate from the server-backed receipt below.</p>
      </div>
      <label htmlFor="edge-local-bps" className="block font-display text-sm font-medium text-ink">Integrity (0–10,000 bps)</label>
      <input id="edge-local-bps" type="number" min="0" max="10000" step="1" value={input} onChange={(event) => setInput(event.target.value)} className="focus-ring rounded border border-ink/15 px-3 py-2 text-sm" />
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={loading} onClick={() => run(true)} className="focus-ring rounded bg-signal px-4 py-2 text-sm text-white disabled:opacity-50">{loading ? "Loading..." : state ? "Start new chain" : "Initialize chain"}</button>
        <button type="button" disabled={loading || !state} onClick={() => run(false)} className="focus-ring rounded border border-ink/20 px-4 py-2 text-sm disabled:opacity-50">Apply transition</button>
      </div>
      {error && <p role="alert" className="text-sm text-risk-high">{error}</p>}
      {state && <div aria-live="polite" className="space-y-3 border-t border-ink/10 pt-4 text-sm">
        <p>Active state: <strong>{state.integrity_bps.toLocaleString()} bps</strong> · step {state.step} · {state.region}</p>
        <p className={state.region === "QUARANTINED" ? "font-semibold text-risk-high" : "font-semibold text-risk-low"}>Quarantine: {state.region === "QUARANTINED" ? "ACTIVE — fail closed" : "not active"}</p>
        <p className="text-xs text-ink/60">At 100 bps or below quarantine activates and remains active for this chain, even if later readings rise.</p>
        <p className="break-all font-mono text-xs">SHA-256 audit chain: {state.audit_digest}</p>
      </div>}
      {checksum && <p className="break-all font-mono text-xs text-ink/60">WASM checksum matched: {checksum}</p>}
    </section>
  );
}
