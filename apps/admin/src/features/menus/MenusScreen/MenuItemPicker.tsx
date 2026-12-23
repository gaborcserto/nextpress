import { useState } from "react";
import { FaSearch } from "react-icons/fa";

import { Input, Section } from "@/ui/primitives";

import { MenuCustomEntryButtons } from "./MenuCustomEntryButtons";
import { MenuDestinationGroup } from "./MenuDestinationGroup";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuGroup } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemPickerProps = {
  search: string;
  onSearchChange: (search: string) => void;
  groups: MenuGroup[];
  full: boolean;
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Adds destinations and custom entries to the draft. Checked destinations are kept
// across list updates until they are added or the search changes.
export function MenuItemPicker({
  search,
  onSearchChange,
  groups,
  full,
  edits,
  translate,
}: MenuItemPickerProps) {
  const [checked, setChecked] = useState<string[]>([]);

  function addChecked(
    kind: NavigationItemInput["kind"],
    entries: { id: string; title: string }[],
  ) {
    const added = edits.addItems(
      kind,
      entries.map(({ id, title }) => ({ label: title, value: id })),
    );

    setChecked((current) => current.filter((id) => !added.includes(id)));
  }

  return (
    <Section title={translate("menus.addMenuItems")}>
      <div className="grid gap-3">
        <Input
          aria-label={translate("menus.searchPages")}
          placeholder={translate("menus.searchPages")}
          type="search"
          size="sm"
          value={search}
          fullWidth
          leftIcon={<FaSearch size={14} />}
          onChange={(event) => {
            onSearchChange(event.target.value);
            setChecked([]);
          }}
        />
        {groups.slice(0, 1).map((group) => (
          <MenuDestinationGroup
            key={group.kind}
            group={group}
            checked={checked}
            full={full}
            onCheckedChange={setChecked}
            onAdd={addChecked}
            translate={translate}
          />
        ))}
        <MenuCustomEntryButtons
          full={full}
          edits={edits}
          translate={translate}
        />
      </div>
    </Section>
  );
}
