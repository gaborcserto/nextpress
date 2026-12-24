import { describe, expect, it } from "vitest";

import { createAdminTranslations } from "@/lib/i18n/messages";

import { menuItemRowContext } from "./menu-row-presentation";

import type { NavigationItemInput } from "@nextpress/shared/api-contracts";

import type { MenuDestination } from "./menu-destinations";

const translate = createAdminTranslations("en");
const homepage: MenuDestination = {
  id: "home-page",
  title: "Welcome home",
  href: "/",
  systemPage: true,
};

function rootItem(label: string): NavigationItemInput {
  return {
    id: "home",
    parentId: null,
    kind: "internal",
    value: "/",
    label,
    newTab: false,
  };
}

function contextFor(
  item: NavigationItemInput,
  destinations: MenuDestination[],
) {
  return menuItemRowContext({
    item,
    items: [item],
    destinations,
    taxonomies: [],
    translate,
  });
}

describe("root link label", () => {
  it("names the default root link with the Homepage title and marks its path as secondary text", () => {
    const context = contextFor(rootItem(""), [homepage]);

    expect(context.title).toBe("Welcome home");
    expect(context.defaultLabel).toBe("Welcome home");
    expect(context.rootLink).toBe(true);
  });

  it("keeps an explicitly configured label instead of the Homepage title", () => {
    const context = contextFor(rootItem("Start here"), [homepage]);

    expect(context.title).toBe("Start here");
    expect(context.rootLink).toBe(true);
  });

  it("falls back to the path when no Homepage is listed, so the root link stays identifiable", () => {
    const context = contextFor(rootItem(""), []);

    expect(context.title).toBe("/");
    expect(context.defaultLabel).toBeUndefined();
  });

  it("leaves other internal links named by their own value", () => {
    const context = contextFor(
      { ...rootItem(""), id: "about", value: "/about" },
      [homepage],
    );

    expect(context.title).toBe("/about");
    expect(context.rootLink).toBe(false);
  });
});
