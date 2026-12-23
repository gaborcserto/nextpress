import { Input } from "@/ui/primitives";

import { MenuItemDestinationFields } from "./MenuItemDestinationFields";
import { MenuItemParentFields } from "./MenuItemParentFields";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuItemRowContext } from "./menu-row-presentation";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemFieldsProps = {
  item: NavigationItemInput;
  items: NavigationItemInput[];
  context: MenuItemRowContext;
  destinations: MenuDestination[];
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// The editable fields of one menu item, laid out in a two-column grid on wide screens.
export function MenuItemFields({
  item,
  items,
  context,
  destinations,
  edits,
  translate,
}: MenuItemFieldsProps) {
  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2">
      <Input
        label={translate("menus.label")}
        aria-label={translate("menus.itemLabel")}
        placeholder={translate("menus.itemLabel")}
        value={item.label || context.defaultLabel || ""}
        fullWidth
        onChange={(event) =>
          edits.patchItem(item.id, { label: event.target.value })
        }
      />
      <MenuItemDestinationFields
        item={item}
        choices={context.choices}
        destinations={destinations}
        edits={edits}
        translate={translate}
      />
      <MenuItemParentFields
        item={item}
        items={items}
        parents={context.parents}
        subtreeDepth={context.subtreeDepth}
        edits={edits}
        translate={translate}
      />
    </div>
  );
}
