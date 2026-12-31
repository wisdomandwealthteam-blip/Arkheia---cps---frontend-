// src/components/SystemStatus.jsx
import { useEffect, useState } from "react";
import { api } from "../utils/apiClient";

export default function SystemStatus() {
  const [status, setStatus] = useState("checking");
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .health()
      .then((result) => {
        if (!cancelled) {
          setStatus(result.state);
          setInfo(result);
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("offline");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dotColor = status === "available" ? "text-risk-low"
    : status === "checking" ? "text-gray-400"
    : "text-risk-high";
  const label = status === "checking" ? "Checking…"
    : status === "available" ? "Online"
    : status === "mismatch" ? "Version mismatch"
    : "Offline";
  const description = status === "mismatch"
    ? "The backend API version is incompatible. Live actions are unavailable."
    : status === "unavailable" || status === "offline"
    ? "The backend is unavailable. Live actions are unavailable."
    : undefined;

  return (
    <div
      className="flex items-center gap-1.5 font-display text-xs text-ink/60"
      title={description ?? (status === "available" ? `Backend API v${info?.api_contract_version}` : undefined)}
      role="status"
      aria-label={description ?? label}
    >
      <span className={dotColor} aria-hidden="true">
        ●
      </span>
      <span>
        {label}
      </span>
    </div>
  );
}
