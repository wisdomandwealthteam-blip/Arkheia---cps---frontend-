import "./harmony.css";
import { API_BASE_URL } from "../utils/apiOrigin.js";
import { canonical, localReceipt, parseVerifierJson, randomToken, screenText, sha256 } from "./core.js";

const $ = (id) => document.getElementById(id);
const STORAGE = "arkheia_harmony_v1";
const GATE = "arkheia_harmony_gate_v1";
const emptyData = () => ({ version: 1, drafts: [], audit: [] });
let data;
let gate;
let session = null;
let selected = null;
let revision = 0;
let screenRevision = 0;
let screening = null;

function message(text) { $("message").textContent = text; }
function readStorage(key, fallback) {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw);
}
function persist() { localStorage.setItem(STORAGE, JSON.stringify(data)); }
function saveGate() { localStorage.setItem(GATE, JSON.stringify(gate)); }
function record(type, receipt, detail = {}) {
  data.audit.push({ type, receipt, ...detail });
  persist();
}
function draftPayload(draft) { return { title: draft.title, content: draft.content }; }
function currentDraft() { return data.drafts.find((draft) => draft.id === selected); }
function allowed(module) {
  if (!session || (session.expires && Date.now() >= session.expires)) return false;
  if (gate.mode === "Strict Lockdown") return false;
  if (gate.mode === "Quiet Focus" && module !== "vault") return false;
  return session.role === "owner" || session.scope === module;
}
function renderGate() {
  if (session?.expires && Date.now() >= session.expires) session = null;
  $("gate-status").textContent = session ? `${session.name} · ${gate.mode}` : "Locked";
  $("owner-controls").hidden = session?.role !== "owner";
  $("mode").value = gate.mode;
  for (const section of document.querySelectorAll("[data-module]")) section.hidden = !allowed(section.dataset.module);
  $("download").disabled = session?.role !== "owner";
  $("import").disabled = session?.role !== "owner";
}
function renderDrafts() {
  $("drafts").replaceChildren();
  for (const draft of data.drafts) {
    const option = document.createElement("option");
    option.value = draft.id;
    option.textContent = draft.title || "Untitled draft";
    $("drafts").append(option);
  }
  $("drafts").value = selected || "";
  const draft = currentDraft();
  $("title").value = draft?.title || "";
  $("content").value = draft?.content || "";
  $("seal-status").textContent = draft?.seal && draft.sealedContent === canonical(draftPayload(draft)) ? "Sealed · no local drift" : "Unsealed · changes require a new seal";
  $("seal-output").textContent = draft?.seal ? JSON.stringify(draft.seal, null, 2) : "";
}
function newDraft(content = "") {
  const draft = { id: `prv_${randomToken()}`, title: "", content, seal: null, sealedContent: null };
  data.drafts.push(draft);
  selected = draft.id;
  persist();
  renderDrafts();
}
function validateData(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.drafts) || !Array.isArray(value.audit) ||
      value.drafts.some((d) => !d || typeof d.id !== "string" || !/^prv_[a-f0-9]{32}$/.test(d.id) ||
        typeof d.title !== "string" || d.title.length > 160 || typeof d.content !== "string" ||
        !(d.seal === null || (d.seal && d.seal.algorithm === "SHA-256" && /^[a-f0-9]{64}$/.test(d.seal.sha256_digest) && d.seal.receipt_id === `prv_${d.seal.sha256_digest}`)) ||
        !(d.sealedContent === null || typeof d.sealedContent === "string")) ||
      new Set(value.drafts.map((d) => d.id)).size !== value.drafts.length) throw new Error("Invalid Harmony audit bundle.");
  return value;
}
async function validateSeals(value) {
  for (const draft of value.drafts) {
    if (draft.seal && (draft.sealedContent === null || await sha256(draft.sealedContent) !== draft.seal.sha256_digest)) {
      throw new Error("A draft seal does not match its saved content.");
    }
    if (!draft.seal && draft.sealedContent !== null) throw new Error("Invalid unsealed draft.");
  }
}

