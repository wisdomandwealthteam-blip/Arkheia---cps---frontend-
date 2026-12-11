// Consumer landing copy describes the implemented account-data workflow.
import { useState } from "react";

const STRIPE_TERMS_NOTICE =
  "Informational verification only; does not replace legal, financial, or tax advice.";

const PILLARS = [
  {
    badge: "EXECUTION RUNTIME",
    title: "Single-Loop Agent Harness",
    summary:
      "Deterministic AST patching and a POSIX sandbox constrain code edits and command execution inside a bounded environment.",
    whyItMatters:
      "Prevents the agent from changing its own rules or escaping the sandbox.",
  },
  {
    badge: "VERIFICATION & INVARIANT GATE",
    title: "ARKHEIA 7™ / ClearGate",
    summary:
      "Zero-float enforcement using integer allocations from 0–10,000 bps and pre-execution mandate checks before side effects run. 1,861+ passing tests is the reported engineering baseline, not a live health metric or certification.",
    whyItMatters:
      "No rounding surprises that could let an agent overspend or misallocate, and shows the core logic has been exercised.",
  },
  {
    badge: "SWARM & RUNTIME CONTAINMENT",
    title: "Four-State Swarm Defense",
    summary:
      "Abnormal agent behavior transitions deterministically across ALLOW, THROTTLE, QUARANTINE, and HUMAN_RELEASE states.",
    whyItMatters:
      "Stops runaway agent loops before they drain accounts or production systems.",
  },
  {
    badge: "VERIFIABLE AUDIT TRAIL",
    title: "Hash-Chained Receipts & Check IDs",
    summary:
      "ARKHEIA 7™ issues hash-chained, Ed25519-signed decision receipts before actions execute; ClearCheck™ returns an owner-bound private Check ID for entered account dates, balances, and statuses.",
    whyItMatters:
      "You can prove exactly what was allowed or denied and reproduce the state after a restart.",
  },
];

