const ASSET_ROOT = "/wasm/verification/";
const WASM_FILE = "verification_wasm_bg.wasm";
const DIGEST = /^[0-9a-f]{64}$/;

export interface VerificationState {
  step: number;
  integrity_bps: number;
  region: "NOMINAL" | "DEGRADED" | "QUARANTINED";
  audit_digest: string;
}

export interface VerificationResult {
  state: VerificationState;
  quarantined: boolean;
  audit_digest: string;
}

interface KernelModule {
  default(input: { module_or_path: ArrayBuffer }): Promise<unknown>;
  init_genesis(input: string): string;
  step_verify(state: string, input: string): string;
}

export interface EdgeVerifier {
  checksum: string;
  initGenesis(bps: number): VerificationState;
  stepVerify(state: VerificationState, bps: number): VerificationResult;
}

function observation(bps: number): string {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000) {
    throw new Error("Integrity must be a whole number from 0 to 10,000 bps.");
  }
  return JSON.stringify({ integrity_bps: bps });
}

function parseState(value: unknown): VerificationState {
  if (!value || typeof value !== "object") throw new Error("Invalid state returned by the verification kernel.");
  const state = value as Record<string, unknown>;
  if (!Number.isInteger(state.step) || (state.step as number) < 0 || (state.step as number) > 0xffffffff ||
      !Number.isInteger(state.integrity_bps) || (state.integrity_bps as number) < 0 || (state.integrity_bps as number) > 10000 ||
      !["NOMINAL", "DEGRADED", "QUARANTINED"].includes(state.region as string) ||
      typeof state.audit_digest !== "string" || !DIGEST.test(state.audit_digest) ||
      ((state.integrity_bps as number) <= 100 && state.region !== "QUARANTINED")) {
    throw new Error("Invalid state returned by the verification kernel.");
  }
  return {
    step: state.step as number,
    integrity_bps: state.integrity_bps as number,
    region: state.region as VerificationState["region"],
    audit_digest: state.audit_digest,
  };
}

async function fetchAsset(name: string): Promise<Response> {
  const response = await fetch(`${ASSET_ROOT}${name}`, { cache: "no-store", redirect: "error" });
  if (!response.ok) throw new Error(`Verification kernel asset ${name} is unavailable (HTTP ${response.status}).`);
  if (response.headers.get("content-type")?.includes("text/html")) {
    throw new Error(`Verification kernel asset ${name} is unavailable. Deploy the verification-wasm-pkg files.`);
  }
  return response;
}

let pending: Promise<EdgeVerifier> | undefined;

export function loadEdgeVerifier(): Promise<EdgeVerifier> {
  if (!pending) {
    pending = load().catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}

async function load(): Promise<EdgeVerifier> {
  if (!globalThis.crypto?.subtle) throw new Error("Web Crypto is unavailable; use a secure browser context.");
  const [wasmResponse, sumsResponse] = await Promise.all([fetchAsset(WASM_FILE), fetchAsset("SHA256SUMS.txt")]);
  const [bytes, sums] = await Promise.all([wasmResponse.arrayBuffer(), sumsResponse.text()]);
  const matches = sums.split(/\r?\n/).map((line) => /^([0-9a-fA-F]{64})\s+[* ]?(.+)$/.exec(line))
    .filter((match) => match?.[2] === WASM_FILE);
  if (matches.length !== 1 || !matches[0]) throw new Error("SHA256SUMS.txt must contain exactly one WASM checksum.");
  const checksum = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (checksum !== matches[0][1].toLowerCase()) throw new Error("Verification kernel checksum mismatch; initialization refused.");

  const moduleUrl = `${ASSET_ROOT}verification_wasm.js`;
  const kernel: KernelModule = await import(/* @vite-ignore */ moduleUrl);
  await kernel.default({ module_or_path: bytes });
  return {
    checksum,
    initGenesis(bps) {
      return parseState(JSON.parse(kernel.init_genesis(observation(bps))));
    },
    stepVerify(state, bps) {
      const result: unknown = JSON.parse(kernel.step_verify(JSON.stringify(state), observation(bps)));
      if (!result || typeof result !== "object") throw new Error("Invalid result returned by the verification kernel.");
      const output = result as Record<string, unknown>;
      const next = parseState(output.state);
      if (typeof output.quarantined !== "boolean" || output.quarantined !== (next.region === "QUARANTINED") ||
          output.audit_digest !== next.audit_digest || (state.region === "QUARANTINED" && !output.quarantined)) {
        throw new Error("Inconsistent result returned by the verification kernel.");
      }
      return { state: next, quarantined: output.quarantined, audit_digest: next.audit_digest };
    },
  };
}
