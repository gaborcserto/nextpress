import { HomepageSelectionSchema } from "@nextpress/shared/api-contracts";
import { useEffect, useState } from "react";

import { jsonFetcher } from "@/lib/api";

import type { z } from "zod";

export type Homepage = z.infer<typeof HomepageSelectionSchema>;

// The page currently holding the homepage role. Undefined while loading; null when unknown.
export function useHomepageSelection() {
  const [homepage, setHomepage] = useState<Homepage | null | undefined>();

  useEffect(() => {
    const controller = new AbortController();

    void jsonFetcher<unknown>("/api/pages?select=homepage", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => setHomepage(HomepageSelectionSchema.parse(response)))
      .catch(() => {
        if (!controller.signal.aborted) {
          setHomepage(null);
        }
      });

    return () => controller.abort();
  }, []);

  return homepage;
}
