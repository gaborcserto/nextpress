import { FaPlus, FaSearch } from "react-icons/fa";

import { EmptyState } from "@/ui/components/EmptyState";
import { SelectionOption } from "@/ui/components/SelectionOption";
import { AdminButton } from "@/ui/primitives";

import type { MenuSourceKind } from "./menu-destinations";
import type { MenuTranslate, PickerView } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuDestinationListProps = {
  view: PickerView;
  search: string;
  checked: string[];
  full: boolean;
  onCheckedChange: (checked: string[]) => void;
  /** Called with the ids that were added, so the picker clears only those checks. */
  onAdded: (addedIds: string[]) => void;
  edits: MenuItemEdits;
  onLoadMore: (kind: MenuSourceKind) => void;
  loadingMore: MenuSourceKind | null;
  translate: MenuTranslate;
};

// The entries of the active content type, the checked count and the one action that adds them.
export function MenuDestinationList({
  view,
  search,
  checked,
  full,
  onCheckedChange,
  onAdded,
  edits,
  onLoadMore,
  loadingMore,
  translate,
}: MenuDestinationListProps) {
  const selected = view.entries.filter(({ id }) => checked.includes(id));

  function addSelected() {
    const added = edits.addItems(
      view.kind,
      selected.map(({ id, title }) => ({ label: title, value: id })),
    );

    onAdded(added);
  }

  return (
    <div className="grid min-w-0 gap-2">
      {view.entries.length === 0 ? (
        <EmptyState
          icon={FaSearch}
          heading={translate("menus.picker.emptyHeading")}
          description={translate(
            search.trim()
              ? "menus.picker.emptySearch"
              : "menus.picker.emptyNone",
          )}
        />
      ) : (
        <div
          role="group"
          aria-label={view.label}
          className="grid max-h-48 min-w-0 gap-1 overflow-auto rounded-(--radius-control) border border-(--surface-border) p-2"
        >
          {view.entries.map(({ id, title, status, systemPage }) => (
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
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-(--text-muted)">
          {selected.length > 0
            ? translate("menus.picker.selectedCount", {
                count: selected.length,
              })
            : null}
        </span>
        <AdminButton
          type="button"
          variant="solid"
          color="primary"
          size="md"
          disabled={selected.length === 0 || full}
          onClick={addSelected}
        >
          <FaPlus aria-hidden="true" />
          {translate("menus.addSelected")}
        </AdminButton>
      </div>
      {view.hasMore ? (
        <div>
          <AdminButton
            type="button"
            variant="outline"
            size="sm"
            aria-label={translate("menus.loadMoreNamed", { group: view.label })}
            disabled={loadingMore !== null}
            onClick={() => onLoadMore(view.source)}
          >
            {loadingMore === view.source
              ? translate("menus.loadingMore")
              : translate("menus.loadMore")}
          </AdminButton>
        </div>
      ) : null}
    </div>
  );
}
