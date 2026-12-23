import type { AdminHomepageSettings } from "@nextpress/shared/homepage-settings";

export type SelectorKind = "story" | "category" | "content";

type SelectorCover = NonNullable<
  AdminHomepageSettings["references"]["posts"][number]["cover"]
>;

export type SelectorOption = {
  id: string;
  label: string;
  /** Carousel candidates carry their content type, so a post and a page can be told apart. */
  contentType?: "POST" | "STANDARD" | "GALLERY";
  detail?: string;
  cover?: SelectorCover | null;
  /** False for a selected story that is no longer publicly visible. */
  available?: boolean;
};

export type ContentTypeFilter = "ALL" | "POST" | "PAGE";

/** A drop lands at `index` in the list once the row at `from` is taken out. */
export type ReorderTarget = { from: number; index: number };

export const contentTypeKey = {
  POST: "homepage.contentType.post",
  STANDARD: "homepage.contentType.standard",
  GALLERY: "homepage.contentType.gallery",
} as const;

export const pickerKeys = {
  content: {
    search: "homepage.picker.searchContent",
    add: "homepage.picker.addContent",
    empty: "homepage.picker.noContent",
  },
  story: {
    search: "homepage.picker.searchStories",
    add: "homepage.picker.addStories",
    empty: "homepage.picker.noStories",
  },
  category: {
    search: "homepage.picker.searchCategories",
    add: "homepage.picker.addCategories",
    empty: "homepage.picker.noCategories",
  },
} as const;

/** Same status treatment as Menus rows: a published story is green, an unavailable one is warning-coloured. */
export function rowStatus(option: SelectorOption | undefined) {
  if (!option) {
    return undefined;
  }

  return option.available === false ? "draft" : "published";
}
