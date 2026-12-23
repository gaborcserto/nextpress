import { useState } from "react";

import { useMenuLibrary } from "./use-menu-library";
import { useMenuLocation } from "./use-menu-location";

import type { NavigationMenuInput } from "@nextpress/shared/api-contracts";

import type { Menu } from "./menu-types";
import type { MenuFeedback } from "./use-menu-feedback";

const emptyMenu: NavigationMenuInput = { name: "", locations: [], items: [] };

function draftOf(menu: Menu): NavigationMenuInput {
  return { name: menu.name, locations: menu.locations, items: menu.items };
}

// Owns the saved menu list, the selected menu and its unsaved draft. The location
// tabs select which saved menu is shown.
export function useMenuEditor(feedback: MenuFeedback) {
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState(emptyMenu);
  const { menus, setMenus, loading } = useMenuLibrary(
    (loaded) => {
      const assigned = loaded.find((menu) => menu.locations.includes("header"));

      if (assigned) {
        setSelected(assigned.id);
        setDraft(draftOf(assigned));
      }
    },
    () => feedback.setError("menus.loadError"),
  );
  const saved = menus.find(({ id }) => selected === id);
  const baseline = saved ? draftOf(saved) : emptyMenu;
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const location = useMenuLocation({
    dirty,
    onActivate: (next) => {
      const assigned = menus.find((menu) => menu.locations.includes(next));

      selectMenu(assigned?.id ?? "");
    },
  });

  function selectMenu(id: string, available = menus) {
    const menu = available.find((entry) => entry.id === id);

    setSelected(menu?.id ?? "");
    setDraft(menu ? draftOf(menu) : emptyMenu);
  }

  return {
    menus,
    setMenus,
    loading,
    saved,
    draft,
    setDraft,
    dirty,
    ...location,
    selectMenu,
    cancelChanges: () => selectMenu(selected),
  };
}
