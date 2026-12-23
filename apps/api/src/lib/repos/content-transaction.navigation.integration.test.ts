import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  contentTestUrl,
  createContentTestIdentity,
  openContentTestDatabase,
  verifyContentTestDatabase,
  removeContentTestRows,
  type ContentTestDatabase,
} from "../testing/content-transaction-fixtures";

const identity = createContentTestIdentity();
const { slug } = identity;
let db: ContentTestDatabase;

describe.skipIf(!contentTestUrl)(
  "isolated content transactions: navigation menus",
  () => {
    beforeAll(async () => {
      db = await openContentTestDatabase(identity);
    });
    afterAll(async () => {
      if (!db) {
        return;
      }

      await verifyContentTestDatabase(db);
      await removeContentTestRows(db, identity);
    });

    it("commits a menu reorder once and projects only published destinations", async () => {
      const { saveMenu, deleteMenu, MenuConflictError, listMenus } =
        await import("./navigation");
      const { getPublicMenus } = await import("@/lib/public/menus.server");

      const parent = await db.page.create({
        data: {
          type: "PAGE",
          title: "Company",
          slug: `${slug}-company`,
          content: "",
          status: "PUBLISHED",
          publishedAt: new Date("2025-01-01"),
        },
      });

      const child = await db.page.create({
        data: {
          type: "PAGE",
          title: "Team",
          slug: `${slug}-team`,
          content: "",
          parentId: parent.id,
          status: "PUBLISHED",
          publishedAt: new Date("2025-01-01"),
        },
      });

      const linked = {
        id: "team",
        kind: "content" as const,
        value: child.id,
        label: "",
        parentId: null,
        newTab: false,
      };
      const external = {
        id: "external",
        kind: "external" as const,
        value: "https://example.com",
        label: "External",
        parentId: null,
        newTab: true,
      };
      const input = {
        name: "Test sidebar",
        locations: ["sidebar" as const],
        items: [linked, external],
      };
      const { id } = await saveMenu(input);

      try {
        const results = await Promise.allSettled([
          saveMenu({ ...input, items: [external, linked] }, { id, version: 0 }),
          saveMenu({ ...input, name: "Another reorder" }, { id, version: 0 }),
        ]);

        expect(
          results.filter(({ status }) => status === "fulfilled"),
        ).toHaveLength(1);
        expect(
          results.find(({ status }) => status === "rejected"),
        ).toMatchObject({
          reason: expect.any(MenuConflictError),
        });
        expect((await getPublicMenus()).sidebar).toContainEqual({
          href: `/${parent.slug}/${child.slug}`,
          label: "Team",
          parent: null,
          newTab: false,
        });

        await db.page.update({
          where: { id: parent.id },
          data: { slug: `${slug}-renamed` },
        });
        expect((await getPublicMenus()).sidebar).toContainEqual({
          href: `/${slug}-renamed/${child.slug}`,
          label: "Team",
          parent: null,
          newTab: false,
        });

        await db.page.update({
          where: { id: parent.id },
          data: { status: "DRAFT" },
        });
        expect((await getPublicMenus()).sidebar).toEqual([
          {
            href: external.value,
            label: external.label,
            newTab: true,
            parent: null,
          },
        ]);
        await db.page.delete({ where: { id: child.id } });
        expect((await getPublicMenus()).sidebar).toHaveLength(1);
      } finally {
        const saved = (await listMenus()).find((menu) => menu.id === id);

        if (saved) {
          await deleteMenu(saved.id, saved.version);
        }

        await db.page.deleteMany({
          where: { id: { in: [child.id, parent.id] } },
        });
      }
    });

    it("synchronizes Header Page nesting in the menu save transaction", async () => {
      const { saveMenu } = await import("./navigation");

      const headerAssignment = await db.navigationAssignment.findUniqueOrThrow({
        where: { location: "header" },
        select: {
          menu: {
            select: {
              id: true,
              name: true,
              version: true,
              items: true,
            },
          },
        },
      });

      const parent = await db.page.create({
        data: {
          type: "PAGE",
          title: "Header parent",
          slug: `${slug}-header-parent`,
          content: "",
          status: "DRAFT",
        },
      });

      const child = await db.page.create({
        data: {
          type: "PAGE",
          title: "Header child",
          slug: `${slug}-header-child`,
          content: "",
          status: "DRAFT",
        },
      });

      try {
        const menu = await saveMenu(
          {
            name: "Header hierarchy test",
            locations: ["header"],
            items: [
              {
                id: "parent",
                parentId: null,
                kind: "content",
                label: "",
                value: parent.id,
                newTab: false,
              },
              {
                id: "child",
                parentId: "parent",
                kind: "content",
                label: "",
                value: child.id,
                newTab: false,
              },
            ],
          },
          {
            id: headerAssignment.menu.id,
            version: headerAssignment.menu.version,
          },
        );

        expect(
          await db.navigationItem.findUniqueOrThrow({
            where: { menuId_id: { menuId: menu.id, id: "child" } },
            select: { parentId: true },
          }),
        ).toEqual({ parentId: "parent" });
        expect(menu.id).toBe(headerAssignment.menu.id);
      } finally {
        const currentMenu = await db.navigationMenu.findUniqueOrThrow({
          where: { id: headerAssignment.menu.id },
          select: { version: true },
        });
        await saveMenu(
          {
            name: headerAssignment.menu.name,
            locations: ["header"],
            items: headerAssignment.menu.items.map(
              ({ id, parentId, kind, label, value, newTab, visible }) => ({
                id,
                parentId,
                kind,
                label,
                value,
                newTab,
                visible,
              }),
            ),
          },
          { id: headerAssignment.menu.id, version: currentMenu.version },
        );
        await db.page.deleteMany({
          where: { id: { in: [parent.id, child.id] } },
        });
      }
    });
  },
);
