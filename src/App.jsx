import { useEffect, useRef, useState } from "react";
import LandingPage, { InstitutionalGateSelector } from "./pages/LandingPage";
import AutoRiskPage from "./pages/AutoRiskPage";
import HousingRiskPage from "./pages/HousingRiskPage";
import DashboardPage from "./pages/DashboardPage";
import DeveloperPage from "./pages/DeveloperPage";
import BillingPage from "./pages/BillingPage";
import ClearCheckPage from "./pages/ClearCheckPage";
import GovernanceCheckPage from "./pages/GovernanceCheckPage";
import SettlementCheckPage from "./pages/SettlementCheckPage";
import ProvenanceCheckPage from "./pages/ProvenanceCheckPage";
import CustodyCheckPage from "./pages/CustodyCheckPage";
import EdgeVerifyPage from "./pages/EdgeVerifyPage";
import PrivacyPage from "./pages/PrivacyPage";
import TermsPage from "./pages/TermsPage";
import OrdersPage from "./pages/OrdersPage";
import { ProductsPage, ArkheiaProductPage, ClearCheckProductPage, MusicGuardProductPage, EdgeVerifyProductPage } from "./pages/ProductPages";
import PageMetadata from "./components/PageMetadata";
import { SandboxPage, DocsPage, ProofPage, PilotsPage, IndustryPage, NotFoundPage } from "./pages/PublicPages";
import { ROUTES, captureGovernancePilot, syncTabHistory, tabFromLocation } from "./utils/navigation";
import { readPaymentReturn, forgetPaymentSession } from "./utils/paymentReturn";
import { api } from "./utils/apiClient";

