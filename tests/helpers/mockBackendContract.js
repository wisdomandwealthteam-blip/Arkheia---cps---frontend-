import { EXPECTED_API_CONTRACT_VERSION } from "../../src/utils/backendContract.js";

let mockedFetch = globalThis.fetch;
let installed = false;
let contractAwareFetch;
let nativeFetch;

export function installContractAwareFetch() {
  if (installed) return;
  installed = true;
  nativeFetch = mockedFetch;
  contractAwareFetch = async (url, options) => {
    if (typeof url === "string" && url.endsWith("/health")) {
      if (typeof globalThis.__backendHealthFetchOverride === "function") {
        return globalThis.__backendHealthFetchOverride(url, options);
      }
      return {
        status: 200,
        ok: true,
        json: async () => ({ status: "ok", api_contract_version: EXPECTED_API_CONTRACT_VERSION }),
      };
    }
    return mockedFetch(url, options);
  };
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    get: () => contractAwareFetch,
    set(fetchImpl) { mockedFetch = fetchImpl === contractAwareFetch ? nativeFetch : fetchImpl; },
  });
}
