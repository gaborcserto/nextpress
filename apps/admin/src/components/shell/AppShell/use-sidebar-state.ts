import { useState, useSyncExternalStore } from "react";

const desktopQuery = "(min-width: 64rem)";
const sidebarPreferenceKey = "admin.sidebar.collapsed";

function subscribeToDesktop(onChange: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);

  return () => query.removeEventListener("change", onChange);
}

function getDesktopSnapshot() {
  return window.matchMedia(desktopQuery).matches;
}

function subscribeToSidebarPreference(onChange: () => void) {
  window.addEventListener("storage", onChange);

  return () => window.removeEventListener("storage", onChange);
}

function getSidebarPreference() {
  try {
    return window.localStorage.getItem(sidebarPreferenceKey) === "true";
  } catch {
    return false;
  }
}

// Whether the layout is the desktop rail layout; the server renders the mobile layout.
export function useIsDesktop() {
  return useSyncExternalStore(
    subscribeToDesktop,
    getDesktopSnapshot,
    () => false,
  );
}

// The rail is collapsed by the stored preference; a toggle applies at once and is saved for later visits.
export function useSidebarCollapsed() {
  const storedCollapsed = useSyncExternalStore(
    subscribeToSidebarPreference,
    getSidebarPreference,
    () => false,
  );
  const [collapsedOverride, setCollapsedOverride] = useState<boolean | null>(
    null,
  );
  const collapsed = collapsedOverride ?? storedCollapsed;

  function toggle() {
    const next = !collapsed;
    setCollapsedOverride(next);

    try {
      window.localStorage.setItem(sidebarPreferenceKey, String(next));
    } catch {
      // The rail preference still applies for the current visit.
    }
  }

  return { collapsed, toggle };
}
