import { ancestors } from "./menu-items";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { PublicationState } from "@/features/content/publication/publication-status";

import type { MenuDestination, MenuTaxonomy } from "./menu-destinations";
import type { MenuTranslate } from "./menu-types";

export type MenuChoice = { id: string; title: string };
type TitleStatus = "published" | "draft" | "default";

export type MenuItemRowContext = {
  index: number;
  siblings: NavigationItemInput[];
  parents: NavigationItemInput[];
  subtreeDepth: number;
  choices: MenuChoice[];
  destination: MenuDestination | undefined;
  defaultLabel: string | undefined;
  hasDestination: boolean;
  title: string;
  titleStatus: TitleStatus;
  /** The item links the site root ("/"), shown with its path as secondary text. */
  rootLink: boolean;
};

// Everything a row needs to render, derived from the flat draft in one place.
type MenuItemRowSource = {
  item: NavigationItemInput;
  items: NavigationItemInput[];
  destinations: MenuDestination[];
  taxonomies: MenuTaxonomy[];
  translate: MenuTranslate;
};

export function menuItemRowContext({
  item,
  items,
  destinations,
  taxonomies,
  translate,
}: MenuItemRowSource): MenuItemRowContext {
  const siblings = items.filter((entry) => entry.parentId === item.parentId);
  const choices = item.kind === "taxonomy" ? taxonomies : destinations;
  const isReference = item.kind === "content" || item.kind === "taxonomy";
  const destination =
    item.kind === "content"
      ? destinations.find(({ id }) => id === item.value)
      : undefined;
  const referenceTitle = isReference
    ? choices.find(({ id }) => id === item.value)?.title
    : "";
  const rootLink = item.kind === "internal" && item.value === "/";
  // The root link has no label of its own by default; the Homepage title names it, as it does on the public menu.
  const rootTitle = rootLink
    ? destinations.find(({ href }) => href === "/")?.title
    : undefined;

  return {
    index: siblings.findIndex((entry) => entry.id === item.id),
    siblings,
    parents: items.filter(
      (candidate) =>
        candidate.id !== item.id &&
        !ancestors(candidate, items).includes(item.id),
    ),
    subtreeDepth: subtreeDepthOf(item, items),
    choices,
    destination,
    defaultLabel:
      item.kind === "content"
        ? destinations.find(({ id }) => id === item.value)?.title
        : rootTitle,
    hasDestination: isReference
      ? choices.some(({ id }) => id === item.value)
      : true,
    title:
      item.label ||
      referenceTitle ||
      rootTitle ||
      item.value ||
      translate("menus.untitledItem"),
    titleStatus: titleStatusOf(destination),
    rootLink,
  };
}

// The deepest level a subtree reaches below the item, counting the item itself.
function subtreeDepthOf(
  item: NavigationItemInput,
  items: NavigationItemInput[],
) {
  return Math.max(
    1,
    ...items
      .filter((entry) => ancestors(entry, items).includes(item.id))
      .map((entry) => ancestors(entry, items).indexOf(item.id) + 2),
  );
}

function titleStatusOf(destination: MenuDestination | undefined): TitleStatus {
  if (destination?.status === "PUBLISHED") {
    return "published";
  }

  return destination?.status === "DRAFT" ? "draft" : "default";
}

export function isUnpublishedDestination(
  destination: MenuDestination | undefined,
) {
  return (
    destination?.status === "PUBLISHED" &&
    (!destination.publishedAt ||
      Date.parse(destination.publishedAt) > Date.now())
  );
}

export function publicationStateOf(
  destination: MenuDestination,
): PublicationState {
  if (destination.status === "DRAFT") {
    return "DRAFT";
  }

  if (!destination.publishedAt) {
    return "MISSING_DATE";
  }

  return Date.parse(destination.publishedAt) > Date.now()
    ? "SCHEDULED"
    : "PUBLISHED";
}
