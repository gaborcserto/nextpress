import { useEffectEvent, useLayoutEffect } from "react";

import { sortableHandleId } from "@/ui/components/Sortable";

import { moveMenuItem, swapSiblingItems } from "./menu-items";

import type {
  NavigationItemInput,
  NavigationMenuInput,
} from "@nextpress/shared/api-contracts";

import type { MenuDropTarget, MenuTranslate } from "./menu-types";
import type { MenuFeedback } from "./use-menu-feedback";

type MoveOptions = {
  draft: NavigationMenuInput;
  setDraft: (draft: NavigationMenuInput) => void;
  translate: MenuTranslate;
  feedback: MenuFeedback;
};

// Keyboard steps and drop placements both reorder the flat draft. Focus returns
// to the moved item's handle after the list re-renders.
export function useMenuItemMoves({
  draft,
  setDraft,
  translate,
  feedback,
}: MoveOptions) {
  const { setMessage, setError } = feedback;
  const focusRequested = useEffectEvent(feedback.focusRequested);

  useLayoutEffect(() => {
    focusRequested();
  }, [draft.items]);

  function stepItem(item: NavigationItemInput, direction: number) {
    const items = swapSiblingItems(draft.items, item, direction);

    if (!items) {
      return;
    }

    feedback.requestFocus(sortableHandleId(item.id));
    setDraft({ ...draft, items });
    setMessage(
      translate(direction < 0 ? "menus.movedUp" : "menus.movedDown", {
        name: item.label || translate("menus.menuItem"),
      }),
    );
  }

  function placeItem(id: string, target: MenuDropTarget) {
    const current = draft.items.find((item) => item.id === id);
    const siblings = draft.items.filter(
      (item) => item.parentId === current?.parentId,
    );
    const currentIndex = siblings.findIndex((item) => item.id === id);

    if (
      current?.parentId === target.parentId &&
      siblings[currentIndex + 1]?.id === target.beforeId
    ) {
      return;
    }

    const items = moveMenuItem(
      draft.items,
      id,
      target.parentId,
      target.beforeId,
    );

    if (!items) {
      setError("menus.invalidMove");

      return;
    }

    const moved = items.find((item) => item.id === id);
    setError("");
    setDraft({ ...draft, items });
    setMessage(
      translate("menus.itemMoved", {
        label: moved?.label || translate("menus.menuItem"),
      }),
    );
  }

  return { stepItem, placeItem };
}
