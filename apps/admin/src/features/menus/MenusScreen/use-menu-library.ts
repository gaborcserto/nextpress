import { NavigationMenuListSchema } from "@nextpress/shared/api-contracts";
import { useEffect, useEffectEvent, useState } from "react";

import { jsonFetcher } from "@/lib/api";

import type { Menu } from "./menu-types";

export const menusEndpoint = "/api/admin/navigation";

export async function readMenus() {
  const result = await jsonFetcher<unknown>(menusEndpoint, {
    cache: "no-store",
  });

  return NavigationMenuListSchema.parse(result);
}

// Loads the saved menus once; the caller receives the first load so it can pick
// the header menu as the initial selection.
export function useMenuLibrary(
  onLoaded: (menus: Menu[]) => void,
  onLoadError: () => void,
) {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [loading, setLoading] = useState(true);
  const handleLoaded = useEffectEvent(onLoaded);
  const handleLoadError = useEffectEvent(onLoadError);

  useEffect(() => {
    let active = true;

    void readMenus()
      .then((data) => {
        if (active) {
          setMenus(data);
          handleLoaded(data);
        }
      })
      .catch(() => {
        if (active) {
          handleLoadError();
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return { menus, setMenus, loading };
}
