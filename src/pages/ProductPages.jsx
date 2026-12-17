import ClearCheckPage from "./ClearCheckPage";
import { InstitutionalGateSelector } from "./LandingPage";
import { evaluatePaymentDemo } from "../utils/paymentDemo.js";

const PANEL = "min-w-0 space-y-4 rounded-lg border border-line bg-card p-5 sm:p-8";
const BODY = "text-sm leading-relaxed text-ink/70";
const ACTION = "focus-ring inline-flex min-h-[44px] items-center justify-center rounded border border-ink/20 px-4 py-2.5 font-display text-sm text-ink transition hover:bg-ink/5";
const PRIMARY = "focus-ring inline-flex min-h-[44px] items-center justify-center rounded bg-signal px-5 py-3 text-center font-display text-sm font-medium text-white transition hover:bg-signal-dark";

function ProductPage({ title, intro, children }) {
  return (
    <div className="min-w-0 space-y-8">
      <header className="space-y-4">
        <a className={ACTION} href="/products">All products</a>
        <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">ERICSCOTT.AI / VERIFICATION TOOLS</p>
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{title}</h1>
        <p className="max-w-3xl text-base leading-relaxed text-ink/70">{intro}</p>
      </header>
      {children}
    </div>
  );
}

function ProductSection({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`${PANEL} scroll-mt-24`}>
      <h2 id={`${id}-heading`} className="font-display text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function ToolCard({ name, label, description, href, action, target, rel }) {
  return (
    <article className={`${PANEL} flex flex-col`}>
      <p className="font-display text-xs uppercase tracking-wide text-signal">{label}</p>
      <h3 className="font-display text-lg font-semibold text-ink">{name}</h3>
      <p className={BODY}>{description}</p>
      <div className="mt-auto pt-2"><a className={ACTION} href={href} target={target} rel={rel}>{action}</a></div>
    </article>
  );
}

export function ProductsPage() {
  return (
    <div className="min-w-0 space-y-10">
      <header className="space-y-3">
        <p className="font-display text-xs uppercase tracking-[0.2em] text-signal">ERICSCOTT.AI / PRODUCTS</p>
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Products</h1>
        <p className="max-w-3xl text-base leading-relaxed text-ink/70">Start with one proposed payment workflow, or explore a tool for the specific fields you need to check. Product explanations are separate from technical demos and reference forms.</p>
      </header>
      <section aria-labelledby="products-arkheia-heading" className={`${PANEL} border-signal/30`}>
        <p className="font-display text-xs uppercase tracking-wide text-signal">PROPOSED INTEGRATION / PAYMENT VERIFICATION</p>
        <h2 id="products-arkheia-heading" className="font-display text-2xl font-semibold text-ink">ARKHEIA 7™</h2>
        <p className={BODY}>Evaluate a proposed payment against a configured policy before the payout rail. Start with a synthetic demo, then scope one integration with agreed acceptance cases; this is not a ready-made guarantee across all systems.</p>
        <a className={PRIMARY} href="/products/arkheia">Explore ARKHEIA 7</a>
      </section>
      <section aria-labelledby="products-more-heading" className="space-y-5">
        <h2 id="products-more-heading" className="font-display text-2xl font-semibold text-ink">More verification tools</h2>
        <div className="grid min-w-0 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <ToolCard name="ClearCheck™" label="Account consistency" description="Compare the account dates, balances, and statuses you enter. Preview informational findings through the existing private, owner-bound intake." href="/products/clearcheck" action="Explore ClearCheck" />
          <ToolCard name="MusicGuard™" label="Recording field checks / technical name: ProvenanceCheck" description="Check supplied recording identifiers, a fingerprint-hash field, the rights declaration, and integer split totals. These checks do not establish ownership or clear rights." href="/products/musicguard" action="Explore MusicGuard" />
          <ToolCard name="EdgeVerify™" label="Declared edge evidence" description="Check supplied node-attestation and telemetry flags and queue-hash presence. These field checks do not independently authenticate hardware or a physical site." href="/products/edgeverify" action="Explore EdgeVerify" />
          <ToolCard name="Sandbox" label="Demo / reference" description="Run isolated synthetic mandate scenarios. A sandbox receipt never authorizes a real action." href="/sandbox" action="Open Sandbox demo / reference" />
          <ToolCard name="SettlementCheck™" label="Technical / reference" description="Check a declared positive gross amount and integer basis-point split conservation. The form does not settle or transfer funds." href="/settlement" action="Open SettlementCheck reference" />
          <ToolCard name="GovernanceCheck™" label="Technical / reference" description="Compare supplied model-output declarations against configured thresholds. PASS is not collected human approval or execution authority." href="/governance" action="Open GovernanceCheck reference" />
          <ToolCard name="CustodyCheck™" label="Technical / reference" description="Check declared signature counts, an active policy window, and a release limit. The form does not collect signatures or release assets." href="/custody" action="Open CustodyCheck reference" />
          <ToolCard name="ARKHEIA Grid Harness (v1.0)" label="TECHNICAL / REFERENCE" description="Hardened checkpoint verification with authenticated audit checkpoints, signature-to-lineage binding, monotonic lease/replay guards, and seven adversarial red-team scenario proofs. Merged to univ_engine main (7e5e084) with passing Rust CI on 1.85.0 and stable. (In-memory proof validation.)" href="https://github.com/wisdomandwealthteam-blip/ARKHEIA--CPS--/blob/main/VERSION.md" action="View verification milestone" target="_blank" rel="noopener noreferrer" />
          <ToolCard name="Auto" label="Illustrative evaluator" description="Explore the existing structured-input auto risk example. Its informational score is not a transaction approval." href="/auto" action="Open Auto illustrative evaluator" />
          <ToolCard name="Housing" label="Illustrative evaluator" description="Explore the existing structured-input housing risk example. Its informational score is not underwriting or a transaction approval." href="/housing" action="Open Housing illustrative evaluator" />
        </div>
      </section>
    </div>
  );
}

