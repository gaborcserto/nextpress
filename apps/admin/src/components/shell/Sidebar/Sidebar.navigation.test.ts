import { describe, expect, it } from "vitest";

import {
  editorialNavigationItems,
  publishingNavigationItems,
  siteNavigationItems,
} from "./Sidebar.navigation";

const hrefs = (items: readonly { href: string }[]) =>
  items.map(({ href }) => href);

describe("site navigation group", () => {
  it("gives administrators the Homepage and Menus under Site", () => {
    expect(hrefs(siteNavigationItems("ADMIN"))).toEqual([
      "/admin/homepage",
      "/admin/settings/menus",
    ]);
  });

  it("gives editors the Homepage and Menus under Site", () => {
    expect(hrefs(siteNavigationItems("EDITOR"))).toEqual([
      "/admin/homepage",
      "/admin/settings/menus",
    ]);
  });

  it("keeps Menus but not the Homepage for authors, who cannot edit the Homepage", () => {
    expect(hrefs(siteNavigationItems("AUTHOR"))).toEqual([
      "/admin/settings/menus",
    ]);
  });

  it("shows no site items to subscribers or signed-out visitors", () => {
    expect(siteNavigationItems("SUBSCRIBER")).toEqual([]);
    expect(siteNavigationItems(null)).toEqual([]);
  });
});

describe("publishing navigation group", () => {
  it("keeps Dashboard as the first standalone item and Media with editing roles", () => {
    expect(hrefs(publishingNavigationItems("EDITOR"))).toEqual([
      "/admin",
      "/admin/pages",
      "/admin/posts",
      "/admin/taxonomy",
      "/admin/media",
    ]);
  });

  it("no longer lists Menus in the publishing group", () => {
    expect(hrefs(publishingNavigationItems("ADMIN"))).not.toContain(
      "/admin/settings/menus",
    );
  });
});

describe("flat editorial list used by the command palette", () => {
  it("contains every publishing and site item once", () => {
    const all = hrefs(editorialNavigationItems("ADMIN"));

    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain("/admin/homepage");
    expect(all).toContain("/admin/media");
  });
});
