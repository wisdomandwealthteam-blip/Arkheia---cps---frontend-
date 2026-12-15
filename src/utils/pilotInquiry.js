import { request, ApiError } from "./httpClient.js";

// Logical form name only; delivery uses the CPS API, not Netlify Forms.
export const PILOT_INQUIRY_FORM_NAME = "pilot-inquiry";
export const PILOT_INQUIRY_PATH = "/api/pilot/inquiries";
export const ACCOUNT_DATA_WARNING = "Do not include account numbers or client data.";
export const ACCOUNT_PATTERN_NOTICE =
  "A long account or card number pattern was detected. Remove it before sending — " +
  ACCOUNT_DATA_WARNING;

// This is a warning check, not comprehensive sensitive-data redaction.
export function containsAccountNumberPattern(value) {
  const normalized = String(value ?? "").replace(/[\s().\u00A0-]/g, "");
  return /\d{12,}/.test(normalized);
}

export function validatePilotInquiry({ name, email, workflow, prevent }) {
  const fields = [name, email, workflow, prevent];
  if (fields.some((value) => typeof value !== "string" || !value.trim())) {
    return "Your name, work email, workflow, and failure to prevent are required.";
  }
  if (name.trim().length > 100 || email.trim().length > 254 || workflow.trim().length > 300 || prevent.trim().length > 300) {
    return "Keep your name within 100 characters, work email within 254, and each workflow field within 300.";
  }
  if (fields.some((value) => /[\u0000-\u001f\u007f]/.test(value))) {
    return "Use plain text without control characters in the inquiry fields.";
  }
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
    return "Enter a valid work email so the follow-up can reach you.";
  }
  if (fields.some(containsAccountNumberPattern)) return ACCOUNT_PATTERN_NOTICE;
  return null;
}

export function validateInquiryReceipt(data) {
  if (data.status !== "received" || typeof data.inquiry_id !== "string" || !/^inq_[a-f0-9]{32}$/.test(data.inquiry_id) ||
      Object.keys(data).length !== 2) {
    throw new ApiError("The service did not confirm receipt of the pilot inquiry. Please retry.", 0, "invalid_response");
  }
  return data;
}

export async function submitPilotInquiry({ name, email, workflow, prevent, botField = "" }, options = {}) {
  const problem = validatePilotInquiry({ name, email, workflow, prevent });
  if (problem || botField) throw new ApiError(problem || "Inquiry could not be accepted.", 0, "invalid_input");
  return request(PILOT_INQUIRY_PATH, {
    ...options,
    method: "POST",
    body: {
      name: name.trim(),
      work_email: email.trim(),
      workflow_note: `Workflow: ${workflow.trim()}\nFailure to prevent: ${prevent.trim()}`,
    },
    // A homepage HTML 200, empty 2xx, or unrecognized JSON is never confirmation.
    validate: validateInquiryReceipt,
  });
}
