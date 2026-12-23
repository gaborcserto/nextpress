import type { AdminMessageKey } from "@/lib/i18n/messages";

// The message keys for one taxonomy type. Tags and categories share the same
// flows, so every screen, dialog and toast reads its wording from this map.
export type TaxonomyCopy = {
  itemName: AdminMessageKey;
  heading: AdminMessageKey;
  create: AdminMessageKey;
  edit: AdminMessageKey;
  remove: AdminMessageKey;
  created: AdminMessageKey;
  updated: AdminMessageKey;
  deleted: AdminMessageKey;
  loadError: AdminMessageKey;
};

const tagCopy: TaxonomyCopy = {
  itemName: "taxonomy.tag",
  heading: "taxonomy.tags",
  create: "taxonomy.createTag",
  edit: "taxonomy.editTag",
  remove: "taxonomy.deleteTag",
  created: "taxonomy.tagCreated",
  updated: "taxonomy.tagUpdated",
  deleted: "taxonomy.tagDeleted",
  loadError: "taxonomy.tagLoadError",
};

const categoryCopy: TaxonomyCopy = {
  itemName: "taxonomy.category",
  heading: "taxonomy.categories",
  create: "taxonomy.createCategory",
  edit: "taxonomy.editCategory",
  remove: "taxonomy.deleteCategory",
  created: "taxonomy.categoryCreated",
  updated: "taxonomy.categoryUpdated",
  deleted: "taxonomy.categoryDeleted",
  loadError: "taxonomy.categoryLoadError",
};

export function taxonomyCopy(isCategory: boolean): TaxonomyCopy {
  return isCategory ? categoryCopy : tagCopy;
}

// The API type value used by the tag actions.
export function taxonomyType(isCategory: boolean) {
  return isCategory ? "CATEGORY" : "TAG";
}
