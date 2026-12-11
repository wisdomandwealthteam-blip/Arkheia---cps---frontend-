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

export function InstitutionalGateSelector({ value, onChange }) {
  const gates = [
    { id: "clearcheck", label: "ClearCheck™ Account Consistency" },
    { id: "arkheia7", label: "ARKHEIA 7™ Pre-Execution Mandate Gate" },
  ];

  return (
    <div className="institutional-gate-selector" role="group" aria-label="Verification gate selector">
      {gates.map((gate) => (
        <button
          key={gate.id}
          type="button"
          className={`gate-pill ${value === gate.id ? "active" : ""}`}
          onClick={() => onChange && onChange(gate.id)}
        >
          {gate.label}
        </button>
      ))}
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
    <main className="landing-page">
      {/* 1. Hero Section (above the fold) */}
      <section className="hero-section" aria-labelledby="hero-heading">
        <p className="hero-eyebrow">
          PRE-EXECUTION MANDATE VERIFICATION &amp; DETERMINISTIC ACCOUNT CHECKS
        </p>
        <h1 id="hero-heading" className="hero-title">
          AI agents that act without permission cost companies real money.
          ARKHEIA 7™ stops them before they execute.
        </h1>
        <p className="hero-subhead">
          ClearCheck™ verifies account consistency with fixed rules and returns
          an auditable private Check ID. ARKHEIA 7™ is the Deterministic Agent
          Gate that checks mandates and issues hash-chained, signed decision
          receipts before any action runs.
        </p>
        <p className="hero-gloss">
          Same numbers in, same findings out—every time.
        </p>

        <div className="hero-cta-group">
          <a
            href="/clearcheck"
            className="btn-primary"
            onClick={(e) => handleNavigate(e, "clearcheck", "/clearcheck")}
          >
            See it verify a real account
          </a>
          <a
            href="/pilots"
            className="btn-secondary"
            onClick={(e) => handleNavigate(e, "pilots", "/pilots")}
          >
            Request a technical walkthrough
          </a>
        </div>
        <p className="stripe-terms-note">{STRIPE_TERMS_NOTICE}</p>

        {/* Deterministic Check Preview */}
        <div className="hero-determinism-card" aria-label="Deterministic rule check preview">
          <div className="demo-inputs">
            <label>
              Entered Amount ($)
              <input
                type="number"
                value={demoBalance}
                onChange={(e) => setDemoBalance(e.target.value)}
              />
            </label>
            <label>
              Mandate Limit ($)
              <input
                type="number"
                value={demoLimit}
                onChange={(e) => setDemoLimit(e.target.value)}
              />
            </label>
          </div>
          <p className="demo-verdict">
            <strong>Gate Decision:</strong>{" "}
            {withinLimit
              ? "ALLOW — Within mandate ceiling; receipt issued."
              : "HOLD / DENY — Exceeds mandate ceiling before execution."}
          </p>
        </div>
      </section>

      {/* 2. Problem Section */}
      <section className="problem-section" aria-labelledby="problem-heading">
        <h2 id="problem-heading">Why It Matters</h2>
        <p>
          Your AI agent can spend, sign, or send before anyone reviews it. That
          creates real financial and operational risk. ARKHEIA 7™ makes the agent
          check with you first—like a bank teller who must get manager approval
          before releasing funds. ClearCheck™ does the same for account data: it
          compares the dates, balances, and statuses you enter against fixed
          rules and flags inconsistencies before they become surprises.
        </p>
        <p className="informational-disclaimer">
          Findings are informational only and do not replace legal, financial,
          or tax advice. Current public ClearCheck™ checks entered account
          dates, balances, and statuses (not contracts or royalty rights).
        </p>
      </section>

      {/* 3. How It Works */}
      <section className="how-it-works-section" aria-labelledby="how-heading">
        <h2 id="how-heading">How It Works</h2>
        <ol className="how-steps-list">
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
      >
        <h2 id="technical-reviewers-heading">For Technical Reviewers</h2>
        <p className="scope-honesty-note">
          This architecture overview describes the underlying verification
          primitives and does not mean every module is publicly self-serve.
        </p>

        <div className="pillars-grid">
          {PILLARS.map((pillar, idx) => (
            <article
              key={pillar.title}
              className={`pillar-card ${selectedPillar === idx ? "active" : ""}`}
              onClick={() => setSelectedPillar(idx)}
            >
              <span className="pillar-badge">{pillar.badge}</span>
              <h3>{pillar.title}</h3>
              <p>{pillar.summary}</p>
              <p className="why-it-matters">
                <strong>Why this matters:</strong> {pillar.whyItMatters}
              </p>
            </article>
          ))}
        </div>

        <ul className="technical-specs-list">
          <li>
            <strong>Deterministic AST patching + POSIX sandbox:</strong> the
            agent can only edit code and run tools inside a locked-down
            environment.{" "}
            <span>
              <strong>Why this matters:</strong> prevents the agent from
              changing its own rules or escaping the sandbox.
            </span>
          </li>
          <li>
            <strong>
              Zero-float enforcement using integer allocations 0–10,000 basis
              points:
            </strong>{" "}
            all limits and splits are exact integers, never floating-point.{" "}
            <span>
              <strong>Why this matters:</strong> no rounding surprises that
              could let an agent overspend or misallocate.
            </span>
          </li>
          <li>
            <strong>
              Four-state swarm defense (ALLOW / THROTTLE / QUARANTINE /
              HUMAN_RELEASE):
            </strong>{" "}
            abnormal behavior can be slowed, isolated, or held until a human
            signs a release.{" "}
            <span>
              <strong>Why this matters:</strong> stops runaway agent loops
              before they drain accounts or production systems.
            </span>
          </li>
          <li>
            <strong>
              Hash-chained, Ed25519-signed decision receipts (ARKHEIA 7™) and
              private Check ID (ClearCheck™):
            </strong>{" "}
            every decision is written to a permanent, verifiable record before
            the action is released.{" "}
            <span>
              <strong>Why this matters:</strong> you can prove exactly what was
              allowed or denied and reproduce the state after a restart.
            </span>
          </li>
          <li>
            <strong>1,861+ passing tests:</strong> reported engineering baseline
            only.{" "}
            <span>
              <strong>Why this matters:</strong> shows the core logic has been
              exercised; it is not a certification or live health metric.
            </span>
          </li>
        </ul>
      </section>

      {/* 5. Trust Signals & 6. Dual-Audience Call to Action */}
      <section className="trust-cta-section" aria-labelledby="trust-heading">
        <h2 id="trust-heading">Auditability &amp; Verifiability</h2>
        <p>
          Every check produces a receipt you can audit. ClearCheck™ returns a
          private Check ID linked to the exact findings from the fixed rules you
          ran. ARKHEIA 7™ returns hash-chained, signed decision receipts. The
          1,861+ tests confirm the engineering baseline that produces these
          consistent results—they are not a certification. All findings remain
          informational and do not replace legal, financial, or tax advice.
        </p>

        <div className="bottom-cta-group">
          <a
            href="/clearcheck"
            className="btn-primary"
            onClick={(e) => handleNavigate(e, "clearcheck", "/clearcheck")}
          >
            See it verify a real account
          </a>
          <a
            href="/pilots"
            className="btn-secondary"
            onClick={(e) => handleNavigate(e, "pilots", "/pilots")}
          >
            Request a technical walkthrough
          </a>
        </div>
        <p className="stripe-terms-note">{STRIPE_TERMS_NOTICE}</p>
      </section>
    </main>
  );
          }