const STYLES = {
  page: {
    maxWidth: "1120px",
    margin: "0 auto",
    padding: "2rem 1.25rem 4rem",
    color: "#e2e8f0",
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    lineHeight: 1.6,
  },
  section: {
    marginBottom: "2.5rem",
  },
  card: {
    background:
      "linear-gradient(180deg, rgba(15, 29, 48, 0.92) 0%, rgba(9, 19, 34, 0.96) 100%)",
    border: "1px solid rgba(148, 163, 184, 0.18)",
    borderRadius: "14px",
    padding: "1.5rem",
    boxShadow: "0 12px 32px rgba(2, 8, 20, 0.45)",
  },
  eyebrow: {
    display: "inline-block",
    fontSize: "0.72rem",
    fontWeight: 700,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: "#34d399",
    background: "rgba(16, 185, 129, 0.12)",
    border: "1px solid rgba(52, 211, 153, 0.28)",
    borderRadius: "999px",
    padding: "0.3rem 0.75rem",
    marginBottom: "1rem",
  },
  h1: {
    fontSize: "clamp(1.75rem, 4vw, 2.75rem)",
    fontWeight: 800,
    lineHeight: 1.18,
    letterSpacing: "-0.02em",
    color: "#f8fafc",
    margin: "0 0 1rem",
  },
  h2: {
    fontSize: "clamp(1.3rem, 2.5vw, 1.75rem)",
    fontWeight: 700,
    letterSpacing: "-0.01em",
    color: "#f8fafc",
    margin: "0 0 0.75rem",
  },
  h3: {
    fontSize: "1.1rem",
    fontWeight: 700,
    color: "#f1f5f9",
    margin: "0.5rem 0",
  },
  subhead: {
    fontSize: "1.05rem",
    color: "#cbd5e1",
    maxWidth: "74ch",
    margin: "0 0 0.75rem",
  },
  gloss: {
    fontSize: "0.95rem",
    fontWeight: 600,
    color: "#38bdf8",
    margin: "0 0 1.5rem",
  },
  ctaGroup: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.85rem",
    alignItems: "center",
    marginBottom: "0.85rem",
  },
  btnPrimary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0.75rem 1.35rem",
    marginRight: "0.85rem",
    marginBottom: "0.65rem",
    borderRadius: "10px",
    fontWeight: 700,
    fontSize: "0.95rem",
    textDecoration: "none",
    color: "#041318",
    background: "linear-gradient(135deg, #34d399 0%, #10b981 100%)",
    border: "1px solid #6ee7b7",
    boxShadow: "0 6px 20px rgba(16, 185, 129, 0.28)",
    cursor: "pointer",
  },
  btnSecondary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0.75rem 1.35rem",
    marginRight: "0.85rem",
    marginBottom: "0.65rem",
    borderRadius: "10px",
    fontWeight: 600,
    fontSize: "0.95rem",
    textDecoration: "none",
    color: "#e2e8f0",
    background: "rgba(15, 29, 48, 0.85)",
    border: "1px solid rgba(148, 163, 184, 0.32)",
    cursor: "pointer",
  },
  termsNote: {
    fontSize: "0.8rem",
    color: "#94a3b8",
    margin: "0 0 1.5rem",
  },
  demoCard: {
    background: "rgba(7, 17, 30, 0.92)",
    border: "1px solid rgba(56, 189, 248, 0.26)",
    borderRadius: "12px",
    padding: "1.25rem",
  },
  demoHeader: {
    fontSize: "0.75rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    color: "#38bdf8",
    margin: "0 0 0.9rem",
  },
  demoGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "1rem",
    marginBottom: "1rem",
  },
  inputLabel: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "#cbd5e1",
  },
  input: {
    padding: "0.65rem 0.8rem",
    borderRadius: "8px",
    border: "1px solid rgba(148, 163, 184, 0.3)",
    background: "#0b1829",
    color: "#f8fafc",
    fontSize: "0.95rem",
    fontWeight: 600,
  },
  verdictAllow: {
    margin: 0,
    padding: "0.75rem 1rem",
    borderRadius: "8px",
    fontSize: "0.9rem",
    background: "rgba(16, 185, 129, 0.14)",
    border: "1px solid rgba(52, 211, 153, 0.35)",
    color: "#6ee7b7",
  },
  verdictDeny: {
    margin: 0,
    padding: "0.75rem 1rem",
    borderRadius: "8px",
    fontSize: "0.9rem",
    background: "rgba(244, 63, 94, 0.14)",
    border: "1px solid rgba(251, 113, 133, 0.35)",
    color: "#fda4af",
  },
  disclaimerBox: {
    marginTop: "1rem",
    padding: "0.85rem 1rem",
    borderRadius: "10px",
    background: "rgba(15, 23, 42, 0.75)",
    borderLeft: "3px solid #38bdf8",
    fontSize: "0.88rem",
    color: "#94a3b8",
  },
  stepsList: {
    display: "grid",
    gap: "0.85rem",
    paddingLeft: "1.25rem",
    margin: "0.75rem 0 0",
    color: "#cbd5e1",
  },
  pillarsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "1rem",
    margin: "1.25rem 0 1.5rem",
  },
  pillarCard: {
    background: "rgba(11, 24, 41, 0.95)",
    border: "1px solid rgba(148, 163, 184, 0.2)",
    borderRadius: "12px",
    padding: "1.2rem",
    cursor: "pointer",
    transition: "border-color 0.15s ease",
  },
  pillarCardActive: {
    background: "rgba(14, 32, 54, 0.98)",
    border: "1px solid #34d399",
    borderRadius: "12px",
    padding: "1.2rem",
    cursor: "pointer",
    boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.25)",
  },
  pillarBadge: {
    display: "inline-block",
    fontSize: "0.68rem",
    fontWeight: 700,
    letterSpacing: "0.08em",
    color: "#38bdf8",
    background: "rgba(56, 189, 248, 0.12)",
    border: "1px solid rgba(56, 189, 248, 0.28)",
    borderRadius: "6px",
    padding: "0.2rem 0.55rem",
  },
  whyMatters: {
    fontSize: "0.88rem",
    color: "#94a3b8",
    marginTop: "0.65rem",
    marginBottom: 0,
  },
  specsList: {
    display: "grid",
    gap: "0.85rem",
    paddingLeft: "1.2rem",
    margin: 0,
    color: "#cbd5e1",
  },
  gateGroup: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.5rem",
  },
};

