import { FaEye, FaEyeSlash } from "react-icons/fa";

import { Tooltip } from "@/ui/primitives";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemVisibilityProps = {
  item: NavigationItemInput;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Hides an item from the public menu without removing it from the draft. Pointer
// down stops propagation so pressing the toggle never starts a drag.
export function MenuItemVisibility({
  item,
  edits,
  translate,
}: MenuItemVisibilityProps) {
  const label = item.visible
    ? translate("menus.hideItemFromPublicMenu")
    : translate("menus.showItemInPublicMenu");

  return (
    <Tooltip
      id={`menu-visibility-${item.id}`}
      content={
        item.visible
          ? translate("menus.hideMenuItem")
          : translate("menus.showMenuItem")
      }
    >
      <button
        type="button"
        aria-label={label}
        title={label}
        className="menu-visibility inline-flex size-9 shrink-0 items-center justify-center rounded-(--radius-control) border-0 bg-transparent text-(--text-muted) focus-visible:outline-2 focus-visible:outline-(--focus-color)"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.preventDefault();
          edits.patchItem(item.id, { visible: !item.visible });
        }}
      >
        {item.visible ? (
          <FaEye aria-hidden="true" />
        ) : (
          <FaEyeSlash aria-hidden="true" />
        )}
      </button>
    </Tooltip>
  );
}