export function ArkheiaProductPage() {
  const sample = evaluatePaymentDemo("limit-10000");
  return (
    <ProductPage title="ARKHEIA 7™" intro="A proposed integration for checking payment policy before a payout rail is invoked. Begin with a synthetic example, then define the boundary for one customer-controlled workflow.">
      <ProductSection id="arkheia-audience" title="Who it’s for">
        <p className={BODY}>Finance, treasury, and engineering teams evaluating AI-initiated payments who need an explicit policy decision before their executor acts.</p>
      </ProductSection>
      <ProductSection id="arkheia-checks" title="What it checks">
        <p className={BODY}>The public payment demo compares a proposed amount with a configured autonomous payment ceiling and illustrates fail-closed behavior when verification is unavailable.</p>
        <p className={BODY}>A production design requires a separately scoped integration: identify the executor, provision authorized identity and signing trust, configure policy, and validate denial, timeout, and receipt handling before enabling effects. Mandate verification and bounded authority are technical integration requirements, not capabilities installed into your systems by visiting this page.</p>
      </ProductSection>
      <ProductSection id="arkheia-example" title="Example">
        <p className="font-display text-xs uppercase tracking-wide text-signal">SYNTHETIC PAYMENT / SIMULATION ONLY</p>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          {[["Proposed action", sample.proposedAction], ["Active rule", sample.activeRule], ["Decision", `${sample.decision} (Simulated)`], ["Reason", sample.reason]].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded border border-line bg-paper p-4">
              <dt className="font-display text-xs text-muted">{label}</dt>
              <dd className="mt-2 break-words leading-relaxed text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <p className={BODY}>No invoice is read or parsed, no live money moves, and the sample proof does not authorize settlement.</p>
      </ProductSection>
      <ProductSection id="arkheia-limits" title="What it does not do">
        <p className={BODY}>This public simulation does not execute payments, connect your ERP or payout rail, independently verify your production integration, or provide legal authorization. ARKHEIA 7 is not a ready-made all-system guarantee: enforcement depends on the agreed policy, trust setup, executor integration, and acceptance testing.</p>
      </ProductSection>
      <ProductSection id="arkheia-next" title="One next step">
        <a className={PRIMARY} href="/#payment-demo">Try the payment demo</a>
        <p className={BODY}>After the sample, review evidence and integration requirements before discussing a bounded pilot.</p>
        <div className="flex flex-wrap gap-3">
          <a className={ACTION} href="/proof">Inspect proof</a>
          <a className={ACTION} href="/docs">Read integration docs</a>
          <a className={ACTION} href="/pilot">Discuss a paid pilot</a>
        </div>
      </ProductSection>
    </ProductPage>
  );
}

export function ClearCheckProductPage({ initialCheckId, onReportVerified } = {}) {
  return (
    <ProductPage title="ClearCheck™" intro="An informational consistency check of the account dates, balances, and statuses you enter, with a preview and private report access.">
      <ProductSection id="clearcheck-audience" title="Who it’s for">
        <p className={BODY}>People reviewing structured account information who want to identify inconsistent supplied values before deciding what to investigate further.</p>
      </ProductSection>
      <ProductSection id="clearcheck-checks" title="What it checks">
        <p className={BODY}>Fixed timeline rules compare opening, closing, and activity dates with the report date. Balance rules compare reported balances, past-due amounts, and an optional credit limit. Status rules compare the entered status with those dates and balances.</p>
        <p className={BODY}>Account numbers are masked locally before submission; other entered consumer and account details are sent to the service. The intake below retains its privacy notice and existing owner-bound preview, report, and checkout behavior.</p>
      </ProductSection>
      <ProductSection id="clearcheck-example" title="Example">
        <p className={BODY}>Illustrative rule: a $700 past-due amount against a $500 reported balance produces a PAST_DUE_EXCEEDS_BALANCE finding. It is not a customer outcome or legal conclusion. Use the existing intake below to check your supplied values.</p>
        <div id="clearcheck-intake" className="min-w-0 scroll-mt-24">
          <ClearCheckPage initialCheckId={initialCheckId} onReportVerified={onReportVerified} inputContext={<InstitutionalGateSelector />} />
        </div>
      </ProductSection>
      <ProductSection id="clearcheck-limits" title="What it does not do">
        <p className={BODY}>ClearCheck does not prove creditor accuracy or account ownership, repair credit, provide legal, financial, or tax advice, or authorize payments or record changes. No findings does not establish that the submitted data is complete or correct. Its random owner-bound Check ID identifies a private record; it is not a cryptographic signature or signed audit receipt.</p>
      </ProductSection>
      <ProductSection id="clearcheck-next" title="One next step">
        <a className={PRIMARY} href="#clearcheck-intake">Run a consistency preview</a>
        <p className={BODY}>Start with the preview. Full findings require unlocked access; review the current price and terms in Stripe before paying.</p>
      </ProductSection>
    </ProductPage>
  );
}

export function MusicGuardProductPage() {
  const sample = { isrc: "USAAA2600001", audio_fingerprint_sha256: "a".repeat(64), rights_cleared: true, splits_bps: [7000, 3000] };
  return (
    <ProductPage title="MusicGuard™" intro="Recording-field consistency for music operations. MusicGuard is the buyer-facing name for the existing ProvenanceCheck technical tool; it checks supplied fields and declarations, not ownership.">
      <ProductSection id="musicguard-audience" title="Who it’s for">
        <p className={BODY}>Labels, distributors, and music operations teams reviewing structured recording information before a separate rights and distribution decision.</p>
      </ProductSection>
      <ProductSection id="musicguard-checks" title="What it checks">
        <ul className={`${BODY} list-disc space-y-2 pl-5`}>
          <li>Presence of the supplied <code>isrc</code> and <code>audio_fingerprint_sha256</code> fields.</li>
          <li>The boolean <code>rights_cleared</code> declaration must be true; this form does not collect or perform rights clearance.</li>
          <li>Integer <code>splits_bps</code> values must total exactly 10000 basis points.</li>
        </ul>
      </ProductSection>
      <ProductSection id="recording-example" title="Example">
        <p className="font-display text-xs uppercase tracking-wide text-signal">STATIC / SYNTHETIC RECORDING SAMPLE</p>
        <pre className="max-w-full overflow-x-auto rounded border border-line bg-paper p-4 text-xs leading-relaxed text-ink" aria-label="Sample recording fields">{JSON.stringify(sample, null, 2)}</pre>
        <p className={BODY}>Both identifier fields are present, the rights declaration is true, and 7000 + 3000 = 10000. These supplied values satisfy the configured field checks (illustrative PASS). A missing identifier, false rights declaration, or split-total violation would produce HOLD.</p>
        <p className={BODY}>This static sample makes no API request and generates no live receipt.</p>
      </ProductSection>
      <ProductSection id="musicguard-limits" title="What it does not do">
        <p className={BODY}>MusicGuard does not establish ownership, clear rights, license music, or independently match audio fingerprints against recordings or a registry. A supplied hash is not evidence that rights are valid. PASS applies only to these configured input checks, not permission to distribute.</p>
      </ProductSection>
      <ProductSection id="musicguard-next" title="One next step">
        <a className={PRIMARY} href="#recording-example">See a sample recording check</a>
        <p className={BODY}>For an editable field-check form, open the existing technical tool. It is separate from this static buyer sample.</p>
        <a className={ACTION} href="/provenance">Open ProvenanceCheck — technical / reference tool</a>
      </ProductSection>
    </ProductPage>
  );
}

export function EdgeVerifyProductPage() {
  // Keep the wire keys aligned with VERIFICATION_GATES.edge in verificationGates.js.
  const sample = { node_attestation_valid: true, telemetry_within_bounds: true, offline_queue_hash: "b".repeat(64) };
  return (
    <ProductPage title="EdgeVerify™" intro="A configured field check of declared node attestation, telemetry bounds, and local queue evidence before a separate synchronization decision.">
      <ProductSection id="edge-audience" title="Who it’s for">
        <p className={BODY}>Edge software and operations teams reviewing structured evidence supplied by their own telemetry and attestation processes.</p>
      </ProductSection>
      <ProductSection id="edge-checks" title="What it checks">
        <ul className={`${BODY} list-disc space-y-2 pl-5`}>
          <li>The configured boolean <code>node_attestation_valid</code> must be true. It is a supplied attestation declaration.</li>
          <li>The boolean <code>telemetry_within_bounds</code> must be true. It declares that telemetry meets your configured bounds.</li>
          <li>The <code>offline_queue_hash</code> field must be present as local queue audit evidence.</li>
        </ul>
      </ProductSection>
      <ProductSection id="edge-example" title="Example">
        <p className="font-display text-xs uppercase tracking-wide text-signal">STATIC / SYNTHETIC EDGE SAMPLE</p>
        <pre className="max-w-full overflow-x-auto rounded border border-line bg-paper p-4 text-xs leading-relaxed text-ink" aria-label="Sample edge fields">{JSON.stringify(sample, null, 2)}</pre>
        <p className={BODY}>Both declared booleans are true and the queue-hash field is present. These supplied values satisfy the configured field checks (illustrative PASS). A false flag or missing queue hash would produce HOLD.</p>
        <p className={BODY}>This static sample makes no API request and generates no live receipt.</p>
      </ProductSection>
      <ProductSection id="edge-limits" title="What it does not do">
        <p className={BODY}>EdgeVerify does not independently authenticate physical hardware, sensors, or a site; attest hardware; measure telemetry; verify queue contents; or execute queued actions. A supplied boolean or hash is not independent physical authentication or a physical or site-wide guarantee. PASS is limited to the configured supplied-field checks.</p>
      </ProductSection>
      <ProductSection id="edge-next" title="One next step">
        <a className={PRIMARY} href="#edge-example">See a sample edge verification</a>
        <p className={BODY}>For an editable field-check form, open the legacy technical tool. Its separate technical features are not guarantees made by this buyer sample.</p>
        <a className={ACTION} href="/edge">Open EdgeVerify — technical / reference tool</a>
      </ProductSection>
    </ProductPage>
  );
}
