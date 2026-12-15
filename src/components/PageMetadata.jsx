import { useEffect } from "react";
import { ROUTES } from "../utils/navigation.js";
import { updatePageMetadata } from "../utils/pageMetadata.js";

// Pass the active canonical pathname (preferred), or the application's tab.
// Rendering returns no UI; the effect also safely works in browser-free tests.
export default function PageMetadata({ pathname, path, route, tab } = {}) {
  const currentPath = pathname ?? path ?? route ?? (Object.hasOwn(ROUTES, tab) ? ROUTES[tab] : undefined)
    ?? (typeof window === "undefined" ? "/" : window.location.pathname);
  useEffect(() => { updatePageMetadata(currentPath); }, [currentPath]);
  return null;
}

export { PageMetadata };
