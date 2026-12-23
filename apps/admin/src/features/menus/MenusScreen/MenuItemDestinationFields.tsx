import { Input } from "@/ui/primitives";

import { MenuItemReferenceFields } from "./MenuItemReferenceFields";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuChoice } from "./menu-row-presentation";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemDestinationFieldsProps = {
  item: NavigationItemInput;
  choices: MenuChoice[];
  destinations: MenuDestination[];
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// The target field: a typed URL for custom links, or a reference for content items.
// Group items have no target.
export function MenuItemDestinationFields({
  item,
  choices,
  destinations,
  edits,
  translate,
}: MenuItemDestinationFieldsProps) {
  if (item.kind === "internal" || item.kind === "external") {
    return (
      <Input
        label={translate("menus.url")}
        aria-label={translate("menus.linkUrl")}
        value={item.value}
        fullWidth
        className="sm:col-start-2"
        onChange={(event) => {
          const value = event.target.value;

          edits.patchItem(item.id, {
            value,
            kind: value.startsWith("/") ? "internal" : "external",
          });
        }}
      />
    );
  }

  if (item.kind === "content" || item.kind === "taxonomy") {
    return (
      <MenuItemReferenceFields
        item={item}
        choices={choices}
        destinations={destinations}
        edits={edits}
        translate={translate}
      />
    );
  }

  return null;
}
