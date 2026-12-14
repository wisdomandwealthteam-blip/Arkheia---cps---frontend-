import VerificationGatePage from "../components/VerificationGatePage";
import EdgeWasmPanel from "../components/EdgeWasmPanel";

export default function EdgeVerifyPage({ apiKey }) {
  return (
    <div className="space-y-10">
      <EdgeWasmPanel />
      <VerificationGatePage gate="edge" apiKey={apiKey} />
      <EdgeSyncStory />
    </div>
  );
}

function EdgeSyncStory() {
  return (
    <section aria-labelledby="edge-sync-story-heading" className="space-y-6 border-t border-ink/10 pt-8">
      <header className="space-y-3">
        <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">EDGEVERIFY · FLEET SYNC GATE</p>
        <h2 id="edge-sync-story-heading" className="font-display text-2xl font-semibold text-ink">Verify before sync</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-ink/60">
          A node that syncs bad state poisons the fleet record it reports into. EdgeVerify checks
          each node's declared sequence state and telemetry before its queue is accepted, so a
          broken node is quarantined while a healthy one syncs. The examples below are fictional,
          synthetic test cases — not production fleet data.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded border border-risk-low/30 bg-white p-5">
          <p className="inline-flex rounded-full border border-risk-low/30 bg-risk-low/10 px-3 py-1 font-display text-xs font-semibold text-risk-low">PASSES</p>
          <h3 className="mt-3 font-display text-base font-semibold text-ink">Node-07 (Fictional)</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            Valid sequence state and within-bounds telemetry. The node's declared state advances
            in order and every reading stays inside the configured bounds, so its sync is accepted.
          </p>
        </article>
        <article className="rounded border border-risk-high/30 bg-white p-5">
          <p className="inline-flex rounded-full border border-risk-high/30 bg-risk-high/10 px-3 py-1 font-display text-xs font-semibold text-risk-high">FLAGGED &amp; QUARANTINED</p>
          <h3 className="mt-3 font-display text-base font-semibold text-ink">Node-19 (Fictional)</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            Broken state sequence and an out-of-range delta. The gap in the sequence and the
            out-of-bounds reading are both flagged, and the node is quarantined before its queue
            can reach the fleet record.
          </p>
        </article>
      </div>
      <div className="rounded border border-signal/25 bg-signal/5 p-5">
        <h3 className="font-display text-base font-semibold text-ink">30-day parallel edge-sync pilot</h3>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/70">
          We run EdgeVerify in parallel on an agreed set of your nodes for 30 days. Your sync
          workflow stays in control; nothing is quarantined or released by the pilot. You receive
          sample decision receipts and a written report on which syncs would have passed, which
          would have been quarantined, and what to fix before going live.
        </p>
        <a href={`mailto:admin@aspectsmediagroup.com?subject=${encodeURIComponent("EdgeVerify Sync Pilot")}`} className="focus-ring mt-4 inline-flex rounded bg-ink px-4 py-2.5 font-display text-sm font-medium text-paper transition hover:bg-ink/85">
          Discuss an edge-sync pilot
        </a>
      </div>
    </section>
  );
}
