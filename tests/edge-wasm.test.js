import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transform } from "esbuild";

test("WASM loader fails closed on missing, ambiguous or mismatched checksums and allows retry", async () => {
  const source = await readFile("src/lib/edgeVerifyWasm.ts", "utf8");
  const { code } = await transform(source, { loader: "ts", format: "esm" });
  const { loadEdgeVerifier } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  const originalFetch = globalThis.fetch;
  const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const bytes = Buffer.from("test kernel");
  const digest = createHash("sha256").update(bytes).digest("hex");
  let sums = "";
  let requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push([url, options]);
    if (url.endsWith(".wasm")) return new Response(bytes);
    return new Response(sums);
  };
  try {
    await assert.rejects(loadEdgeVerifier(), /exactly one WASM checksum/);
    sums = `${digest}  verification_wasm_bg.wasm\n${digest}  verification_wasm_bg.wasm\n`;
    await assert.rejects(loadEdgeVerifier(), /exactly one WASM checksum/);
    sums = `${"0".repeat(64)}  verification_wasm_bg.wasm\n`;
    await assert.rejects(loadEdgeVerifier(), /checksum mismatch/);
    assert.equal(requests.length, 6);
    assert.ok(requests.every(([, options]) => options.cache === "no-store" && options.redirect === "error"));
    globalThis.fetch = async () => new Response("Not found", { status: 404 });
    await assert.rejects(loadEdgeVerifier(), /unavailable \(HTTP 404\)/);
    globalThis.fetch = async () => new Response("<html></html>", { headers: { "content-type": "text/html" } });
    await assert.rejects(loadEdgeVerifier(), /Deploy the verification-wasm-pkg files/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCrypto) Object.defineProperty(globalThis, "crypto", originalCrypto);
    else delete globalThis.crypto;
  }
});
