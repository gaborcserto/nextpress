import { Select } from "@/ui/primitives";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";
import type { MenuChoice } from "./menu-row-presentation";
import type { MenuTranslate } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemReferenceFieldsProps = {
  item: NavigationItemInput;
  choices: MenuChoice[];
  destinations: MenuDestination[];
  edits: MenuItemEdits;
  translate: MenuTranslate;
};

// Points a page, post or taxonomy item at its target. A removed target stays selectable
// as an existing reference so the saved value is never silently lost.
export function MenuItemReferenceFields({
  item,
  choices,
  destinations,
  edits,
  translate,
}: MenuItemReferenceFieldsProps) {
  const hasChoice = choices.some(({ id }) => id === item.value);
  const resolvedHref = destinations.find(({ id }) => id === item.value)?.href;

  return (
    <>
      <Select
        label={
          item.kind === "content"
            ? translate("menus.page")
            : translate(`menus.kind.${item.kind}`)
        }
        fullWidth
        placeholder={translate("menus.selectContent")}
        value={item.value}
        options={[
          ...(!hasChoice && item.value
            ? [
                {
                  value: item.value,
                  label: translate("menus.existingReference"),
                },
              ]
            : []),
          ...choices.map(({ id, title }) => ({ value: id, label: title })),
        ]}
        onChangeAction={(value) => {
          edits.patchItem(item.id, { value });
        }}
      />
      {item.kind === "content" && (
        <div className="flex min-w-0 items-baseline gap-2 text-sm sm:col-span-2">
          <span className="shrink-0 font-medium text-(--text-secondary)">
            {translate("menus.resolvedUrl")}
          </span>
          <span className="min-w-0 break-all text-(--text-muted)">
            {resolvedHref ?? item.value}
          </span>
        </div>
      )}
    </>
  );
}
