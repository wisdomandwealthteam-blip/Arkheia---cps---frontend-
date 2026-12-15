import { PAYMENT_QUERY_KEYS } from "./paymentReturn.js";

export const ROUTES = Object.freeze({
  home: "/", auto: "/auto", housing: "/housing", clearcheck: "/clearcheck", governance: "/governance",
  settlement: "/settlement", provenance: "/provenance", custody: "/custody", edge: "/edge",
  dashboard: "/dashboard", billing: "/billing", developer: "/developer", privacy: "/privacy", terms: "/terms",
  sandbox: "/sandbox", docs: "/docs", proof: "/proof", pilots: "/pilots", portal: "/portal", orders: "/orders",connect: "/connect",
  "ai-governance": "/industries/ai-governance", devops: "/industries/devops",
  products: "/products", arkheia: "/products/arkheia", "clearcheck-product": "/products/clearcheck",
  musicguard: "/products/musicguard", "edgeverify-product": "/products/edgeverify", pilot: "/pilot", signin: "/signin",
});
const ALIASES = { "/musicguard": "provenance", "/custos": "custody" };
export function tabFromLocation(location) {
  const path = location.pathname === "/" ? "/" : location.pathname.replace(/\/$/, "");
  const direct = Object.keys(ROUTES).find((tab) => ROUTES[tab] === path) || ALIASES[path];
  if (!direct) return "notfound";
  if (direct === "connect") return direct;

  const params = new URLSearchParams(location.search);
  if (["active", "canceled"].includes(params.get("trial"))) return "billing";
  if (params.get("check_id")) return "clearcheck";
  if (["success", "cancelled"].includes(params.get("checkout"))) return "billing";
  const queryTab = params.get("tab");
  if (direct === "home" && Object.hasOwn(ROUTES, queryTab)) return queryTab;
  return direct;
}
export function tabUrl(location, tab) {
  if (!Object.hasOwn(ROUTES, tab)) throw new Error("Unknown application tab.");
  const params = new URLSearchParams(location.search);
  for (const key of [...params.keys()]) {
    if (key === "tab" || PAYMENT_QUERY_KEYS.has(key.toLowerCase())) params.delete(key);
  }
  const query = params.toString();
  return `${ROUTES[tab]}${query ? `?${query}` : ""}${location.hash || ""}`;
}
export function syncTabHistory(browser, tab, replace = false) {
  if (tab === "notfound") return;
  const url = tabUrl(browser.location, tab);
  const current = `${browser.location.pathname}${browser.location.search}${browser.location.hash || ""}`;
  if (url === current && !replace) return;
  browser.history[replace ? "replaceState" : "pushState"]({ ...browser.history.state, arkheiaTab: tab }, "", url);
}
export function captureGovernancePilot(event, navigate) {
  if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const anchor = event.target?.closest?.("a[href]");
  if (!anchor || !event.currentTarget.contains(anchor)) return false;
  let url;
  try { url = new URL(anchor.getAttribute("href")); } catch { return false; }
  if (url.protocol !== "mailto:" || url.pathname !== "admin@aspectsmediagroup.com" || url.searchParams.get("subject") !== "GovernanceCheck Pilot") return false;
  event.preventDefault(); navigate("governance"); return true;
}
