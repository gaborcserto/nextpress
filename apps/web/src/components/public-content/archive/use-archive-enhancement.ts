import { useEffect, useState, useSyncExternalStore } from "react";

import type { PreviewArchiveNavigation } from "@/templates/types";

// The server snapshot keeps progressive navigation available until hydration completes.
function subscribeToHydration() {
  return () => {};
}

// Load-more is an enhancement of the numbered links. It is offered after hydration, and it is
// withdrawn for good if a batch cannot be loaded. Back and forward reload the server page.
export function useArchiveEnhancement(
  previewNavigation: PreviewArchiveNavigation | undefined,
) {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const [enhancementFailed, setEnhancementFailed] = useState(false);

  useEffect(() => {
    if (previewNavigation) {
      return;
    }

    const reloadFromArchiveUrl = () => window.location.reload();
    window.addEventListener("popstate", reloadFromArchiveUrl);

    return () => window.removeEventListener("popstate", reloadFromArchiveUrl);
  }, [previewNavigation]);

  return {
    enhanced: hydrated && !enhancementFailed,
    markEnhancementFailed: () => setEnhancementFailed(true),
  };
}