const ACCOUNT_LINKS = [["dashboard", "Dashboard"], ["billing", "Billing"], ["portal", "Portal"], ["orders", "Orders"]];
function initialTab(paymentReturn) {
  const direct = tabFromLocation(window.location);
  if (direct === "notfound") return direct;
  if (direct === "connect") return direct;
  
  if (paymentReturn.trial) return "billing";
  if (paymentReturn.checkId) return "clearcheck";
  if (paymentReturn.checkout) return "billing";
  return direct;
}
function returnBanner(value) {
  if (value.trial === "canceled" || value.checkout === "cancelled") return { type: "cancelled", message: "Checkout canceled — no new access is assumed. The service will verify current access." };
  if (value.trial === "active" || value.checkout === "success") return { type: "pending", message: "Checkout returned — payment and access are pending verification. A return URL alone does not unlock access." };
  return null;
}
export default function App() {
  const [paymentReturn] = useState(() => readPaymentReturn(window));
  const [tab, setTab] = useState(() => initialTab(paymentReturn));
  const [history, setHistory] = useState([]);
  const [checkoutBanner, setCheckoutBanner] = useState(() => returnBanner(paymentReturn));
  const [clearCheckId, setClearCheckId] = useState(paymentReturn.checkId);
  const [returnError, setReturnError] = useState(null);
  const [accessRevision, setAccessRevision] = useState(0);const initialConnect = useRef(tab === "connect");
  const [menuOpen, setMenuOpen] = useState(false);
  
  const currentTab = useRef(tab); currentTab.current = tab;
  function addToHistory(entry) {
    setHistory((prev) => [entry, ...prev]);
  }
  useEffect(() => {
  if (tab === "connect") {
    window.location.replace(`/connect.html${window.location.search}${window.location.hash}`);
  } else {
    syncTabHistory(window, tab, true);
  }
}, [tab]);
  
  
  // No public development key or owner token is passed to product components.
  useEffect(() => {
    const onPopState = () => {
      const value = readPaymentReturn(window);
      const next = tabFromLocation(window.location);
      currentTab.current = next;
      setTab(next);
      setCheckoutBanner(null);
      setReturnError(null);
      if (value.checkId) setClearCheckId(value.checkId);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  // The browser looks for the fragment before React has rendered the page, so
  // repeat that jump once on first load (for example /proof#grid-harness).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) window.document?.getElementById(id)?.scrollIntoView();
  }, []);
  function navigateTab(nextTab) {
    if (["clearcheck", "clearcheck-product"].includes(nextTab) && !["clearcheck", "clearcheck-product"].includes(tab)) setClearCheckId(null);
    setMenuOpen(false);
    setCheckoutBanner(null);
    setReturnError(null);
    currentTab.current = nextTab;
    syncTabHistory(window, nextTab); setTab(nextTab);
  }
  function navigateInternalLink(event) {
    if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target?.closest?.("a[href]");
    if (!anchor || !event.currentTarget.contains(anchor) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const href = anchor.getAttribute("href");
    // In-page fragments, external links, and standalone experiences retain their
    // native behavior. Ordinary product/reference links reuse the tab router so
    // moving between evaluators does not clear the dashboard's session history.
    if (!href?.startsWith("/") || href.startsWith("//") || href.includes("#") || href.includes("?")) return;
    const nextTab = Object.keys(ROUTES).find((id) => ROUTES[id] === href);
    if (!nextTab || nextTab === "connect") return;
    event.preventDefault();
    navigateTab(nextTab);
  }
  function routeLink(id, label, className = "focus-ring") {
    return <a key={id} href={ROUTES[id]} aria-current={tab === id ? "page" : undefined} className={className} onClick={(event) => {
      if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigateTab(id);
    }}>{label}</a>;
  }
  useEffect(() => {
    if (initialConnect.current || paymentReturn.trial !== "active" || !paymentReturn.sessionId) return;
    
    const controller = new AbortController();
    async function exchange() {
      try {
        const result = await api.clearCheckTrialExchange(paymentReturn.sessionId, { signal: controller.signal });
        if (!controller.signal.aborted) {
          if (result.trial_active && ["billing", "portal"].includes(currentTab.current)) setCheckoutBanner({ type: "success", message: "The service confirmed that this browser's 7-day report access is active." });
          setAccessRevision((n) => n + 1);
        }
      } catch (error) {
        if (!controller.signal.aborted && ["billing", "portal"].includes(currentTab.current)) setReturnError(error.message);
      } finally {
        if (!controller.signal.aborted) forgetPaymentSession(paymentReturn);
      }
    }
    exchange();
    return () => controller.abort();
  }, [paymentReturn]);
  function verifiedReport() {
    setCheckoutBanner((banner) => banner?.type === "pending" ? { type: "success", message: "The service confirmed access — your ClearCheck report is unlocked below." } : banner);
  }
  function verifiedTrial(status) {
    if (status.trial_active && paymentReturn.trial === "active") {
      setCheckoutBanner({ type: "success", message: "The service confirmed that this browser's 7-day report access is active." });
      setReturnError(null);
    } else if (!status.trial_active) {
      setCheckoutBanner((banner) => banner?.type === "success" ? { type: "pending", message: "Current 7-day report access is not active. Check access status again if a payment is pending." } : banner);
    }
  }if (tab === "connect") return null;
  
  return (
    <div className="site-shell min-h-screen" onClick={navigateInternalLink}>
      <PageMetadata path={ROUTES[tab] || window.location.pathname} />
      <a href="#main-content" className="skip-link focus-ring">Skip to content</a>
      <header className="border-b border-ink/15 bg-paper/95" onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (menuOpen) event.currentTarget.querySelector?.('[aria-controls="mobile-menu"]')?.focus();
        setMenuOpen(false);
        event.currentTarget.querySelectorAll?.("details[open]").forEach((item) => { item.open = false; item.querySelector?.("summary")?.focus(); });
      }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-6">
          {routeLink("home", "EricScott.ai", "focus-ring inline-flex min-h-[44px] items-center text-xl font-semibold tracking-tight text-ink")}
          <nav className="site-nav hidden items-center gap-1 text-sm md:flex" aria-label="Primary navigation">
            {routeLink("products", "Products")}
            {routeLink("proof", "Proof")}
            {routeLink("docs", "Docs")}
            <details className="account-menu"><summary className="focus-ring">Sign in</summary><div>{routeLink("signin", "Account tools")}{ACCOUNT_LINKS.map(([id, label]) => routeLink(id, label))}</div></details>
            {routeLink("pilot", "Discuss a paid pilot", "focus-ring ml-2 bg-signal font-semibold text-white hover:bg-signal/90")}
          </nav>
          <button type="button" className="focus-ring min-h-[44px] rounded border border-ink/25 px-4 text-sm font-medium md:hidden" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen((open) => !open)}>Menu</button>
        </div>
        {menuOpen && <nav id="mobile-menu" className="mobile-nav border-t border-ink/15 px-5 py-3 md:hidden" aria-label="Mobile navigation">{routeLink("products", "Products")}{routeLink("proof", "Proof")}{routeLink("docs", "Docs")}{routeLink("signin", "Sign in")}{routeLink("pilot", "Discuss a paid pilot")}</nav>}
      </header>
      <main id="main-content" className="mx-auto max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
        {checkoutBanner && <div role="status" className={`mb-6 rounded border px-4 py-3 text-sm ${checkoutBanner.type === "success" ? "border-risk-low/30 bg-risk-low/5 text-risk-low" : "border-ink/15 bg-ink/5 text-ink/70"}`}>{checkoutBanner.message}</div>}
        {returnError && <div role="alert" className="mb-6 rounded border border-risk-high/30 bg-risk-high/5 p-4 text-sm text-risk-high">{returnError} Check access again in Billing. Do not clear browser storage.</div>}
        {tab === "privacy" && <PrivacyPage />}
        {tab === "terms" && <TermsPage />}
        {tab === "home" && <div onClickCapture={(event) => captureGovernancePilot(event, navigateTab)}><LandingPage onEnter={navigateTab} /></div>}
        {tab === "products" && <ProductsPage />}
        {tab === "arkheia" && <ArkheiaProductPage />}
        {tab === "clearcheck-product" && <ClearCheckProductPage key={clearCheckId ?? "fresh"} initialCheckId={clearCheckId} onReportVerified={verifiedReport} />}
        {tab === "musicguard" && <MusicGuardProductPage />}
        {tab === "edgeverify-product" && <EdgeVerifyProductPage />}
        {tab === "signin" && <section className="space-y-5"><h1 className="text-3xl font-semibold">Sign in / account tools</h1><p className="max-w-2xl text-sm leading-relaxed text-ink/70">ClearCheck uses private browser ownership, not a username-and-password account. Use the same browser profile to view your reports, billing, portal, and orders. Clearing storage or switching devices does not transfer access.</p><nav className="flex flex-wrap gap-3" aria-label="Account tools">{ACCOUNT_LINKS.map(([id, label]) => routeLink(id, label, "focus-ring inline-flex min-h-[44px] items-center rounded border border-ink/25 px-4 py-2"))}</nav></section>}
        {tab === "auto" && <AutoRiskPage onResult={addToHistory} />}
        {tab === "housing" && <HousingRiskPage onResult={addToHistory} />}
        {tab === "clearcheck" && <ClearCheckPage key={clearCheckId ?? "fresh"} initialCheckId={clearCheckId} inputContext={<InstitutionalGateSelector />} onReportVerified={verifiedReport} />}
        {tab === "governance" && <GovernanceCheckPage />}
        {tab === "settlement" && <SettlementCheckPage />}
        {tab === "provenance" && <ProvenanceCheckPage />}
        {tab === "custody" && <CustodyCheckPage />}
        {tab === "edge" && <EdgeVerifyPage />}
        {tab === "dashboard" && <DashboardPage history={history} />}
        {tab === "billing" && <BillingPage refreshRevision={accessRevision} onVerified={verifiedTrial} pendingReturn={paymentReturn.trial === "active"} />}
        {tab === "portal" && <BillingPage portalOnly refreshRevision={accessRevision} onVerified={verifiedTrial} />}
        {tab === "orders" && <OrdersPage />}
        {tab === "developer" && <DeveloperPage history={history} />}
        {tab === "sandbox" && <SandboxPage />}
        {tab === "docs" && <DocsPage />}
        {tab === "proof" && <ProofPage />}
        {tab === "pilots" && <PilotsPage />}
        {tab === "pilot" && <PilotsPage />}
        {(tab === "ai-governance" || tab === "devops") && <IndustryPage key={tab} industry={tab} />}
        {tab === "notfound" && <NotFoundPage />}
      </main>
      <footer className="border-t border-white/10 bg-[#0F1420] px-6 py-8 text-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-white/60">© 2026 Aspects Media Group LLC</p>
          <nav aria-label="Contact and legal" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">{[["/connect", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"], ["/docs", "Docs"], ["/signin", "Sign in"]].map(([href, label]) => <a key={href} href={href} className="focus-ring inline-flex min-h-[44px] items-center text-white/75 hover:text-white">{label}</a>)}</nav>
        </div>
        <nav aria-label="Industries" className="mx-auto mt-4 flex max-w-5xl flex-wrap gap-5 text-sm"><a href="/industries/ai-governance" className="focus-ring text-white/75 hover:text-white">AI Governance</a><a href="/industries/devops" className="focus-ring text-white/75 hover:text-white">DevOps</a></nav>
        <p className="mx-auto mt-4 max-w-5xl text-xs leading-relaxed text-white/55">ClearCheck™ and ARKHEIA 7™ outputs are informational only and are not legal, financial, tax, or credit-repair advice.</p>
      </footer>
    </div>
  );
}