// Until the gateway publishes a trusted key and response contract, never call a response verified.
async function gateway(path, payload) {
  if (!$("gateway").checked) return;
  $("connection").textContent = "Contacting configured gateway…";
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: canonical(payload),
      credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Gateway returned HTTP ${response.status}.`);
    await response.json();
    $("connection").textContent = "Gateway responded, but its receipt cannot be verified without a trusted signing-key contract. Local receipt retained.";
  } catch (error) {
    $("connection").textContent = `Gateway unavailable or incompatible: ${error.message} Local receipt retained.`;
  }
}
function run(fn) {
  return async (...args) => {
    try { await fn(...args); } catch (error) { message(error.message || "Operation failed."); }
  };
}
function requireAccess(module) {
  if (!allowed(module)) throw new Error("This module is locked for the current session.");
}
function requireOwner() {
  if (session?.role !== "owner") throw new Error("Unlock as a household member first.");
}
function checkJson() {
  try {
    parseVerifierJson($("baseline").value);
    parseVerifierJson($("candidate").value);
    $("json-status").textContent = "Valid JSON and integer basis points.";
    $("verify").disabled = false;
  } catch (error) {
    $("json-status").textContent = `Invalid: ${error.message}`;
    $("verify").disabled = true;
  }
}

async function init() {
try {
  data = validateData(readStorage(STORAGE, emptyData()));
  gate = readStorage(GATE, { mode: "Open Family", pin: null, salt: null, passes: [] });
  if (!gate || !["Open Family", "Quiet Focus", "Strict Lockdown"].includes(gate.mode) ||
      !Array.isArray(gate.passes) || !(gate.pin === null || /^[a-f0-9]{64}$/.test(gate.pin)) ||
      !(gate.salt === null || /^[a-f0-9]{32}$/.test(gate.salt))) throw new Error("Invalid family gate storage.");
  await validateSeals(data);
  selected = data.drafts[0]?.id || null;
  renderDrafts();
  renderGate();
  checkJson();
} catch (error) {
  document.querySelectorAll("button, input, select, textarea").forEach((el) => { el.disabled = true; });
  message(`Harmony could not load browser storage: ${error.message} No data was replaced.`);
  return;
}

$("unlock").addEventListener("click", run(async () => {
  const pin = $("pin").value;
  if (!/^\d{6,}$/.test(pin)) throw new Error("PIN must contain at least 6 digits.");
  const salt = gate.salt || randomToken();
  const hash = await sha256(`${salt}:${pin}`);
  if (gate.pin && gate.pin !== hash) throw new Error("Incorrect PIN.");
  if (!gate.pin) { gate.salt = salt; gate.pin = hash; saveGate(); }
  session = { role: "owner", name: $("member").value };
  $("pin").value = "";
  renderGate();
  message("Household session unlocked on this browser.");
}));
$("lock").addEventListener("click", () => { session = null; $("pass-output").textContent = ""; renderGate(); });
$("set-mode").addEventListener("click", run(async () => {
  requireOwner();
  const mode = $("mode").value;
  const receipt = await localReceipt("hrm_", { mode });
  requireOwner();
  gate.mode = mode;
  saveGate();
  record("family-mode", receipt, { mode });
  renderGate();
  message(`Family mode updated. Local receipt: ${receipt.receipt_id}`);
}));
$("create-pass").addEventListener("click", run(async () => {
  requireOwner();
  const hours = Number($("hours").value);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) throw new Error("Guest passes must last 1–168 whole hours.");
  const token = randomToken();
  gate.passes.push({ hash: await sha256(token), scope: $("scope").value, expires: Date.now() + hours * 3600000 });
  saveGate();
  $("pass-output").textContent = `Guest pass (copy now): ${token}`;
}));
$("use-pass").addEventListener("click", run(async () => {
  const hash = await sha256($("guest-pass").value.trim());
  const pass = gate.passes.find((entry) => entry.hash === hash && entry.expires > Date.now() && ["verifier", "vault", "scratchpad"].includes(entry.scope));
  if (!pass) throw new Error("Invalid or expired guest pass.");
  session = { role: "guest", name: "Guest", scope: pass.scope, expires: pass.expires };
  $("guest-pass").value = "";
  $("pass-output").textContent = "";
  renderGate();
}));
setInterval(renderGate, 10000);

for (const id of ["baseline", "candidate"]) $(id).addEventListener("input", () => { revision++; $("verify-output").textContent = ""; checkJson(); });
$("verify").addEventListener("click", run(async () => {
  requireAccess("verifier");
  const token = revision;
  const baseline = parseVerifierJson($("baseline").value);
  const candidate = parseVerifierJson($("candidate").value);
  const [baselineHash, candidateHash] = await Promise.all([sha256(canonical(baseline)), sha256(canonical(candidate))]);
  const payload = { baseline, candidate };
  const receipt = await localReceipt("chk_", payload);
  if (revision !== token || !allowed("verifier")) return;
  const result = { baseline_sha256: baselineHash, candidate_sha256: candidateHash, match: baselineHash === candidateHash, receipt };
  record("verify", receipt, { baseline_sha256: baselineHash, candidate_sha256: candidateHash, match: result.match });
  $("verify-output").textContent = JSON.stringify(result, null, 2);
  await gateway("/api/harmony/verify", payload);
}));

$("new-draft").addEventListener("click", run(() => { requireAccess("vault"); newDraft(); }));
$("drafts").addEventListener("change", () => { revision++; selected = $("drafts").value; renderDrafts(); });
for (const id of ["title", "content"]) $(id).addEventListener("input", run(() => {
  requireAccess("vault");
  const value = $(id).value;
  if (!currentDraft()) newDraft();
  currentDraft()[id] = value;
  $(id).value = value;
  revision++;
  persist();
  const draft = currentDraft();
  $("seal-status").textContent = draft.seal && draft.sealedContent === canonical(draftPayload(draft)) ? "Sealed · no local drift" : "Unsealed · changes require a new seal";
  $("drafts").selectedOptions[0].textContent = draft.title || "Untitled draft";
}));
$("seal").addEventListener("click", run(async () => {
  requireAccess("vault");
  const draft = currentDraft();
  if (!draft) throw new Error("Create a draft first.");
  const token = revision;
  const payload = draftPayload(draft);
  const receipt = await localReceipt("prv_", payload);
  if (token !== revision || currentDraft() !== draft || !allowed("vault")) return;
  draft.seal = receipt;
  draft.sealedContent = canonical(payload);
  record("seal", receipt, { draft_id: draft.id });
  renderDrafts();
  await gateway("/api/harmony/vault/seal", payload);
}));

$("scratch").addEventListener("input", () => {
  screenRevision++;
  screening = null;
  const findings = screenText($("scratch").value);
  $("screen-status").textContent = findings.length ? `HOLD · ${findings.join(", ")}` : "Not screened";
  $("screen-output").textContent = "";
});
$("screen").addEventListener("click", run(async () => {
  requireAccess("scratchpad");
  const text = $("scratch").value;
  if (!text.trim()) throw new Error("Enter a draft to screen.");
  const token = screenRevision;
  const findings = screenText(text);
  const receipt = await localReceipt("gov_", { text });
  if (token !== screenRevision || !allowed("scratchpad")) return;
  screening = { text, findings, receipt };
  record("screen", receipt, { gate: findings.length ? "HOLD" : "PASS", findings });
  $("screen-status").textContent = findings.length ? `HOLD · ${findings.join(", ")}` : "PASS · local heuristic screen";
  $("screen-output").textContent = JSON.stringify(receipt, null, 2);
  if (!findings.length) await gateway("/api/harmony/scratchpad/screen", { text });
}));
$("promote").addEventListener("click", run(() => {
  requireAccess("scratchpad");
  requireAccess("vault");
  const text = $("scratch").value;
  if (!screening || screening.text !== text || screening.findings.length || screenText(text).length) throw new Error("HOLD: screen the current draft and resolve all findings before promotion.");
  newDraft(text);
  message("Screened draft promoted to the Creative Vault as unsealed.");
}));

$("download").addEventListener("click", run(() => {
  requireOwner();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "arkheia-harmony-audit.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}));
$("import").addEventListener("change", run(async () => {
  requireOwner();
  const file = $("import").files[0];
  if (!file) return;
  try {
    const imported = validateData(JSON.parse(await file.text()));
    await validateSeals(imported);
    requireOwner();
    if (!confirm("Replace all local Harmony drafts and audit entries with this bundle?")) return;
    localStorage.setItem(STORAGE, JSON.stringify(imported));
    data = imported; selected = data.drafts[0]?.id || null; revision++;
    renderDrafts();
    message("Audit bundle imported.");
  } finally { $("import").value = ""; }
}));
}

init();
