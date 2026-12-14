// Pilot inquiry delivery via Netlify Forms. No dedicated inquiry endpoint exists
// on the configured API origin (see src/utils/apiClient.js), so submissions post
// the detected static form. A 2xx response is the only confirmation of receipt.

export const PILOT_INQUIRY_FORM_NAME = "pilot-inquiry";

export const ACCOUNT_DATA_WARNING = "Do not include account numbers or client data.";

export const ACCOUNT_PATTERN_NOTICE =
  "A long account or card number pattern was detected. Remove it before sending — " +
  ACCOUNT_DATA_WARNING;

// Flags 12+ digit runs once spaces, dashes, dots, and parentheses are removed,
// which covers card PANs and long bank account numbers while allowing ordinary
// amounts such as "$5,000" or "$12,500.00".
export function containsAccountNumberPattern(value) {
  const normalized = String(value ?? "").replace(/[\s().\u00A0-]/g, "");
  return /\d{12,}/.test(normalized);
}

export function validatePilotInquiry({ email, workflow, prevent }) {
  if (!String(email ?? "").trim() || !String(workflow ?? "").trim() || !String(prevent ?? "").trim()) {
    return "All three fields are required before the inquiry can be sent.";
  }
  if (!/^\S+@\S+\.\S+$/.test(String(email).trim())) {
    return "Enter a valid work email so the follow-up can reach you.";
  }
  if ([email, workflow, prevent].some(containsAccountNumberPattern)) {
    return ACCOUNT_PATTERN_NOTICE;
  }
  return null;
}

export async function submitPilotInquiry({ email, workflow, prevent, botField = "" }) {
  const body = new URLSearchParams({
    "form-name": PILOT_INQUIRY_FORM_NAME,
    "bot-field": botField,
    email: String(email).trim(),
    workflow: String(workflow).trim(),
    prevent: String(prevent).trim(),
  }).toString();
  const response = await fetch("/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response || !response.ok) {
    throw new Error("Pilot inquiry delivery failed.");
  }
  return true;
}
