import { maxMenuItems } from "@nextpress/shared/api-contracts";

import { createMenuItems, removeMenuItemTree } from "./menu-items";

import type {
  NavigationItemInput,
  NavigationMenuInput,
} from "@nextpress/shared/api-contracts";

import type { MenuTranslate } from "./menu-types";
import type { MenuFeedback } from "./use-menu-feedback";

type EditOptions = {
  draft: NavigationMenuInput;
  setDraft: (draft: NavigationMenuInput) => void;
  translate: MenuTranslate;
  feedback: MenuFeedback;
};

// Field, hierarchy and membership edits to the draft. Each handler replaces the
// draft's items in one update so the unsaved state stays coherent.
export function useMenuItemEdits({
  draft,
  setDraft,
  translate,
  feedback,
}: EditOptions) {
  const { setMessage, setError } = feedback;

  // Returns the values that were added, so the picker can clear only those selections.
  function addItems(
    kind: NavigationItemInput["kind"],
    entries: Pick<NavigationItemInput, "label" | "value">[],
  ) {
    const added = createMenuItems(
      kind,
      entries.slice(0, maxMenuItems - draft.items.length),
    );

    setDraft({ ...draft, items: [...draft.items, ...added] });

    return added.map(({ value }) => value);
  }

  function patchItem(id: string, patch: Partial<NavigationItemInput>) {
    setDraft({
      ...draft,
      items: draft.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    });
  }

  function removeItem(item: NavigationItemInput) {
    feedback.requestFocus("menu-add-item");
    setDraft({ ...draft, items: removeMenuItemTree(draft.items, item.id) });
    setMessage(translate("menus.itemRemoved"));
  }

  function changeParent(item: NavigationItemInput, parentId: string) {
    feedback.requestFocus(`menu-parent-${item.id}`);
    patchItem(item.id, { parentId: parentId || null });
    setMessage(translate("menus.itemLevelChanged"));
  }

  function applyMenuItems(items: NavigationItemInput[] | null) {
    if (!items) {
      setError("menus.invalidMove");

      return;
    }

    setError("");
    setDraft({ ...draft, items });
  }

  return {
    addItems,
    patchItem,
    removeItem,
    changeParent,
    applyMenuItems,
  };
}

export type MenuItemEdits = ReturnType<typeof useMenuItemEdits>;
