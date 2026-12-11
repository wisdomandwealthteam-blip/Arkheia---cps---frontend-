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
import {
  SandboxPage,
  DocsPage,
  ProofPage,
  PilotsPage,
  IndustryPage,
  NotFoundPage,
} from "./pages/PublicPages";
import {
  captureGovernancePilot,
  syncTabHistory,
  tabFromLocation,
} from "./utils/navigation";
import { readPaymentReturn, forgetPaymentSession } from "./utils/paymentReturn";
import { api } from "./utils/apiClient";

const PRIMARY_TABS = [
  { id: "home", label: "Overview" },
  { id: "clearcheck", label: "ClearCheck™" },
  { id: "sandbox", label: "ARKHEIA 7™ / Sandbox" },
  { id: "pilots", label: "Pilots" },
  { id: "docs", label: "Docs" },
];

const SECONDARY_TABS = [
  { id: "proof", label: "Proof & Baseline" },
  { id: "auto", label: "Auto" },
  { id: "housing", label: "Housing" },
  { id: "governance", label: "GovernanceCheck" },
  { id: "settlement", label: "SettlementCheck" },
  { id: "provenance", label: "ProvenanceCheck" },
  { id: "custody", label: "CustodyCheck" },
  { id: "edge", label: "EdgeVerify" },
  { id: "dashboard", label: "Dashboard" },
  { id: "billing", label: "Billing" },
  { id: "portal", label: "Portal" },
  { id: "orders", label: "Orders" },
  { id: "developer", label: "Developer" },
];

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
  if (value.trial === "canceled" || value.checkout === "cancelled") {
    return {
      type: "cancelled",
      message:
        "Checkout canceled — no new access is assumed. The service will verify current access.",
    };
  }
  if (value.trial === "active" || value.checkout === "success") {
    return {
      type: "pending",
      message:
        "Checkout returned — payment and access are pending verification. A return URL alone does not unlock access.",
    };
  }
  return null;
}

