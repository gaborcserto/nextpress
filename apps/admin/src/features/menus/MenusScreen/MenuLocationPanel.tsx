import { maxMenuItems } from "@nextpress/shared/api-contracts";

import { MenuItemPicker } from "./MenuItemPicker";
import { MenuStructure } from "./MenuStructure";
import { useMenuItemEdits } from "./use-menu-item-edits";
import { useMenuItemMoves } from "./use-menu-item-moves";

import type { NavigationMenuInput } from "@nextpress/shared/api-contracts";

import type { MenuTranslate } from "./menu-types";
import type { MenuDestinations } from "./use-menu-destinations";
import type { MenuFeedback } from "./use-menu-feedback";

type MenuLocationPanelProps = {
  draft: NavigationMenuInput;
  setDraft: (draft: NavigationMenuInput) => void;
  busy: boolean;
  feedback: MenuFeedback;
  destinations: MenuDestinations;
  search: string;
  onSearchChange: (search: string) => void;
  translate: MenuTranslate;
};

// The editing surface for one location: destinations on the left, the menu tree on the right.
export function MenuLocationPanel({
  draft,
  setDraft,
  busy,
  feedback,
  destinations,
  search,
  onSearchChange,
  translate,
}: MenuLocationPanelProps) {
  const edits = useMenuItemEdits({ draft, setDraft, translate, feedback });
  const moves = useMenuItemMoves({ draft, setDraft, translate, feedback });

  return (
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <MenuItemPicker
        search={search}
        onSearchChange={onSearchChange}
        groups={destinations.groups}
        full={draft.items.length >= maxMenuItems}
        edits={edits}
        onLoadMore={destinations.loadMore}
        loadingMore={destinations.loadingMore}
        translate={translate}
      />
      <MenuStructure
        items={draft.items}
        destinations={destinations.destinations}
        taxonomies={destinations.taxonomies}
        busy={busy}
        moves={moves}
        edits={edits}
        onStart={() => feedback.setMessage(translate("menus.movingMenuItem"))}
        translate={translate}
      />
    </div>
  );
}
