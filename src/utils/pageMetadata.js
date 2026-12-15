export const SITE_ORIGIN = "https://ericscott.ai";
export const SITE_NAME = "EricScott.ai";
export const SOCIAL_IMAGE = `${SITE_ORIGIN}/icon.svg`;

function page(path, title, description, heading, options = {}) {
  return Object.freeze({ path, title, description, heading, canonical: `${SITE_ORIGIN}${path}`, robots: "index, follow", ...options });
}

// Only public summaries live here; never add owner capabilities or report data.
export const PAGE_METADATA = Object.freeze({
  "/": page("/", "Verify AI-Initiated Payments | EricScott.ai", "Verify AI-initiated payments before money moves. Explore a synthetic payment-policy demo, inspect sample proof, and discuss a scoped paid pilot.", "Verify AI-initiated payments before money moves."),
  "/products": page("/products", "Payment & Verification Products | EricScott.ai", "Explore ARKHEIA payment verification, ClearCheck account consistency, MusicGuard recording-field checks, and EdgeVerify supplied-field checks.", "Products"),
  "/products/arkheia": page("/products/arkheia", "ARKHEIA Payment Verification | EricScott.ai", "Explore ARKHEIA pre-execution authority checks, a synthetic payment-policy simulation, and integration requirements for a bounded finance pilot.", "ARKHEIA 7™"),
  "/products/clearcheck": page("/products/clearcheck", "ClearCheck Account Consistency | EricScott.ai", "ClearCheck compares entered account dates, balances, and statuses using fixed rules. Review the workflow, private ownership, and informational limits.", "ClearCheck™"),
  "/products/musicguard": page("/products/musicguard", "MusicGuard Recording Field Checks | EricScott.ai", "MusicGuard checks supplied recording identifiers, fingerprint-hash presence, rights declarations, and integer split totals. It does not clear rights.", "MusicGuard™"),
  "/products/edgeverify": page("/products/edgeverify", "EdgeVerify Supplied-Field Checks | EricScott.ai", "EdgeVerify checks supplied node-attestation and telemetry booleans and queue-hash presence. These checks do not authenticate hardware or a physical site.", "EdgeVerify™"),
  "/proof": page("/proof", "Payment Simulation Proof & Evidence | EricScott.ai", "Inspect all three synthetic $12,500 payment-policy records. Separate non-authorizing sample proof from live technical evidence and integration requirements.", "Proof & Verification"),
  "/pilot": page("/pilot", "Discuss a Scoped Paid Design Pilot | EricScott.ai", "Discuss a bounded 30-day design pilot for payment verification. Define scope, denial cases, and acceptance criteria before any production authorization.", "Discuss a paid pilot"),
  "/pilots": page("/pilots", "Design Pilot Planning & Scope | EricScott.ai", "Review design-pilot stages, integration boundaries, failure cases, and scope sign-off. Continue to the pilot inquiry to discuss terms and availability.", "Design pilots"),
  "/docs": page("/docs", "Quickstart, Integration & API Docs | EricScott.ai", "Read quickstart and integration guidance, supported API contracts, sample-response boundaries, and sandbox documentation for verification workflows.", "API & integration documentation"),
  "/privacy": page("/privacy", "Privacy & Data Handling | EricScott.ai", "Review privacy and data-handling information for EricScott.ai, including ClearCheck account inputs and private browser-owned report access.", "Privacy policy"),
  "/terms": page("/terms", "Terms & Informational Limits | EricScott.ai", "Review service terms, informational-output limits, and payment-access boundaries for EricScott.ai verification tools and ClearCheck reports.", "Terms of service"),
  "/dashboard": page("/dashboard", "Private Dashboard | EricScott.ai", "Browser-local verification history and account tools. Private data is not included in this initial page.", "Private dashboard", { robots: "noindex, nofollow", private: true }),
  "/billing": page("/billing", "Private Billing & Access | EricScott.ai", "Check owner-scoped billing and access after the service verifies your browser identity. A payment return alone does not unlock access.", "Billing & access", { robots: "noindex, nofollow", private: true }),
  "/portal": page("/portal", "Private Customer Billing Portal | EricScott.ai", "Open eligible subscription billing through the owner-scoped service. No subscription or payment status is assumed from this page.", "Customer billing portal", { robots: "noindex, nofollow", private: true }),
  "/orders": page("/orders", "Private ClearCheck Orders | EricScott.ai", "View ClearCheck orders through the original browser owner capability. Order records and payment details are not included in public HTML.", "Your ClearCheck orders", { robots: "noindex, nofollow", private: true }),
  "/signin": page("/signin", "Account Tools & Sign In | EricScott.ai", "Find private dashboard, billing, portal, and order tools. ClearCheck currently uses browser-owned access, not a cross-device account login.", "Account tools", { robots: "noindex, nofollow", private: true }),
  "/auto": page("/auto", "Illustrative Auto Risk Checks | EricScott.ai", "Explore an illustrative fixed-rule auto-risk module. Supplied-input findings are informational, not underwriting decisions or insurance advice.", "Auto risk — illustrative module"),
  "/housing": page("/housing", "Illustrative Housing Risk Checks | EricScott.ai", "Explore an illustrative housing-risk module using supplied fields. Findings do not establish eligibility, property value, or legal compliance.", "Housing risk — illustrative module"),
  "/clearcheck": page("/clearcheck", "ClearCheck Preview & Account Checks | EricScott.ai", "Run the current ClearCheck account-consistency workflow. Fixed rules compare entered dates, balances, and statuses; reports are owner-scoped.", "ClearCheck account-consistency workflow"),
  "/governance": page("/governance", "GovernanceCheck Policy Review | EricScott.ai", "Compare supplied model provenance, confidence, amount, and override flags against configured rules. Passing checks is not authority to execute.", "GovernanceCheck policy review"),
  "/settlement": page("/settlement", "SettlementCheck Reference Workflow | EricScott.ai", "Explore supplied-field settlement checks in a reference workflow. Informational results do not execute a payment or authorize real-world settlement.", "SettlementCheck reference workflow"),
  "/provenance": page("/provenance", "ProvenanceCheck Reference Module | EricScott.ai", "Review supplied recording identifiers, fingerprint-hash presence, rights declarations, and integer split totals. Results do not prove ownership or clear rights.", "ProvenanceCheck reference module"),
  "/custody": page("/custody", "CustodyCheck Reference Module | EricScott.ai", "Explore a supplied-field custody reference workflow. Outputs do not prove physical possession, establish legal custody, or replace independent evidence.", "CustodyCheck reference module"),
  "/edge": page("/edge", "EdgeVerify Reference & Local Checks | EricScott.ai", "Review supplied-field EdgeVerify checks and the optional local verification module. Neither establishes physical-site safety or regulatory compliance.", "EdgeVerify reference workflow"),
  "/developer": page("/developer", "Developer Reference & Integration | EricScott.ai", "Review verification integration references. Keep production service credentials and private signing material out of public browser applications.", "Developer reference"),
  "/sandbox": page("/sandbox", "Mandate Verification Sandbox | EricScott.ai", "Try isolated mandate-verification scenarios with synthetic inputs. Sandbox receipts never authorize payment, deployment, or downstream execution.", "Mandate verification sandbox"),
  "/industries/ai-governance": page("/industries/ai-governance", "AI Governance Integration Guide | EricScott.ai", "Separate model-output policy review from signed authority to execute. Plan bounded AI governance checks with explicit denial and evidence requirements.", "AI governance & model-output review"),
  "/industries/devops": page("/industries/devops", "DevOps Execution Governance Guide | EricScott.ai", "Plan verification before automated deployment. Test wrong environments, expanded scope, expired permits, and outages in a bounded integration.", "DevOps execution governance"),
});

