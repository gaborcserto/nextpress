import { FaPlus } from "react-icons/fa";

import { SelectionOption } from "@/ui/components/SelectionOption";
import { AdminButton } from "@/ui/primitives";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuGroup } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";

type MenuDestinationGroupProps = {
  group: MenuGroup;
  checked: string[];
  full: boolean;
  onCheckedChange: (checked: string[]) => void;
  onAdd: (
    kind: NavigationItemInput["kind"],
    checkedEntries: { id: string; title: string }[],
  ) => void;
  translate: MenuTranslate;
};

// One destination group with its selectable entries and the action that adds the
// checked ones to the menu.
export function MenuDestinationGroup({
  group,
  checked,
  full,
  onCheckedChange,
  onAdd,
  translate,
}: MenuDestinationGroupProps) {
  const { kind, entries } = group;
  const selected = entries.filter(({ id }) => checked.includes(id));

  return (
    <div>
      <div className="grid max-h-48 min-w-0 gap-1 overflow-auto rounded-(--radius-control) border border-(--surface-border) p-2">
        {entries.map(({ id, title, status, systemPage }) => (
          <SelectionOption
            key={id}
            id={id}
            title={title}
            checked={checked.includes(id)}
            status={status}
            systemPage={systemPage}
            onCheckedChange={(isChecked) =>
              onCheckedChange(
                isChecked
                  ? [...checked, id]
                  : checked.filter((entry) => entry !== id),
              )
            }
          />
        ))}
      </div>
      <AdminButton
        type="button"
        variant="solid"
        color="primary"
        size="md"
        fullWidth
        className="mt-3"
        disabled={selected.length === 0 || full}
        onClick={() => onAdd(kind, selected)}
      >
        <FaPlus aria-hidden="true" />
        {translate("menus.addSelected")}
      </AdminButton>
    </div>
  );
}
