import { evaluatePaymentDemo, PAYMENT_DEMO_RULES } from "./paymentDemo.js";

export const SIMULATION_NOTICE = "Simulation. No invoice is scanned and no money moves.";

const PRESENTATION = {
  "limit-10000": {
    decision: "Held",
    reason: "The proposed payment is $2,500 over the limit.",
    checkStatus: "Completed — amount exceeds limit",
  },
  "limit-13000": {
    decision: "Allowed (simulated)",
    reason: "The proposed payment is within the limit.",
    checkStatus: "Completed — amount within limit",
  },
  "verifier-unavailable": {
    decision: "Held",
    reason: "The system couldn’t verify the payment against the rule.",
    checkStatus: "Unavailable — check not completed",
  },
};

// Presentation only: the existing evaluator and download contract stay unchanged.
export function paymentCase(ruleId) {
  const evaluated = evaluatePaymentDemo(ruleId);
  const rule = PAYMENT_DEMO_RULES.find((entry) => entry.id === ruleId);
  return {
    caseId: `CASE-${String(PAYMENT_DEMO_RULES.indexOf(rule) + 1).padStart(2, "0")}`,
    ruleId,
    proposedAmount: "$12,500",
    rule: rule.label,
    policy: evaluated.activeRule,
    ...PRESENTATION[ruleId],
    status: "Demo Only",
  };
}

export const PAYMENT_CASES = Object.freeze(PAYMENT_DEMO_RULES.map((rule) => Object.freeze(paymentCase(rule.id))));
