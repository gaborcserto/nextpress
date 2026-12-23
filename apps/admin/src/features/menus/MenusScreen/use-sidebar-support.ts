import { AppearanceSchema } from "@nextpress/shared";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";

// The sidebar location exists only when the active template renders a sidebar.
export function useSidebarSupport() {
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    apiFetch("/api/admin/settings/appearance", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to load navigation capabilities");
        }

        const appearance = AppearanceSchema.parse(await response.json());

        if (!controller.signal.aborted) {
          setSupported(
            appearance.templateSettings[appearance.websiteTemplate].showSidebar,
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSupported(false);
        }
      });

    return () => controller.abort();
  }, []);

  return supported;
}
