import { StatusPill } from "@/features/content/publication/StatusPill";

import {
  isUnpublishedDestination,
  publicationStateOf,
} from "./menu-row-presentation";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";

type MenuItemNoticesProps = {
  item: NavigationItemInput;
  hasDestination: boolean;
  destination: MenuDestination | undefined;
  translate: MenuTranslate;
};

// Problems that make the item differ from what the public menu will show.
export function MenuItemNotices({
  item,
  hasDestination,
  destination,
  translate,
}: MenuItemNoticesProps) {
  return (
    <>
      {item.kind === "content" && !hasDestination && (
        <p className="px-3 pt-2 text-sm text-(--text-warning)">
          {translate("menus.destinationUnavailable")}
        </p>
      )}
      {isUnpublishedDestination(destination) && (
        <p className="px-3 pt-2 text-sm text-(--text-warning)">
          {translate("menus.destinationUnpublished")}
        </p>
      )}
      {!item.visible && (
        <p className="px-3 pt-2 text-sm text-(--text-muted)">
          {translate("menus.manuallyHidden")}
        </p>
      )}
    </>
  );
}

type MenuItemBadgesProps = {
  destination: MenuDestination | undefined;
  translate: MenuTranslate;
};

export function MenuItemBadges({
  destination,
  translate,
}: MenuItemBadgesProps) {
  if (!destination || (!destination.systemPage && !destination.status)) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {destination.systemPage && (
        <span className="admin-badge admin-badge-info">
          {translate("menus.systemPage")}
        </span>
      )}
      {destination.status && (
        <StatusPill status={publicationStateOf(destination)} />
      )}
    </div>
  );
}
