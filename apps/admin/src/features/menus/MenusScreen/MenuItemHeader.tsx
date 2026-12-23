import sortableStyles from "@/ui/components/Sortable/Sortable.module.css";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";

import { MenuItemVisibility } from "./MenuItemVisibility";
import styles from "./MenusScreen.module.css";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemHeaderProps = {
  item: NavigationItemInput;
  title: string;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// The collapsed row: the item's name, its kind, and the visibility toggle.
export function MenuItemHeader({
  item,
  title,
  edits,
  translate,
}: MenuItemHeaderProps) {
  const kindLabel =
    item.kind === "internal" || item.kind === "external"
      ? translate("menus.customLink")
      : translate(`menus.kind.${item.kind}`);

  return (
    <>
      <span
        className={`${sortableStyles.title} ${styles.menuItemName} min-w-0 text-base leading-6 font-semibold text-(--text-primary)`}
        role="heading"
        aria-level={3}
      >
        <TruncatedText value={title} />
      </span>
      <span
        className={`${styles.menuItemKind} shrink-0 text-sm text-(--text-muted)`}
      >
        {kindLabel}
      </span>
      <MenuItemVisibility item={item} edits={edits} translate={translate} />
    </>
  );
}
