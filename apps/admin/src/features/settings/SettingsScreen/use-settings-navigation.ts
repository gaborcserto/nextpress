import { useEffect } from "react";

import { legacySectionAnchors } from "./settings-form";

// Warns before leaving the page while any section has unsaved changes.
export function useUnsavedChangesGuard(unsavedChanges: boolean) {
  useEffect(() => {
    if (!unsavedChanges) {
      return;
    }

    function preventLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener("beforeunload", preventLeaving);

    return () => window.removeEventListener("beforeunload", preventLeaving);
  }, [unsavedChanges]);
}

// Older section links land on the matching panel once the form has loaded.
export function useLegacyAnchorScroll(loaded: boolean) {
  useEffect(() => {
    const id = window.location.hash.slice(1);

    if (!loaded || !legacySectionAnchors.has(id)) {
      return;
    }

    document.getElementById(id)?.scrollIntoView?.({ block: "start" });
  }, [loaded]);
}
