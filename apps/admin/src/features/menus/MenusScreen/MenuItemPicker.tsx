import { useMemo, useState } from "react";
import { FaSearch } from "react-icons/fa";

import { Input, SegmentedControl, Section } from "@/ui/primitives";

import { MenuCustomEntryButtons } from "./MenuCustomEntryButtons";
import { MenuDestinationList } from "./MenuDestinationList";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuGroup, MenuSourceKind } from "./menu-destinations";
import type { ContentView, MenuTranslate, PickerView } from "./menu-types";
import type { MenuItemEdits } from "./use-menu-item-edits";

type MenuItemPickerProps = {
  search: string;
  onSearchChange: (search: string) => void;
  groups: MenuGroup[];
  full: boolean;
  edits: MenuItemEdits;
  /** Requests the next page of a paged list. */
  onLoadMore: (kind: MenuSourceKind) => void;
  loadingMore: MenuSourceKind | null;
  translate: MenuTranslate;
};

const contentViewOrder: ContentView[] = [
  "pages",
  "posts",
  "categories",
  "tags",
];

// Adds destinations and custom entries to the draft. One content type is shown at a time, and checked
// entries are kept only while the same list stays on screen.
export function MenuItemPicker({
  search,
  onSearchChange,
  groups,
  full,
  edits,
  onLoadMore,
  loadingMore,
  translate,
}: MenuItemPickerProps) {
  const [view, setView] = useState<ContentView>("pages");
  const [checked, setChecked] = useState<string[]>([]);
  const views = useMemo(
    () => pickerViews(groups, search, translate),
    [groups, search, translate],
  );
  const active = views.find((candidate) => candidate.id === view) ?? views[0];
  const typeOptions = contentViewOrder.map((id) => ({
    value: id,
    label: views.find((candidate) => candidate.id === id)?.label ?? id,
  }));

  function chooseView(next: ContentView) {
    setView(next);
    setChecked([]);
  }

  return (
    <Section title={translate("menus.addMenuItems")}>
      <div className="grid min-w-0 gap-3">
        <div className="form-control grid min-w-0 justify-items-start">
          <span className="label mb-1 leading-normal">
            <span className="label-text">
              {translate("menus.picker.contentType")}
            </span>
          </span>
          <SegmentedControl
            label={translate("menus.picker.contentType")}
            value={view}
            options={typeOptions}
            onChangeAction={chooseView}
          />
        </div>
        <Input
          aria-label={translate("menus.picker.search", {
            type: active?.label ?? "",
          })}
          placeholder={translate("menus.picker.search", {
            type: active?.label ?? "",
          })}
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
        {active ? (
          <MenuDestinationList
            view={active}
            search={search}
            checked={checked}
            full={full}
            onCheckedChange={setChecked}
            onAdded={(addedIds) =>
              setChecked((current) =>
                current.filter((id) => !addedIds.includes(id)),
              )
            }
            edits={edits}
            onLoadMore={onLoadMore}
            loadingMore={loadingMore}
            translate={translate}
          />
        ) : null}
        <MenuCustomEntryButtons
          full={full}
          edits={edits}
          translate={translate}
        />
      </div>
    </Section>
  );
}

// The picker's content types. Site pages (the Homepage) are listed in the Pages view and filtered by the
// same search, because the system group is not fetched by the search.
function pickerViews(
  groups: MenuGroup[],
  search: string,
  translate: MenuTranslate,
): PickerView[] {
  const query = search.trim().toLowerCase();
  const systemEntries = (
    groups.find((group) => group.source === null)?.entries ?? []
  ).filter(({ title }) => title.toLowerCase().includes(query));

  const bySource = (source: MenuSourceKind) =>
    groups.find((group) => group.source === source);
  const labels: Record<ContentView, string> = {
    pages: translate("general.navigation.pages"),
    posts: translate("general.navigation.posts"),
    categories: translate("menus.categories"),
    tags: translate("menus.tags"),
  };
  const pages = bySource("pages");

  return [
    {
      id: "pages",
      label: labels.pages,
      kind: "content",
      source: "pages",
      entries: [...systemEntries, ...(pages?.entries ?? [])],
      hasMore: pages?.hasMore ?? false,
    },
    viewFor("posts", "content", labels.posts, bySource("posts")),
    viewFor(
      "categories",
      "taxonomy",
      labels.categories,
      bySource("categories"),
    ),
    viewFor("tags", "taxonomy", labels.tags, bySource("tags")),
  ];
}

function viewFor(
  id: Exclude<ContentView, "pages">,
  kind: NavigationItemInput["kind"],
  label: string,
  group: MenuGroup | undefined,
): PickerView {
  return {
    id,
    label,
    kind,
    source: id,
    entries: group?.entries ?? [],
    hasMore: group?.hasMore ?? false,
  };
}
