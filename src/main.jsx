import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// Replace the visible static introduction in index.html on the first render.
// It is the no-JavaScript content, not a second permanent section or SSR markup.
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the offline-shell service worker (static assets only — /api/*,
// /risk/*, and /health are never cached, so verification stays live).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // non-fatal: the app works fully without offline support
    });
  });
}
