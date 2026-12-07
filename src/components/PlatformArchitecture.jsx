export default function PlatformArchitecture() {
  return (
    <section id="platform-architecture" aria-labelledby="platform-architecture-heading" className="scroll-mt-24 rounded-xl border border-ink/15 bg-card p-6 sm:p-8">
      <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">ONE PLATFORM · FIVE CONNECTED SYSTEMS</p>
      <h2 id="platform-architecture-heading" className="mt-3 font-display text-2xl font-semibold text-ink">Platform Architecture</h2>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/65">
        Bounded execution, deterministic verification, and domain-specific protection. Each layer has a distinct responsibility; an execution harness is not a verification gate, and a gate is not proof of legal rights.
      </p>
      <ol className="mt-7 space-y-4">
        <li className="rounded-lg border border-ink/10 bg-paper p-5">
          <p className="font-display text-xs uppercase tracking-wider text-signal">01 / Execution Runtime</p>
          <h3 className="mt-2 font-display text-lg font-semibold">Single-Loop Agent Harness</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">Deterministic AST patching and a POSIX sandbox bound how an agent edits code and executes tools.</p>
        </li>
        <li className="rounded-lg border border-signal/30 bg-paper p-5">
          <p className="font-display text-xs uppercase tracking-wider text-signal">02 / Verification &amp; Invariant Gate</p>
          <h3 className="mt-2 font-display text-lg font-semibold">ARKHEIA 7™ / ClearGate</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">ARKHEIA 7™ supplies pre-execution authority verification. ClearGate enforces zero-float invariants using integer allocations from 0–10,000 bps.</p>
          <p className="mt-3 text-xs text-ink/60">1,861+ passing tests — reported engineering baseline, not a live health metric or certification.</p>
          <a href="#arkheia7" className="focus-ring mt-4 inline-flex min-h-11 items-center text-sm text-signal underline underline-offset-4">Explore ARKHEIA 7™ verification</a>
        </li>
        <li className="rounded-lg border border-ink/10 bg-paper p-5">
          <p className="font-display text-xs uppercase tracking-wider text-signal">03 / Domain Modules</p>
          <div className="mt-3 grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="font-display text-lg font-semibold">ClearCheck™</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">Contract and royalty-split verification within the platform architecture. The current public self-serve workflow checks entered account dates, balances, and statuses; it does not review contracts or establish royalty rights.</p>
              <a href="#clearcheck-module" className="focus-ring mt-4 inline-flex min-h-11 items-center text-sm text-signal underline underline-offset-4">Open the current ClearCheck™ workflow</a>
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold">CreatorGuard</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">Rust-based IP and creator-protection module. Domain protections build on the platform’s verification layer; they do not themselves establish ownership or replace legal advice.</p>
            </div>
          </div>
        </li>
      </ol>
      <p className="mt-5 text-xs leading-relaxed text-ink/55">Architecture overview, not a claim that every module is available as a public self-serve service.</p>
    </section>
  );
}