export default function App() {
  const [paymentReturn] = useState(() => readPaymentReturn(window));
  const [tab, setTab] = useState(() => initialTab(paymentReturn));
  const [history, setHistory] = useState([]);
  const [checkoutBanner, setCheckoutBanner] = useState(() =>
    returnBanner(paymentReturn)
  );
  const [clearCheckId, setClearCheckId] = useState(paymentReturn.checkId);
  const [returnError, setReturnError] = useState(null);
  const [accessRevision, setAccessRevision] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);

  const initialConnect = useRef(tab === "connect");
  const currentTab = useRef(tab);
  currentTab.current = tab;

  function addToHistory(entry) {
    setHistory((prev) => [entry, ...prev]);
  }

  useEffect(() => {
    if (tab === "connect") {
      window.location.replace(
        `/connect.html${window.location.search}${window.location.hash}`
      );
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
      setMoreOpen(false);
      if (value.checkId) setClearCheckId(value.checkId);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigateTab(nextTab) {
    if (nextTab === "clearcheck" && tab !== "clearcheck") setClearCheckId(null);
    setCheckoutBanner(null);
    setReturnError(null);
    setMoreOpen(false);
    currentTab.current = nextTab;
    syncTabHistory(window, nextTab);
    setTab(nextTab);
  }

  useEffect(() => {
    if (
      initialConnect.current ||
      paymentReturn.trial !== "active" ||
      !paymentReturn.sessionId
    ) {
      return;
    }

    const controller = new AbortController();
    async function exchange() {
      try {
        const result = await api.clearCheckTrialExchange(
          paymentReturn.sessionId,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          if (
            result.trial_active &&
            ["billing", "portal"].includes(currentTab.current)
          ) {
            setCheckoutBanner({
              type: "success",
              message:
                "The service confirmed that this browser's 7-day report access is active.",
            });
          }
          setAccessRevision((n) => n + 1);
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          ["billing", "portal"].includes(currentTab.current)
        ) {
          setReturnError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) forgetPaymentSession(paymentReturn);
      }
    }
    exchange();
    return () => controller.abort();
  }, [paymentReturn]);

  function verifiedReport() {
    setCheckoutBanner((banner) =>
      banner?.type === "pending"
        ? {
            type: "success",
            message:
              "The service confirmed access — your ClearCheck report is unlocked below.",
          }
        : banner
    );
  }

  function verifiedTrial(status) {
    if (status.trial_active && paymentReturn.trial === "active") {
      setCheckoutBanner({
        type: "success",
        message:
          "The service confirmed that this browser's 7-day report access is active.",
      });
      setReturnError(null);
    } else if (!status.trial_active) {
      setCheckoutBanner((banner) =>
        banner?.type === "success"
          ? {
              type: "pending",
              message:
                "Current 7-day report access is not active. Check access status again if a payment is pending.",
            }
          : banner
      );
    }
  }

  if (tab === "connect") return null;

  const activeSecondary = SECONDARY_TABS.find((t) => t.id === tab);

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink/10 bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex flex-col">
            <button
              onClick={() => navigateTab("home")}
              className="focus-ring text-left font-display text-sm font-semibold tracking-tight text-ink"
            >
              ARKHEIA DVE™
            </button>
            <span className="font-display text-[11px] text-ink/60">
              ARKHEIA DVE™ platform · ARKHEIA 7™ mandate gate · ClearCheck™
              account checks
            </span>
          </div>

          <nav
            className="hidden flex-wrap items-center gap-1.5 sm:flex"
            aria-label="Primary navigation"
          >
            {PRIMARY_TABS.map((t) => (
              <button
                key={t.id}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={() => navigateTab(t.id)}
                className={`focus-ring rounded px-3 py-1.5 font-display text-xs font-medium transition ${
                  tab === t.id
                    ? "bg-ink text-paper"
                    : "text-ink/70 hover:bg-ink/5 hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}

            <div className="relative">
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((open) => !open)}
                className={`focus-ring rounded border px-3 py-1.5 font-display text-xs font-medium transition ${
                  activeSecondary
                    ? "border-ink bg-ink text-paper"
                    : "border-ink/15 text-ink/70 hover:bg-ink/5 hover:text-ink"
                }`}
              >
                {activeSecondary
                  ? `Modules: ${activeSecondary.label} ▾`
                  : "Modules & Account ▾"}
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-30 mt-2 w-56 rounded-lg border border-ink/15 bg-paper p-1.5 shadow-xl"
                >
                  {SECONDARY_TABS.map((t) => (
                    <button
                      key={t.id}
                      role="menuitem"
                      onClick={() => navigateTab(t.id)}
                      className={`block w-full rounded px-3 py-1.5 text-left font-display text-xs transition ${
                        tab === t.id
                          ? "bg-ink text-paper"
                          : "text-ink/75 hover:bg-ink/5 hover:text-ink"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>
        </div>

        <nav
          className="flex gap-1.5 overflow-x-auto border-t border-ink/5 px-6 py-2 sm:hidden"
          aria-label="Mobile navigation"
        >
          {PRIMARY_TABS.map((t) => (
            <button
              key={t.id}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => navigateTab(t.id)}
              className={`focus-ring shrink-0 rounded px-3 py-1 font-display text-xs font-medium ${
                tab === t.id ? "bg-ink text-paper" : "text-ink/65"
              }`}
            >
              {t.label}
            </button>
          ))}
          <select
            aria-label="More modules and account views"
            value={activeSecondary ? activeSecondary.id : ""}
            onChange={(e) => {
              if (e.target.value) navigateTab(e.target.value);
            }}
            className="shrink-0 rounded border border-ink/15 bg-paper px-2.5 py-1 font-display text-xs text-ink"
          >
            <option value="">More modules…</option>
            {SECONDARY_TABS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {checkoutBanner && (
          <div
            role="status"
            className={`mb-6 rounded border px-4 py-3 text-sm ${
              checkoutBanner.type === "success"
                ? "border-risk-low/30 bg-risk-low/5 text-risk-low"
                : "border-ink/15 bg-ink/5 text-ink/70"
            }`}
          >
            {checkoutBanner.message}
          </div>
        )}
        {returnError && (
          <div
            role="alert"
            className="mb-6 rounded border border-risk-high/30 bg-risk-high/5 p-4 text-sm text-risk-high"
          >
            {returnError} Check access again in Billing. Do not clear browser
            storage.
          </div>
        )}
        {tab === "privacy" && <PrivacyPage />}
        {tab === "terms" && <TermsPage />}
        {tab === "home" && (
          <div
            onClickCapture={(event) =>
              captureGovernancePilot(event, navigateTab)
            }
          >
            <LandingPage onEnter={navigateTab} />
          </div>
        )}
        {tab === "auto" && <AutoRiskPage onResult={addToHistory} />}
        {tab === "housing" && <HousingRiskPage onResult={addToHistory} />}
        {tab === "clearcheck" && (
          <ClearCheckPage
            key={clearCheckId ?? "fresh"}
            initialCheckId={clearCheckId}
            inputContext={<InstitutionalGateSelector />}
            onReportVerified={verifiedReport}
          />
        )}
        {tab === "governance" && <GovernanceCheckPage />}
        {tab === "settlement" && <SettlementCheckPage />}
        {tab === "provenance" && <ProvenanceCheckPage />}
        {tab === "custody" && <CustodyCheckPage />}
        {tab === "edge" && <EdgeVerifyPage />}
        {tab === "dashboard" && <DashboardPage history={history} />}
        {tab === "billing" && (
          <BillingPage
            refreshRevision={accessRevision}
            onVerified={verifiedTrial}
            pendingReturn={paymentReturn.trial === "active"}
          />
        )}
        {tab === "portal" && (
          <BillingPage
            portalOnly
            refreshRevision={accessRevision}
            onVerified={verifiedTrial}
          />
        )}
        {tab === "orders" && <OrdersPage />}
        {tab === "developer" && <DeveloperPage history={history} />}
        {tab === "sandbox" && <SandboxPage />}
        {tab === "docs" && <DocsPage />}
        {tab === "proof" && <ProofPage />}
        {tab === "pilots" && <PilotsPage />}
        {(tab === "ai-governance" || tab === "devops") && (
          <IndustryPage key={tab} industry={tab} />
        )}
        {tab === "notfound" && <NotFoundPage />}
      </main>

      <footer className="border-t border-white/10 bg-[#0F1420] px-6 py-8 text-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-white/60">© 2026 Aspects Media Group LLC</p>
          <nav aria-label="Contact and legal" className="flex gap-5 text-sm">
            <a
              href="/connect"
              className="focus-ring text-white/75 hover:text-white"
            >
              Connect
            </a>
            <a
              href="/privacy"
              className="focus-ring text-white/75 hover:text-white"
            >
              Privacy
            </a>
            <a
              href="/terms"
              className="focus-ring text-white/75 hover:text-white"
            >
              Terms
            </a>
          </nav>
        </div>
        <nav
          aria-label="Industries"
          className="mx-auto mt-4 flex max-w-5xl flex-wrap gap-5 text-sm"
        >
          <a
            href="/industries/ai-governance"
            className="focus-ring text-white/75 hover:text-white"
          >
            AI Governance
          </a>
          <a
            href="/industries/devops"
            className="focus-ring text-white/75 hover:text-white"
          >
            DevOps
          </a>
        </nav>
        <p className="mx-auto mt-4 max-w-5xl text-xs leading-relaxed text-white/55">
          ClearCheck™ and ARKHEIA 7™ outputs are informational only and are not
          legal, financial, tax, or credit-repair advice.
        </p>
      </footer>
    </div>
  );
          }
