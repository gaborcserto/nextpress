import { MenuItemFields } from "./MenuItemFields";
import { MenuItemNestingControls } from "./MenuItemNestingControls";
import { MenuItemBadges, MenuItemNotices } from "./MenuItemNotices";
import styles from "./MenusScreen.module.css";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuItemRowContext } from "./menu-row-presentation";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemExpansionProps = {
  item: NavigationItemInput;
  items: NavigationItemInput[];
  context: MenuItemRowContext;
  destinations: MenuDestination[];
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// The collapsible part of a row: warnings first, then the badges, fields and nesting controls.
export function MenuItemExpansion({
  item,
  items,
  context,
  destinations,
  edits,
  translate,
}: MenuItemExpansionProps) {
  return (
    <>
      <MenuItemNotices
        item={item}
        hasDestination={context.hasDestination}
        destination={context.destination}
        translate={translate}
      />
      <div className={styles.accordionContent}>
        <MenuItemBadges
          destination={context.destination}
          translate={translate}
        />
        <MenuItemFields
          item={item}
          items={items}
          context={context}
          destinations={destinations}
          edits={edits}
          translate={translate}
        />
        <MenuItemNestingControls
          item={item}
          items={items}
          context={context}
          edits={edits}
          translate={translate}
        />
      </div>
    </>
  );
}