export const PUBLIC_ROUTES = Object.freeze(["/", "/products", "/products/arkheia", "/products/clearcheck", "/products/musicguard", "/products/edgeverify", "/proof", "/pilot", "/pilots", "/docs", "/privacy", "/terms"]);
export const PRIVATE_ROUTES = Object.freeze(Object.keys(PAGE_METADATA).filter((path) => PAGE_METADATA[path].private));
export const NOT_FOUND_METADATA = Object.freeze({ title: "Page Not Found | EricScott.ai", description: "This path is not a supported EricScott.ai page. Return home or browse the verification documentation.", heading: "Page Not Found", robots: "noindex, nofollow", canonical: null });

export function normalizePagePath(value = "/") {
  const pathname = typeof value === "object" && value ? value.pathname : value;
  const path = String(pathname || "/").split(/[?#]/, 1)[0];
  return path === "/" ? "/" : path.replace(/\/$/, "");
}

export function getPageMetadata(pathname = "/") {
  const path = normalizePagePath(pathname);
  return Object.hasOwn(PAGE_METADATA, path) ? PAGE_METADATA[path] : NOT_FOUND_METADATA;
}

export function structuredDataForPage(metadata) {
  if (!metadata.canonical || metadata.private) return null;
  return { "@context": "https://schema.org", "@graph": [
    { "@type": "WebSite", name: SITE_NAME, url: `${SITE_ORIGIN}/` },
    { "@type": "WebPage", name: metadata.title, description: metadata.description, url: metadata.canonical },
    { "@type": "Organization", name: "Aspects Media Group LLC", url: `${SITE_ORIGIN}/`, email: "admin@aspectsmediagroup.com" },
  ] };
}

// The optional document argument makes this testable without a browser. A
// browser-free React harness (or server import) must never access document.
export function updatePageMetadata(pathname = "/", doc = globalThis.document) {
  const metadata = getPageMetadata(pathname);
  if (!doc?.head || typeof doc.createElement !== "function") return metadata;
  doc.title = metadata.title;
  function upsert(selector, tagName, attributes) {
    const matches = [...doc.head.querySelectorAll(selector)];
    const element = matches.shift() || doc.createElement(tagName);
    matches.forEach((duplicate) => duplicate.remove());
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    if (!element.parentNode) doc.head.appendChild(element);
    return element;
  }
  const meta = (key, content, attribute = "name") => upsert(`meta[${attribute}="${key}"]`, "meta", { [attribute]: key, content });
  meta("description", metadata.description);
  meta("robots", metadata.robots);
  meta("og:title", metadata.title, "property");
  meta("og:description", metadata.description, "property");
  meta("og:type", "website", "property");
  meta("og:site_name", SITE_NAME, "property");
  meta("og:image", SOCIAL_IMAGE, "property");
  meta("twitter:card", "summary");
  meta("twitter:title", metadata.title);
  meta("twitter:description", metadata.description);
  meta("twitter:image", SOCIAL_IMAGE);
  if (metadata.canonical) {
    upsert('link[rel="canonical"]', "link", { rel: "canonical", href: metadata.canonical });
    meta("og:url", metadata.canonical, "property");
  } else {
    doc.head.querySelectorAll('link[rel="canonical"], meta[property="og:url"]').forEach((element) => element.remove());
  }
  const data = structuredDataForPage(metadata);
  if (data) {
    const script = upsert('script[id="page-structured-data"]', "script", { id: "page-structured-data", type: "application/ld+json" });
    script.textContent = JSON.stringify(data);
  } else {
    doc.head.querySelectorAll('script[id="page-structured-data"]').forEach((element) => element.remove());
  }
  return metadata;
}
