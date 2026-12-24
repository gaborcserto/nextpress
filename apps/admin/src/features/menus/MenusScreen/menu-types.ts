import type {
  NavigationItemInput,
  NavigationLocationSchema,
  NavigationMenuListSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

import type { AdminTranslate } from "@/lib/i18n/messages";
import type { useSortableReorder } from "@/ui/components/Sortable";

import type { MenuGroupEntry, MenuSourceKind } from "./menu-destinations";
import type { projectMenuItemDrop } from "./menu-items";

export type Menu = z.infer<typeof NavigationMenuListSchema>[number];
export type MenuLocation = z.infer<typeof NavigationLocationSchema>;
export type MenuDropTarget = NonNullable<
  ReturnType<typeof projectMenuItemDrop>
>;
export type MenuSortable = ReturnType<
  typeof useSortableReorder<MenuDropTarget>
>;

export type MenuTranslate = AdminTranslate;

/** The content types the Add menu items picker switches between. */
export type ContentView = "pages" | "posts" | "categories" | "tags";

/** One content type in the picker: its entries, and the list that pages them. */
export type PickerView = {
  id: ContentView;
  label: string;
  kind: NavigationItemInput["kind"];
  source: MenuSourceKind;
  entries: MenuGroupEntry[];
  hasMore: boolean;
};
