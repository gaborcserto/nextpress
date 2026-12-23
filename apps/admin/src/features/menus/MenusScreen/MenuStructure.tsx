import { pluralCategory } from "@nextpress/shared/i18n";
import { FaBeer } from "react-icons/fa";

import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { EmptyState } from "@/ui/components/EmptyState";
import { Section } from "@/ui/primitives";

import { MenuItemList } from "./MenuItemList";
import { useMenuSortable } from "./use-menu-sortable";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination, MenuTaxonomy } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";
import type { useMenuItemMoves } from "./use-menu-item-moves";

type MenuStructureProps = {
  items: NavigationItemInput[];
  destinations: MenuDestination[];
  taxonomies: MenuTaxonomy[];
  busy: boolean;
  moves: ReturnType<typeof useMenuItemMoves>;
  edits: MenuItemEdits;
  onStart: () => void;
  translate: MenuTranslate;
};

// The menu tree with its drag-and-drop surface, item count and empty state.
export function MenuStructure({
  items,
  destinations,
  taxonomies,
  busy,
  moves,
  edits,
  onStart,
  translate,
}: MenuStructureProps) {
  const locale = useAdminLocale();
  const sortable = useMenuSortable({
    items,
    busy,
    onStart,
    placeItem: moves.placeItem,
    stepItem: moves.stepItem,
  });

  return (
    <Section title={translate("menus.menuStructure")}>
      {items.length > 0 ? (
        <>
          <p className="mb-3 text-sm text-(--text-muted)">
            {translate(
              pluralCategory(locale, items.length) === "one"
                ? "menus.itemCountOne"
                : "menus.itemCountOther",
              { count: items.length },
            )}
          </p>
          <span id="menu-drag-instructions" className="sr-only">
            {translate("menus.dragInstructions")}
          </span>
          <MenuItemList
            items={items}
            destinations={destinations}
            taxonomies={taxonomies}
            sortable={sortable}
            edits={edits}
            translate={translate}
          />
        </>
      ) : (
        <EmptyState
          icon={FaBeer}
          heading={translate("menus.noMenuItemsYet")}
          description={translate("menus.emptyHint")}
        />
      )}
    </Section>
  );
}
