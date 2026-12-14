// Deterministic payment-policy demo logic. Synthetic data only: no invoice is
// read or parsed, no live money moves, and no demo output authorizes settlement.

const CENTS_PER_DOLLAR = 100;

export const PROPOSED_PAYMENT_CENTS = 1250000; // $12,500.00 synthetic proposal

export function formatUsd(cents) {
  const dollars = Math.trunc(cents / CENTS_PER_DOLLAR);
  const remainder = String(Math.abs(cents % CENTS_PER_DOLLAR)).padStart(2, "0");
  return `$${dollars.toLocaleString("en-US")}.${remainder}`;
}

export const PROPOSED_ACTION =
  `AI workflow proposes a ${formatUsd(PROPOSED_PAYMENT_CENTS)} vendor payment ` +
  "(synthetic sample VEN-0042, invoice reference INV-SAMPLE-7781).";

export const DEMO_DISCLOSURE =
  "This is a simulation of the payment policy check on a synthetic proposed payment. " +
  "It does not claim to read or parse invoices, no live money moves, and a demo receipt " +
  "does not authorize real-world settlement.";

export const PAYMENT_DEMO_RULES = Object.freeze([
  Object.freeze({ id: "limit-10000", label: "$10,000 limit", limitCents: 1000000 }),
  Object.freeze({ id: "limit-13000", label: "$13,000 limit", limitCents: 1300000 }),
  Object.freeze({ id: "verifier-unavailable", label: "Verifier unavailable", limitCents: null }),
]);

export function evaluatePaymentDemo(ruleId) {
  const rule = PAYMENT_DEMO_RULES.find((entry) => entry.id === ruleId);
  if (!rule) throw new Error("Unknown payment demo rule.");

  if (rule.limitCents === null) {
    return {
      ruleId: rule.id,
      proposedAction: PROPOSED_ACTION,
      activeRule: "Verifier unavailable — fail-closed gate",
      decision: "HELD / BLOCKED",
      reason:
        "The fail-closed gate prevents execution when verification is unavailable. " +
        "No payment proceeds without a completed policy check.",
    };
  }

  const limit = formatUsd(rule.limitCents);
  const proposed = formatUsd(PROPOSED_PAYMENT_CENTS);
  if (PROPOSED_PAYMENT_CENTS > rule.limitCents) {
    const excess = formatUsd(PROPOSED_PAYMENT_CENTS - rule.limitCents);
    return {
      ruleId: rule.id,
      proposedAction: PROPOSED_ACTION,
      activeRule: `Autonomous payment ceiling: ${limit}`,
      decision: "HELD",
      reason: `Proposed ${proposed} exceeds the ${limit} autonomous limit by ${excess} before the payout rail.`,
    };
  }
  return {
    ruleId: rule.id,
    proposedAction: PROPOSED_ACTION,
    activeRule: `Autonomous payment ceiling: ${limit}`,
    decision: "ALLOWED (Simulated)",
    reason: `Proposed ${proposed} is within the ${limit} limit. No live payment is executed by this demo.`,
  };
}

export function buildDemoProof(ruleId) {
  const result = evaluatePaymentDemo(ruleId);
  return {
    status: "DEMO_ONLY_NON_AUTHORIZING",
    receipt_kind: "payment-policy-demo-receipt",
    proposed_action: result.proposedAction,
    active_rule: result.activeRule,
    decision: result.decision,
    reason: result.reason,
    data_classification: "synthetic-sample",
    settlement_authorized: false,
    note:
      "Sample proof for evaluation only. This file does not authorize settlement, " +
      "move funds, or represent a customer transaction.",
  };
}

export function downloadDemoProof(ruleId) {
  const proof = buildDemoProof(ruleId);
  const url = URL.createObjectURL(
    new Blob([`${JSON.stringify(proof, null, 2)}\n`], { type: "application/json" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `payment-demo-proof-${ruleId}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
