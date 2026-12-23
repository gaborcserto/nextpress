import type {
  NavigationLocationSchema,
  NavigationMenuListSchema,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

import type { AdminTranslate } from "@/lib/i18n/messages";
import type { useSortableReorder } from "@/ui/components/Sortable";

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