export function InstitutionalGateSelector({ value, onChange }) {
  const gates = [
    { id: "clearcheck", label: "ClearCheck™ Account Consistency" },
    { id: "arkheia7", label: "ARKHEIA 7™ Pre-Execution Mandate Gate" },
  ];

  return (
    <div
      className="institutional-gate-selector"
      role="group"
      aria-label="Verification gate selector"
      style={STYLES.gateGroup}
    >
      {gates.map((gate) => {
        const isActive = value === gate.id;
        return (
          <button
            key={gate.id}
            type="button"
            className={`gate-pill ${isActive ? "active" : ""}`}
            onClick={() => onChange && onChange(gate.id)}
            style={{
              padding: "0.5rem 0.95rem",
              marginRight: "0.5rem",
              marginBottom: "0.4rem",
              borderRadius: "999px",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              border: isActive
                ? "1px solid #34d399"
                : "1px solid rgba(148, 163, 184, 0.28)",
              background: isActive
                ? "rgba(16, 185, 129, 0.18)"
                : "rgba(11, 24, 41, 0.9)",
              color: isActive ? "#6ee7b7" : "#cbd5e1",
            }}
          >
            {gate.label}
          </button>
        );
      })}
    </div>
  );
}

export default function LandingPage({ onEnter }) {
  const [selectedPillar, setSelectedPillar] = useState(0);
  const [demoBalance, setDemoBalance] = useState("12500");
  const [demoLimit, setDemoLimit] = useState("10000");

  const parsedBalance = Number(demoBalance) || 0;
  const parsedLimit = Number(demoLimit) || 0;
  const withinLimit = parsedBalance <= parsedLimit;

  const handleNavigate = (e, tab, fallbackHref) => {
    if (typeof onEnter === "function") {
      e.preventDefault();
      onEnter(tab);
    } else if (fallbackHref) {
      window.location.href = fallbackHref;
    }
  };

  return (
    <main className="landing-page" style={STYLES.page}>
      {/* 1. Hero Section (above the fold) */}
      <section
        className="hero-section"
        aria-labelledby="hero-heading"
        style={{ ...STYLES.section, ...STYLES.card }}
      >
        <p className="hero-eyebrow" style={STYLES.eyebrow}>
          PRE-EXECUTION MANDATE VERIFICATION &amp; DETERMINISTIC ACCOUNT CHECKS
        </p>
        <h1 id="hero-heading" className="hero-title" style={STYLES.h1}>
          AI agents that act without permission cost companies real money.
          ARKHEIA 7™ stops them before they execute.
        </h1>
        <p className="hero-subhead" style={STYLES.subhead}>
          ClearCheck™ verifies account consistency with fixed rules and returns
          an auditable private Check ID. ARKHEIA 7™ is the Deterministic Agent
          Gate that checks mandates and issues hash-chained, signed decision
          receipts before any action runs.
        </p>
        <p className="hero-gloss" style={STYLES.gloss}>
          Same numbers in, same findings out—every time.
        </p>

        <div className="hero-cta-group" style={STYLES.ctaGroup}>
          <a
            href="/clearcheck"
            className="btn-primary"
            style={STYLES.btnPrimary}
            onClick={(e) => handleNavigate(e, "clearcheck", "/clearcheck")}
          >
            See it verify a real account
          </a>
          <a
            href="/pilots"
            className="btn-secondary"
            style={STYLES.btnSecondary}
            onClick={(e) => handleNavigate(e, "pilots", "/pilots")}
          >
            Request a technical walkthrough
          </a>
        </div>
        <p className="stripe-terms-note" style={STYLES.termsNote}>
          {STRIPE_TERMS_NOTICE}
        </p>

        {/* Deterministic Check Preview */}
        <div
          className="hero-determinism-card"
          aria-label="Deterministic rule check preview"
          style={STYLES.demoCard}
        >
          <p style={STYLES.demoHeader}>
            Live Deterministic Rule Preview • Zero-Float Boundary Check
          </p>
          <div className="demo-inputs" style={STYLES.demoGrid}>
            <label style={STYLES.inputLabel}>
              Entered Amount ($)
              <input
                type="number"
                value={demoBalance}
                onChange={(e) => setDemoBalance(e.target.value)}
                style={STYLES.input}
              />
            </label>
            <label style={STYLES.inputLabel}>
              Mandate Limit ($)
              <input
                type="number"
                value={demoLimit}
                onChange={(e) => setDemoLimit(e.target.value)}
                style={STYLES.input}
              />
            </label>
          </div>
          <p
            className="demo-verdict"
            style={withinLimit ? STYLES.verdictAllow : STYLES.verdictDeny}
          >
            <strong>Gate Decision:</strong>{" "}
            {withinLimit
              ? "ALLOW — Within mandate ceiling; receipt issued."
              : "HOLD / DENY — Exceeds mandate ceiling before execution."}
          </p>
        </div>
      </section>

      {/* 2. Problem Section */}
      <section
        className="problem-section"
        aria-labelledby="problem-heading"
        style={{ ...STYLES.section, ...STYLES.card }}
      >
        <h2 id="problem-heading" style={STYLES.h2}>
          Why It Matters
        </h2>
        <p style={{ margin: 0, color: "#cbd5e1" }}>
          Your AI agent can spend, sign, or send before anyone reviews it. That
          creates real financial and operational risk. ARKHEIA 7™ makes the agent
          check with you first—like a bank teller who must get manager approval
          before releasing funds. ClearCheck™ does the same for account data: it
          compares the dates, balances, and statuses you enter against fixed
          rules and flags inconsistencies before they become surprises.
        </p>
        <p className="informational-disclaimer" style={STYLES.disclaimerBox}>
          Findings are informational only and do not replace legal, financial,
          or tax advice. Current public ClearCheck™ checks entered account
          dates, balances, and statuses (not contracts or royalty rights).
        </p>
      </section>

      {/* 3. How It Works */}
      <section
        className="how-it-works-section"
        aria-labelledby="how-heading"
        style={{ ...STYLES.section, ...STYLES.card }}
      >
        <h2 id="how-heading" style={STYLES.h2}>
          How It Works
        </h2>
        <ol className="how-steps-list" style={STYLES.stepsList}>
          <li>
            You set the rules and limits (what the agent or account data is
            allowed to do).
          </li>
          <li>
            Before anything happens, ARKHEIA 7™ or ClearCheck™ checks the
            proposed action or data against those rules and either allows it or
            stops it.
          </li>
          <li>
            You receive a permanent record: for ARKHEIA 7™ a hash-chained,
            signed decision receipt (a tamper-evident log you can audit later);
            for ClearCheck™ a private Check ID tied to the findings (an
            owner-bound record of exactly what was checked).
          </li>
        </ol>
      </section>

      {/* 4. Technical Depth Section */}
      <section
        id="platform-architecture"
        className="technical-depth-section"
        aria-labelledby="technical-reviewers-heading"
        style={{ ...STYLES.section, ...STYLES.card }}
      >
        <h2 id="technical-reviewers-heading" style={STYLES.h2}>
          For Technical Reviewers
        </h2>
        <p
          className="scope-honesty-note"
          style={{ margin: 0, color: "#94a3b8", fontSize: "0.95rem" }}
        >
          This architecture overview describes the underlying verification
          primitives and does not mean every module is publicly self-serve.
        </p>

        <div className="pillars-grid" style={STYLES.pillarsGrid}>
          {PILLARS.map((pillar, idx) => {
            const isSelected = selectedPillar === idx;
            return (
              <article
                key={pillar.title}
                className={`pillar-card ${isSelected ? "active" : ""}`}
                onClick={() => setSelectedPillar(idx)}
                style={isSelected ? STYLES.pillarCardActive : STYLES.pillarCard}
              >
                <span className="pillar-badge" style={STYLES.pillarBadge}>
                  {pillar.badge}
                </span>
                <h3 style={STYLES.h3}>{pillar.title}</h3>
                <p
                  style={{
                    margin: "0.4rem 0",
                    color: "#cbd5e1",
                    fontSize: "0.92rem",
                  }}
                >
                  {pillar.summary}
                </p>
                <p className="why-it-matters" style={STYLES.whyMatters}>
                  <strong style={{ color: "#e2e8f0" }}>Why this matters:</strong>{" "}
                  {pillar.whyItMatters}
                </p>
              </article>
            );
          })}
        </div>

        <ul className="technical-specs-list" style={STYLES.specsList}>
          <li>
            <strong style={{ color: "#f8fafc" }}>
              Deterministic AST patching + POSIX sandbox:
            </strong>{" "}
            the agent can only edit code and run tools inside a locked-down
            environment.{" "}
            <span style={{ color: "#94a3b8" }}>
              <strong style={{ color: "#cbd5e1" }}>Why this matters:</strong>{" "}
              prevents the agent from changing its own rules or escaping the
              sandbox.
            </span>
          </li>
          <li>
            <strong style={{ color: "#f8fafc" }}>
              Zero-float enforcement using integer allocations 0–10,000 basis
              points:
            </strong>{" "}
            all limits and splits are exact integers, never floating-point.{" "}
            <span style={{ color: "#94a3b8" }}>
              <strong style={{ color: "#cbd5e1" }}>Why this matters:</strong>{" "}
              no rounding surprises that could let an agent overspend or
              misallocate.
            </span>
          </li>
          <li>
            <strong style={{ color: "#f8fafc" }}>
              Four-state swarm defense (ALLOW / THROTTLE / QUARANTINE /
              HUMAN_RELEASE):
            </strong>{" "}
            abnormal behavior can be slowed, isolated, or held until a human
            signs a release.{" "}
            <span style={{ color: "#94a3b8" }}>
              <strong style={{ color: "#cbd5e1" }}>Why this matters:</strong>{" "}
              stops runaway agent loops before they drain accounts or production
              systems.
            </span>
          </li>
          <li>
            <strong style={{ color: "#f8fafc" }}>
              Hash-chained, Ed25519-signed decision receipts (ARKHEIA 7™) and
              private Check ID (ClearCheck™):
            </strong>{" "}
            every decision is written to a permanent, verifiable record before
            the action is released.{" "}
            <span style={{ color: "#94a3b8" }}>
              <strong style={{ color: "#cbd5e1" }}>Why this matters:</strong>{" "}
              you can prove exactly what was allowed or denied and reproduce the
              state after a restart.
            </span>
          </li>
          <li>
            <strong style={{ color: "#f8fafc" }}>1,861+ passing tests:</strong>{" "}
            reported engineering baseline only.{" "}
            <span style={{ color: "#94a3b8" }}>
              <strong style={{ color: "#cbd5e1" }}>Why this matters:</strong>{" "}
              shows the core logic has been exercised; it is not a certification
              or live health metric.
            </span>
          </li>
        </ul>
      </section>

      {/* 5. Trust Signals & 6. Dual-Audience Call to Action */}
      <section
        className="trust-cta-section"
        aria-labelledby="trust-heading"
        style={STYLES.card}
      >
        <h2 id="trust-heading" style={STYLES.h2}>
          Auditability &amp; Verifiability
                <h2 id="trust-heading" style={STYLES.h2}>
          Auditability &amp; Verifiability
        </h2>
        <p style={{ margin: "0 0 1.25rem", color: "#cbd5e1" }}>
          
        <p style={{ margin: "0 0 1.25rem", color: "#cbd5e1" }}>
          Every check produces a receipt you can audit. ClearCheck™ returns a
          private Check ID linked to the exact findings from the fixed rules you
          ran. ARKHEIA 7™ returns hash-chained, signed decision receipts. The
          1,861+ tests confirm the engineering baseline that produces these
          consistent results—they are not a certification. All findings remain
          informational and do not replace legal, financial, or tax advice.
        </p>

        <div className="bottom-cta-group" style={STYLES.ctaGroup}>
          <a
            href="/clearcheck"
            className="btn-primary"
            style={STYLES.btnPrimary}
            onClick={(e) => handleNavigate(e, "clearcheck", "/clearcheck")}
          >
            See it verify a real account
          </a>
          <a
            href="/pilots"
            className="btn-secondary"
            style={STYLES.btnSecondary}
            onClick={(e) => handleNavigate(e, "pilots", "/pilots")}
          >
            Request a technical walkthrough
          </a>
        </div>
        <p
          className="stripe-terms-note"
          style={{ ...STYLES.termsNote, marginBottom: 0 }}
        >
          {STRIPE_TERMS_NOTICE}
        </p>
      </section>
    </main>
  );
        }
        
          
